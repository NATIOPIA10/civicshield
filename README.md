# CivicShield

CivicShield is a responsive civic-issue reporting and work-management application for Dilla City. The repository contains a React/TypeScript frontend and a Django REST Framework backend. The backend uses PostgreSQL in production (Supabase-managed PostgreSQL is supported) and SQLite for local development.

## Requirements

- Node.js 20 or newer and npm
- Python 3.11 or newer
- PostgreSQL for production; a local SQLite database is used by default during development

## Local development

### Backend

From PowerShell:

```powershell
Set-Location backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Migrations seed the four proposal service categories. The superuser receives the administrator role; use the Django superuser command to create the first administrator, then create provider organizations and provider accounts from the protected staff interface/API.

The local backend uses SQLite and private filesystem uploads under `backend/private_uploads`. Do not use this storage configuration for production. The API is available at `http://localhost:8000/api`; the Django administrative site is at `http://localhost:8000/admin/`.

### Frontend

In another PowerShell window:

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The root `.env.example` selects HTTP API mode and points to the local Django API. Set `VITE_API_MODE=mock` in `.env.local` only when intentionally working with the browser-based prototype. The mock is not production storage or authentication.

## Production configuration

Configure backend environment variables through the deployment platform (do not commit secrets). Set `DJANGO_DEBUG=false`, a strong unique `DJANGO_SECRET_KEY` and `TRACKING_SECRET`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and a TLS-protected PostgreSQL `DATABASE_URL`. Configure a private Supabase Storage bucket using `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_PRIVATE_BUCKET`, or provide a durable private storage implementation and explicitly acknowledge it with `PRIVATE_STORAGE_ACKNOWLEDGED=true`.

Production settings require PostgreSQL, separate tracking and Django secrets, and durable private media storage. HTTPS redirect and HSTS are enabled by default when debug is disabled; only deploy behind correctly configured HTTPS/TLS. `check --deploy` may warn that HSTS subdomains/preload are not enabled: enable those only if every affected hostname is HTTPS-ready and the domain owner intends to opt in. Keep the Supabase service-role key server-side. Configure the frontend's `VITE_API_MODE=http` and `VITE_API_BASE_URL` for the deployed API origin.

Apply migrations before starting the application:

```powershell
python manage.py migrate
python manage.py check --deploy
```

Serve static files through the deployment's static-file service or configure Django static collection as appropriate for the host. Do not expose the private media directory as a public web directory.

## API and workflows

The API is documented in [docs/api/API_CONTRACT.md](./docs/api/API_CONTRACT.md) and [docs/api/openapi.yaml](./docs/api/openapi.yaml). Staff endpoints use short-lived JWT access tokens; the React client keeps tokens in memory and refreshes access tokens through the refresh endpoint. Public tracking uses a POST body and a one-time generated tracking code. The backend stores an HMAC digest, scopes provider access to the provider's organization, and records status changes and administrative actions.

The frontend separates the public citizen site from the `/city-admin` and `/institution` staff portals. The `/staff` entry point signs staff in and routes them to the portal matching their server-issued role. City Administrators can create, edit, publish, and unpublish notices in their portal; only published notices are served from `/public/announcements`. The public issues page exposes aggregate statistics only. Frontend routes do not replace backend permission checks.

Report status and work-order status are separate. A report becomes `resolved` only after a provider submits a summary and evidence and an administrator approves the resolution. Overdue work is calculated from deadlines rather than represented as a report status.

## Tests and checks

```powershell
npm test
npm run build
Set-Location backend
python manage.py test reports
python manage.py makemigrations --check --dry-run
python manage.py check
```

Backend tests use an isolated test database and temporary media storage. Production PostgreSQL, Supabase Storage, deployed HTTPS/CORS, and external SMS/email delivery require environment credentials and infrastructure and cannot be verified using local tests alone.

## Current implementation boundaries

- Email and SMS are not configured; notifications are in-app only.
- Dashboard APIs provide database-backed aggregate statistics and map points. AI summaries are not enabled; analytics remain deterministic.
- The chatbot answers seeded platform-use FAQs and any additional administrator-approved entries, plus fixed safety guidance. It does not contain unverified provider schedules, use an external AI service, or access private report data.
- Map tile rendering uses OpenStreetMap-compatible client tooling; routing is not configured.
- The prototype/mock browser data path remains available for development but must not be used as a production data source.
