import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, require_admin
from app.api.pagination import PageParams, page_params
from app.core.database import get_db
from app.models.core import User
from app.schemas.common import Paginated
from app.schemas.patients import PatientCreate, PatientListItem, PatientOut, PatientSummary, PatientUpdate
from app.services import patient_service

router = APIRouter(prefix="/patients", tags=["patients"])


@router.get("", response_model=Paginated[PatientListItem])
def list_patients(user: CurrentUser, db: Session = Depends(get_db),
                  search: str | None = Query(None, max_length=100), page: PageParams = Depends(page_params)):
    rows, total = patient_service.list_patients(db, user.clinic_id, search, page)
    return Paginated[PatientListItem](items=[PatientListItem.model_validate(p) for p in rows],
                                      total=total, page=page.page, limit=page.limit)


@router.post("", response_model=PatientOut, status_code=201)
def create_patient(payload: PatientCreate, user: CurrentUser, db: Session = Depends(get_db)):
    return patient_service.create_patient(db, user, payload)


@router.get("/{patient_id}", response_model=PatientOut)
def get_patient(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    return patient_service.view_patient(db, user, patient_id)


@router.get("/{patient_id}/summary", response_model=PatientSummary)
def patient_summary(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    patient = patient_service.view_patient(db, user, patient_id)
    return PatientSummary(patient=PatientOut.model_validate(patient))


@router.patch("/{patient_id}", response_model=PatientOut)
def update_patient(patient_id: uuid.UUID, payload: PatientUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    return patient_service.update_patient(db, user, patient_id, payload)


@router.delete("/{patient_id}", status_code=204)
def delete_patient(patient_id: uuid.UUID, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    patient_service.delete_patient(db, admin, patient_id)
    return Response(status_code=204)