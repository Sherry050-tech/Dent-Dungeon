import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.core import User, UserRole
from app.schemas.dental_chart import ChartEntryCreate, ChartEntryOut, ChartOut, ToothState
from app.services import dental_chart_service

router = APIRouter(prefix="/patients/{patient_id}/dental-chart", tags=["dental chart"])


def _require_write(user: User) -> None:
    if user.role == UserRole.receptionist:
        raise ApiError(403, "FORBIDDEN", "Receptionists can view the chart but not change it")


@router.get("", response_model=ChartOut)
def get_chart(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    teeth = dental_chart_service.current_state(db, user.clinic_id, patient_id)
    return ChartOut(teeth=[ToothState(**t) for t in teeth])


@router.get("/history", response_model=list[ChartEntryOut])
def get_history(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                tooth_number: int | None = Query(None)):
    rows = dental_chart_service.history(db, user.clinic_id, patient_id, tooth_number)
    return [ChartEntryOut.model_validate(dental_chart_service.with_recorder(db, r), from_attributes=True) for r in rows]


@router.post("/entries", response_model=ChartEntryOut, status_code=201)
def add_entry(patient_id: uuid.UUID, payload: ChartEntryCreate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    entry = dental_chart_service.add_entry(db, user, patient_id, payload)
    return ChartEntryOut.model_validate(dental_chart_service.with_recorder(db, entry), from_attributes=True)