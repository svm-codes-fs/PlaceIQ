import os

from flask import current_app, jsonify, request
from flask_jwt_extended import current_user

from app.api import api_bp
from app.api.serializers import application_json, company_json, student_json
from app.extensions import db, limiter
from app.models import Application, Certification, Company, InterviewSession
from app.security import roles_required
from app.services.accounts import update_student
from app.services.applications import allowed_transitions, apply_to_company, timeline, transition
from app.services.certifications import add_certification
from app.services.matching import company_text, ensure_embeddings, score_pair, student_text
from app.services.policies import PolicyEvaluator
from app.services.resumes import resume_file_response
from app.models.college import utcnow


def _student():
    return current_user.student


@api_bp.route('/student/dashboard', methods=['GET'])
@roles_required('student')
def student_dashboard():
    student = _student()
    applications = student.applications
    applied_ids = {a.company_id for a in applications}
    evaluator = PolicyEvaluator(student)

    # Upcoming drives the student is eligible for and hasn't applied to yet
    upcoming = [
        {**company_json(c), 'branches': ', '.join(c.get_branches_list())}
        for c in Company.query.filter_by(status='Upcoming').order_by(Company.visit_date).all()
        if c.id not in applied_ids and not evaluator.failures(c)
    ]

    return jsonify({
        'student': student_json(student),
        'application_stats': {
            'total': len(applications),
            'interview': sum(1 for a in applications if a.status == 'Interview'),
            'offered': sum(1 for a in applications if a.status in ('Offered', 'Accepted')),
        },
        'upcoming_drives': upcoming[:3],
        'mock_interviews_completed': InterviewSession.query.filter_by(
            student_id=student.id, status='completed').count(),
    })


@api_bp.route('/student/companies', methods=['GET'])
@roles_required('student')
def student_companies():
    student = _student()
    statuses = {a.company_id: a.status for a in student.applications}
    evaluator = PolicyEvaluator(student)

    companies = Company.query.order_by(Company.visit_date).all()
    # Match score and skill gaps for every drive (this replaces the separate job-matches page)
    ensure_embeddings(companies, company_text)
    ensure_embeddings([student], student_text)

    result = []
    for c in companies:
        failures = evaluator.failures(c)
        result.append({
            **company_json(c),
            **score_pair(student, c),
            'is_eligible': not failures,
            'ineligibility_reasons': failures,
            'application_status': statuses.get(c.id),
        })
    return jsonify(result)


@api_bp.route('/student/apply/<int:company_id>', methods=['POST'])
@roles_required('student')
def student_apply(company_id):
    company = db.get_or_404(Company, company_id)
    apply_to_company(_student(), company, user=current_user)
    return jsonify({'message': f'Successfully applied to {company.name}'}), 201


@api_bp.route('/student/applications', methods=['GET'])
@roles_required('student')
def student_applications():
    apps = sorted(_student().applications, key=lambda a: a.applied_date, reverse=True)
    return jsonify([application_json(a, allowed_transitions(a, 'student')) for a in apps])


@api_bp.route('/student/applications/<int:app_id>/respond', methods=['POST'])
@roles_required('student')
def respond_to_offer(app_id):
    """Accept or decline an offer."""
    application = db.get_or_404(Application, app_id)
    if application.student_id != _student().id:
        return jsonify({'error': 'Not found'}), 404
    new_status = (request.get_json() or {}).get('status')
    transition(application, new_status, actor='student', user=current_user)
    return jsonify({'message': f'Offer {new_status.lower()}.', 'application': application_json(application)})


@api_bp.route('/student/applications/<int:app_id>/timeline', methods=['GET'])
@roles_required('student')
def student_application_timeline(app_id):
    application = db.get_or_404(Application, app_id)
    if application.student_id != _student().id:
        return jsonify({'error': 'Not found'}), 404
    return jsonify(timeline(application))


