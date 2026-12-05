"""The audit trail: who did what, when."""
import uuid
from datetime import datetime

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.core import User


def record(db: Session, user: User, action: str, entity_type: str | None = None,
           entity_id: uuid.UUID | None = None, details: dict | None = None) -> None:
    """Add an audit row to the CURRENT transaction (it never commits on its own).

    That is deliberate: if the request fails and rolls back, no audit entry is left behind, and
    if it succeeds the entry is saved together with the change. Put only field NAMES and ids in
    ``details``: never passwords, tokens or medical text.
    """
    db.add(AuditLog(clinic_id=user.clinic_id, user_id=user.id, action=action,
                    entity_type=entity_type, entity_id=entity_id, details=details or {}))


def list_entries(db: Session, clinic_id: uuid.UUID, *, user_id=None, entity_type=None, action=None,
                 start: datetime | None = None, end: datetime | None = None, offset: int = 0, limit: int = 20):
    conditions = [AuditLog.clinic_id == clinic_id]
    if user_id is not None:
        conditions.append(AuditLog.user_id == user_id)
    if entity_type:
        conditions.append(AuditLog.entity_type == entity_type)
    if action:
        conditions.append(AuditLog.action == action)
    if start is not None:
        conditions.append(AuditLog.created_at >= start)
    if end is not None:
        conditions.append(AuditLog.created_at < end)
    total = db.scalar(select(func.count()).select_from(AuditLog).where(*conditions)) or 0
    rows = db.execute(
        select(AuditLog, User)
        .outerjoin(User, and_(User.clinic_id == AuditLog.clinic_id, User.id == AuditLog.user_id))
        .where(*conditions)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset(offset).limit(limit)
    ).all()
    return rows, total