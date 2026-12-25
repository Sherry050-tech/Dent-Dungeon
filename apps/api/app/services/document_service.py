import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.core import User
from app.models.document import Document, DocumentType
from app.models.patient import Patient
from app.services import audit_service, file_storage


def _patient_exists(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> None:
    if db.scalar(select(Patient.id).where(Patient.id == patient_id, Patient.clinic_id == clinic_id,
                                          Patient.deleted_at.is_(None))) is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")


def list_documents(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID, doc_type: DocumentType | None):
    _patient_exists(db, clinic_id, patient_id)
    cond = [Document.clinic_id == clinic_id, Document.patient_id == patient_id]
    if doc_type is not None:
        cond.append(Document.type == doc_type)
    return list(db.scalars(select(Document).where(*cond).order_by(Document.created_at.desc())).all())


def get_document(db: Session, clinic_id: uuid.UUID, document_id: uuid.UUID) -> Document:
    doc = db.scalar(select(Document).where(Document.id == document_id, Document.clinic_id == clinic_id))
    if doc is None:
        raise ApiError(404, "NOT_FOUND", "Document not found")
    return doc


def upload_document(db: Session, user: User, patient_id: uuid.UUID, content: bytes, filename: str,
                    doc_type: DocumentType, title: str) -> Document:
    _patient_exists(db, user.clinic_id, patient_id)
    saved = file_storage.validate_and_save(content, filename, allowed=file_storage.DOCUMENT_TYPES,
                                           max_bytes=file_storage.DOCUMENT_MAX_BYTES, clinic_id=user.clinic_id,
                                           patient_id=patient_id, category="documents")
    doc = Document(clinic_id=user.clinic_id, patient_id=patient_id, type=doc_type, title=title.strip(),
                  file_path=saved["file_path"], mime_type=saved["mime_type"], size_bytes=saved["size_bytes"],
                  uploaded_by=user.id)
    db.add(doc)
    db.flush()
    audit_service.record(db, user, "document.upload", "document", doc.id, {"type": doc_type.value})
    db.commit()
    db.refresh(doc)
    return doc


def delete_document(db: Session, user: User, document_id: uuid.UUID) -> None:
    doc = get_document(db, user.clinic_id, document_id)
    file_storage.delete_file(doc.file_path)
    audit_service.record(db, user, "document.delete", "document", doc.id)
    db.delete(doc)
    db.commit()