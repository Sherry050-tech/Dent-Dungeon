import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, Enum, ForeignKeyConstraint, Index, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class ToothCondition(str, enum.Enum):
    healthy = "healthy"
    cavity = "cavity"
    filled = "filled"
    crown = "crown"
    root_canal = "root_canal"
    extracted = "extracted"
    missing = "missing"
    implant = "implant"
    bridge = "bridge"
    fractured = "fractured"
    impacted = "impacted"
    other = "other"


def _now():
    return datetime.now(timezone.utc)


class DentalChartEntry(Base):
    """Append-only history. Never update or delete a row; the current state is the latest row
    per (tooth_number, surface)."""

    __tablename__ = "dental_chart_entries"
    __table_args__ = (
        CheckConstraint(
            "(tooth_number / 10 BETWEEN 1 AND 4 AND tooth_number % 10 BETWEEN 1 AND 8) OR "
            "(tooth_number / 10 BETWEEN 5 AND 8 AND tooth_number % 10 BETWEEN 1 AND 5)",
            name="ck_chart_valid_fdi_tooth",
        ),
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_chart_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "tooth_case_id"], ["tooth_cases.clinic_id", "tooth_cases.id"], name="fk_chart_clinic_case"),
        ForeignKeyConstraint(["clinic_id", "recorded_by"], ["users.clinic_id", "users.id"], name="fk_chart_clinic_recorded_by"),
        Index("ix_chart_clinic_patient_tooth", "clinic_id", "patient_id", "tooth_number", "recorded_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    tooth_case_id = Column(UUID(as_uuid=True), nullable=True)
    tooth_number = Column(SmallInteger, nullable=False)
    surface = Column(String(1), nullable=True)
    condition = Column(Enum(ToothCondition, name="tooth_condition"), nullable=False)
    notes = Column(Text, nullable=True)
    recorded_by = Column(UUID(as_uuid=True), nullable=False)
    recorded_at = Column(UTCDateTime, nullable=False, default=_now)
    created_at = Column(UTCDateTime, nullable=False, default=_now)