import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.core import User, UserRole
from app.models.tooth_case import ToothCaseStatus
from app.schemas.tooth_cases import ToothCaseCreate, ToothCaseDetail, ToothCaseOut, ToothCaseUpdate
from app.services import tooth_case_service

router = APIRouter(prefix="/patients/{patient_id}/tooth-cases", tags=["tooth cases"])


def _require_write(user: User) -> None:
    if user.role == UserRole.receptionist:
        raise ApiError(403, "FORBIDDEN", "Receptionists can view cases but not change them")


@router.get("", response_model=list[ToothCaseOut])
def list_cases(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
              tooth_number: int | None = Query(None), status: ToothCaseStatus | None = Query(None)):
    rows = tooth_case_service.list_cases(db, user.clinic_id, patient_id, tooth_number, status)
    return [ToothCaseOut.model_validate(r, from_attributes=True) for r in rows]


@router.post("", response_model=ToothCaseOut, status_code=201)
def create_case(patient_id: uuid.UUID, payload: ToothCaseCreate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    case = tooth_case_service.create_case(db, user, patient_id, payload)
    return ToothCaseOut.model_validate(case, from_attributes=True)


@router.get("/{case_id}", response_model=ToothCaseDetail)
def get_case(patient_id: uuid.UUID, case_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    detail = tooth_case_service.case_detail(db, user, patient_id, case_id)
    out = ToothCaseOut.model_validate(detail["case"], from_attributes=True)
    return ToothCaseDetail(
        **out.model_dump(),
        chart_entries=[{"id": str(e.id), "condition": e.condition.value, "surface": e.surface,
                        "recorded_at": e.recorded_at.isoformat()} for e in detail["chart_entries"]],
        treatments=[{"id": str(t.id), "status": t.status.value, "price": str(t.price),
                    "tooth_number": t.tooth_number, "surfaces": t.surfaces} for t in detail["treatments"]],
    )


@router.patch("/{case_id}", response_model=ToothCaseOut)
def update_case(patient_id: uuid.UUID, case_id: uuid.UUID, payload: ToothCaseUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    case = tooth_case_service.update_case(db, user, patient_id, case_id, payload)
    return ToothCaseOut.model_validate(case, from_attributes=True)