import re
from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.patient import Gender

_PHONE_RE = re.compile(r"[0-9+()\-\s]{7,20}")
_TEXT_MAX = 5000


def _trim(value):
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


def _not_null(value):
    if value is None:
        raise ValueError("This field cannot be empty")
    return _trim(value)


def normalize_phone(value):
    """"0300-123 4567" -> "03001234567". Keeps an optional leading +. Empty or null means no phone."""
    if value is None:
        return None
    value = value.strip()
    if value == "":
        return None
    if not _PHONE_RE.fullmatch(value):
        raise ValueError("Use digits, spaces, + - and brackets only (7 to 20 characters)")
    cleaned = re.sub(r"[\s\-()]", "", value)
    digits = cleaned[1:] if cleaned.startswith("+") else cleaned
    if not digits.isdigit() or not 7 <= len(digits) <= 15:
        raise ValueError("Enter a valid phone number (7 to 15 digits, + only at the start)")
    return cleaned


def _check_dob(value):
    if value is None:
        return None
    if value > date.today():
        raise ValueError("Date of birth cannot be in the future")
    if value < date(1900, 1, 1):
        raise ValueError("Date of birth cannot be before 1900")
    return value


_TEXT_FIELDS = ("allergies", "medical_history", "medications", "notes", "emergency_contact_name")
_PHONE_FIELDS = ("phone", "emergency_contact_phone")


class PatientCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    gender: Gender | None = None
    date_of_birth: date | None = None
    phone: str | None = None
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = None
    allergies: str | None = Field(default=None, max_length=_TEXT_MAX)
    medical_history: str | None = Field(default=None, max_length=_TEXT_MAX)
    medications: str | None = Field(default=None, max_length=_TEXT_MAX)
    notes: str | None = Field(default=None, max_length=_TEXT_MAX)
    confirm_duplicate: bool = False

    _names = field_validator("first_name", "last_name", mode="before")(_trim)
    _phones = field_validator(*_PHONE_FIELDS, mode="before")(normalize_phone)
    _texts = field_validator(*_TEXT_FIELDS, mode="before")(_blank_to_none)
    _dob = field_validator("date_of_birth")(_check_dob)


class PatientUpdate(BaseModel):
    """Partial update. Null or an empty string clears an optional field; the two names cannot be cleared."""

    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    last_name: str | None = Field(default=None, min_length=1, max_length=80)
    gender: Gender | None = None
    date_of_birth: date | None = None
    phone: str | None = None
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = None
    allergies: str | None = Field(default=None, max_length=_TEXT_MAX)
    medical_history: str | None = Field(default=None, max_length=_TEXT_MAX)
    medications: str | None = Field(default=None, max_length=_TEXT_MAX)
    notes: str | None = Field(default=None, max_length=_TEXT_MAX)

    _names = field_validator("first_name", "last_name", mode="before")(_not_null)
    _phones = field_validator(*_PHONE_FIELDS, mode="before")(normalize_phone)
    _texts = field_validator(*_TEXT_FIELDS, mode="before")(_blank_to_none)
    _dob = field_validator("date_of_birth")(_check_dob)


class PatientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    clinic_id: UUID
    patient_number: str
    first_name: str
    last_name: str
    gender: Gender | None = None
    date_of_birth: date | None = None
    phone: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    allergies: str | None = None
    medical_history: str | None = None
    medications: str | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class PatientListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    patient_number: str
    first_name: str
    last_name: str
    phone: str | None = None
    date_of_birth: date | None = None
    gender: Gender | None = None
    last_visit: datetime | None = None
    next_appointment: datetime | None = None


class PatientSummary(BaseModel):
    patient: PatientOut
    upcoming_appointments: list[Any] = []
    active_treatments: list[Any] = []