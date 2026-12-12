from app.extensions import db
from app.models.college import TenantScoped, utcnow


class Certification(TenantScoped, db.Model):
    """A certification a student has added to their profile (visible to the placement cell)."""
    __tablename__ = 'certifications'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'), nullable=False, index=True)
    name = db.Column(db.String(200), nullable=False)
    issuer = db.Column(db.String(200), nullable=False)
    issued_on = db.Column(db.Date)
    credential_url = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    student = db.relationship('Student', backref=db.backref(
        'certifications', cascade='all, delete-orphan', passive_deletes=True,
        order_by='Certification.issued_on.desc().nullslast(), Certification.id.desc()'))

    def to_json(self):
        return {
            'id': self.id,
            'name': self.name,
            'issuer': self.issuer,
            'issued_on': self.issued_on.isoformat() if self.issued_on else None,
            'credential_url': self.credential_url,
        }
