import uuid
from datetime import datetime, timezone

from sqlalchemy import (Boolean, CheckConstraint, Column, ForeignKey, Integer, Numeric, String, Text,
                        UniqueConstraint, true)
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


def _now():
    return datetime.now(timezone.utc)


class TreatmentCatalog(Base):
    """The clinic's own price list."""

    __tablename__ = "treatment_catalog"
    __table_args__ = (
        UniqueConstraint("clinic_id", "id", name="uq_catalog_clinic_id_id"),
        UniqueConstraint("clinic_id", "code", name="uq_catalog_clinic_code"),
        CheckConstraint("default_price >= 0", name="ck_catalog_price_nonneg"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    code = Column(String(20), nullable=False)
    name = Column(String(150), nullable=False)
    category = Column(String(80), nullable=True)
    description = Column(Text, nullable=True)
    default_price = Column(Numeric(12, 2), nullable=False)
    default_duration_min = Column(Integer, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default=true())
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)