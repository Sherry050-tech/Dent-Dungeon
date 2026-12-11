"""The clinic's price list."""
import uuid
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.pagination import PageParams
from app.core.errors import ApiError
from app.models.catalog import TreatmentCatalog
from app.models.core import User
from app.schemas.catalog import CatalogCreate, CatalogUpdate
from app.services import audit_service
from app.services.catalog_starter import STARTER_PACK


def _code_taken() -> ApiError:
    return ApiError(409, "CATALOG_CODE_TAKEN", "This treatment code is already used",
                    {"code": "This treatment code is already used"})


def get_item(db: Session, clinic_id: uuid.UUID, item_id: uuid.UUID) -> TreatmentCatalog:
    item = db.scalar(select(TreatmentCatalog).where(TreatmentCatalog.id == item_id, TreatmentCatalog.clinic_id == clinic_id))
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Treatment not found")
    return item


def _code_exists(db: Session, clinic_id: uuid.UUID, code: str, exclude_id: uuid.UUID | None = None) -> bool:
    cond = [TreatmentCatalog.clinic_id == clinic_id, TreatmentCatalog.code == code]
    if exclude_id is not None:
        cond.append(TreatmentCatalog.id != exclude_id)
    return db.scalar(select(TreatmentCatalog.id).where(*cond)) is not None


def list_items(db: Session, clinic_id: uuid.UUID, *, search: str | None, category: str | None,
               is_active: bool | None, page: PageParams) -> tuple[list[TreatmentCatalog], int]:
    cond = [TreatmentCatalog.clinic_id == clinic_id]
    if search:
        like = "%" + search.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        cond.append(or_(func.lower(TreatmentCatalog.name).like(like, escape="\\"),
                        func.lower(TreatmentCatalog.code).like(like, escape="\\")))
    if category:
        cond.append(TreatmentCatalog.category == category)
    if is_active is not None:
        cond.append(TreatmentCatalog.is_active == is_active)
    total = db.scalar(select(func.count()).select_from(TreatmentCatalog).where(*cond)) or 0
    rows = db.scalars(select(TreatmentCatalog).where(*cond)
                      .order_by(func.coalesce(TreatmentCatalog.category, ""), TreatmentCatalog.name, TreatmentCatalog.id)
                      .offset(page.offset).limit(page.limit)).all()
    return list(rows), total


def create_item(db: Session, user: User, data: CatalogCreate) -> TreatmentCatalog:
    if _code_exists(db, user.clinic_id, data.code):
        raise _code_taken()
    item = TreatmentCatalog(clinic_id=user.clinic_id, **data.model_dump())
    db.add(item)
    try:
        db.flush()
        audit_service.record(db, user, "catalog.create", "catalog", item.id, {"code": item.code})
        db.commit()
    except IntegrityError:  # the same code created twice at the same moment
        db.rollback()
        raise _code_taken()
    db.refresh(item)
    return item


def update_item(db: Session, user: User, item_id: uuid.UUID, data: CatalogUpdate) -> TreatmentCatalog:
    item = get_item(db, user.clinic_id, item_id)
    changes = data.model_dump(exclude_unset=True)
    if "code" in changes and _code_exists(db, user.clinic_id, changes["code"], exclude_id=item.id):
        raise _code_taken()
    if changes:
        for field, value in changes.items():
            setattr(item, field, value)
        audit_service.record(db, user, "catalog.update", "catalog", item.id, {"fields": sorted(changes)})
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise _code_taken()
        db.refresh(item)
    return item


def add_starter_pack(db: Session, user: User) -> dict:
    """Adds the common treatments that this clinic does not have yet (matched by code). Safe to repeat."""
    existing = set(db.scalars(select(TreatmentCatalog.code).where(TreatmentCatalog.clinic_id == user.clinic_id)).all())
    created = 0
    for code, name, category, price, minutes in STARTER_PACK:
        if code in existing:
            continue
        db.add(TreatmentCatalog(clinic_id=user.clinic_id, code=code, name=name, category=category,
                                default_price=Decimal(price), default_duration_min=minutes, is_active=True))
        created += 1
    skipped = len(STARTER_PACK) - created
    audit_service.record(db, user, "catalog.starter_pack", "catalog", None, {"created": created, "skipped": skipped})
    db.commit()
    return {"created": created, "skipped": skipped}