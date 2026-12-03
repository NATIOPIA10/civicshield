# CivicShield system design

## Architecture

```mermaid
flowchart LR
  Citizen[Citizen browser]
  Staff[Administrator / provider browser]
  Frontend[React + TypeScript + Tailwind]
  API[Django REST Framework modular monolith]
  DB[(PostgreSQL / Supabase)]
  Files[(Private media storage)]
  AdminUI[Django admin]

  Citizen --> Frontend
  Staff --> Frontend
  Frontend -->|Public API, tracking code| API
  Frontend -->|JWT-authenticated API| API
  AdminUI --> API
  API --> DB
  API --> Files
```

In local development, Django defaults to SQLite and private filesystem storage. Production settings require PostgreSQL, separate Django and tracking secrets, TLS, and explicitly configured durable private storage. The frontend mock adapter is development/test-only and is not an authoritative production store.

## Roles and trust boundaries

| Capability | Citizen without account | City administrator | Provider representative |
|---|---:|---:|---:|
| Submit and track own report | Yes, using one-time tracking code | Not via public tracking credentials | Not via public tracking credentials |
| View reports | Own report via secure tracking; reviewed allow-listed public summaries | All reports | Reports assigned to their organization only |
| Review, accept, clarify, reject, link duplicate | No | Yes | No |
| Assign/reassign organizations | No | Yes | No |
| Update progress and submit evidence | No | No | Yes, for own organization |
| Approve/reopen resolutions | No | Yes | No |
| View internal notes | No | Yes | Admin notes and own-organization notes only |
| Manage organizations and staff | No | Yes | No |
| View dashboard and audit log | No | Yes | No |

Authorization is enforced by DRF views/services, not only by frontend route visibility. Providers are scoped in report querysets and work-order lookups. Public serializers do not reuse staff response payloads. Tracking codes are returned only at submission and stored as HMAC digests.

## Report lifecycle

```mermaid
stateDiagram-v2
  [*] --> Submitted
  Submitted --> UnderReview: administrator starts review
  Submitted --> Withdrawn: citizen withdraws
  UnderReview --> NeedsClarification: administrator requests details
  NeedsClarification --> UnderReview: citizen responds
  UnderReview --> Rejected: administrator rejects with reason
  UnderReview --> DuplicateLinked: administrator links original
  UnderReview --> Accepted: administrator accepts
  Accepted --> WorkPlanning: administrator creates work order
  WorkPlanning --> InProgress: provider starts work
  InProgress --> PendingInspection: provider submits summary and evidence
  PendingInspection --> Resolved: administrator approves
  PendingInspection --> MoreEvidenceRequired: administrator returns work with reason
  MoreEvidenceRequired --> PendingInspection: provider resubmits evidence
  Resolved --> Reopened: administrator reopens with reason
  Reopened --> WorkPlanning: administrator assigns reopened work
```

Overdue is calculated from work deadlines (with a documented age fallback where no deadline exists); it is not a report status. Work-order states are stored separately from report statuses. Every status transition records previous/new state, timestamp, actor and reason.

## Core data model

