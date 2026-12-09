from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.models.appointment import AppointmentStatus


def _trim(value):
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


class AppointmentCreate(BaseModel):
    patient_id: UUID
    doctor_id: UUID
    start_time: AwareDatetime
    end_time: AwareDatetime
    reason: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=5000)

    _blank = field_validator("reason", "notes", mode="before")(_blank_to_none)

    @field_validator("end_time")
    @classmethod
    def _check_range(cls, end_time, info):
        start_time = info.data.get("start_time")
        if start_time is None:
            return end_time
        duration = end_time - start_time
        if duration <= timedelta(0):
            raise ValueError("End time must be after start time")
        if duration < timedelta(minutes=5):
            raise ValueError("An appointment must be at least 5 minutes long")
        if duration > timedelta(hours=8):
            raise ValueError("An appointment cannot be longer than 8 hours")
        return end_time


class AppointmentUpdate(BaseModel):
    start_time: AwareDatetime | None = None
    end_time: AwareDatetime | None = None
    doctor_id: UUID | None = None
    reason: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=5000)
    status: AppointmentStatus | None = None

    _blank = field_validator("reason", "notes", mode="before")(_blank_to_none)


class CancelIn(BaseModel):
    cancelled_reason: str | None = Field(default=None, max_length=255)

    _blank = field_validator("cancelled_reason", mode="before")(_blank_to_none)


class PersonRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    first_name: str
    last_name: str


class PatientRef(PersonRef):
    phone: str | None = None


class AppointmentOut(BaseModel):
    id: UUID
    patient: PatientRef
    doctor: PersonRef
    start_time: datetime
    end_time: datetime
    status: AppointmentStatus
    reason: str | None = None
    notes: str | None = None
    cancelled_reason: str | None = None


class AvailabilitySlot(BaseModel):
    start_time: datetime
    end_time: datetime


class AvailabilityOut(BaseModel):
    date: str
    timezone: str
    closed: bool
    slots: list[AvailabilitySlot]