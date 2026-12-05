import hashlib
import hmac
import secrets
import string

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import Report


def generate_tracking_code():
    """Generate a cryptographically secure tracking code."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

    first = "".join(secrets.choice(alphabet) for _ in range(4))
    second = "".join(secrets.choice(alphabet) for _ in range(4))

    return f"{first}-{second}"
def hash_tracking_code(tracking_code):
    """Store only the HMAC-SHA256 digest of the tracking code."""
    normalized_code = tracking_code.strip().upper()

    return hmac.new(
        settings.TRACKING_CODE_SECRET.encode("utf-8"),
        normalized_code.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_tracking_code(tracking_code, stored_hash):
    """Verify a tracking code using constant-time comparison."""
    submitted_hash = hash_tracking_code(tracking_code)
    return hmac.compare_digest(submitted_hash, stored_hash)


def generate_report_id():
    """Generate a report ID in CS-YYYY-XXXX format."""
    year = timezone.localdate().year

    for _ in range(10):
        suffix = "".join(secrets.choice(string.digits) for _ in range(4))
        report_id = f"CS-{year}-{suffix}"

        if not Report.objects.filter(pk=report_id).exists():
            return report_id

    raise RuntimeError("Could not generate a unique report ID.")


@transaction.atomic
def create_report_with_tracking_code(**report_data):
    """
    Create a report and return its raw tracking code exactly once.
    Only the HMAC digest is stored in the database.
    """
    from workflow.models import AuditLog, ReportStatusHistory

    for _ in range(10):
        report_id = generate_report_id()
        tracking_code = generate_tracking_code()
        tracking_hash = hash_tracking_code(tracking_code)

        try:
            with transaction.atomic():
                report = Report.objects.create(
                    id=report_id,
                    tracking_code_hash=tracking_hash,
                    **report_data,
                )

                ReportStatusHistory.objects.create(
                    report=report,
                    status=Report.Status.SUBMITTED,
                    actor=None,
                )

                AuditLog.objects.create(
                    report=report,
                    actor=None,
                    action="report_submitted",
                    details={"source": "public"},
                )

            return report, tracking_code

        except IntegrityError:
            collision = (
                Report.objects.filter(pk=report_id).exists()
                or Report.objects.filter(
                    tracking_code_hash=tracking_hash
                ).exists()
            )

            if not collision:
                raise

    raise RuntimeError("Could not create report securely.")