from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class InvalidTransition(APIException):
    status_code = 409
    default_detail = "This action is not available for the report's current status."
    default_code = "invalid_transition"


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" not in data:
        fields = data
        message = "Please correct the highlighted fields."
        code = "validation_error"
    else:
        fields = {}
        detail = data.get("detail", "Request failed.") if isinstance(data, dict) else "Request failed."
        message = str(detail)
        code = getattr(getattr(exc, "default_code", None), "value", None) or getattr(exc, "default_code", "request_error")
    response.data = {"code": str(code), "message": message, "fields": fields}
    return response
