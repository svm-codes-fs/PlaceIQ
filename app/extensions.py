"""
Flask extension instances, created once and bound to the app in create_app().
Kept in their own module so models, services and tasks can import them
without importing the app factory.
"""
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
migrate = Migrate()
jwt = JWTManager()
# Rate limits (per client IP unless a route says otherwise); storage is set in config
limiter = Limiter(key_func=get_remote_address)
