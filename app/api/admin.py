"""College admin endpoints. Every query here is limited to the admin's college by app/tenancy.py."""
import os

from flask import Response, current_app, jsonify, request
from flask_jwt_extended import current_user
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from app.api import api_bp
from app.api.serializers import application_json, company_json, student_json
from app.extensions import db
from app.models import Application, Company, ImportJob, Student
from app.security import roles_required
from app.services import reports
from app.services.accounts import create_student, set_password, update_student
from app.services.applications import allowed_transitions, timeline, transition
from app.services.companies import create_company, eligible_students, update_company
from app.services.imports import TEMPLATE
from app.services.policies import list_policies, save_policy
from app.services.resumes import resume_file_response
from app.tasks import enqueue
from app.tasks.jobs import import_students
from app.tenancy import current_college_id

admin_only = roles_required('college_admin')


@api_bp.route('/admin/dashboard', methods=['GET'])
@admin_only
def admin_dashboard():
    recent_apps = Application.query.options(joinedload(Application.student), joinedload(Application.company))         .order_by(Application.applied_date.desc()).limit(5).all()
    recent = [{
        'id': a.id,
        'student_name': a.student.name,
        'company_name': a.company.name,
        'status': a.status,
        'date': a.applied_date.isoformat()
    } for a in recent_apps]
    return jsonify({'stats': reports.overview_stats(), 'funnel': reports.status_funnel(),
                    'recent_applications': recent})


# ---- Students ---------------------------------------------------------------

def _page_args():
    try:
        page = max(1, int(request.args.get('page', 1)))
        per_page = min(200, max(1, int(request.args.get('per_page', 50))))
    except ValueError:
        page, per_page = 1, 50
    return page, per_page, (request.args.get('q') or '').strip()


def _page(query, page, per_page):
    total = query.order_by(None).count()
    return query.offset((page - 1) * per_page).limit(per_page).all(), total


@api_bp.route('/admin/students', methods=['GET'])
@admin_only
def admin_students():
    """Paginated, searchable student list (?page, per_page, q, placement_status)."""
    page, per_page, q = _page_args()
    query = Student.query.options(selectinload(Student.user))
    if q:
        like = f'%{q}%'
        query = query.filter(Student.name.ilike(like) | Student.roll_no.ilike(like) | Student.branch.cast(db.String).ilike(like))
    if request.args.get('placement_status'):
        query = query.filter(Student.placement_status == request.args['placement_status'])
    students, total = _page(query.order_by(Student.roll_no), page, per_page)
    placed = Student.query.filter_by(placement_status='Placed').count()
    return jsonify({'items': [student_json(s) for s in students], 'total': total, 'page': page,
                    'per_page': per_page, 'all_students': Student.query.count(), 'placed': placed})


@api_bp.route('/admin/students', methods=['POST'])
@admin_only
def admin_create_student():
    student = create_student(current_college_id(), request.get_json() or {})
    return jsonify(student_json(student)), 201


@api_bp.route('/admin/students/<int:student_id>/profile', methods=['GET'])
@admin_only
def admin_student_profile(student_id):
    """Everything the student has shared: details, skills, summary, resume and certifications."""
    student = db.get_or_404(Student, student_id)
    resume = student.resume
    return jsonify({
        **student_json(student),
        'resume': resume.to_json() if resume else None,
        'certifications': [c.to_json() for c in student.certifications],
        'applications': [{'company': a.company.name, 'status': a.status} for a in student.applications],
    })


@api_bp.route('/admin/students/<int:student_id>/verify', methods=['POST'])
@admin_only
def admin_verify_student(student_id):
    """Confirm a self-registered student's CGPA and backlogs so they can apply to drives."""
    student = db.get_or_404(Student, student_id)
    student.academic_verified = True
    db.session.commit()
    return jsonify({'message': f'Verified {student.name}\'s academic record.', 'student': student_json(student)})


@api_bp.route('/admin/students/<int:student_id>/password', methods=['POST'])
@admin_only
def admin_reset_student_password(student_id):
    """Set a new password for a student who forgot theirs; their open sessions are signed out."""
    student = db.get_or_404(Student, student_id)
    cfg = current_app.config
    if cfg.get('PUBLIC_DEMO') and student.user.username in {a['username'] for a in cfg['PUBLIC_DEMO_ACCOUNTS']}:
        return jsonify({'error': 'The shared demo account\'s password cannot be changed.'}), 403
    set_password(student.user, (request.get_json() or {}).get('password'))
    return jsonify({'message': f'New password set for {student.name}. Share it with them privately.'})


@api_bp.route('/admin/students/<int:student_id>/resume', methods=['GET'])
@admin_only
def admin_student_resume(student_id):
    return resume_file_response(db.get_or_404(Student, student_id))


@api_bp.route('/admin/students/<int:student_id>', methods=['PUT'])
@admin_only
def admin_update_student(student_id):
    student = update_student(db.get_or_404(Student, student_id), request.get_json() or {})
    return jsonify(student_json(student))


@api_bp.route('/admin/students/<int:student_id>', methods=['DELETE'])
@admin_only
def admin_delete_student(student_id):
    student = db.get_or_404(Student, student_id)
    resume_path = student.resume.storage_path if student.resume else None
    db.session.delete(student.user)  # cascades to the profile and applications
    db.session.commit()
    if resume_path and os.path.exists(resume_path):
        os.remove(resume_path)  # don't leave the PDF behind on disk
    return jsonify({'message': f'Deleted {student.name}.'})


