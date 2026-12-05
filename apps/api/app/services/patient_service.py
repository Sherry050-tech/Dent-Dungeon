"""Patients. Every query is scoped to the caller's clinic and ignores soft-deleted patients."""
import re
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, literal_column, or_, select, update
from sqlalchemy.orm import Session

from app.api.pagination import PageParams
from app.core.errors import ApiError
from app.models.core import Clinic, User
from app.models.patient import Patient
from app.schemas.patients import PatientCreate, PatientUpdate
from app.services import audit_service

# must match the trigram index expression in the migration, so PostgreSQL can use that index
_FULL_NAME = func.lower(Patient.first_name + literal_column("' '") + Patient.last_name)


def _like(term: str) -> str:
    """A %term% pattern with the LIKE wildcards in the term escaped."""
    return "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def get_patient(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> Patient:
    """A patient of ANOTHER clinic, or a deleted one, is reported as 404 like one that never existed."""
    patient = db.scalar(select(Patient).where(Patient.id == patient_id, Patient.clinic_id == clinic_id,
                                              Patient.deleted_at.is_(None)))
    if patient is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")
    return patient


def _next_patient_number(db: Session, clinic_id: uuid.UUID) -> str:
    """Atomic per-clinic counter. The row lock is held until the surrounding transaction ends, so two
    patients created at the same moment can never receive the same number."""
    number = db.execute(
        update(Clinic).where(Clinic.id == clinic_id)
        .values(last_patient_number=Clinic.last_patient_number + 1)
        .returning(Clinic.last_patient_number)
        .execution_options(synchronize_session=False)
    ).scalar_one()
    return f"P-{number:06d}"


def _duplicates(db: Session, clinic_id: uuid.UUID, data: PatientCreate) -> list[Patient]:
    """Same full name AND the same date of birth or the same phone. A name alone is not enough."""
    same_person = []
    if data.date_of_birth is not None:
        same_person.append(Patient.date_of_birth == data.date_of_birth)
    if data.phone is not None:
        same_person.append(Patient.phone == data.phone)
    if not same_person:
        return []
    return list(db.scalars(
        select(Patient).where(
            Patient.clinic_id == clinic_id, Patient.deleted_at.is_(None),
            func.lower(Patient.first_name) == data.first_name.lower(),
            func.lower(Patient.last_name) == data.last_name.lower(),
            or_(*same_person),
        ).order_by(Patient.patient_number).limit(5)
    ).all())


def _match_info(p: Patient) -> dict:
    return {"id": str(p.id), "patient_number": p.patient_number, "first_name": p.first_name,
            "last_name": p.last_name, "phone": p.phone,
            "date_of_birth": p.date_of_birth.isoformat() if p.date_of_birth else None}


def create_patient(db: Session, user: User, data: PatientCreate) -> Patient:
    if not data.confirm_duplicate:
        matches = _duplicates(db, user.clinic_id, data)
        if matches:
            raise ApiError(409, "DUPLICATE_PATIENT", "A patient with the same name already exists",
                           data={"matches": [_match_info(m) for m in matches]})
    values = data.model_dump(exclude={"confirm_duplicate"})
    patient = Patient(clinic_id=user.clinic_id, patient_number=_next_patient_number(db, user.clinic_id),
                      created_by=user.id, **values)
    db.add(patient)
    db.flush()
    audit_service.record(db, user, "patient.create", "patient", patient.id,
                         {"fields": sorted(k for k, v in values.items() if v is not None)})
    db.commit()
    db.refresh(patient)
    return patient


def list_patients(db: Session, clinic_id: uuid.UUID, search: str | None, page: PageParams) -> tuple[list[Patient], int]:
    conditions = [Patient.clinic_id == clinic_id, Patient.deleted_at.is_(None)]
    for term in (search or "").split()[:5]:
        term = term[:50].lower()
        parts = [_FULL_NAME.like(_like(term), escape="\\"),
                 func.lower(Patient.patient_number).like(_like(term), escape="\\")]
        digits = re.sub(r"\D", "", term)
        if len(digits) >= 3:
            parts.append(Patient.phone.like(f"%{digits}%"))
        conditions.append(or_(*parts))
    total = db.scalar(select(func.count()).select_from(Patient).where(*conditions)) or 0
    rows = db.scalars(select(Patient).where(*conditions)
                      .order_by(Patient.last_name, Patient.first_name, Patient.id)
                      .offset(page.offset).limit(page.limit)).all()
    return list(rows), total


def view_patient(db: Session, user: User, patient_id: uuid.UUID) -> Patient:
    """Fetch a patient for display. Opening a profile is itself written to the audit log."""
    patient = get_patient(db, user.clinic_id, patient_id)
    audit_service.record(db, user, "patient.view", "patient", patient.id)
    db.commit()
    return patient


def update_patient(db: Session, user: User, patient_id: uuid.UUID, data: PatientUpdate) -> Patient:
    patient = get_patient(db, user.clinic_id, patient_id)
    changes = data.model_dump(exclude_unset=True)
    if changes:
        for field, value in changes.items():
            setattr(patient, field, value)
        audit_service.record(db, user, "patient.update", "patient", patient.id, {"fields": sorted(changes)})
        db.commit()
        db.refresh(patient)
    return patient


def delete_patient(db: Session, user: User, patient_id: uuid.UUID) -> None:
    """Soft delete. The patient's history stays in the database and the number is never reused."""
    patient = get_patient(db, user.clinic_id, patient_id)
    patient.deleted_at = datetime.now(timezone.utc)
    audit_service.record(db, user, "patient.delete", "patient", patient.id)
    db.commit()