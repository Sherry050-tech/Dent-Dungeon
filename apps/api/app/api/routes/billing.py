import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, require_admin
from app.api.pagination import PageParams, page_params
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.billing import InvoiceStatus
from app.models.core import User, UserRole
from app.schemas.billing import InvoiceCreate, InvoiceOut, InvoiceUpdate, PaymentIn, VoidIn
from app.schemas.common import Paginated
from app.services import billing_service

router = APIRouter(tags=["billing"])


def _require_billing_role(user: User) -> None:
    if user.role == UserRole.doctor:
        raise ApiError(403, "FORBIDDEN", "Doctors do not have access to billing")


def _out(db, inv) -> InvoiceOut:
    return InvoiceOut.model_validate(billing_service.to_out(db, inv), from_attributes=True)


@router.get("/invoices", response_model=Paginated[InvoiceOut])
def list_invoices(user: CurrentUser, db: Session = Depends(get_db), status: InvoiceStatus | None = None,
                  patient_id: uuid.UUID | None = None, page: PageParams = Depends(page_params)):
    _require_billing_role(user)
    rows, total = billing_service.list_invoices(db, user.clinic_id, status=status, patient_id=patient_id, page=page)
    return Paginated[InvoiceOut](items=[_out(db, r) for r in rows], total=total, page=page.page, limit=page.limit)


@router.post("/invoices", response_model=InvoiceOut, status_code=201)
def create_invoice(payload: InvoiceCreate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_billing_role(user)
    return _out(db, billing_service.create_invoice(db, user, payload))


@router.get("/invoices/{invoice_id}", response_model=InvoiceOut)
def get_invoice(invoice_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    _require_billing_role(user)
    return _out(db, billing_service.get_invoice(db, user.clinic_id, invoice_id))


@router.patch("/invoices/{invoice_id}", response_model=InvoiceOut)
def update_invoice(invoice_id: uuid.UUID, payload: InvoiceUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_billing_role(user)
    return _out(db, billing_service.update_invoice(db, user, invoice_id, payload))


@router.post("/invoices/{invoice_id}/issue", response_model=InvoiceOut)
def issue_invoice(invoice_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    _require_billing_role(user)
    return _out(db, billing_service.issue_invoice(db, user, invoice_id))


@router.post("/invoices/{invoice_id}/payments", response_model=InvoiceOut)
def record_payment(invoice_id: uuid.UUID, payload: PaymentIn, user: CurrentUser, db: Session = Depends(get_db)):
    _require_billing_role(user)
    return _out(db, billing_service.record_payment(db, user, invoice_id, payload))


@router.post("/invoices/{invoice_id}/void", response_model=InvoiceOut)
def void_invoice(invoice_id: uuid.UUID, payload: VoidIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return _out(db, billing_service.void_invoice(db, admin, invoice_id, payload.reason))


@router.get("/patients/{patient_id}/invoices", response_model=Paginated[InvoiceOut])
def patient_invoices(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                     page: PageParams = Depends(page_params)):
    _require_billing_role(user)
    rows, total = billing_service.list_invoices(db, user.clinic_id, patient_id=patient_id, page=page)
    return Paginated[InvoiceOut](items=[_out(db, r) for r in rows], total=total, page=page.page, limit=page.limit)