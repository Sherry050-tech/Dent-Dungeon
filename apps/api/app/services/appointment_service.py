"""Appointments. Double booking is blocked by a database exclusion constraint (see the migration);
this module adds a friendly pre-check PLUS catches the database's own rejection, because two
requests can race each other and only the database is ever certain."""
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.pagination import PageParams
from app.core.errors import ApiError
from app.models.appointment import Appointment, AppointmentStatus
from app.models.core import ClinicSettings, User, UserRole
from app.models.patient import Patient
from app.schemas.appointments import AppointmentCreate, AppointmentUpdate
from app.services import audit_service

_ACTIVE = (AppointmentStatus.scheduled, AppointmentStatus.confirmed, AppointmentStatus.in_progress)
_ALLOWED_NEXT = {
    AppointmentStatus.scheduled: {AppointmentStatus.confirmed, AppointmentStatus.in_progress,
                                  AppointmentStatus.cancelled, AppointmentStatus.no_show},
    AppointmentStatus.confirmed: {AppointmentStatus.in_progress, AppointmentStatus.cancelled, AppointmentStatus.no_show},
    AppointmentStatus.in_progress: {AppointmentStatus.completed},
    AppointmentStatus.completed: set(),
    AppointmentStatus.cancelled: set(),
    AppointmentStatus.no_show: set(),
}


def get_appointment(db: Session, clinic_id: uuid.UUID, appointment_id: uuid.UUID) -> Appointment:
    appt = db.scalar(select(Appointment).where(Appointment.id == appointment_id, Appointment.clinic_id == clinic_id))
    if appt is None:
        raise ApiError(404, "NOT_FOUND", "Appointment not found")
    return appt


def _active_practitioner(db: Session, clinic_id: uuid.UUID, doctor_id: uuid.UUID) -> User:
    doctor = db.scalar(select(User).where(User.id == doctor_id, User.clinic_id == clinic_id, User.is_active.is_(True)))
    if doctor is None or not (doctor.role == UserRole.doctor or doctor.is_practitioner):
        raise ApiError(422, "INVALID_PRACTITIONER", "Choose an active doctor of this clinic",
                       {"doctor_id": "Choose an active doctor of this clinic"})
    return doctor


def _patient_in_clinic(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> None:
    exists = db.scalar(select(Patient.id).where(Patient.id == patient_id, Patient.clinic_id == clinic_id,
                                                Patient.deleted_at.is_(None)))
    if exists is None:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"patient_id": "Patient not found"})


def _conflicts(db: Session, clinic_id: uuid.UUID, doctor_id: uuid.UUID, start, end, exclude_id=None):
    cond = [Appointment.clinic_id == clinic_id, Appointment.doctor_id == doctor_id,
            Appointment.status.in_(_ACTIVE), Appointment.start_time < end, Appointment.end_time > start]
    if exclude_id is not None:
        cond.append(Appointment.id != exclude_id)
    rows = db.execute(select(Appointment, Patient).join(
        Patient, and_(Patient.clinic_id == Appointment.clinic_id, Patient.id == Appointment.patient_id)
    ).where(*cond)).all()
    return [{"id": str(a.id), "start_time": a.start_time.isoformat(), "end_time": a.end_time.isoformat(),
            "patient_name": f"{p.first_name} {p.last_name}"} for a, p in rows]


def _conflict_error(conflicts: list[dict]) -> ApiError:
    return ApiError(409, "APPOINTMENT_CONFLICT", "The doctor already has an appointment at that time",
                    data={"conflicts": conflicts})


def _can_edit(user: User, appt: Appointment) -> bool:
    if user.role in (UserRole.admin, UserRole.receptionist):
        return True
    return user.role == UserRole.doctor and appt.doctor_id == user.id


