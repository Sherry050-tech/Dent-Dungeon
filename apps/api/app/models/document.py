import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Column, Enum, ForeignKey, ForeignKeyConstraint, Index, String
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class DocumentType(str, enum.Enum):
    consent_form = "consent_form"
    prescription = "prescription"
    lab_report = "lab_report"
    referral = "referral"
    insurance = "insurance"
    other = "other"


class IndexStatus(str, enum.Enum):
    pending = "pending"
    indexed = "indexed"
    failed = "failed"


def _now():
    return datetime.now(timezone.utc)


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_doc_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "uploaded_by"], ["users.clinic_id", "users.id"], name="fk_doc_clinic_uploaded_by"),
        Index("ix_doc_clinic_patient", "clinic_id", "patient_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    type = Column(Enum(DocumentType, name="document_type"), nullable=False)
    title = Column(String(200), nullable=False)
    file_path = Column(String(500), nullable=False)
    mime_type = Column(String(100), nullable=False)
    size_bytes = Column(BigInteger, nullable=False)
    index_status = Column(Enum(IndexStatus, name="index_status"), nullable=False, default=IndexStatus.pending)
    uploaded_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)