from app.models.entities import AccessAuthorization

def is_authorized(db,user):
    if user.role=='ADMIN': return True
    record=db.get(AccessAuthorization,user.id)
    return bool(record and record.revoked_at is None and record.committee_reference.strip() and record.coordination_reference.strip())
