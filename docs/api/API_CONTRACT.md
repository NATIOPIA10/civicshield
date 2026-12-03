# CivicShield API contract

The running contract is implemented by Django URL routes and views in `backend/civicshield/urls.py` and `backend/reports/urls.py`. The OpenAPI document in this folder describes the public and staff API surface.

## Conventions and security

- Base URL: `/api`. JSON fields use camelCase unless noted; timestamps are ISO 8601.
- Public endpoints require no account and are throttled by client IP.
- Staff endpoints require `Authorization: Bearer <access-token>`. Login returns access and refresh tokens. Access tokens are short lived; refresh rotation and blacklisting are enabled.
- Responses use an explicit public allow-list for tracking/public issues. Tracking credentials, internal notes, and private staff details are never returned by public report endpoints.
- A provider can only list or access reports assigned to their own organization. Inaccessible report IDs return 404.
- Standard errors contain `code`, `message`, and `fields`. Typical codes are 400 invalid input, 401 missing/invalid authentication, 403 role denial, 404 unavailable resource, 409 invalid lifecycle transition, and 429 throttling.
- Photos/evidence accept verified JPEG, PNG, or WebP up to 5 MB. Private files are served through short-lived signed URLs. Production must use private durable storage.
- The four service category codes are `electricity`, `water`, `telecom`, and `infrastructure`.

## Authentication

| Method and path | Access | Contract |
|---|---|---|
| `POST /auth/login` | Public, throttled | `{username, password}`; returns `{access, refresh, user}`. |
| `POST /auth/refresh` | Public, refresh token | `{refresh}`; returns a rotated access and refresh token. |
| `GET /auth/me` | Staff | Returns the current user, role and organization. |

Roles are `admin` and `provider`. Provider users must belong to one active organization; administrators must not be scoped to a provider organization. User creation is administrator-only.

## Citizen endpoints

| Method and path | Contract |
|---|---|
| `POST /public/reports` | Multipart form: `title` (5–120 chars), `category`, `description` (20–2000 chars), `area` (1–200 chars), optional paired `lat`/`lng`, optional `photo`. Returns `201 {reportId, trackingCode}`; the tracking code is shown once. |
| `POST /public/reports/track` | JSON `{reportId, trackingCode}`. Returns public status/timeline and approved resolution only. Wrong ID/code share a 404 response. |
| `POST /public/reports/clarification` | JSON `{reportId, trackingCode, message}`. Available only when clarification is requested; returns the report to review. |
| `POST /public/reports/feedback` | JSON `{reportId, trackingCode, rating, comment?}`. Available once after approved resolution; `rating` is 1–5. Returns 204 or 409. |
| `POST /public/reports/withdraw` | JSON `{reportId, trackingCode}`. Citizens may withdraw only submitted or clarification-waiting reports. |
| `GET /public/issues` | No query parameters. Returns only aggregate counts: `stats` (`reported`, `underReview`, `beingFixed`, `solved`) and `byCategory`. It never returns report rows, identifiers, descriptions, photos, coordinates, or institution details. |
| `GET /public/announcements` | Returns up to 50 published announcements whose publication time has arrived. Draft and future announcements are omitted. |
| `POST /public/chat` | JSON `{message}` (1–500 chars). Uses seeded CivicShield platform FAQs, additional approved FAQ sources, and fixed safety guidance; unknown questions receive a referral rather than an invented answer. |
| `GET /files/download?token=...` | Short-lived signed file access. Public photos/evidence are available only when allowed by report status and visibility settings. |

## Staff report workflows

| Method and path | Access | Contract |
|---|---|---|
| `GET /staff/reports` | Staff | Optional `status`, `category`, `orgId` (admin only), `page`, and `pageSize`. Returns `{count, results}`. Provider queries are organization-scoped server-side. |
| `GET /staff/reports/{reportId}` | Staff | Returns the report detail visible to the caller, including authorized notes, history, work orders and evidence links. |
| `POST /staff/reports/{reportId}/actions` | Staff, action-specific | JSON action payloads below. Role failures return 403; invalid status transitions return 409. |
| `POST /staff/reports/{reportId}/resolution` | Provider | Multipart `summary` (10–2000 chars) and required `evidence` image; submits the active work order for administrator review. |

Actions:

