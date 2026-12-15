import uuid
from io import BytesIO

from PIL import Image, UnidentifiedImageError
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from supabase import create_client


BUCKET_NAME = "civicshield-uploads"
MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_FORMATS = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
}

_supabase_client = None


def get_supabase_client():
    global _supabase_client

    if _supabase_client is None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_SECRET_KEY:
            raise ImproperlyConfigured(
                "Configure SUPABASE_URL and SUPABASE_SECRET_KEY to use image storage."
            )
        _supabase_client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SECRET_KEY,
        )

    return _supabase_client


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

        return content, ALLOWED_FORMATS[image_format]

    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise ValueError("Invalid or corrupted image file.")

    finally:
        uploaded_file.seek(0)


def upload_image(uploaded_file, folder="reports"):
    content, content_type = validate_image(uploaded_file)

    extension = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    }[content_type]

    file_path = f"{folder}/{uuid.uuid4().hex}.{extension}"

    get_supabase_client().storage.from_(BUCKET_NAME).upload(
        path=file_path,
        file=content,
        file_options={
            "content-type": content_type,
            "upsert": "false",
        },
    )

    return file_path


def create_signed_url(file_path, expires_in=300):
    if not file_path:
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

    get_supabase_client().storage.from_(
        BUCKET_NAME
    ).remove([file_path])
