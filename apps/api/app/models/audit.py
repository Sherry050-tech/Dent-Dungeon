import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, ForeignKey, ForeignKeyConstraint, Index, JSON, String
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class AuditLog(Base):
    """Who did what, when. ``details`` holds changed field NAMES and ids only, never secrets or medical text."""

    __tablename__ = "audit_logs"
    __table_args__ = (
        ForeignKeyConstraint(["clinic_id", "user_id"], ["users.clinic_id", "users.id"], name="fk_audit_logs_clinic_user"),
        Index("ix_audit_logs_clinic_created", "clinic_id", "created_at"),
        Index("ix_audit_logs_clinic_entity", "clinic_id", "entity_type", "entity_id"),
        Index("ix_audit_logs_clinic_user_created", "clinic_id", "user_id", "created_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), nullable=True)
    action = Column(String(50), nullable=False)
    entity_type = Column(String(50), nullable=True)
    entity_id = Column(UUID(as_uuid=True), nullable=True)
    details = Column(JSON().with_variant(JSONB(), "postgresql"), nullable=False, default=dict)
    created_at = Column(UTCDateTime, nullable=False, default=lambda: datetime.now(timezone.utc))