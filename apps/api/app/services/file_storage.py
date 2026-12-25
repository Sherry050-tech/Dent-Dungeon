"""Private file storage. Files are never served from a static/public path; every read goes
through an authenticated download endpoint that streams the bytes.

STORAGE_ROOT is a folder outside any web-served directory. Path layout:
{clinic_id}/patients/{patient_id}/{category}/{uuid}{ext}. The client's original filename is kept
only as a database column, never as the path on disk, to avoid path-traversal and overwrite bugs.
"""
import uuid
from pathlib import Path

from app.core.config import settings
from app.core.errors import ApiError

_MAGIC = {
    ".pdf": lambda head: head[:5] == b"%PDF-",
    ".png": lambda head: head[:8] == b"\x89PNG\r\n\x1a\n",
    ".jpg": lambda head: head[:3] == b"\xff\xd8\xff",
    ".jpeg": lambda head: head[:3] == b"\xff\xd8\xff",
    ".docx": lambda head: head[:4] == b"PK\x03\x04",
    ".dcm": lambda head: len(head) >= 132 and head[128:132] == b"DICM",
}

DOCUMENT_TYPES = {".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
                  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
IMAGE_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".dcm": "application/dicom"}

DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
IMAGE_MAX_BYTES = 25 * 1024 * 1024


def _ext(filename: str) -> str:
    return Path(filename or "").suffix.lower()


def _storage_root() -> Path:
    root = Path(settings.storage_root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def validate_and_save(content: bytes, filename: str, *, allowed: dict, max_bytes: int,
                      clinic_id, patient_id, category: str) -> dict:
    """Validates size, extension and magic bytes, then writes under a generated filename.
    Never trusts the client-supplied filename for the path or to decide the file's type."""
    ext = _ext(filename)
    if ext not in allowed:
        raise ApiError(415, "UNSUPPORTED_FILE_TYPE", f"File type {ext or 'unknown'} is not allowed",
                       {"file": "Unsupported file type"})
    if len(content) > max_bytes:
        raise ApiError(413, "FILE_TOO_LARGE", f"File exceeds the {max_bytes // (1024*1024)}MB limit",
                       {"file": f"Must be under {max_bytes // (1024*1024)}MB"})
    sniff = _MAGIC.get(ext)
    if sniff and not sniff(content[:132]):
        raise ApiError(415, "UNSUPPORTED_FILE_TYPE", "The file content does not match its extension",
                       {"file": "The file content does not match its extension"})

    stored_name = f"{uuid.uuid4()}{ext}"
    rel_dir = Path(str(clinic_id)) / "patients" / str(patient_id) / category
    abs_dir = _storage_root() / rel_dir
    abs_dir.mkdir(parents=True, exist_ok=True)
    (abs_dir / stored_name).write_bytes(content)
    return {"file_path": str(rel_dir / stored_name), "mime_type": allowed[ext], "size_bytes": len(content)}


def read_file(file_path: str) -> bytes:
    root = _storage_root()
    full = (root / file_path).resolve()
    if root not in full.parents and full != root:  # defends against a tampered file_path
        raise ApiError(404, "NOT_FOUND", "File not found")
    if not full.exists():
        raise ApiError(404, "NOT_FOUND", "File not found")
    return full.read_bytes()


def delete_file(file_path: str) -> None:
    full = (_storage_root() / file_path).resolve()
    if full.exists():
        full.unlink()