@api_bp.route('/student/profile', methods=['GET', 'PUT'])
@roles_required('student')
def student_profile():
    student = _student()
    if request.method == 'PUT':
        # Students may only edit contact details; CGPA and backlogs are set by the college
        update_student(student, request.get_json() or {}, academic=False)
        return jsonify({'message': 'Profile updated successfully.', 'profile': student_json(student)})
    return jsonify(student_json(student))


@api_bp.route('/student/certifications', methods=['GET'])
@roles_required('student')
def student_certifications():
    return jsonify([c.to_json() for c in _student().certifications])


@api_bp.route('/student/certifications', methods=['POST'])
@roles_required('student')
@limiter.limit('30 per hour')
def student_add_certification():
    cert = add_certification(_student(), request.get_json() or {})
    return jsonify({'message': f'Added {cert.name}.', 'certification': cert.to_json()}), 201


@api_bp.route('/student/certifications/<int:cert_id>', methods=['DELETE'])
@roles_required('student')
def student_delete_certification(cert_id):
    cert = Certification.query.filter_by(id=cert_id, student_id=_student().id).first_or_404()
    db.session.delete(cert)
    db.session.commit()
    return jsonify({'message': f'Removed {cert.name}.'})


@api_bp.route('/student/resume/file', methods=['GET'])
@roles_required('student')
def student_resume_file():
    return resume_file_response(_student())


@api_bp.route('/student/my-data', methods=['GET'])
@roles_required('student')
@limiter.limit('10 per hour')
def student_export_data():
    """Everything PlaceIQ holds about the signed-in student, as a JSON download (DPDP right to access)."""
    student = _student()
    user = current_user
    resume = student.resume
    data = {
        'exported_at': utcnow().isoformat() + 'Z',
        'account': {'username': user.username, 'email': user.email, 'role': user.role,
                    'college': user.college.name if user.college else None,
                    'created_at': user.created_at.isoformat() if user.created_at else None,
                    'privacy_consent_at': user.consented_at.isoformat() if user.consented_at else None,
                    'privacy_policy_version': user.consent_version},
        'profile': student_json(student),
        'resume': ({'filename': resume.filename, 'status': resume.status, 'parsed': resume.parsed,
                    'uploaded_at': resume.created_at.isoformat()} if resume else None),
        'certifications': [c.to_json() for c in student.certifications],
        'applications': [{**application_json(a), 'timeline': timeline(a)} for a in student.applications],
        'mock_interviews': [{'round_type': s.round_type, 'status': s.status, 'overall_score': s.overall_score,
                             'created_at': s.created_at.isoformat()}
                            for s in InterviewSession.query.filter_by(student_id=student.id).all()],
    }
    response = jsonify(data)
    response.headers['Content-Disposition'] = f'attachment; filename=placeiq-my-data-{user.username}.json'
    return response


@api_bp.route('/student/account', methods=['DELETE'])
@roles_required('student')
@limiter.limit('5 per 15 minutes')
def student_delete_account():
    """Permanently delete the signed-in student's account and data (DPDP right to erasure)."""
    from werkzeug.security import check_password_hash
    user = current_user
    cfg = current_app.config
    if cfg.get('PUBLIC_DEMO') and user.username in {a['username'] for a in cfg['PUBLIC_DEMO_ACCOUNTS']}:
        return jsonify({'error': 'The shared demo account cannot be deleted.'}), 403
    if not check_password_hash(user.password_hash, (request.get_json() or {}).get('password') or ''):
        return jsonify({'error': 'Your password is not correct.'}), 400
    resume_path = user.student.resume.storage_path if user.student and user.student.resume else None
    db.session.delete(user)  # cascades to the profile, resume record, applications, certifications
    db.session.commit()
    if resume_path and os.path.exists(resume_path):
        os.remove(resume_path)
    response = jsonify({'message': 'Your account and data have been deleted.'})
    from flask_jwt_extended import unset_jwt_cookies
    unset_jwt_cookies(response)
    return response
