from math import ceil
from rest_framework import status
from rest_framework.response import Response


def flatten_errors(errors) -> dict[str, str]:
    fields: dict[str, str] = {}
    if isinstance(errors, dict):
        for key, val in errors.items():
            if isinstance(val, list) and val:
                fields[key] = str(val[0])
            elif isinstance(val, dict):
                nested = flatten_errors(val)
                for nk, nv in nested.items():
                    fields[f"{key}.{nk}"] = nv
            else:
                fields[key] = str(val)
    elif isinstance(errors, list) and errors:
        fields["non_field_errors"] = str(errors[0])
    return fields


def validation_error(errors, code: str = "validation_error") -> Response:
    fields = flatten_errors(errors)
    message = next(iter(fields.values()), "Invalid input.")
    return Response(
        {"code": code, "message": message, "fields": fields},
        status=status.HTTP_400_BAD_REQUEST,
    )


def paginate_queryset(queryset, request, *, default_page_size: int = 10, max_page_size: int = 100):
    try:
        page = max(1, int(request.query_params.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        page_size = int(request.query_params.get("pageSize", default_page_size))
    except (TypeError, ValueError):
        page_size = default_page_size
    page_size = max(1, min(page_size, max_page_size))

    total = queryset.count()
    total_pages = max(1, ceil(total / page_size)) if total else 1
    if page > total_pages:
        page = total_pages
    offset = (page - 1) * page_size
    items = list(queryset[offset : offset + page_size])
    return items, {
        "count": total,
        "page": page,
        "pageSize": page_size,
        "totalPages": total_pages,
    }
