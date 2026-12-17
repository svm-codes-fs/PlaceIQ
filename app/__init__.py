"""
PlaceIQ Flask application factory

Layout:
    app/api/       JSON REST API used by the React frontend
    app/services/  business logic (eligibility, application workflow, accounts, reports)
    app/models/    SQLAlchemy models (schema managed by Alembic in migrations/)
    app/tasks/     Celery background tasks
    app/realtime.py Socket.IO live notifications
    app/tenancy.py per-college data isolation
    app/security.py JWT authentication
"""
import os

from flask import Flask
from sqlalchemy import event
from sqlalchemy.engine import Engine

from app.extensions import db, jwt, limiter, migrate

__all__ = ['create_app', 'db']


def create_app(config_name=None):
    """Create and configure the Flask application."""
    app = Flask(__name__)

    # Load configuration
    from app.config import config_map
    config_name = config_name or os.environ.get('FLASK_CONFIG', 'default')
    app.config.from_object(config_map.get(config_name, config_map['default']))

    if config_name == 'production':
        _check_production_secrets(app)
    if app.config.get('PROXY_COUNT'):
        from werkzeug.middleware.proxy_fix import ProxyFix
        n = app.config['PROXY_COUNT']
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=n, x_proto=n, x_host=n)

    # Initialize extensions
    db.init_app(app)
    limiter.init_app(app)
    migrate.init_app(app, db, render_as_batch=True)  # batch mode lets SQLite alter tables
    jwt.init_app(app)

    from app import models, security  # noqa: F401  (register models and JWT callbacks)
    from app.tenancy import init_tenancy
    init_tenancy()

    from app.api import api_bp
    app.register_blueprint(api_bp, url_prefix='/api')

    # Background jobs and real-time push
    from app.tasks import celery_init_app
    celery_init_app(app)
    from app.realtime import init_realtime
    init_realtime(app)

    from app.cli import register_cli
    register_cli(app)

    @app.errorhandler(404)
    @app.errorhandler(405)
    def _api_not_found(e):
        # Unknown /api/* URLs answer in JSON like the rest of the API
        from flask import jsonify, request
        if request.path.startswith('/api/'):
            return jsonify({'error': 'Not found' if e.code == 404 else 'Method not allowed'}), e.code
        return e

    @app.after_request
    def _no_store_api(response):
        # API responses carry personal data: never let shared caches or the back button keep them
        from flask import request
        if request.path.startswith('/api/'):
            response.headers.setdefault('Cache-Control', 'no-store')
            response.headers.setdefault('X-Content-Type-Options', 'nosniff')
        return response

    return app


def _check_production_secrets(app):
    """Refuse to start in production with the development secrets."""
    weak = [k for k in ('SECRET_KEY', 'JWT_SECRET_KEY')
            if not app.config.get(k) or 'dev-only-insecure' in app.config[k] or len(app.config[k]) < 32]
    if weak:
        raise RuntimeError(f'Set strong values for {", ".join(weak)} (32+ random characters) before running in production.')


@event.listens_for(Engine, 'connect')
def _sqlite_foreign_keys(dbapi_connection, _record):
    """SQLite ignores foreign keys (and ON DELETE CASCADE) unless switched on per connection."""
    if type(dbapi_connection).__module__.startswith('sqlite3'):
        cursor = dbapi_connection.cursor()
        cursor.execute('PRAGMA foreign_keys=ON')
        cursor.close()
