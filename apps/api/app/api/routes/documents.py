import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from fastapi.responses import Response as RawResponse
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, require_admin
from app.core.database import get_db
from app.models.core import User
from app.models.document import DocumentType
from app.schemas.documents import DocumentOut
from app.services import document_service, file_storage

router = APIRouter(tags=["documents"])


@router.get("/patients/{patient_id}/documents", response_model=list[DocumentOut])
def list_documents(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                   type: DocumentType | None = Query(None)):
    rows = document_service.list_documents(db, user.clinic_id, patient_id, type)
    return [DocumentOut.model_validate(r, from_attributes=True) for r in rows]


@router.post("/patients/{patient_id}/documents", response_model=DocumentOut, status_code=201)
async def upload_document(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                          file: UploadFile = File(...), type: DocumentType = Form(...),
                          title: str = Form(..., min_length=1, max_length=200)):
    content = await file.read()
    doc = document_service.upload_document(db, user, patient_id, content, file.filename or "", type, title)
    return DocumentOut.model_validate(doc, from_attributes=True)


@router.get("/documents/{document_id}/download")
def download_document(document_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    doc = document_service.get_document(db, user.clinic_id, document_id)
    content = file_storage.read_file(doc.file_path)
    return RawResponse(content=content, media_type=doc.mime_type,
                       headers={"Content-Disposition": f'attachment; filename="{doc.title}"'})


@router.delete("/documents/{document_id}", status_code=204)
def delete_document(document_id: uuid.UUID, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    document_service.delete_document(db, admin, document_id)
    return Response(status_code=204)