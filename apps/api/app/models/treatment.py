import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (CheckConstraint, Column, Enum, ForeignKey, ForeignKeyConstraint, Index, Numeric,
                        SmallInteger, String, Text)
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime
from sqlalchemy import (CheckConstraint, Column, Enum, ForeignKey, ForeignKeyConstraint, Index, Numeric,
                        SmallInteger, String, Text)


class TreatmentStatus(str, enum.Enum):
    planned = "planned"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"


def _now():
    return datetime.now(timezone.utc)


class PatientTreatment(Base):
    __tablename__ = "patient_treatments"
    __table_args__ = (
        CheckConstraint("discount >= 0 AND discount <= price", name="ck_treatment_discount_range"),
        CheckConstraint(
            "tooth_number IS NULL OR "
            "((tooth_number / 10 BETWEEN 1 AND 4 AND tooth_number % 10 BETWEEN 1 AND 8) OR "
            " (tooth_number / 10 BETWEEN 5 AND 8 AND tooth_number % 10 BETWEEN 1 AND 5))",
            name="ck_treatment_valid_fdi_tooth",
        ),
        CheckConstraint("surfaces IS NULL OR tooth_number IS NOT NULL", name="ck_treatment_surfaces_need_tooth"),
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_pt_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "catalog_id"], ["treatment_catalog.clinic_id", "treatment_catalog.id"], name="fk_pt_clinic_catalog"),
        ForeignKeyConstraint(["clinic_id", "doctor_id"], ["users.clinic_id", "users.id"], name="fk_pt_clinic_doctor"),
        ForeignKeyConstraint(["clinic_id", "appointment_id"], ["appointments.clinic_id", "appointments.id"], name="fk_pt_clinic_appointment"),
        Index("ix_pt_clinic_patient_status", "clinic_id", "patient_id", "status"),
        Index("ix_pt_clinic_patient_tooth", "clinic_id", "patient_id", "tooth_number"),
        ForeignKeyConstraint(["clinic_id", "tooth_case_id"], ["tooth_cases.clinic_id", "tooth_cases.id"], name="fk_pt_clinic_case"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    catalog_id = Column(UUID(as_uuid=True), nullable=False)
    appointment_id = Column(UUID(as_uuid=True), nullable=True)
    doctor_id = Column(UUID(as_uuid=True), nullable=False)
    tooth_number = Column(SmallInteger, nullable=True)
    surfaces = Column(String(6), nullable=True)
    status = Column(Enum(TreatmentStatus, name="treatment_status"), nullable=False, default=TreatmentStatus.planned)
    price = Column(Numeric(12, 2), nullable=False)
    discount = Column(Numeric(12, 2), nullable=False, default=0)
    notes = Column(Text, nullable=True)
    performed_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)
    tooth_case_id = Column(UUID(as_uuid=True), nullable=True)