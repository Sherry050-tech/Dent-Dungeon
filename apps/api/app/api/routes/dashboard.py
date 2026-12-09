from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.database import get_db
from app.schemas.appointments import AppointmentOut
from app.schemas.dashboard import DashboardSummary
from app.services import appointment_service, dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummary)
def get_summary(user: CurrentUser, db: Session = Depends(get_db)):
    data = dashboard_service.summary(db, user)
    data["upcoming_appointments"] = [
        AppointmentOut.model_validate(appointment_service._with_refs(db, a), from_attributes=True)
        for a in data["upcoming_appointments"]
    ]
    data["recent_patients"] = [
        {"id": p.id, "patient_number": p.patient_number, "first_name": p.first_name, "last_name": p.last_name,
         "created_at": p.created_at.isoformat()}
        for p in data["recent_patients"]
    ]
    return data