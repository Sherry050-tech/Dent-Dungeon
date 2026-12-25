import uuid
from datetime import date as date_type

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from fastapi.responses import Response as RawResponse
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.core import User, UserRole
from app.models.patient_image import ImageType
from app.schemas.images import ImageOut, ImageUpdate, parse_tooth_numbers
from app.services import file_storage, image_service

router = APIRouter(tags=["images"])


def _require_write(user: User) -> None:
    if user.role == UserRole.receptionist:
        raise ApiError(403, "FORBIDDEN", "Receptionists can view images but not change them")


@router.get("/patients/{patient_id}/images", response_model=list[ImageOut])
def list_images(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                image_type: ImageType | None = Query(None), tooth_number: int | None = Query(None)):
    rows = image_service.list_images(db, user.clinic_id, patient_id, image_type, tooth_number)
    return [ImageOut.model_validate(image_service.to_out(db, r), from_attributes=True) for r in rows]


@router.post("/patients/{patient_id}/images", response_model=ImageOut, status_code=201)
async def upload_image(patient_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db),
                       file: UploadFile = File(...), image_type: ImageType = Form(...),
                       tooth_numbers: str | None = Form(None), tooth_case_id: uuid.UUID | None = Form(None),
                       taken_at: date_type | None = Form(None), notes: str | None = Form(None)):
    _require_write(user)
    try:
        teeth = parse_tooth_numbers(tooth_numbers)
    except ValueError as exc:
        raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"tooth_numbers": str(exc)})
    image = image_service.upload_image(db, user, patient_id, await file.read(), file.filename or "",
                                       image_type, teeth, tooth_case_id, taken_at, notes)
    return ImageOut.model_validate(image_service.to_out(db, image), from_attributes=True)


@router.get("/images/{image_id}/file")
def get_image_file(image_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    image = image_service.get_image(db, user.clinic_id, image_id)
    content = file_storage.read_file(image.file_path)
    return RawResponse(content=content, media_type=image.mime_type)


@router.patch("/images/{image_id}", response_model=ImageOut)
def update_image(image_id: uuid.UUID, payload: ImageUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    image = image_service.update_image(db, user, image_id, payload)
    return ImageOut.model_validate(image_service.to_out(db, image), from_attributes=True)


@router.delete("/images/{image_id}", status_code=204)
def delete_image(image_id: uuid.UUID, user: CurrentUser, db: Session = Depends(get_db)):
    _require_write(user)
    image_service.delete_image(db, user, image_id)
    return Response(status_code=204)