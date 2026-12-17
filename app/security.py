"""
JWT authentication.

Tokens live in httpOnly cookies (not readable by JavaScript, so XSS can't steal
them), with double-submit CSRF protection: state-changing requests must echo
the csrf_access_token cookie in an X-CSRF-TOKEN header.

- access token: 15 minutes, carries the user's role and college_id
- refresh token: 7 days, only sent to /api/auth/* (refresh and logout)
- logout revokes both tokens (revoked_tokens table); a password change ends
  every older session (users.tokens_valid_after)
"""
from datetime import datetime, timezone

from functools import wraps

from flask import g, jsonify
from flask_jwt_extended import (
    create_access_token, create_refresh_token, decode_token, get_jwt, set_access_cookies,
    set_refresh_cookies, verify_jwt_in_request,
)

from app.extensions import db, jwt
from app.models import RevokedToken, User


def session_stamp(user):
    """Changes whenever the password changes; tokens with an older stamp are rejected."""
    return int(user.tokens_valid_after.timestamp() * 1_000_000) if user.tokens_valid_after else 0


def token_claims(user):
    return {'role': user.role, 'college_id': user.college_id, 'sv': session_stamp(user)}


def set_auth_cookies(response, user, refresh=True):
    access = create_access_token(identity=str(user.id), additional_claims=token_claims(user))
    set_access_cookies(response, access)
    if refresh:
        set_refresh_cookies(response, create_refresh_token(identity=str(user.id),
                                                           additional_claims={'sv': session_stamp(user)}))
    return response


def roles_required(*roles):
    """Require a valid access token with one of the given roles, and scope the request to its college."""
    def decorator(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            if claims.get('role') not in roles:
                return jsonify({'error': 'Unauthorized'}), 403
            # Super admins have no college and therefore see all tenants
            g.college_id = claims.get('college_id')
            return view(*args, **kwargs)
        return wrapped
    return decorator


@jwt.user_lookup_loader
def _load_user(_jwt_header, jwt_data):
    return db.session.get(User, int(jwt_data['sub']))


@jwt.token_in_blocklist_loader
def _is_revoked(_jwt_header, jwt_data):
    if db.session.get(RevokedToken, jwt_data['jti']):
        return True
    user = db.session.get(User, int(jwt_data['sub']))
    return bool(user) and jwt_data.get('sv', 0) != session_stamp(user)


@jwt.revoked_token_loader
def _revoked(_jwt_header, _jwt_data):
    return jsonify({'error': 'Your session has ended. Please sign in again.', 'code': 'session_revoked'}), 401


def revoke_cookie_tokens(request):
    """Revoke the access and refresh tokens sent with this request (used by logout)."""
    for name in ('access_token_cookie', 'refresh_token_cookie'):
        token = request.cookies.get(name)
        if not token:
            continue
        try:
            data = decode_token(token, allow_expired=True)
        except Exception:  # malformed or signed with another key: nothing to revoke
            continue
        if not db.session.get(RevokedToken, data['jti']):
            expires = datetime.fromtimestamp(data['exp'], tz=timezone.utc).replace(tzinfo=None)
            db.session.add(RevokedToken(jti=data['jti'], expires_at=expires))
    db.session.commit()


@jwt.user_lookup_error_loader
def _user_gone(_jwt_header, _jwt_data):
    return jsonify({'error': 'Account no longer exists.'}), 401


@jwt.unauthorized_loader
def _missing_token(reason):
    return jsonify({'error': 'Authentication required.', 'detail': reason}), 401


@jwt.invalid_token_loader
def _invalid_token(reason):
    return jsonify({'error': 'Invalid token.', 'detail': reason}), 401


@jwt.expired_token_loader
def _expired_token(_jwt_header, _jwt_data):
    # The frontend refreshes and retries when it sees this code
    return jsonify({'error': 'Session expired.', 'code': 'token_expired'}), 401
