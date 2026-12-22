import uuid
from datetime import date

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.core import User
from app.models.patient import Patient
from app.models.patient_image import ImageType, PatientImage, PatientImageTooth
from app.schemas.images import ImageUpdate
from app.services import audit_service, file_storage


def _patient_exists(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> None:
    if db.scalar(select(Patient.id).where(Patient.id == patient_id, Patient.clinic_id == clinic_id,
                                          Patient.deleted_at.is_(None))) is None:
        raise ApiError(404, "NOT_FOUND", "Patient not found")


def _teeth_for(db: Session, image_id: uuid.UUID) -> list[int]:
    return sorted(db.scalars(select(PatientImageTooth.tooth_number).where(PatientImageTooth.image_id == image_id)).all())


def to_out(db: Session, image: PatientImage) -> dict:
    return {"id": image.id, "patient_id": image.patient_id, "tooth_case_id": image.tooth_case_id,
            "image_type": image.image_type, "teeth": _teeth_for(db, image.id), "taken_at": image.taken_at,
            "notes": image.notes, "created_at": image.created_at}


def list_images(db: Session, clinic_id: uuid.UUID, patient_id: uuid.UUID, image_type: ImageType | None,
               tooth_number: int | None) -> list[PatientImage]:
    _patient_exists(db, clinic_id, patient_id)
    cond = [PatientImage.clinic_id == clinic_id, PatientImage.patient_id == patient_id]
    if image_type is not None:
        cond.append(PatientImage.image_type == image_type)
    if tooth_number is not None:
        tagged_ids = select(PatientImageTooth.image_id).where(
            PatientImageTooth.clinic_id == clinic_id, PatientImageTooth.patient_id == patient_id,
            PatientImageTooth.tooth_number == tooth_number)
        cond.append(PatientImage.id.in_(tagged_ids))
    return list(db.scalars(select(PatientImage).where(*cond).order_by(PatientImage.created_at.desc())).all())


def get_image(db: Session, clinic_id: uuid.UUID, image_id: uuid.UUID) -> PatientImage:
    image = db.scalar(select(PatientImage).where(PatientImage.id == image_id, PatientImage.clinic_id == clinic_id))
    if image is None:
        raise ApiError(404, "NOT_FOUND", "Image not found")
    return image


def upload_image(db: Session, user: User, patient_id: uuid.UUID, content: bytes, filename: str,
                 image_type: ImageType, tooth_numbers: list[int], tooth_case_id: uuid.UUID | None,
                 taken_at: date | None, notes: str | None) -> PatientImage:
    _patient_exists(db, user.clinic_id, patient_id)
    if tooth_case_id is not None:
        from app.models.tooth_case import ToothCase
        if db.scalar(select(ToothCase.id).where(ToothCase.id == tooth_case_id, ToothCase.clinic_id == user.clinic_id,
                                                ToothCase.patient_id == patient_id)) is None:
            raise ApiError(422, "VALIDATION_ERROR", "Validation error", {"tooth_case_id": "Case not found for this patient"})

    saved = file_storage.validate_and_save(content, filename, allowed=file_storage.IMAGE_TYPES,
                                           max_bytes=file_storage.IMAGE_MAX_BYTES, clinic_id=user.clinic_id,
                                           patient_id=patient_id, category="images")
    image = PatientImage(clinic_id=user.clinic_id, patient_id=patient_id, tooth_case_id=tooth_case_id,
                        image_type=image_type, file_path=saved["file_path"], mime_type=saved["mime_type"],
                        size_bytes=saved["size_bytes"], taken_at=taken_at, notes=notes, uploaded_by=user.id)
    db.add(image)
    db.flush()
    for tooth in sorted(set(tooth_numbers)):
        db.add(PatientImageTooth(image_id=image.id, tooth_number=tooth, clinic_id=user.clinic_id, patient_id=patient_id))
    audit_service.record(db, user, "image.upload", "patient_image", image.id,
                         {"image_type": image_type.value, "teeth": sorted(set(tooth_numbers))})
    db.commit()
    db.refresh(image)
    return image


def update_image(db: Session, user: User, image_id: uuid.UUID, data: ImageUpdate) -> PatientImage:
    image = get_image(db, user.clinic_id, image_id)
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(image, field, value)
    if changes:
        audit_service.record(db, user, "image.update", "patient_image", image.id, {"fields": sorted(changes)})
        db.commit()
        db.refresh(image)
    return image


def delete_image(db: Session, user: User, image_id: uuid.UUID) -> None:
    image = get_image(db, user.clinic_id, image_id)
    file_storage.delete_file(image.file_path)
    audit_service.record(db, user, "image.delete", "patient_image", image.id)
    db.execute(delete(PatientImageTooth).where(PatientImageTooth.image_id == image.id))
    db.delete(image)
    db.commit()