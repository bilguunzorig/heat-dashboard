# Heat Meter System

Django REST backend + Next.js dashboard for heat-meter telemetry.

## Run locally

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py createsuperuser
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --noreload
```

```powershell
cd frontend
npm ci
npm run dev
```

Frontend: `http://localhost:3000`  
Backend API: `http://127.0.0.1:8000/api`

## Automatic telemetry sync

The backend pulls device readings from the configured upstream telemetry service and stores them in the local database. The connection is read-only; devices and upstream settings are never changed.

1. Set a private `DJANGO_SECRET_KEY` in `backend/.env` for stable logins. The template disables sync until your read-only connection is configured.
2. Fill in the upstream username, password, tenant/application IDs and device EUIs.
3. Restart the Django server.

Preferences:

```env
CHIRPSTACK_SYNC_ENABLED=true
CHIRPSTACK_SYNC_INTERVAL=300
CHIRPSTACK_STREAM_TIMEOUT=10
CHIRPSTACK_DISCOVER_DEVICES=true
CHIRPSTACK_SYNC_WORKERS=8
DEVICE_OFFLINE_HOURS=36
```

Manual one-time pull:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py poll_telemetry
```

Discovery adds devices found in the configured application to the local registry without editing anything in the upstream service. Configured EUIs and discovered devices are combined. There is no manual import UI; data arrives automatically. Staff can still trigger a pull with `POST /api/sync/`.

Staff can manage dashboard users at `/users` in the UI or through `GET/POST /api/users/` and `GET/PATCH /api/users/<id>/`. New public registrations are always non-staff. A user cannot change their own role, remove the last administrator, or edit a superuser unless they are one themselves.

Secrets live only in `backend/.env`, which is gitignored.

## Checks

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test api.tests api.test_telemetry
```

```powershell
cd frontend
npx tsc --noEmit
npm run build
```
