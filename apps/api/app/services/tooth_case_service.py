import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.core import User
from app.models.dental_chart import DentalChartEntry
from app.models.patient import Patient
from app.models.tooth_case import ToothCase, ToothCaseStatus
from app.schemas.tooth_cases import ToothCaseCreate, ToothCaseUpdate
from app.services import audit_service


def _patient_exists(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> None:
    if db.scalar(select(Patient.id).where(Patient.id == patient_id, Patient.clinic_id == clinic_id,
                                          Patient.deleted_at.is_(None))) is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")


def get_case(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID, case_id: uuid.UUID) -> ToothCase:
    case = db.scalar(select(ToothCase).where(ToothCase.id == case_id, ToothCase.clinic_id == clinic_id,
                                             ToothCase.patient_id == patient_id))
    if case is None:
        raise ApiError(404, "NOT_FOUND", "Tooth case not found")
    return case


def list_cases(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID, tooth_number=None, status=None) -> list[ToothCase]:
    _patient_exists(db, clinic_id, patient_id)
    cond = [ToothCase.clinic_id == clinic_id, ToothCase.patient_id == patient_id]
    if tooth_number is not None:
        cond.append(ToothCase.tooth_number == tooth_number)
    if status is not None:
        cond.append(ToothCase.status == status)
    return list(db.scalars(select(ToothCase).where(*cond).order_by(ToothCase.created_at.desc())).all())


def create_case(db: Session, user: User, patient_id: uuid.UUID, data: ToothCaseCreate) -> ToothCase:
    _patient_exists(db, user.clinic_id, patient_id)
    case = ToothCase(clinic_id=user.clinic_id, patient_id=patient_id, tooth_number=data.tooth_number,
                     title=data.title, diagnosis_notes=data.diagnosis_notes, treatment_plan=data.treatment_plan,
                     created_by=user.id)
    db.add(case)
    db.flush()
    audit_service.record(db, user, "tooth_case.create", "tooth_case", case.id, {"tooth_number": data.tooth_number})
    db.commit()
    db.refresh(case)
    return case


def update_case(db: Session, user: User, patient_id: uuid.UUID, case_id: uuid.UUID, data: ToothCaseUpdate) -> ToothCase:
    case = get_case(db, user.clinic_id, patient_id, case_id)
    changes = data.model_dump(exclude_unset=True)
    if "status" in changes and changes["status"] in (ToothCaseStatus.resolved, ToothCaseStatus.closed) and case.closed_at is None:
        case.closed_at = datetime.now(timezone.utc)
    elif "status" in changes and changes["status"] in (ToothCaseStatus.open, ToothCaseStatus.in_progress):
        case.closed_at = None
    for field, value in changes.items():
        setattr(case, field, value)
    if changes:
        audit_service.record(db, user, "tooth_case.update", "tooth_case", case.id, {"fields": sorted(changes)})
        db.commit()
        db.refresh(case)
    return case


def case_detail(db: Session, user: User, patient_id: uuid.UUID, case_id: uuid.UUID) -> dict:
    case = get_case(db, user.clinic_id, patient_id, case_id)
    entries = db.scalars(select(DentalChartEntry).where(DentalChartEntry.tooth_case_id == case.id)
                         .order_by(DentalChartEntry.recorded_at.desc())).all()
    from app.models.treatment import PatientTreatment
    treatments = db.scalars(select(PatientTreatment).where(
        PatientTreatment.clinic_id == user.clinic_id, PatientTreatment.tooth_case_id == case.id
    ).order_by(PatientTreatment.created_at.desc())).all()
    return {"case": case, "chart_entries": entries, "treatments": treatments}