def create_appointment(db: Session, user: User, data: AppointmentCreate) -> Appointment:
    _patient_in_clinic(db, user.clinic_id, data.patient_id)
    _active_practitioner(db, user.clinic_id, data.doctor_id)
    if user.role == UserRole.doctor and data.doctor_id != user.id:
        raise ApiError(403, "FORBIDDEN", "Doctors can only book appointments for themselves")

    conflicts = _conflicts(db, user.clinic_id, data.doctor_id, data.start_time, data.end_time)
    if conflicts:
        raise _conflict_error(conflicts)

    appt = Appointment(clinic_id=user.clinic_id, patient_id=data.patient_id, doctor_id=data.doctor_id,
                      start_time=data.start_time, end_time=data.end_time, reason=data.reason, notes=data.notes,
                      created_by=user.id)
    db.add(appt)
    try:
        db.flush()
    except IntegrityError:  # the database's own exclusion constraint caught a race that the pre-check missed
        db.rollback()
        conflicts = _conflicts(db, user.clinic_id, data.doctor_id, data.start_time, data.end_time)
        raise _conflict_error(conflicts)
    audit_service.record(db, user, "appointment.create", "appointment", appt.id,
                         {"doctor_id": str(data.doctor_id), "patient_id": str(data.patient_id)})
    db.commit()
    db.refresh(appt)
    return appt


def list_appointments(db: Session, clinic_id: uuid.UUID, *, start, end, doctor_id=None, patient_id=None,
                      status=None, page: PageParams) -> tuple[list[Appointment], int]:
    cond = [Appointment.clinic_id == clinic_id]
    if patient_id is not None:
        cond.append(Appointment.patient_id == patient_id)
    else:
        if start is None or end is None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error",
                           {"from": "Required unless patient_id is given"})
        if end - start > timedelta(days=62):
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"to": "Range cannot exceed 62 days"})
        cond += [Appointment.start_time < end, Appointment.end_time > start]
    if doctor_id is not None:
        cond.append(Appointment.doctor_id == doctor_id)
    if status is not None:
        cond.append(Appointment.status == status)
    total = db.scalar(select(func.count()).select_from(Appointment).where(*cond)) or 0
    limit = min(page.limit, 500) if patient_id is None else page.limit
    rows = db.scalars(select(Appointment).where(*cond).order_by(Appointment.start_time, Appointment.id)
                      .offset(page.offset).limit(limit)).all()
    return list(rows), total


def _with_refs(db: Session, appt: Appointment) -> dict:
    patient = db.get(Patient, appt.patient_id)
    doctor = db.get(User, appt.doctor_id)
    return {"id": appt.id, "patient": patient, "doctor": doctor, "start_time": appt.start_time,
            "end_time": appt.end_time, "status": appt.status, "reason": appt.reason, "notes": appt.notes,
            "cancelled_reason": appt.cancelled_reason}


def update_appointment(db: Session, user: User, appointment_id: uuid.UUID, data: AppointmentUpdate) -> Appointment:
    appt = get_appointment(db, user.clinic_id, appointment_id)
    if not _can_edit(user, appt):
        raise ApiError(403, "FORBIDDEN", "You do not have permission to edit this appointment")

    changes = data.model_dump(exclude_unset=True)
    details_fields = []

    if "status" in changes:
        new_status = changes.pop("status")
        if new_status != appt.status and new_status not in _ALLOWED_NEXT[appt.status]:
            raise ApiError(400, "INVALID_STATUS_CHANGE", f"Cannot change status from {appt.status.value} to {new_status.value}")
        if new_status != appt.status:
            details_fields.append("status")
            appt.status = new_status

    editing_details = {k: v for k, v in changes.items() if k in ("start_time", "end_time", "doctor_id", "reason", "notes")}
    if editing_details:
        if appt.status not in (AppointmentStatus.scheduled, AppointmentStatus.confirmed):
            raise ApiError(400, "APPOINTMENT_LOCKED", "Only scheduled or confirmed appointments can be edited")
        new_doctor_id = editing_details.get("doctor_id", appt.doctor_id)
        if user.role == UserRole.doctor and new_doctor_id != user.id:
            raise ApiError(403, "FORBIDDEN", "Doctors cannot reassign an appointment to someone else")
        if "doctor_id" in editing_details:
            _active_practitioner(db, user.clinic_id, new_doctor_id)
        new_start = editing_details.get("start_time", appt.start_time)
        new_end = editing_details.get("end_time", appt.end_time)
        if new_end <= new_start:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"end_time": "Must be after start_time"})
        conflicts = _conflicts(db, user.clinic_id, new_doctor_id, new_start, new_end, exclude_id=appt.id)
        if conflicts:
            raise _conflict_error(conflicts)
        for field, value in editing_details.items():
            setattr(appt, field, value)
            details_fields.append(field)

    if details_fields:
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            conflicts = _conflicts(db, user.clinic_id, appt.doctor_id, appt.start_time, appt.end_time, exclude_id=appt.id)
            raise _conflict_error(conflicts)
        audit_service.record(db, user, "appointment.update", "appointment", appt.id, {"fields": sorted(set(details_fields))})
        db.commit()
        db.refresh(appt)
    return appt