| `type` | Authorized role | Valid source state(s) | Required/optional fields and result |
|---|---|---|---|
| `start_review` | Admin | `submitted` | Moves to `under_review`. |
| `accept` | Admin | `under_review` | Moves to `accepted`. |
| `request_clarification` | Admin | `under_review`, `needs_clarification` | `reason` (at least 5 chars); moves to `needs_clarification`. |
| `reject` | Admin | `under_review`, `needs_clarification` | Required `reason`; moves to `rejected`. |
| `mark_duplicate` | Admin | `under_review` | `duplicateOf` must identify a different existing report; moves to `duplicate_linked`. |
| `assign` | Admin | `accepted`, `work_planning`, `reopened` | `orgId`, optional `description`, `priority` (`low`, `normal`, `high`, `urgent`), optional ISO-8601 `deadline`; organization must handle the category. Creates a work order and moves to `work_planning`. |
| `reassign` | Admin | `work_planning`, `in_progress`, `more_evidence_required`, `reopened` | Same work-order fields as assignment; organization must be different and category-compatible. Creates a new work order. |
| `change_category` | Admin | `submitted`, `under_review`, `needs_clarification`, `accepted`, `work_planning`, `in_progress`, `more_evidence_required`, `reopened` | `category` and required `reason`; preserves the original category. If the assigned organization does not handle the new category, its active work order is cancelled and the report returns to review for reassignment. |
| `acknowledge` | Provider | `work_planning` | Acknowledges the provider's assigned work order. |
| `start_work` | Provider | `work_planning`, `reopened`, `more_evidence_required` | Moves to `in_progress`. |
| `progress` | Provider | `in_progress` | `text`; optional boolean `blocked`; records a work progress entry. |
| `submit_resolution` | Provider | `in_progress`, `more_evidence_required` | Use the multipart resolution endpoint; requires summary and evidence. Moves to `pending_inspection`. |
| `request_evidence` or `return` | Admin | `pending_inspection` | Required `reason`; returns work for correction and moves to `more_evidence_required`. |
| `approve` | Admin | `pending_inspection` | Requires submitted work and evidence; marks work approved and report `resolved`. |
| `reopen` | Admin | `resolved` | Required `reason`; moves to `reopened`. |
| `note` | Admin or provider | Any visible report | `text`; creates a private internal note. Provider visibility is restricted to their organization and administrator-authored notes. |
| `set_visibility` | Admin | Any visible report | Boolean `hidePhoto`, `hideLocation`, optional `hideEvidence`; controls public media/location exposure. |

Report statuses are `submitted`, `under_review`, `needs_clarification`, `accepted`, `work_planning`, `in_progress`, `pending_inspection`, `more_evidence_required`, `resolved`, `reopened`, `rejected`, `duplicate_linked`, and `withdrawn`. Overdue is calculated from a deadline, or from the configured fallback age, and is not a status. Work-order states are independent from report states.

## Administration, analytics and notifications

| Method and path | Access | Contract |
|---|---|---|
| `GET /staff/dashboard/stats` | Admin | Optional `days` (1–3650), `category`, `orgId`; returns database aggregates, status/category/organization counts, review and resolution timing, satisfaction and period. |
| `GET /staff/dashboard/map-points` | Admin | Optional `category`, `status`, `orgId`; returns up to 1000 authorized report map points. |
| `GET /staff/notifications` | Staff | Lists up to 100 notifications for the current user. |
| `POST /staff/notifications/{id}/read` | Staff | Marks only the caller's notification read; returns 204. |
| `GET /staff/audit-logs` | Admin | Lists up to 500 recent audit events. |
| `GET /admin/organizations` | Admin | Lists organizations, supported categories and activation state. |
| `GET /admin/announcements` | Admin | Lists up to 200 published and draft notices for the City Administrator portal. |
| `POST /admin/announcements` | Admin | Creates an announcement using `{title, body, isPublished?}`; publication time is assigned by the server. |
| `PATCH /admin/announcements/{id}` | Admin | Updates title/body or publication state. Unpublishing clears the public publication time. Changes are audited. |
| `POST /admin/organizations` | Admin | Creates an organization with `name` and category code list. |
| `PATCH /admin/organizations/{id}` | Admin | Updates organization fields, including `isActive`; deactivation is rejected while open reports remain assigned. |
| `GET /admin/users` | Admin | Lists staff accounts. |
| `POST /admin/users` | Admin | Creates staff account with `username`, `password` (at least 12 chars), `role`, optional names, and provider `organizationId`. |
| `PATCH /admin/users/{id}` | Admin | Body `{isActive: boolean}`; cannot disable the current or last active administrator. |
| `DELETE /admin/reports/{reportId}` | Admin | Deletes only unassigned submitted, rejected, or withdrawn reports; action is audited. |

## Operational boundaries

The frontend includes a development mock and local FAQ content, but HTTP mode uses the implemented DRF endpoints and approved backend FAQ sources. The seeded FAQ covers CivicShield usage rather than external provider schedules. Production email/SMS delivery and external AI summaries are not configured. Local SQLite and filesystem uploads are development-only; production requires the configured PostgreSQL database and durable private media backend.
