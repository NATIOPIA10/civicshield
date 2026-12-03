from urllib.parse import quote
import requests
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateSupabaseStorage(Storage):
    def __init__(self):
        self.base_url = settings.SUPABASE_URL.rstrip("/")
        self.bucket = settings.SUPABASE_PRIVATE_BUCKET
        self.key = settings.SUPABASE_SERVICE_ROLE_KEY

    def _object_url(self, name):
        encoded = quote(name, safe="/")
        return f"{self.base_url}/storage/v1/object/{quote(self.bucket, safe='')}/{encoded}"

    def _headers(self, content_type=None):
        headers = {"Authorization": f"Bearer {self.key}", "apikey": self.key}
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    def _open(self, name, mode="rb"):
        if mode not in ("rb", "r"):
            raise ValueError("Supabase private evidence can only be opened for reading.")
        response = requests.get(self._object_url(name), headers=self._headers(), timeout=20)
        response.raise_for_status()
        return ContentFile(response.content, name=name)

    def _save(self, name, content):
        content_type = getattr(content, "content_type", None) or "application/octet-stream"
        response = requests.put(
            self._object_url(name),
            data=b"".join(content.chunks()),
            headers={**self._headers(content_type), "x-upsert": "false"},
            timeout=30,
        )
        response.raise_for_status()
        return name

    def delete(self, name):
        response = requests.delete(self._object_url(name), headers=self._headers(), timeout=20)
        if response.status_code not in (200, 204, 404):
            response.raise_for_status()

    def exists(self, name):
        response = requests.head(self._object_url(name), headers=self._headers(), timeout=10)
        if response.status_code == 404:
            return False
        response.raise_for_status()
        return True
