import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, require_admin
from app.api.pagination import PageParams, page_params
from app.core.database import get_db
from app.models.core import User
from app.schemas.catalog import CatalogCreate, CatalogOut, CatalogUpdate, StarterPackResult
from app.schemas.common import Paginated
from app.services import catalog_service

router = APIRouter(prefix="/treatment-catalog", tags=["treatment catalog"])


@router.get("", response_model=Paginated[CatalogOut])
def list_catalog(user: CurrentUser, db: Session = Depends(get_db), search: str | None = Query(None, max_length=100),
                 category: str | None = Query(None, max_length=80), is_active: bool | None = None,
                 page: PageParams = Depends(page_params)):
    rows, total = catalog_service.list_items(db, user.clinic_id, search=search, category=category,
                                             is_active=is_active, page=page)
    return Paginated[CatalogOut](items=[CatalogOut.model_validate(r) for r in rows],
                                 total=total, page=page.page, limit=page.limit)


@router.post("", response_model=CatalogOut, status_code=201)
def create_item(payload: CatalogCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return catalog_service.create_item(db, admin, payload)


@router.post("/starter-pack", response_model=StarterPackResult)
def starter_pack(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return catalog_service.add_starter_pack(db, admin)


@router.patch("/{item_id}", response_model=CatalogOut)
def update_item(item_id: uuid.UUID, payload: CatalogUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return catalog_service.update_item(db, admin, item_id, payload)