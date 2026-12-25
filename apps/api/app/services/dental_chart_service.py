"""The dental chart. Entries are append-only history; never update or delete one."""
from app.models.core import User
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.core.errors import ApiError
from app.dental import fdi
from app.models.core import User
from app.models.dental_chart import DentalChartEntry
from app.models.patient import Patient
from app.schemas.dental_chart import ChartEntryCreate
from app.services import audit_service

def with_recorder(db: Session, entry: DentalChartEntry) -> dict:
    """Builds the response dict with the actual User row, since DentalChartEntry has no ORM
    relationship to User (recorded_by is a plain UUID column, same pattern as appointment_service)."""
    recorder = db.get(User, entry.recorded_by)
    return {"id": entry.id, "tooth_number": entry.tooth_number, "surface": entry.surface,
            "condition": entry.condition, "notes": entry.notes, "recorded_by": recorder,
            "recorded_at": entry.recorded_at, "tooth_case_id": entry.tooth_case_id}

# FDI adult teeth in standard chart order, same set used across the app
_ADULT_TEETH = [q * 10 + p for q in (1, 2, 3, 4) for p in range(1, 9)]


def _patient_exists(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> None:
    if db.scalar(select(Patient.id).where(Patient.id == patient_id, Patient.clinic_id == clinic_id,
                                          Patient.deleted_at.is_(None))) is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")


def current_state(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> list[dict]:
    """One row per adult tooth. Untouched teeth get condition=None. If a tooth has per-surface
    history, the tooth-level row shown is simply its most recent entry overall (surface or not)."""
    _patient_exists(db, clinic_id, patient_id)
    latest_per_key: dict[tuple[int, str | None], DentalChartEntry] = {}
    rows = db.scalars(
        select(DentalChartEntry)
        .where(DentalChartEntry.clinic_id == clinic_id, DentalChartEntry.patient_id == patient_id)
        .order_by(DentalChartEntry.recorded_at)
    ).all()
    for row in rows:
        latest_per_key[(row.tooth_number, row.surface)] = row  # later rows overwrite earlier ones

    # Pick, per tooth, the single most recent row across all its surfaces for the summary view.
    latest_per_tooth: dict[int, DentalChartEntry] = {}
    for entry in latest_per_key.values():
        existing = latest_per_tooth.get(entry.tooth_number)
        if existing is None or entry.recorded_at > existing.recorded_at:
            latest_per_tooth[entry.tooth_number] = entry

    teeth = []
    for tooth_number in _ADULT_TEETH:
        entry = latest_per_tooth.get(tooth_number)
        teeth.append({
            "tooth_number": tooth_number,
            "mesh_id": f"tooth_{tooth_number}",
            "condition": entry.condition if entry else None,
            "surface": entry.surface if entry else None,
            "recorded_at": entry.recorded_at if entry else None,
        })
    return teeth


def history(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID, tooth_number: int | None) -> list[DentalChartEntry]:
    _patient_exists(db, clinic_id, patient_id)
    cond = [DentalChartEntry.clinic_id == clinic_id, DentalChartEntry.patient_id == patient_id]
    if tooth_number is not None:
        if not fdi.is_valid_tooth_number(tooth_number):
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"tooth_number": "Use a valid FDI tooth number"})
        cond.append(DentalChartEntry.tooth_number == tooth_number)
    return list(db.scalars(select(DentalChartEntry).where(*cond).order_by(DentalChartEntry.recorded_at.desc())).all())


def add_entry(db: Session, user: User, patient_id: uuid.UUID, data: ChartEntryCreate) -> DentalChartEntry:
    _patient_exists(db, user.clinic_id, patient_id)
    if data.tooth_case_id is not None:
        from app.models.tooth_case import ToothCase
        case = db.scalar(select(ToothCase).where(ToothCase.id == data.tooth_case_id, ToothCase.clinic_id == user.clinic_id,
                                                 ToothCase.patient_id == patient_id))
        if case is None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"tooth_case_id": "Case not found for this patient"})

    entry = DentalChartEntry(clinic_id=user.clinic_id, patient_id=patient_id, tooth_case_id=data.tooth_case_id,
                             tooth_number=data.tooth_number, surface=data.surface, condition=data.condition,
                             notes=data.notes, recorded_by=user.id,
                             **({"recorded_at": data.recorded_at} if data.recorded_at else {}))
    db.add(entry)
    db.flush()
    audit_service.record(db, user, "chart.entry_add", "dental_chart_entry", entry.id,
                         {"tooth_number": data.tooth_number, "condition": data.condition.value})
    db.commit()
    db.refresh(entry)
    return entry