from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models.billing import InvoiceStatus, PaymentMethod
from app.schemas.common import Money


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


class CustomItemIn(BaseModel):
    description: str = Field(min_length=1, max_length=255)
    quantity: int = Field(ge=1, le=1000)
    unit_price: Money


class InvoiceCreate(BaseModel):
    patient_id: UUID
    treatment_ids: list[UUID] = []
    custom_items: list[CustomItemIn] = []
    discount: Money = Decimal("0.00")
    due_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)

    _blank = field_validator("notes", mode="before")(_blank_to_none)


class InvoiceUpdate(BaseModel):
    discount: Money | None = None
    due_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)
    custom_items: list[CustomItemIn] | None = None

    _blank = field_validator("notes", mode="before")(_blank_to_none)


class PaymentIn(BaseModel):
    amount: Money
    method: PaymentMethod
    reference: str | None = Field(default=None, max_length=100)
    paid_at: datetime | None = None

    _blank = field_validator("reference", mode="before")(_blank_to_none)

    @field_validator("amount")
    @classmethod
    def _positive(cls, value):
        if value <= 0:
            raise ValueError("Must be greater than 0")
        return value


class VoidIn(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class InvoiceItemOut(BaseModel):
    id: UUID
    patient_treatment_id: UUID | None = None
    description: str
    quantity: int
    unit_price: Money
    line_total: Money


class PaymentOut(BaseModel):
    id: UUID
    amount: Money
    method: PaymentMethod
    reference: str | None = None
    paid_at: datetime


class InvoiceOut(BaseModel):
    id: UUID
    invoice_number: str
    patient_id: UUID
    status: InvoiceStatus
    items: list[InvoiceItemOut]
    subtotal: Money
    discount: Money
    total: Money
    paid_amount: Money
    balance: Money
    issued_at: datetime | None = None
    due_date: date | None = None
    notes: str | None = None
    payments: list[PaymentOut]