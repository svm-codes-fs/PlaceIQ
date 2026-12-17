from flask import current_app, jsonify, request
from flask_jwt_extended import current_user, jwt_required, unset_jwt_cookies, verify_jwt_in_request
from werkzeug.security import check_password_hash, generate_password_hash

from app.api import api_bp
from app.api.serializers import user_json
from app.extensions import db, limiter
from app.models import College, User
from app.security import revoke_cookie_tokens, roles_required, set_auth_cookies
from app.services.accounts import create_student, set_password
from app.tenancy import college_context


# Compared against when the username doesn't exist, so a wrong username takes as long as a wrong password
_DUMMY_HASH = generate_password_hash('placeiq-timing-equaliser')


def _login_key():
    data = request.get_json(silent=True) or {}
    return 'login:' + (data.get('username') or '').strip().lower()[:120]


def _failed(response):
    return response.status_code == 401


@api_bp.route('/health', methods=['GET'])
@limiter.exempt
def health():
    """Liveness and database check for load balancers and uptime monitors."""
    db.session.execute(db.text('SELECT 1'))
    return jsonify({'status': 'ok'})


@api_bp.route('/auth/demo', methods=['GET'])
def demo_accounts():
    """Shared demo logins for the sign-in page, only when PUBLIC_DEMO is on."""
    cfg = current_app.config
    if not cfg.get('PUBLIC_DEMO'):
        return jsonify({'enabled': False})
    return jsonify({
        'enabled': True,
        'password': cfg['SEED_PASSWORD'],
        'accounts': cfg['PUBLIC_DEMO_ACCOUNTS'],
    })


@api_bp.route('/auth/login', methods=['POST'])
# Only failed attempts count, so busy shared logins (like the public demo) aren't locked out
@limiter.limit('10 per 5 minutes;30 per hour', deduct_when=_failed)  # per IP address
@limiter.limit('8 per 15 minutes', key_func=_login_key, deduct_when=_failed)  # per account
def login():
    data = request.get_json() or {}
    login_id = (data.get('username') or '').strip()
    password = data.get('password') or ''

    if not login_id or not password:
        return jsonify({'error': 'Please enter both username and password.'}), 400

    # Users can sign in with their username or email
    user = User.query.filter((User.username == login_id) | (User.email == login_id)).first()
    if not user:
        check_password_hash(_DUMMY_HASH, password)
        return jsonify({'error': 'Invalid username or password.'}), 401
    if not check_password_hash(user.password_hash, password):
        return jsonify({'error': 'Invalid username or password.'}), 401

    response = jsonify({'message': f'Welcome back, {user.username}!', 'user': user_json(user)})
    return set_auth_cookies(response, user)


@api_bp.route('/auth/refresh', methods=['POST'])
@limiter.limit('60 per minute')
@jwt_required(refresh=True)
def refresh():
    """Issue a new access token (with fresh role/college claims) from the refresh cookie."""
    response = jsonify({'user': user_json(current_user)})
    return set_auth_cookies(response, current_user, refresh=False)


@api_bp.route('/auth/me', methods=['GET'])
def get_me():
    # No token: a normal "signed out" answer. An expired token still returns 401 so the client refreshes it.
    verify_jwt_in_request(optional=True)
    if current_user:
        return jsonify({'authenticated': True, 'user': user_json(current_user)})
    return jsonify({'authenticated': False, 'user': None})


@api_bp.route('/auth/logout', methods=['POST'])
def logout():
    revoke_cookie_tokens(request)  # the old cookies stop working even if someone copied them
    response = jsonify({'message': 'Logged out successfully.'})
    unset_jwt_cookies(response)
    return response


def _demo_account(user):
    cfg = current_app.config
    return cfg.get('PUBLIC_DEMO') and user.username in {a['username'] for a in cfg['PUBLIC_DEMO_ACCOUNTS']}


@api_bp.route('/auth/password', methods=['POST'])
@roles_required('student', 'college_admin', 'super_admin')
@limiter.limit('5 per 15 minutes', deduct_when=lambda r: r.status_code == 400)
def change_password():
    """Change your own password. Every other signed-in device is signed out."""
    if _demo_account(current_user):
        return jsonify({'error': 'The shared demo account\'s password cannot be changed.'}), 403
    data = request.get_json() or {}
    set_password(current_user, data.get('new_password'), current_password=data.get('current_password') or '')
    response = jsonify({'message': 'Password changed. Other devices have been signed out.'})
    return set_auth_cookies(response, current_user)


@api_bp.route('/legal', methods=['GET'])
def legal_details():
    """Operator and grievance officer details shown on the privacy policy and terms pages."""
    cfg = current_app.config
    return jsonify({
        'policy_version': cfg['POLICY_VERSION'],
        'operator_name': cfg['OPERATOR_NAME'],
        'operator_address': cfg['OPERATOR_ADDRESS'],
        'grievance_officer': {
            'name': cfg['GRIEVANCE_OFFICER_NAME'],
            'designation': cfg['GRIEVANCE_OFFICER_DESIGNATION'],
            'email': cfg['GRIEVANCE_OFFICER_EMAIL'],
            'phone': cfg['GRIEVANCE_OFFICER_PHONE'],
        },
        'ai_enabled': bool(cfg.get('ANTHROPIC_API_KEY') or cfg.get('AI_ENABLED')),
        'public_demo': bool(cfg.get('PUBLIC_DEMO')),
    })


@api_bp.route('/colleges', methods=['GET'])
def list_colleges():
    """Public list used by the registration form. Real colleges first; demo colleges are marked."""
    cfg = current_app.config
    demo_codes = set(cfg['DEMO_COLLEGE_CODES']) if cfg.get('PUBLIC_DEMO') else set()
    colleges = sorted(College.query.all(), key=lambda c: (c.code in demo_codes, c.name.lower()))
    return jsonify([{'id': c.id, 'name': c.name, 'code': c.code, 'demo': c.code in demo_codes} for c in colleges])


@api_bp.route('/auth/register', methods=['POST'])
@limiter.limit('10 per hour')
def register():
    """Student self-registration into a chosen college."""
    data = request.get_json() or {}
    college = db.session.get(College, data.get('college_id') or 0)
    if not college:
        return jsonify({'error': 'Please choose your college.'}), 400

    with college_context(college.id):
        # Self-reported CGPA/backlogs need the placement cell's check before the student can apply.
        # The demo colleges skip that on the public demo so visitors can try applying straight away;
        # a real college on the same server always verifies its own students.
        cfg = current_app.config
        is_demo_college = bool(cfg.get('PUBLIC_DEMO')) and college.code in cfg['DEMO_COLLEGE_CODES']
        student = create_student(college.id, data, self_registered=True, verified=is_demo_college)
    response = jsonify({'message': 'Registration successful.', 'user': user_json(student.user)})
    return set_auth_cookies(response, student.user), 201