@api_bp.route('/admin/students/import', methods=['POST'])
@admin_only
def admin_import_students():
    """Upload a CSV of students; a background worker validates and imports it."""
    upload = request.files.get('file')
    if not upload or not upload.filename.lower().endswith('.csv'):
        return jsonify({'error': 'Choose a .csv file to import.'}), 400
    try:
        content = upload.read().decode('utf-8-sig')
    except UnicodeDecodeError:
        return jsonify({'error': 'The file must be UTF-8 encoded CSV.'}), 400
    job = ImportJob(filename=upload.filename, content=content, created_by=current_user.id)
    db.session.add(job)
    db.session.commit()
    enqueue(import_students, job.id)
    db.session.refresh(job)
    return jsonify(job.to_json()), 202


@api_bp.route('/admin/imports/<int:job_id>', methods=['GET'])
@admin_only
def admin_import_status(job_id):
    return jsonify(db.get_or_404(ImportJob, job_id).to_json())


@api_bp.route('/admin/students/import-template', methods=['GET'])
@admin_only
def admin_import_template():
    return Response(TEMPLATE, mimetype='text/csv',
                    headers={'Content-Disposition': 'attachment; filename=placeiq-students-template.csv'})


# ---- Companies --------------------------------------------------------------

@api_bp.route('/admin/companies', methods=['GET'])
@admin_only
def admin_companies():
    return jsonify([company_json(c) for c in Company.query.order_by(Company.visit_date).all()])


@api_bp.route('/admin/companies', methods=['POST'])
@admin_only
def admin_create_company():
    return jsonify(company_json(create_company(request.get_json() or {}))), 201


@api_bp.route('/admin/companies/<int:company_id>', methods=['PUT'])
@admin_only
def admin_update_company(company_id):
    company = update_company(db.get_or_404(Company, company_id), request.get_json() or {})
    return jsonify(company_json(company))


@api_bp.route('/admin/companies/<int:company_id>', methods=['DELETE'])
@admin_only
def admin_delete_company(company_id):
    company = db.get_or_404(Company, company_id)
    db.session.delete(company)
    db.session.commit()
    return jsonify({'message': f'Deleted {company.name}.'})


@api_bp.route('/admin/companies/<int:company_id>/eligible', methods=['GET'])
@admin_only
def admin_company_eligible(company_id):
    company = db.get_or_404(Company, company_id)
    return jsonify({'company': company_json(company),
                    'students': [student_json(s) for s in eligible_students(company)]})


# ---- Applications -----------------------------------------------------------

@api_bp.route('/admin/applications', methods=['GET'])
@admin_only
def admin_applications():
    """Paginated, searchable applications (?page, per_page, q, status), newest first."""
    page, per_page, q = _page_args()
    query = Application.query.join(Application.student).join(Application.company)         .options(contains_eager(Application.student), contains_eager(Application.company))
    if q:
        like = f'%{q}%'
        query = query.filter(Student.name.ilike(like) | Student.roll_no.ilike(like) | Company.name.ilike(like))
    if request.args.get('status'):
        query = query.filter(Application.status == request.args['status'])
    apps, total = _page(query.order_by(Application.applied_date.desc(), Application.id.desc()), page, per_page)
    return jsonify({'items': [application_json(a, allowed_transitions(a, 'admin')) for a in apps], 'total': total,
                    'page': page, 'per_page': per_page, 'status_counts': reports.status_funnel()})


@api_bp.route('/admin/applications/<int:app_id>/status', methods=['POST'])
@admin_only
def update_application_status(app_id):
    application = db.get_or_404(Application, app_id)
    data = request.get_json() or {}
    transition(application, data.get('status'), actor='admin', user=current_user, note=data.get('note'))
    return jsonify({'message': 'Status updated successfully',
                    'application': application_json(application, allowed_transitions(application, 'admin'))})


@api_bp.route('/admin/applications/<int:app_id>/timeline', methods=['GET'])
@admin_only
def admin_application_timeline(app_id):
    return jsonify(timeline(db.get_or_404(Application, app_id)))


# ---- Placement policies -----------------------------------------------------

@api_bp.route('/admin/policies', methods=['GET'])
@admin_only
def admin_policies():
    return jsonify(list_policies())


@api_bp.route('/admin/policies/<rule_type>', methods=['PUT'])
@admin_only
def admin_save_policy(rule_type):
    save_policy(rule_type, request.get_json() or {})
    return jsonify(list_policies())


@api_bp.route('/admin/results', methods=['GET'])
@admin_only
def admin_results():
    """Offers made: accepted, pending and declined."""
    apps = (Application.query.options(joinedload(Application.student), joinedload(Application.company))
            .filter(Application.status.in_(('Offered', 'Accepted', 'Declined', 'Expired')))
            .order_by(Application.offer_date.desc()).all())
    return jsonify([application_json(a) for a in apps])


@api_bp.route('/admin/reports', methods=['GET'])
@admin_only
def admin_reports():
    stats = reports.overview_stats()
    return jsonify({
        'overview': {
            'total_students': stats['total_students'],
            'placed_students': stats['placed_students'],
            'overall_rate': stats['placement_rate']
        },
        'branch_metrics': reports.branch_metrics()
    })
