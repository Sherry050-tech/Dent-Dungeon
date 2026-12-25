"""Billing: invoices, their line items and payments. Every write that touches money runs inside
one transaction so totals, paid_amount and status can never drift apart."""
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import delete as sa_delete, func, select, update
from sqlalchemy.orm import Session

from app.api.pagination import PageParams
from app.core.errors import ApiError
from app.models.billing import Invoice, InvoiceItem, InvoiceStatus, Payment
from app.models.catalog import TreatmentCatalog
from app.models.core import Clinic, User
from app.models.patient import Patient
from app.models.treatment import PatientTreatment, TreatmentStatus
from app.schemas.billing import InvoiceCreate, InvoiceUpdate, PaymentIn
from app.services import audit_service

_PAYABLE = (InvoiceStatus.issued, InvoiceStatus.partially_paid)


def _next_invoice_number(db: Session, clinic_id: uuid.UUID) -> str:
    year = datetime.now(timezone.utc).year
    number = db.execute(
        update(Clinic).where(Clinic.id == clinic_id)
        .values(last_invoice_number=Clinic.last_invoice_number + 1)
        .returning(Clinic.last_invoice_number)
        .execution_options(synchronize_session=False)
    ).scalar_one()
    return f"INV-{year}-{number:06d}"


def get_invoice(db: Session, clinic_id: uuid.UUID, invoice_id: uuid.UUID) -> Invoice:
    inv = db.scalar(select(Invoice).where(Invoice.id == invoice_id, Invoice.clinic_id == clinic_id))
    if inv is None:
        raise ApiError(404, "NOT_FOUND", "Invoice not found")
    return inv


def _items(db: Session, invoice_id: uuid.UUID) -> list[InvoiceItem]:
    return list(db.scalars(select(InvoiceItem).where(InvoiceItem.invoice_id == invoice_id)).all())


def _payments(db: Session, invoice_id: uuid.UUID) -> list[Payment]:
    return list(db.scalars(select(Payment).where(Payment.invoice_id == invoice_id).order_by(Payment.paid_at)).all())


def to_out(db: Session, inv: Invoice) -> dict:
    return {"id": inv.id, "invoice_number": inv.invoice_number, "patient_id": inv.patient_id, "status": inv.status,
            "items": _items(db, inv.id), "subtotal": inv.subtotal, "discount": inv.discount, "total": inv.total,
            "paid_amount": inv.paid_amount, "balance": inv.total - inv.paid_amount, "issued_at": inv.issued_at,
            "due_date": inv.due_date, "notes": inv.notes, "payments": _payments(db, inv.id)}


def list_invoices(db: Session, clinic_id: uuid.UUID, *, status=None, patient_id=None, page: PageParams):
    cond = [Invoice.clinic_id == clinic_id]
    if status is not None:
        cond.append(Invoice.status == status)
    if patient_id is not None:
        cond.append(Invoice.patient_id == patient_id)
    total = db.scalar(select(func.count()).select_from(Invoice).where(*cond)) or 0
    rows = db.scalars(select(Invoice).where(*cond).order_by(Invoice.created_at.desc())
                      .offset(page.offset).limit(page.limit)).all()
    return list(rows), total


def _build_items(db: Session, user: User, patient_id: uuid.UUID, data: InvoiceCreate) -> list[InvoiceItem]:
    items = []
    for t_id in data.treatment_ids:
        t = db.scalar(select(PatientTreatment).where(PatientTreatment.id == t_id, PatientTreatment.clinic_id == user.clinic_id,
                                                      PatientTreatment.patient_id == patient_id))
        if t is None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"treatment_ids": f"Treatment {t_id} not found"})
        if t.status != TreatmentStatus.completed:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"treatment_ids": "Only completed treatments can be billed"})
        already_billed = db.scalar(select(InvoiceItem.id).where(InvoiceItem.clinic_id == user.clinic_id,
                                                                InvoiceItem.patient_treatment_id == t.id))
        if already_billed is not None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"treatment_ids": "This treatment is already on an invoice"})
        catalog = db.get(TreatmentCatalog, t.catalog_id)
        desc = f"{catalog.name} ({catalog.code})" if catalog else "Treatment"
        net = t.price - t.discount
        items.append(InvoiceItem(clinic_id=user.clinic_id, patient_treatment_id=t.id, description=desc,
                                 quantity=1, unit_price=net, line_total=net))
    for custom in data.custom_items:
        line_total = custom.unit_price * custom.quantity
        items.append(InvoiceItem(clinic_id=user.clinic_id, patient_treatment_id=None, description=custom.description,
                                 quantity=custom.quantity, unit_price=custom.unit_price, line_total=line_total))
    if not items:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error",
                       {"treatment_ids": "Add at least one treatment or custom item"})
    return items