```mermaid
erDiagram
  USER {
    int id PK
    string username UK
    string role
    int organization_id FK
  }
  ORGANIZATION {
    int id PK
    string name UK
    bool is_active
  }
  SERVICE_CATEGORY {
    int id PK
    string code UK
    string name
  }
  REPORT {
    string id PK
    string category
    string status
    string tracking_hash UK
    int organization_id FK
    datetime deadline
  }
  WORK_ORDER {
    int id PK
    string status
    string priority
    int report_id FK
    int organization_id FK
    int assigned_to_id FK
  }
  STATUS_HISTORY {
    int id PK
    string previous_status
    string new_status
    int report_id FK
    int actor_id FK
  }
  WORK_PROGRESS {
    int id PK
    string update
    bool blocker
    int work_order_id FK
    int actor_id FK
  }
  EVIDENCE {
    int id PK
    string file
    bool public
    int work_order_id FK
    int uploaded_by_id FK
  }
  RESOLUTION {
    int id PK
    string summary
    int work_order_id FK
    int submitted_by_id FK
    int reviewed_by_id FK
  }
  FEEDBACK {
    int id PK
    int rating
    string comment
    string report_id FK
  }
  NOTIFICATION {
    int id PK
    string event
    datetime read_at
    int recipient_id FK
    string report_id FK
  }
  AUDIT_LOG {
    int id PK
    string action
    json details
    int actor_id FK
    string report_id FK
  }
  INTERNAL_NOTE {
    int id PK
    string text
    string report_id FK
    int author_id FK
  }
  CITIZEN_CLARIFICATION {
    int id PK
    string message
    string report_id FK
  }
  KNOWLEDGE_SOURCE {
    int id PK
    string question
    string answer
    json keywords
    bool approved
  }
  ORGANIZATION }o--o{ SERVICE_CATEGORY : handles
  ORGANIZATION ||--o{ USER : employs
  REPORT }o--|| SERVICE_CATEGORY : categorized_as
  REPORT }o--o| ORGANIZATION : assigned_to
  REPORT ||--o{ WORK_ORDER : has
  ORGANIZATION ||--o{ WORK_ORDER : performs
  USER ||--o{ WORK_ORDER : creates
  USER o|--o{ WORK_ORDER : assigned_to
  REPORT ||--o{ STATUS_HISTORY : records
  USER o|--o{ STATUS_HISTORY : acts
  WORK_ORDER ||--o{ WORK_PROGRESS : tracks
  USER ||--o{ WORK_PROGRESS : records
  WORK_ORDER ||--o{ EVIDENCE : contains
  USER ||--o{ EVIDENCE : uploads
  WORK_ORDER ||--o| RESOLUTION : submits
  REPORT ||--o| FEEDBACK : receives
  USER ||--o{ NOTIFICATION : receives
  REPORT o|--o{ NOTIFICATION : concerns
  USER o|--o{ AUDIT_LOG : performs
  REPORT o|--o{ AUDIT_LOG : concerns
  REPORT ||--o{ INTERNAL_NOTE : keeps
  USER ||--o{ INTERNAL_NOTE : writes
  REPORT ||--o{ CITIZEN_CLARIFICATION : receives
```

`REPORT` holds the citizen issue, coordinates, tracking digest, visibility settings, status and optional current organization/deadline. `WORK_ORDER` holds institution-specific scope, priority, deadline and execution status. `STATUS_HISTORY`, `AUDIT_LOG`, `WORK_PROGRESS`, `EVIDENCE`, `RESOLUTION`, and `FEEDBACK` preserve event and review records. `KNOWLEDGE_SOURCE` entries must be approved and active to support chatbot replies.

## API/navigation map

- Public: report form, secure tracking, clarification response, feedback, withdrawal, public issue list/map, support chat, signed media.
- Staff: scoped report list/detail, workflow actions, resolution/evidence submission, notifications.
- Administrator: database-backed dashboard aggregates/map points, organization/user management, audit log.
- Django admin: emergency/operational review of backend-managed records and approved knowledge sources.

Formal request/response shapes and transition rules: [API contract](./api/API_CONTRACT.md) and [OpenAPI document](./api/openapi.yaml).

## Deployment and known integration boundaries

- Provide the frontend API origin and backend allowed hosts/CORS/CSRF trusted origins for the deployment.
- Use a private Supabase Storage bucket or another durable private file store. Do not serve private uploads from a public static directory.
- Run database migrations before deployment and configure a strong random `DJANGO_SECRET_KEY` and independent `TRACKING_SECRET`.
- Configure TLS at the application/load balancer before enabling HTTPS redirect and HSTS.
- Email/SMS, external AI summaries, routing, and live Supabase credentials are not configured in this repository; the application does not claim delivery or external AI results.
- OpenStreetMap tile use requires attribution and compliance with the chosen tile provider's usage policy.
