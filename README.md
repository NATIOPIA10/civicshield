# CivicShield

CivicShield is a React + TypeScript frontend and Django REST Framework backend for Dilla City's citizen reports and staff operations.

## Run locally

Frontend:

```powershell
npm install
npm run dev
```

Backend:

```powershell
cd backend
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Set `VITE_API_URL=http://localhost:8000/api` in the frontend `.env` to use Django. Set backend secrets and optional storage/database configuration in `backend/.env` using `backend/.env.example`.

## Live backend coverage

The configured backend supports public report submission, tracking and feedback; staff login; report review and assignment; organization-scoped provider report access; staff and worker accounts; worker schedules; provider task assignment; worker task status updates; and worker notifications. The staff Report Management page uses `GET /staff/reports?manage=1` for server-side search, Dilla-time dropdown date filters (year, month, day, week, or custom range), category/status/institution/location filters, sorting, pagination, authorized report-year options, and filtered status counts. The existing `GET /staff/reports` response remains available to other workflows.

**Do not treat browser-local records as municipal records.** When `VITE_API_URL` is unset, the frontend uses its local prototype store for development and tests. Worker completion evidence/review flows and some provider notification/report features still use browser storage and are not yet production-connected. Analytics outside Report Management are currently computed from reports returned by the API rather than a dedicated aggregate endpoint. The current report schema does not define report priority, report-level employee/team assignment, or report due dates; those filters and overdue indicators are therefore not presented as if they were real data. There is also no authorized report-export endpoint yet. Use a configured backend and verify a feature's API coverage before operational use.

## Tests

```powershell
npm test
cd backend
python manage.py test
```

The frontend test suite uses jsdom; map rendering requires a real browser.