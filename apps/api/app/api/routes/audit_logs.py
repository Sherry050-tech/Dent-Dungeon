import uuid

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.api.pagination import PageParams, page_params
from app.core.database import get_db
from app.models.core import User
from app.schemas.audit import AuditEntryOut, AuditUser
from app.schemas.common import Paginated
from app.services import audit_service

router = APIRouter(prefix="/audit-logs", tags=["audit"])


@router.get("", response_model=Paginated[AuditEntryOut])
def list_audit_logs(admin: User = Depends(require_admin), db: Session = Depends(get_db),
                    user_id: uuid.UUID | None = None, entity_type: str | None = Query(None, max_length=50),
                    action: str | None = Query(None, max_length=50),
                    start: AwareDatetime | None = Query(None, alias="from"),
                    end: AwareDatetime | None = Query(None, alias="to"),
                    page: PageParams = Depends(page_params)):
    rows, total = audit_service.list_entries(db, admin.clinic_id, user_id=user_id, entity_type=entity_type,
                                             action=action, start=start, end=end, offset=page.offset, limit=page.limit)
    items = [AuditEntryOut(id=log.id, created_at=log.created_at, action=log.action, entity_type=log.entity_type,
                           entity_id=log.entity_id, details=log.details or {},
                           user=AuditUser(id=u.id, first_name=u.first_name, last_name=u.last_name) if u else None)
             for log, u in rows]
    return Paginated[AuditEntryOut](items=items, total=total, page=page.page, limit=page.limit)