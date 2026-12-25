from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.dental import fdi
from app.models.tooth_case import ToothCaseStatus


def _trim(value):
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


class ToothCaseCreate(BaseModel):
    tooth_number: int
    title: str = Field(min_length=2, max_length=180)
    diagnosis_notes: str | None = Field(default=None, max_length=5000)
    treatment_plan: str | None = Field(default=None, max_length=5000)

    _title = field_validator("title", mode="before")(_trim)
    _blank = field_validator("diagnosis_notes", "treatment_plan", mode="before")(_blank_to_none)

    @field_validator("tooth_number")
    @classmethod
    def _tooth(cls, value):
        if not fdi.is_valid_tooth_number(value):
            raise ValueError("Use a valid FDI tooth number, for example 36")
        return value


class ToothCaseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=180)
    status: ToothCaseStatus | None = None
    diagnosis_notes: str | None = Field(default=None, max_length=5000)
    treatment_plan: str | None = Field(default=None, max_length=5000)

    _title = field_validator("title", mode="before")(_trim)
    _blank = field_validator("diagnosis_notes", "treatment_plan", mode="before")(_blank_to_none)


class ToothCaseOut(BaseModel):
    id: UUID
    patient_id: UUID
    tooth_number: int
    title: str
    status: ToothCaseStatus
    diagnosis_notes: str | None = None
    treatment_plan: str | None = None
    created_at: datetime
    closed_at: datetime | None = None


class ToothCaseDetail(ToothCaseOut):
    chart_entries: list[dict] = []
    treatments: list[dict] = []