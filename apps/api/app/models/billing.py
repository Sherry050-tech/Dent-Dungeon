import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (CheckConstraint, Column, Date, Enum, ForeignKey, ForeignKeyConstraint, Index, Integer,
                        Numeric, String, Text, UniqueConstraint)
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.types import UTCDateTime


class InvoiceStatus(str, enum.Enum):
    draft = "draft"
    issued = "issued"
    partially_paid = "partially_paid"
    paid = "paid"
    void = "void"


class PaymentMethod(str, enum.Enum):
    cash = "cash"
    card = "card"
    bank_transfer = "bank_transfer"
    mobile_wallet = "mobile_wallet"
    other = "other"


def _now():
    return datetime.now(timezone.utc)


class Invoice(Base):
    __tablename__ = "invoices"
    __table_args__ = (
        UniqueConstraint("clinic_id", "id", name="uq_invoices_clinic_id_id"),
        UniqueConstraint("clinic_id", "invoice_number", name="uq_invoices_clinic_number"),
        CheckConstraint("total >= 0 AND subtotal >= 0 AND discount >= 0", name="ck_invoice_amounts_nonneg"),
        CheckConstraint("paid_amount >= 0 AND paid_amount <= total", name="ck_invoice_paid_within_total"),
        ForeignKeyConstraint(["clinic_id", "patient_id"], ["patients.clinic_id", "patients.id"], name="fk_inv_clinic_patient"),
        ForeignKeyConstraint(["clinic_id", "created_by"], ["users.clinic_id", "users.id"], name="fk_inv_clinic_created_by"),
        Index("ix_inv_clinic_patient", "clinic_id", "patient_id"),
        Index("ix_inv_clinic_status", "clinic_id", "status"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False)
    invoice_number = Column(String(30), nullable=False)
    patient_id = Column(UUID(as_uuid=True), nullable=False)
    status = Column(Enum(InvoiceStatus, name="invoice_status"), nullable=False, default=InvoiceStatus.draft)
    subtotal = Column(Numeric(12, 2), nullable=False, default=0)
    discount = Column(Numeric(12, 2), nullable=False, default=0)
    total = Column(Numeric(12, 2), nullable=False, default=0)
    paid_amount = Column(Numeric(12, 2), nullable=False, default=0)
    issued_at = Column(UTCDateTime, nullable=True)
    due_date = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)
    void_reason = Column(Text, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)
    updated_at = Column(UTCDateTime, nullable=False, default=_now, onupdate=_now)


class InvoiceItem(Base):
    __tablename__ = "invoice_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_item_quantity_positive"),
        CheckConstraint("unit_price >= 0 AND line_total >= 0", name="ck_item_amounts_nonneg"),
        ForeignKeyConstraint(["clinic_id", "invoice_id"], ["invoices.clinic_id", "invoices.id"], name="fk_item_clinic_invoice"),
        ForeignKeyConstraint(["clinic_id", "patient_treatment_id"], ["patient_treatments.clinic_id", "patient_treatments.id"], name="fk_item_clinic_treatment"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), nullable=False)
    invoice_id = Column(UUID(as_uuid=True), nullable=False)
    patient_treatment_id = Column(UUID(as_uuid=True), nullable=True)
    description = Column(String(255), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)
    unit_price = Column(Numeric(12, 2), nullable=False)
    line_total = Column(Numeric(12, 2), nullable=False)


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_payment_amount_positive"),
        ForeignKeyConstraint(["clinic_id", "invoice_id"], ["invoices.clinic_id", "invoices.id"], name="fk_pay_clinic_invoice"),
        ForeignKeyConstraint(["clinic_id", "received_by"], ["users.clinic_id", "users.id"], name="fk_pay_clinic_received_by"),
        Index("ix_pay_clinic_invoice", "clinic_id", "invoice_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clinic_id = Column(UUID(as_uuid=True), nullable=False)
    invoice_id = Column(UUID(as_uuid=True), nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)
    method = Column(Enum(PaymentMethod, name="payment_method"), nullable=False)
    reference = Column(String(100), nullable=True)
    paid_at = Column(UTCDateTime, nullable=False, default=_now)
    received_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, default=_now)