def cancel_appointment(db: Session, user: User, appointment_id: uuid.UUID, reason: str | None) -> Appointment:
    appt = get_appointment(db, user.clinic_id, appointment_id)
    if not _can_edit(user, appt):
        raise ApiError(403, "FORBIDDEN", "You do not have permission to edit this appointment")
    if appt.status not in (AppointmentStatus.scheduled, AppointmentStatus.confirmed):
        raise ApiError(400, "INVALID_STATUS_CHANGE", f"Cannot cancel from {appt.status.value}")
    appt.status = AppointmentStatus.cancelled
    appt.cancelled_reason = reason
    audit_service.record(db, user, "appointment.cancel", "appointment", appt.id, {"to": "cancelled"})
    db.commit()
    db.refresh(appt)
    return appt


def availability(db: Session, user: User, doctor_id: uuid.UUID, on_date, duration_min: int | None) -> dict:
    _active_practitioner(db, user.clinic_id, doctor_id)
    settings_row = db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == user.clinic_id))
    tz_name = settings_row.timezone if settings_row else "Asia/Karachi"
    slot_len = duration_min or (settings_row.default_slot_min if settings_row else 30)
    tz = ZoneInfo(tz_name)
    weekday = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"][on_date.weekday()]
    hours = (settings_row.working_hours or {}) if settings_row else {}
    window = hours.get(weekday)
    if not window:
        return {"date": on_date.isoformat(), "timezone": tz_name, "closed": True, "slots": []}

    open_h, open_m = map(int, window[0].split(":"))
    close_h, close_m = map(int, window[1].split(":"))
    day_start = datetime(on_date.year, on_date.month, on_date.day, open_h, open_m, tzinfo=tz)
    day_end = datetime(on_date.year, on_date.month, on_date.day, close_h, close_m, tzinfo=tz)

    day_start_utc, day_end_utc = day_start.astimezone(timezone.utc), day_end.astimezone(timezone.utc)
    busy = db.execute(
        select(Appointment.start_time, Appointment.end_time).where(
            Appointment.clinic_id == user.clinic_id, Appointment.doctor_id == doctor_id,
            Appointment.status.in_(_ACTIVE), Appointment.start_time < day_end_utc, Appointment.end_time > day_start_utc,
        )
    ).all()

    now = datetime.now(timezone.utc)
    step = timedelta(minutes=slot_len)
    slots = []
    cursor = day_start
    while cursor + step <= day_end:
        slot_end = cursor + step
        cursor_utc, slot_end_utc = cursor.astimezone(timezone.utc), slot_end.astimezone(timezone.utc)
        if cursor_utc >= now and not any(b_start < slot_end_utc and b_end > cursor_utc for b_start, b_end in busy):
            slots.append({"start_time": cursor_utc, "end_time": slot_end_utc})
        cursor = slot_end
    return {"date": on_date.isoformat(), "timezone": tz_name, "closed": False, "slots": slots}