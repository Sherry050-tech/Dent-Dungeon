import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, Enum, ForeignKeyConstraint, Index, SmallInteger, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class ToothCaseStatus(str, enum.Enum):
    open = "open"
    in_progress = "in_progress"
    resolved = "resolved"
    closed = "closed"


def _now():
    return datetime.now(timezone.utc)


class ToothCase(Base):
    __tablename__ = "tooth_cases"
    __table_args__ = (
        UniqueConstraint("clinic_id", "id", name="uq_tooth_cases_clinic_id_id"),
        CheckConstraint(
            "(tooth_number / 10 BETWEEN 1 AND 4 AND tooth_number % 10 BETWEEN 1 AND 8) OR "
            "(tooth_number / 10 BETWEEN 5 AND 8 AND tooth_number % 10 BETWEEN 1 AND 5)",
            name="ck_tooth_case_valid_fdi_tooth",
        ),
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_case_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "created_by"], ["users.clinic_id", "users.id"], name="fk_case_clinic_created_by"),
        Index("ix_case_clinic_patient_tooth", "clinic_id", "patient_id", "tooth_number"),
        Index("ix_case_clinic_patient_status", "clinic_id", "patient_id", "status"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    tooth_number = Column(SmallInteger, nullable=False)
    title = Column(String(180), nullable=False)
    status = Column(Enum(ToothCaseStatus, name="tooth_case_status"), nullable=False, default=ToothCaseStatus.open)
    diagnosis_notes = Column(Text, nullable=True)
    treatment_plan = Column(Text, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)
    closed_at = Column(UTCDateTime, nullable=True)