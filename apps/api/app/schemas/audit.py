from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class AuditUser(BaseModel):
    id: UUID
    first_name: str
    last_name: str


class AuditEntryOut(BaseModel):
    id: UUID
    created_at: datetime
    user: AuditUser | None = None
    action: str
    entity_type: str | None = None
    entity_id: UUID | None = None
    details: dict[str, Any] = {}