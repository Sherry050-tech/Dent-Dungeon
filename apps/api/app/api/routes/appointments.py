import uuid
from datetime import date as date_type

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.api.pagination import PageParams, page_params
from app.core.database import get_db
from app.models.appointment import AppointmentStatus
from app.schemas.appointments import (AppointmentCreate, AppointmentOut, AppointmentUpdate, AvailabilityOut,
                                      CancelIn)
from app.schemas.common import Paginated
from app.services import appointment_service

router = APIRouter(prefix="/appointments", tags=["appointments"])


def _out(appt_dict) -> AppointmentOut:
    return AppointmentOut.model_validate(appt_dict, from_attributes=True)


@router.get("", response_model=Paginated[AppointmentOut])
def list_appointments(user: CurrentUser, db: Session = Depends(get_db),
                      from_: AwareDatetime | None = Query(None, alias="from"),
                      to: AwareDatetime | None = Query(None),
                      doctor_id: uuid.UUID | None = None, patient_id: uuid.UUID | None = None,
                      status: AppointmentStatus | None = None, page: PageParams = Depends(page_params)):
    rows, total = appointment_service.list_appointments(db, user.clinic_id, start=from_, end=to, doctor_id=doctor_id,
                                                        patient_id=patient_id, status=status, page=page)
    items = [_out(appointment_service._with_refs(db, a)) for a in rows]
    return Paginated[AppointmentOut](items=items, total=total, page=page.page, limit=page.limit)


@router.post("", response_model=AppointmentOut, status_code=201)
def create_appointment(payload: AppointmentCreate, user: CurrentUser, db: Session = Depends(get_db)):
    appt = appointment_service.create_appointment(db, user, payload)
    return _out(appointment_service._with_refs(db, appt))


@router.get("/availability", response_model=AvailabilityOut)
def availability(user: CurrentUser, db: Session = Depends(get_db), doctor_id: uuid.UUID = Query(...),
                 date: date_type = Query(...), duration_min: int | None = Query(None, ge=5, le=480)):
    return appointment_service.availability(db, user, doctor_id, date, duration_min)


@router.get("/{appointment_id}", response_model=AppointmentOut)
def get_appointment(appointment_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    appt = appointment_service.get_appointment(db, user.clinic_id, appointment_id)
    return _out(appointment_service._with_refs(db, appt))


@router.patch("/{appointment_id}", response_model=AppointmentOut)
def update_appointment(appointment_id: uuid.UUID, payload: AppointmentUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    appt = appointment_service.update_appointment(db, user, appointment_id, payload)
    return _out(appointment_service._with_refs(db, appt))


@router.post("/{appointment_id}/cancel", response_model=AppointmentOut)
def cancel_appointment(appointment_id: uuid.UUID, payload: CancelIn, user: CurrentUser, db: Session = Depends(get_db)):
    appt = appointment_service.cancel_appointment(db, user, appointment_id, payload.cancelled_reason)
    return _out(appointment_service._with_refs(db, appt))