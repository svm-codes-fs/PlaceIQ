"""Certifications a student lists on their profile."""
from datetime import date
from urllib.parse import urlparse

from app.extensions import db
from app.models import Certification
from app.services.accounts import ValidationError

MAX_CERTIFICATIONS = 30


def add_certification(student, data):
    name = (data.get('name') or '').strip()
    issuer = (data.get('issuer') or '').strip()
    url = (data.get('credential_url') or '').strip()
    raw_date = (data.get('issued_on') or '').strip()
    errors = []
    if not name or len(name) > 200:
        errors.append('Enter the certification name (up to 200 characters).')
    if not issuer or len(issuer) > 200:
        errors.append('Enter who issued it (up to 200 characters).')
    issued_on = None
    if raw_date:
        try:
            issued_on = date.fromisoformat(raw_date)
            if issued_on > date.today():
                errors.append('The issue date cannot be in the future.')
        except ValueError:
            errors.append('Issue date must be in YYYY-MM-DD format.')
    if url:
        parsed = urlparse(url)
        if parsed.scheme not in ('http', 'https') or not parsed.netloc or len(url) > 500:
            errors.append('The credential link must be a full web address starting with https://')
    if len(student.certifications) >= MAX_CERTIFICATIONS:
        errors.append(f'You can list at most {MAX_CERTIFICATIONS} certifications.')
    if errors:
        raise ValidationError(errors)

    cert = Certification(student=student, college_id=student.college_id, name=name, issuer=issuer,
                         issued_on=issued_on, credential_url=url or None)
    db.session.add(cert)
    db.session.commit()
    return cert
