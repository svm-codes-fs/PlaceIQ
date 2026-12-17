"""Security and privacy hardening: rate limits, logout, password changes, consent, data rights."""
import pytest

from app.extensions import limiter
from tests.conftest import PASSWORD, ApiClient, find

NEW_STUDENT = {'username': 'fresh', 'email': 'fresh@example.com', 'password': 'longenough1',
               'name': 'Fresh Student', 'roll_no': 'TIET7777', 'branch': 'CSE', 'cgpa': '9.5', 'backlogs': '0'}


def _tiet(client):
    return next(c for c in client.get('/api/colleges').get_json() if c['code'] == 'TIET')['id']


@pytest.fixture
def limits_on():
    limiter.reset()
    yield
    limiter.reset()


def test_login_is_rate_limited_after_repeated_failures(app, limits_on):
    client = ApiClient(app)
    codes = [client.login('aarav_tiet', 'wrong-password').status_code for _ in range(9)]
    assert codes[:8] == [401] * 8 and codes[8] == 429
    # The account stays locked for a while, even with the right password
    assert client.login('aarav_tiet').status_code == 429
    assert 'Too many attempts' in client.login('aarav_tiet').get_json()['error']


def test_successful_logins_do_not_count_towards_the_limit(app, limits_on):
    for _ in range(12):
        assert ApiClient(app).login('aarav_tiet').status_code == 200


def test_logout_revokes_the_session_cookies(app):
    client = ApiClient(app)
    client.login('aarav_tiet')
    access = client.client.get_cookie('access_token_cookie', path='/api/').value
    assert client.post('/api/auth/logout').status_code == 200

    # Someone who copied the cookie before logout can't use it
    thief = ApiClient(app)
    thief.client.set_cookie('access_token_cookie', access, path='/api/')
    res = thief.get('/api/student/profile')
    assert res.status_code == 401 and res.get_json()['code'] == 'session_revoked'


def test_password_change_signs_out_other_devices(app, make_client):
    laptop = make_client('diya_tiet')
    phone = make_client('diya_tiet')
    assert laptop.post('/api/auth/password', json={'current_password': 'nope', 'new_password': 'newpassword9'}).status_code == 400
    res = laptop.post('/api/auth/password', json={'current_password': PASSWORD, 'new_password': 'newpassword9'})
    assert res.status_code == 200
    assert laptop.get('/api/student/profile').status_code == 200  # this device keeps working
    assert phone.get('/api/student/profile').status_code == 401   # the other is signed out
    assert ApiClient(app).login('diya_tiet', 'newpassword9').status_code == 200


def test_demo_account_password_cannot_be_changed(app, make_client):
    app.config['PUBLIC_DEMO'] = True
    res = make_client('aarav_tiet').post('/api/auth/password', json={'current_password': PASSWORD, 'new_password': 'hijacked99'})
    assert res.status_code == 403


def test_registration_requires_consent_and_records_it(app, make_client):
    client = make_client()
    body = {**NEW_STUDENT, 'college_id': _tiet(client)}
    res = client.post('/api/auth/register', csrf=False, json=body)
    assert res.status_code == 400 and 'privacy policy' in res.get_json()['error']
    assert client.post('/api/auth/register', csrf=False, json={**body, 'accept_terms': 'yes'}).status_code == 400
    assert client.post('/api/auth/register', csrf=False, json={**body, 'accept_terms': True}).status_code == 201
    export = client.get('/api/student/my-data').get_json()
    assert export['account']['privacy_consent_at'] and export['account']['privacy_policy_version']


def test_self_reported_cgpa_must_be_verified_before_applying(app, make_client, tiet_admin):
    client = make_client()
    client.post('/api/auth/register', csrf=False, json={**NEW_STUDENT, 'college_id': _tiet(client), 'accept_terms': True})
    amazon = find(client.get('/api/student/companies').get_json(), name='Amazon')
    assert amazon['is_eligible'] is False
    assert 'not been verified' in amazon['ineligibility_reasons'][0]
    assert client.post(f'/api/student/apply/{amazon["id"]}').status_code == 400

    sid = find(tiet_admin.get('/api/admin/students?q=Fresh').get_json()['items'], name='Fresh Student')['id']
    assert tiet_admin.post(f'/api/admin/students/{sid}/verify').status_code == 200
    assert find(client.get('/api/student/companies').get_json(), name='Amazon')['is_eligible'] is True


