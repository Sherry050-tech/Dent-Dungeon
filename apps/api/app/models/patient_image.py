import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Column, Date, Enum, ForeignKey, ForeignKeyConstraint, Index, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class ImageType(str, enum.Enum):
    xray_periapical = "xray_periapical"
    xray_bitewing = "xray_bitewing"
    xray_panoramic = "xray_panoramic"
    cbct = "cbct"
    intraoral_photo = "intraoral_photo"
    extraoral_photo = "extraoral_photo"
    other = "other"


def _now():
    return datetime.now(timezone.utc)


class PatientImage(Base):
    __tablename__ = "patient_images"
    __table_args__ = (
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_img_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "tooth_case_id"], ["tooth_cases.clinic_id", "tooth_cases.id"], name="fk_img_clinic_case"),
        ForeignKeyConstraint(["clinic_id", "uploaded_by"], ["users.clinic_id", "users.id"], name="fk_img_clinic_uploaded_by"),
        Index("ix_img_clinic_patient", "clinic_id", "patient_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    tooth_case_id = Column(UUID(as_uuid=True), nullable=True)
    image_type = Column(Enum(ImageType, name="image_type"), nullable=False)
    file_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)
    mime_type = Column(String(100), nullable=False)
    size_bytes = Column(BigInteger, nullable=False)
    taken_at = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)
    uploaded_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)


class PatientImageTooth(Base):
    """One image can tag several teeth (e.g. one bitewing X-ray covering two teeth)."""

    __tablename__ = "patient_image_teeth"
    __table_args__ = (
        ForeignKeyConstraint(["image_id"], ["patient_images.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_imgtooth_clinic_patient"),
        Index("ix_imgtooth_clinic_patient_tooth", "clinic_id", "patient_id", "tooth_number"),
    )

    image_id = Column(UUID(as_uuid=True), primary_key=True)
    tooth_number = Column(SmallInteger, primary_key=True)
    clinic_id = Column(UUID(as_uuid=True), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)