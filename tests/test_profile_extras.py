"""Certifications, admin access to a student's full resume, and match scores on every drive."""
from tests.conftest import find
from tests.test_matching import _upload


def test_student_adds_and_removes_certifications(make_client):
    student = make_client('aarav_tiet')
    res = student.post('/api/student/certifications', json={
        'name': 'AWS Cloud Practitioner', 'issuer': 'Amazon Web Services',
        'issued_on': '2026-06-01', 'credential_url': 'https://aws.amazon.com/verify/abc'})
    assert res.status_code == 201
    cert_id = res.get_json()['certification']['id']
    assert [c['name'] for c in student.get('/api/student/certifications').get_json()] == ['AWS Cloud Practitioner']

    bad = student.post('/api/student/certifications', json={'name': '', 'issuer': 'X', 'credential_url': 'javascript:alert(1)'})
    assert bad.status_code == 400

    assert student.delete(f'/api/student/certifications/{cert_id}').status_code == 200
    assert student.get('/api/student/certifications').get_json() == []


def test_student_cannot_delete_someone_elses_certification(make_client):
    aarav = make_client('aarav_tiet')
    cert_id = aarav.post('/api/student/certifications', json={'name': 'CCNA', 'issuer': 'Cisco'}).get_json()['certification']['id']
    diya = make_client('diya_tiet')
    assert diya.delete(f'/api/student/certifications/{cert_id}').status_code == 404


def test_admin_sees_full_profile_and_resume(make_client, tiet_admin):
    student = make_client('aarav_tiet')
    pdf = b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'
    assert _upload(student, pdf, 'Aarav_Resume.pdf').status_code == 202
    student.post('/api/student/certifications', json={'name': 'CCNA', 'issuer': 'Cisco'})

    students = tiet_admin.get('/api/admin/students?q=Aarav').get_json()['items']
    sid = students[0]['id']
    profile = tiet_admin.get(f'/api/admin/students/{sid}/profile').get_json()
    assert profile['resume']['filename'] == 'Aarav_Resume.pdf'
    assert [c['name'] for c in profile['certifications']] == ['CCNA']

    res = tiet_admin.get(f'/api/admin/students/{sid}/resume')
    assert res.status_code == 200 and res.mimetype == 'application/pdf' and res.data == pdf
    assert student.get('/api/student/resume/file').data == pdf


def test_other_college_admin_cannot_open_resume(make_client):
    student = make_client('aarav_tiet')
    _upload(student, b'%PDF-1.4\n%%EOF', 'r.pdf')
    tiet = make_client('tiet_admin')
    sid = tiet.get('/api/admin/students?q=Aarav').get_json()['items'][0]['id']
    dit = make_client('dit_admin')
    assert dit.get(f'/api/admin/students/{sid}/resume').status_code == 404
    assert dit.get(f'/api/admin/students/{sid}/profile').status_code == 404


def test_opportunities_include_match_scores(make_client):
    student = make_client('aarav_tiet')
    companies = student.get('/api/student/companies').get_json()
    microsoft = find(companies, name='Microsoft')
    assert microsoft['missing_skills'] == ['Azure'] and 0 <= microsoft['score'] <= 100
    assert all('score' in c for c in companies)  # every drive, not only upcoming ones
