import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.core import UserRole
from app.models.treatment import TreatmentStatus
from app.schemas.treatments import TreatmentCreate, TreatmentOut, TreatmentUpdate
from app.services import treatment_service

router = APIRouter(tags=["treatments"])


def _require_write(user) -> None:
    if user.role == UserRole.receptionist:
        raise ApiError(403, "FORBIDDEN", "Receptionists can view treatments but not change them")


def _out(db, t) -> TreatmentOut:
    return TreatmentOut.model_validate(treatment_service.to_out(db, t), from_attributes=True)


@router.get("/patients/{patient_id}/treatments", response_model=list[TreatmentOut])
def list_treatments(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                    status: TreatmentStatus | None = None):
    rows = treatment_service.list_for_patient(db, user.clinic_id, patient_id, status)
    return [_out(db, t) for t in rows]


@router.post("/patients/{patient_id}/treatments", response_model=TreatmentOut, status_code=201)
def create_treatment(patient_id: uuid.UUID, payload: TreatmentCreate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    t = treatment_service.create_treatment(db, user, patient_id, payload)
    return _out(db, t)


@router.patch("/treatments/{treatment_id}", response_model=TreatmentOut)
def update_treatment(treatment_id: uuid.UUID, payload: TreatmentUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    t = treatment_service.update_treatment(db, user, treatment_id, payload)
    return _out(db, t)


@router.delete("/treatments/{treatment_id}", status_code=204)
def delete_treatment(treatment_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    treatment_service.delete_treatment(db, user, treatment_id)
    return Response(status_code=204)