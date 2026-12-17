import uuid
from io import BytesIO
from pathlib import Path, PurePosixPath
import os

from PIL import Image, UnidentifiedImageError
from django.conf import settings
from supabase import create_client


BUCKET_NAME = "civicshield-uploads"
MAX_FILE_SIZE = 5 * 1024 * 1024
LOCAL_STORAGE_PREFIX = "local-dev/"

ALLOWED_FORMATS = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
}

_supabase_client = None


class StorageConfigurationError(Exception):
    pass


def get_supabase_client():
    global _supabase_client

    if _supabase_client is None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_SECRET_KEY:
            raise StorageConfigurationError(
                "Private photo storage is not configured."
            )
        _supabase_client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SECRET_KEY,
        )

    return _supabase_client


def _local_storage_path(storage_key):
    if not storage_key.startswith(LOCAL_STORAGE_PREFIX):
        return None

    relative = PurePosixPath(storage_key[len(LOCAL_STORAGE_PREFIX):])
    if relative.is_absolute() or any(part in {"", ".", ".."} for part in relative.parts):
        raise ValueError("Invalid private storage path.")

    root = (Path(settings.BASE_DIR) / ".private-uploads").resolve()
    destination = root.joinpath(*relative.parts).resolve()
    try:
        destination.relative_to(root)
    except ValueError as exc:
        raise ValueError("Invalid private storage path.") from exc
    return destination


def _validated_folder(folder):
    path = PurePosixPath(folder)
    if (
        not path.parts
        or path.is_absolute()
        or "\\" in folder
        or any(part in {"", ".", ".."} for part in path.parts)
    ):
        raise ValueError("Invalid private storage folder.")
    return path.as_posix()


def validate_image(uploaded_file):
    if uploaded_file.size > MAX_FILE_SIZE:
        raise ValueError("Image must not exceed 5 MB.")

    try:
        content = uploaded_file.read()

        if not content:
            raise ValueError("Uploaded image is empty.")

        with Image.open(BytesIO(content)) as image:
            image.verify()

        with Image.open(BytesIO(content)) as image:
            image_format = image.format

        if image_format not in ALLOWED_FORMATS:
            raise ValueError(
                "Only JPG, PNG and WebP images are allowed."
            )

        content_type = ALLOWED_FORMATS[image_format]
        expected_extension = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
        }[content_type]
        extension = uploaded_file.name.rsplit(".", 1)[-1].lower() if "." in uploaded_file.name else ""
        allowed_extensions = {"jpeg", "jpg"} if expected_extension == "jpg" else {expected_extension}
        if extension not in allowed_extensions:
            raise ValueError("The file extension does not match the image content.")

        return content, content_type

    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise ValueError("Invalid or corrupted image file.")

    finally:
        uploaded_file.seek(0)


def upload_image(uploaded_file, folder="reports"):
    content, content_type = validate_image(uploaded_file)
    folder = _validated_folder(folder)

    extension = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    }[content_type]

    file_path = f"{folder}/{uuid.uuid4().hex}.{extension}"

    if settings.SUPABASE_URL and settings.SUPABASE_SECRET_KEY:
        get_supabase_client().storage.from_(BUCKET_NAME).upload(
            path=file_path,
            file=content,
            file_options={
                "content-type": content_type,
                "upsert": "false",
            },
        )
        return file_path

    if settings.DEBUG and not settings.SUPABASE_URL and not settings.SUPABASE_SECRET_KEY:
        storage_key = f"{LOCAL_STORAGE_PREFIX}{file_path}"
        destination = _local_storage_path(storage_key)
        destination.parent.mkdir(parents=True, exist_ok=True)
        descriptor = os.open(
            destination,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL,
            0o600,
        )
        with os.fdopen(descriptor, "wb") as private_file:
            private_file.write(content)
        return storage_key

    raise StorageConfigurationError(
        "Private photo storage is not configured."
    )


def create_signed_url(file_path, expires_in=300):
    if not file_path:
        return None
    if file_path.startswith(LOCAL_STORAGE_PREFIX):
        return None

    result = get_supabase_client().storage.from_(
        BUCKET_NAME
    ).create_signed_url(
        file_path,
        expires_in,
    )

    return result.get("signedURL") or result.get("signedUrl")


def delete_image(file_path):
    if not file_path:
        return

    local_path = _local_storage_path(file_path)
    if local_path is not None:
        if local_path.exists():
            local_path.unlink()
        return

    get_supabase_client().storage.from_(
        BUCKET_NAME
    ).remove([file_path])
