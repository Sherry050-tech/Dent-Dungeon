"""Patient treatments. Receptionists are read-only (enforced in the routes)."""
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.catalog import TreatmentCatalog
from app.models.core import User
from app.models.patient import Patient
from app.models.treatment import PatientTreatment, TreatmentStatus
from app.schemas.treatments import TreatmentCreate, TreatmentUpdate
from app.services import audit_service
from app.services.appointment_service import _active_practitioner

_ALLOWED_NEXT = {
    TreatmentStatus.planned: {TreatmentStatus.in_progress, TreatmentStatus.completed, TreatmentStatus.cancelled},
    TreatmentStatus.in_progress: {TreatmentStatus.completed, TreatmentStatus.cancelled},
    TreatmentStatus.completed: set(),
    TreatmentStatus.cancelled: set(),
}
_LOCKED = (TreatmentStatus.completed, TreatmentStatus.cancelled)


def get_treatment(db: Session, clinic_id: uuid.UUID, treatment_id: uuid.UUID) -> PatientTreatment:
    t = db.scalar(select(PatientTreatment).where(PatientTreatment.id == treatment_id, PatientTreatment.clinic_id == clinic_id))
    if t is None:
        raise ApiError(404, "NOT_FOUND", "Treatment not found")
    return t


def _net(t: PatientTreatment) -> Decimal:
    return t.price - t.discount


def to_out(db: Session, t: PatientTreatment) -> dict:
    catalog = db.get(TreatmentCatalog, t.catalog_id)
    doctor = db.get(User, t.doctor_id)
    return {"id": t.id, "patient_id": t.patient_id, "catalog": catalog, "doctor": doctor,
            "appointment_id": t.appointment_id, "tooth_case_id": t.tooth_case_id, "tooth_number": t.tooth_number,
            "surfaces": t.surfaces, "status": t.status, "price": t.price, "discount": t.discount, "net_price": _net(t),
            "notes": t.notes, "performed_at": t.performed_at, "created_at": t.created_at}


def list_for_patient(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID, status=None) -> list[PatientTreatment]:
    cond = [PatientTreatment.clinic_id == clinic_id, PatientTreatment.patient_id == patient_id]
    if status is not None:
        cond.append(PatientTreatment.status == status)
    return list(db.scalars(select(PatientTreatment).where(*cond)
                           .order_by(PatientTreatment.created_at.desc()).limit(100)).all())


def create_treatment(db: Session, user: User, patient_id: uuid.UUID, data: TreatmentCreate) -> PatientTreatment:
    patient = db.scalar(select(Patient).where(Patient.id == patient_id, Patient.clinic_id == user.clinic_id,
                                              Patient.deleted_at.is_(None)))
    if patient is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")

    catalog = db.scalar(select(TreatmentCatalog).where(TreatmentCatalog.id == data.catalog_id,
                                                       TreatmentCatalog.clinic_id == user.clinic_id))
    if catalog is None:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"catalog_id": "Treatment not found"})
    if not catalog.is_active:
        raise ApiError(422, "CATALOG_ITEM_INACTIVE", "This treatment is no longer offered",
                       {"catalog_id": "This treatment is no longer offered"})

    _active_practitioner(db, user.clinic_id, data.doctor_id)

    if data.appointment_id is not None:
        from app.models.appointment import Appointment
        appt = db.scalar(select(Appointment).where(Appointment.id == data.appointment_id, Appointment.clinic_id == user.clinic_id,
                                                    Appointment.patient_id == patient_id))
        if appt is None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"appointment_id": "Appointment not found for this patient"})

    if data.tooth_case_id is not None:
        from app.models.tooth_case import ToothCase
        case = db.scalar(select(ToothCase).where(ToothCase.id == data.tooth_case_id, ToothCase.clinic_id == user.clinic_id,
                                                 ToothCase.patient_id == patient_id))
        if case is None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"tooth_case_id": "Case not found for this patient"})

    price = data.price if data.price is not None else catalog.default_price
    if data.discount > price:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"discount": "Cannot exceed the price"})

    t = PatientTreatment(clinic_id=user.clinic_id, patient_id=patient_id, catalog_id=data.catalog_id,
                        appointment_id=data.appointment_id, tooth_case_id=data.tooth_case_id, doctor_id=data.doctor_id,
                        tooth_number=data.tooth_number, surfaces=data.surfaces, price=price, discount=data.discount,
                        notes=data.notes)
    db.add(t)
    db.flush()
    audit_service.record(db, user, "treatment.create", "treatment", t.id, {"catalog_code": catalog.code})
    db.commit()
    db.refresh(t)
    return t


def update_treatment(db: Session, user: User, treatment_id: uuid.UUID, data: TreatmentUpdate) -> PatientTreatment:
    t = get_treatment(db, user.clinic_id, treatment_id)
    if t.status in _LOCKED:
        raise ApiError(400, "TREATMENT_LOCKED", "Completed or cancelled treatments cannot be edited")

    changes = data.model_dump(exclude_unset=True)
    fields_changed = []

    if "status" in changes:
        new_status = changes.pop("status")
        if new_status != t.status and new_status not in _ALLOWED_NEXT[t.status]:
            raise ApiError(400, "INVALID_STATUS_CHANGE", f"Cannot change status from {t.status.value} to {new_status.value}")
        if new_status != t.status:
            t.status = new_status
            fields_changed.append("status")
            if new_status == TreatmentStatus.completed:
                t.performed_at = datetime.now(timezone.utc)
                fields_changed.append("performed_at")

    if "doctor_id" in changes:
        _active_practitioner(db, user.clinic_id, changes["doctor_id"])

    price = changes.get("price", t.price)
    discount = changes.get("discount", t.discount)
    if discount > price:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"discount": "Cannot exceed the price"})

    for field in ("doctor_id", "appointment_id", "tooth_case_id", "tooth_number", "surfaces", "price", "discount", "notes"):
        if field in changes:
            setattr(t, field, changes[field])
            fields_changed.append(field)

    if fields_changed:
        audit_service.record(db, user, "treatment.update", "treatment", t.id, {"fields": sorted(set(fields_changed))})
        db.commit()
        db.refresh(t)
    return t


def delete_treatment(db: Session, user: User, treatment_id: uuid.UUID) -> None:
    t = get_treatment(db, user.clinic_id, treatment_id)
    if t.status != TreatmentStatus.planned:
        raise ApiError(400, "TREATMENT_LOCKED", "Only a planned treatment can be deleted")
    audit_service.record(db, user, "treatment.delete", "treatment", t.id)
    db.delete(t)
    db.commit()