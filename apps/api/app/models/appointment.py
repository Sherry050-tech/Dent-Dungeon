import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, Enum, ForeignKey, ForeignKeyConstraint, Index, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class AppointmentStatus(str, enum.Enum):
    scheduled = "scheduled"
    confirmed = "confirmed"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


def _now():
    return datetime.now(timezone.utc)


class Appointment(Base):
    __tablename__ = "appointments"
    __table_args__ = (
        UniqueConstraint("clinic_id", "id", name="uq_appointments_clinic_id_id"),
        CheckConstraint("end_time > start_time", name="ck_appointments_end_after_start"),
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_appt_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "doctor_id"], ["users.clinic_id", "users.id"], name="fk_appt_clinic_doctor"),
        ForeignKeyConstraint(["clinic_id", "created_by"], ["users.clinic_id", "users.id"], name="fk_appt_clinic_created_by"),
        Index("ix_appt_clinic_doctor_start", "clinic_id", "doctor_id", "start_time"),
        Index("ix_appt_clinic_patient_start", "clinic_id", "patient_id", "start_time"),
        Index("ix_appt_clinic_start", "clinic_id", "start_time"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    doctor_id = Column(UUID(as_uuid=True), nullable=False)
    start_time = Column(UTCDateTime, nullable=False)
    end_time = Column(UTCDateTime, nullable=False)
    status = Column(Enum(AppointmentStatus, name="appointment_status"), nullable=False, default=AppointmentStatus.scheduled)
    reason = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    cancelled_reason = Column(String(255), nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)