def test_public_demo_registrations_are_auto_verified(app, make_client):
    app.config['PUBLIC_DEMO'] = True
    client = make_client()
    client.post('/api/auth/register', csrf=False, json={**NEW_STUDENT, 'college_id': _tiet(client), 'accept_terms': True})
    assert client.get('/api/student/profile').get_json()['academic_verified'] is True


def test_demo_shortcut_does_not_apply_to_a_real_college(app, make_client):
    from app.extensions import db
    from app.models import College
    app.config['PUBLIC_DEMO'] = True
    with app.app_context():
        real = College(name='Real Polytechnic', code='RPC')
        db.session.add(real)
        db.session.commit()
        real_id = real.id
    client = make_client()
    client.post('/api/auth/register', csrf=False,
                json={**NEW_STUDENT, 'college_id': real_id, 'accept_terms': True})
    assert client.get('/api/student/profile').get_json()['academic_verified'] is False


def test_college_list_puts_real_colleges_first_and_marks_demo(app, make_client):
    from app.extensions import db
    from app.models import College
    app.config['PUBLIC_DEMO'] = True
    with app.app_context():
        db.session.add(College(name='Zeta Polytechnic', code='ZPC'))
        db.session.commit()
    colleges = make_client().get('/api/colleges').get_json()
    assert colleges[0]['code'] == 'ZPC' and colleges[0]['demo'] is False
    assert {c['code'] for c in colleges if c['demo']} == {'TIET', 'DIT'}


def test_create_superadmin_command(app):
    from app.extensions import db
    from app.models import User
    runner = app.test_cli_runner()
    assert 'already exists' in runner.invoke(args=['create-superadmin']).output
    with app.app_context():
        User.query.filter_by(role='super_admin').delete()
        db.session.commit()
    app.config['SUPERADMIN_PASSWORD'] = 'short'
    assert 'set SUPERADMIN_PASSWORD' in runner.invoke(args=['create-superadmin']).output
    app.config['SUPERADMIN_PASSWORD'] = 'a-long-enough-secret'
    assert 'Created super admin' in runner.invoke(args=['create-superadmin']).output
    with app.app_context():
        assert User.query.filter_by(role='super_admin').count() == 1


def test_admin_can_reset_a_student_password(app, tiet_admin):
    sid = find(tiet_admin.get('/api/admin/students?q=Kabir').get_json()['items'], name='Kabir Singh')['id']
    assert tiet_admin.post(f'/api/admin/students/{sid}/password', json={'password': 'short'}).status_code == 400
    assert tiet_admin.post(f'/api/admin/students/{sid}/password', json={'password': 'temporary123'}).status_code == 200
    assert ApiClient(app).login('kabir_tiet', 'temporary123').status_code == 200


def test_student_can_export_and_delete_their_data(app, make_client):
    client = make_client('kabir_tiet')
    export = client.get('/api/student/my-data')
    assert export.status_code == 200 and 'attachment' in export.headers['Content-Disposition']
    assert export.get_json()['profile']['name'] == 'Kabir Singh'

    headers = client._csrf()
    wrong = client.client.delete('/api/student/account', json={'password': 'nope'}, headers=headers)
    assert wrong.status_code == 400
    res = client.client.delete('/api/student/account', json={'password': PASSWORD}, headers=headers)
    assert res.status_code == 200
    assert ApiClient(app).login('kabir_tiet').status_code == 401


def test_security_headers_and_safe_errors(app, make_client):
    client = make_client('aarav_tiet')
    res = client.get('/api/student/profile')
    assert res.headers['Cache-Control'] == 'no-store' and res.headers['X-Content-Type-Options'] == 'nosniff'
    assert client.get('/api/does-not-exist').get_json() == {'error': 'Not found'}


def test_production_refuses_development_secrets(monkeypatch):
    from app import create_app
    from app.config import ProductionConfig
    monkeypatch.setattr(ProductionConfig, 'SECRET_KEY', 'dev-only-insecure-secret-change-me-in-env')
    with pytest.raises(RuntimeError, match='SECRET_KEY'):
        create_app('production')
