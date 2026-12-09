from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.appointments import AppointmentOut, PatientRef, PersonRef


class TodaySummary(BaseModel):
    date: str
    appointments_total: int
    appointments_completed: int
    appointments_remaining: int
    new_patients: int


class RecentPatient(BaseModel):
    id: UUID
    patient_number: str
    first_name: str
    last_name: str
    created_at: str


class DashboardSummary(BaseModel):
    today: TodaySummary
    upcoming_appointments: list[AppointmentOut]
    recent_patients: list[dict]
    revenue: Decimal | None = None
    outstanding_balance: Decimal | None = None