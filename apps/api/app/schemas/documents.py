from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.document import DocumentType, IndexStatus


class DocumentOut(BaseModel):
    id: UUID
    patient_id: UUID
    type: DocumentType
    title: str
    mime_type: str
    size_bytes: int
    index_status: IndexStatus
    created_at: datetime