def create_invoice(db: Session, user: User, data: InvoiceCreate) -> Invoice:
    if db.scalar(select(Patient.id).where(Patient.id == data.patient_id, Patient.clinic_id == user.clinic_id,
                                          Patient.deleted_at.is_(None))) is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")

    items = _build_items(db, user, data.patient_id, data)
    subtotal = sum((i.line_total for i in items), Decimal("0.00"))
    if data.discount > subtotal:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"discount": "Cannot exceed the subtotal"})
    total = subtotal - data.discount

    inv = Invoice(clinic_id=user.clinic_id, invoice_number=_next_invoice_number(db, user.clinic_id),
                 patient_id=data.patient_id, status=InvoiceStatus.draft, subtotal=subtotal, discount=data.discount,
                 total=total, paid_amount=Decimal("0.00"), due_date=data.due_date, notes=data.notes, created_by=user.id)
    db.add(inv)
    db.flush()
    for item in items:
        item.invoice_id = inv.id
        db.add(item)
    audit_service.record(db, user, "invoice.create", "invoice", inv.id, {"invoice_number": inv.invoice_number})
    db.commit()
    db.refresh(inv)
    return inv


def update_invoice(db: Session, user: User, invoice_id: uuid.UUID, data: InvoiceUpdate) -> Invoice:
    inv = get_invoice(db, user.clinic_id, invoice_id)
    if inv.status != InvoiceStatus.draft:
        raise ApiError(400, "INVOICE_LOCKED", "Only a draft invoice can be edited")

    changes = data.model_dump(exclude_unset=True)
    if "custom_items" in changes:
        db.execute(sa_delete(InvoiceItem).where(InvoiceItem.invoice_id == inv.id, InvoiceItem.patient_treatment_id.is_(None)))
        for custom in data.custom_items or []:
            line_total = custom.unit_price * custom.quantity
            db.add(InvoiceItem(clinic_id=user.clinic_id, invoice_id=inv.id, patient_treatment_id=None,
                               description=custom.description, quantity=custom.quantity,
                               unit_price=custom.unit_price, line_total=line_total))
        db.flush()

    subtotal = sum((i.line_total for i in _items(db, inv.id)), Decimal("0.00"))
    discount = changes.get("discount", inv.discount)
    if discount > subtotal:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"discount": "Cannot exceed the subtotal"})
    inv.subtotal = subtotal
    inv.discount = discount
    inv.total = subtotal - discount
    if "due_date" in changes:
        inv.due_date = changes["due_date"]
    if "notes" in changes:
        inv.notes = changes["notes"]

    audit_service.record(db, user, "invoice.update", "invoice", inv.id, {"fields": sorted(changes)})
    db.commit()
    db.refresh(inv)
    return inv


def issue_invoice(db: Session, user: User, invoice_id: uuid.UUID) -> Invoice:
    inv = get_invoice(db, user.clinic_id, invoice_id)
    if inv.status != InvoiceStatus.draft:
        raise ApiError(400, "INVOICE_NOT_PAYABLE", "Only a draft invoice can be issued")
    inv.status = InvoiceStatus.issued
    inv.issued_at = datetime.now(timezone.utc)
    audit_service.record(db, user, "invoice.issue", "invoice", inv.id)
    db.commit()
    db.refresh(inv)
    return inv


def record_payment(db: Session, user: User, invoice_id: uuid.UUID, data: PaymentIn) -> Invoice:
    # Row-level lock: two simultaneous payment requests must not both read the same balance and
    # both believe there is room, which could overpay the invoice. Same technique as the
    # per-clinic patient/invoice number counters elsewhere in this codebase.
    inv = db.scalar(select(Invoice).where(Invoice.id == invoice_id, Invoice.clinic_id == user.clinic_id)
                    .with_for_update())
    if inv is None:
        raise ApiError(404, "NOT_FOUND", "Invoice not found")
    if inv.status not in _PAYABLE:
        raise ApiError(400, "INVOICE_NOT_PAYABLE", f"Cannot record a payment on a {inv.status.value} invoice")
    balance = inv.total - inv.paid_amount
    if data.amount > balance:
        raise ApiError(400, "OVERPAYMENT", f"Amount exceeds the remaining balance of {balance}",
                       {"amount": f"Cannot exceed the remaining balance of {balance}"})

    payment = Payment(clinic_id=user.clinic_id, invoice_id=inv.id, amount=data.amount, method=data.method,
                      reference=data.reference, received_by=user.id,
                      **({"paid_at": data.paid_at} if data.paid_at else {}))
    db.add(payment)
    inv.paid_amount = inv.paid_amount + data.amount
    inv.status = InvoiceStatus.paid if inv.paid_amount == inv.total else InvoiceStatus.partially_paid
    audit_service.record(db, user, "invoice.payment", "invoice", inv.id, {"amount": str(data.amount)})
    db.commit()
    db.refresh(inv)
    return inv


def void_invoice(db: Session, user: User, invoice_id: uuid.UUID, reason: str) -> Invoice:
    inv = get_invoice(db, user.clinic_id, invoice_id)
    if inv.status == InvoiceStatus.void:
        raise ApiError(400, "INVOICE_NOT_PAYABLE", "Invoice is already void")
    inv.status = InvoiceStatus.void
    inv.void_reason = reason
    audit_service.record(db, user, "invoice.void", "invoice", inv.id, {"reason": reason})
    db.commit()
    db.refresh(inv)
    return inv