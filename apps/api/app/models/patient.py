import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (Column, Date, Enum, ForeignKey, ForeignKeyConstraint, Index, String, Text,
                        UniqueConstraint)
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class Gender(str, enum.Enum):
    male = "male"
    female = "female"
    other = "other"


def _now():
    return datetime.now(timezone.utc)


class Patient(Base):
    __tablename__ = "patients"
    __table_args__ = (
        UniqueConstraint("clinic_id", "id", name="uq_patients_clinic_id_id"),
        UniqueConstraint("clinic_id", "patient_number", name="uq_patients_clinic_number"),
        ForeignKeyConstraint(["clinic_id", "created_by"], ["users.clinic_id", "users.id"], name="fk_patients_clinic_created_by"),
        Index("ix_patients_clinic_name", "clinic_id", "last_name", "first_name"),
        Index("ix_patients_clinic_phone", "clinic_id", "phone"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    patient_number = Column(String(20), nullable=False)
    first_name = Column(String(80), nullable=False)
    last_name = Column(String(80), nullable=False)
    gender = Column(Enum(Gender, name="gender"), nullable=True)
    date_of_birth = Column(Date, nullable=True)
    phone = Column(String(20), nullable=True)
    emergency_contact_name = Column(String(120), nullable=True)
    emergency_contact_phone = Column(String(20), nullable=True)
    allergies = Column(Text, nullable=True)
    medical_history = Column(Text, nullable=True)
    medications = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    deleted_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)