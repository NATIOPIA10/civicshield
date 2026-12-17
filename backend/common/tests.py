from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from PIL import Image

from common.storage import validate_image


class ImageValidationTests(SimpleTestCase):
    def create_png(self, name="issue.png"):
        buffer = BytesIO()
        Image.new("RGB", (4, 4), "white").save(buffer, format="PNG")
        return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")

    def test_valid_image_is_checked_by_content_and_extension(self):
        uploaded = self.create_png()

        content, content_type = validate_image(uploaded)

        self.assertTrue(content)
        self.assertEqual(content_type, "image/png")

    def test_image_with_misleading_extension_is_rejected(self):
        uploaded = self.create_png("issue.jpg")

        with self.assertRaisesMessage(ValueError, "extension does not match"):
            validate_image(uploaded)

    def test_oversized_file_is_rejected(self):
        uploaded = SimpleUploadedFile(
            "issue.png",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="image/png",
        )

        with self.assertRaisesMessage(ValueError, "must not exceed 5 MB"):
            validate_image(uploaded)
