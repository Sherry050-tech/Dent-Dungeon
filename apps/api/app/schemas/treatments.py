from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.dental import fdi
from app.models.treatment import TreatmentStatus
from app.schemas.common import Money


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


class TreatmentCreate(BaseModel):
    catalog_id: UUID
    doctor_id: UUID
    appointment_id: UUID | None = None
    tooth_case_id: UUID | None = None
    tooth_number: int | None = None
    surfaces: str | None = None
    price: Money | None = None
    discount: Money = Decimal("0.00")
    notes: str | None = Field(default=None, max_length=5000)

    _blank = field_validator("notes", mode="before")(_blank_to_none)

    @field_validator("tooth_number")
    @classmethod
    def _tooth(cls, value):
        if value is None:
            return None
        if not fdi.is_valid_tooth_number(value):
            raise ValueError("Use a valid FDI tooth number, for example 36")
        return value

    @field_validator("surfaces")
    @classmethod
    def _surfaces(cls, value, info):
        tooth = info.data.get("tooth_number")
        if value is None:
            return None
        if tooth is None:
            raise ValueError("Surfaces need a tooth_number")
        try:
            return fdi.normalize_surfaces(tooth, value)
        except fdi.FdiError as exc:
            raise ValueError(str(exc))


class TreatmentUpdate(BaseModel):
    doctor_id: UUID | None = None
    appointment_id: UUID | None = None
    tooth_case_id: UUID | None = None
    tooth_number: int | None = None
    surfaces: str | None = None
    price: Money | None = None
    discount: Money | None = None
    status: TreatmentStatus | None = None
    notes: str | None = Field(default=None, max_length=5000)

    _blank = field_validator("notes", mode="before")(_blank_to_none)

    @field_validator("tooth_number")
    @classmethod
    def _tooth(cls, value):
        if value is None:
            return None
        if not fdi.is_valid_tooth_number(value):
            raise ValueError("Use a valid FDI tooth number, for example 36")
        return value


class CatalogRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    code: str
    name: str


class DoctorRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    first_name: str
    last_name: str


class TreatmentOut(BaseModel):
    id: UUID
    patient_id: UUID
    catalog: CatalogRef
    doctor: DoctorRef
    appointment_id: UUID | None = None
    tooth_case_id: UUID | None = None
    tooth_number: int | None = None
    surfaces: str | None = None
    status: TreatmentStatus
    price: Money
    discount: Money
    net_price: Money
    notes: str | None = None
    performed_at: datetime | None = None
    created_at: datetime