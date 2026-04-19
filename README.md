# 🚖 Ntabolele — Lesotho Taxi Marketplace

> Pay-per-use, two-sided taxi platform for Lesotho. Built with FastAPI, React, PostgreSQL, Redis, and Docker.

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Docker Compose                    │
│                                                     │
│  ┌──────────┐  ┌──────────┐  ┌─────────────────┐  │
│  │ postgres │  │  redis   │  │    nginx :80     │  │
│  │  :5432   │  │  :6379   │  │ (reverse proxy)  │  │
│  └────┬─────┘  └────┬─────┘  └────┬──────┬─────┘  │
│       │              │             │      │         │
│  ┌────┴──────────────┴──────┐  ┌──┴──┐ ┌─┴──────┐ │
│  │   backend (FastAPI)      │  │     │ │        │ │
│  │   :8000                  │  │  /  │ │ /api/  │ │
│  │   WebSocket: /ws/{uid}   │  │     │ │  /ws/  │ │
│  └──────────────────────────┘  └─────┘ └────────┘ │
│                                 frontend (Vite)     │
│                                 :5173               │
└─────────────────────────────────────────────────────┘
```

## Business Model

| Action                    | Credit cost | Platform cut (20%) |
|---------------------------|-------------|---------------------|
| Hail a taxi               | 0.5 ◎       | 0.10 ◎              |
| Shift swap                | 0.5 ◎       | 0.10 ◎              |
| Trip completion           | fare ◎      | 20% of fare         |
| Coordinator facilitation  | 0.25 ◎      | 0.05 ◎              |

**Exchange rate:** M1.00 LSL = 1 credit. Deposit via Mpesa, EcoCash, or C-Pay.

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose plugin)
- Git

### Firebase Studio (IDX)

Firebase Studio has Docker pre-configured via `.idx/dev.nix`. Simply open the project — the environment auto-starts.

---

## Quick Start

```bash
# 1. Clone
git clone <repo-url> ntabolele
cd ntabolele

# 2. Configure environment
cp .env.example .env
# Edit .env — at minimum set DB_PASSWORD and SECRET_KEY

# 3. Start everything
./scripts/dev.sh
# OR: docker compose up -d --build

# 4. Seed with demo data
./scripts/seed.sh
```

### Access URLs

| Service        | URL                              |
|----------------|----------------------------------|
| Frontend       | http://localhost:5173            |
| API Docs       | http://localhost:8000/docs       |
| Health check   | http://localhost:8000/health     |
| Health (DB)    | http://localhost:8000/health/db  |
| Health (Redis) | http://localhost:8000/health/redis |
| Nginx proxy    | http://localhost:80              |

---

## Demo Credentials (after `./scripts/seed.sh`)

| Role        | Phone           | Password   |
|-------------|-----------------|------------|
| Admin       | +26650000001    | admin1234  |
| Passenger   | +26657001001    | pass1234   |
| Driver      | +26657002001    | pass1234   |
| Coordinator | +26657003001    | pass1234   |

---

## Development Scripts

```bash
./scripts/dev.sh          # Build and start all containers
./scripts/seed.sh         # Seed demo data
./scripts/seed.sh --force # Force re-seed (drops existing seed data)
./scripts/reset-db.sh     # DANGER: Drop all data and re-migrate
./scripts/logs.sh         # Tail all logs
./scripts/logs.sh backend # Tail backend only
./scripts/tunnel.sh       # ngrok tunnel (for payment callbacks)
```

---

## Payment Integration

### Sandbox Mode (default)

In `ENVIRONMENT=development`, all payments **auto-confirm after 2 seconds**. No API keys needed.

### Mpesa (Vodacom Lesotho)

1. Register at [Vodacom Developer Portal](https://openapiportal.m-pesa.com)
2. Create a C2B sandbox application
3. Set in `.env`:
   ```
   MPESA_API_KEY=your_api_key
   MPESA_PUBLIC_KEY=your_public_key
   MPESA_SERVICE_PROVIDER_CODE=your_code
   MPESA_BASE_URL=https://openapi.m-pesa.com/sandbox
   ```
4. Set callback URL in portal to: `https://<your-domain>/payments/callbacks/mpesa`

For local callback testing:
```bash
./scripts/tunnel.sh
# Then set the ngrok URL as your callback in the Mpesa portal
```

### EcoCash (Econet Lesotho)

1. Register at Econet developer portal
2. Set in `.env`:
   ```
   ECOCASH_API_KEY=your_key
   ECOCASH_SECRET=your_secret
   ECOCASH_BASE_URL=https://api.ecocash.co.ls/sandbox
   ```
3. Callback URL: `https://<your-domain>/payments/callbacks/ecocash`

### C-Pay

1. Contact C-Pay to get merchant credentials
2. Set in `.env`:
   ```
   C_PAY_API_KEY=your_key
   C_PAY_MERCHANT_ID=your_merchant_id
   ```

---

## API Reference

Full interactive docs at **http://localhost:8000/docs**

### Key Endpoints

```
POST   /auth/register           Register (passenger/driver/coordinator)
POST   /auth/login              Login → access + refresh tokens
POST   /auth/refresh            Rotate refresh token
GET    /auth/me                 Current user

POST   /drivers/register        Create driver profile + vehicle
PATCH  /drivers/location        Update GPS position
PATCH  /drivers/availability    Go online/offline
GET    /drivers/nearby          Find drivers near coordinates

POST   /trips/hail              Hail a taxi (deducts 0.5 ◎)
POST   /trips/{id}/accept       Driver accepts trip
POST   /trips/{id}/start        Mark passenger picked up
POST   /trips/{id}/complete     Complete trip (settle credits)
POST   /trips/{id}/cancel       Cancel trip
GET    /trips/active            Current active trip
GET    /trips/history           Trip history

GET    /credits/balance         Balance + last 50 transactions
GET    /credits/ledger          Full immutable ledger

POST   /payments/deposit        Initiate mobile money deposit
GET    /payments/history        Payment history
POST   /payments/callbacks/mpesa    Mpesa webhook
POST   /payments/callbacks/ecocash  EcoCash webhook

POST   /swaps/request           Request shift swap (0.5 ◎)
POST   /swaps/{id}/facilitate   Coordinator facilitates (earns 0.20 ◎)
POST   /swaps/{id}/accept       Target driver accepts swap
GET    /swaps/open              Open requests (coordinator view)

GET    /admin/stats             Platform overview
GET    /admin/users             All users
PATCH  /admin/users/{id}/deactivate
POST   /admin/users/{id}/adjust-credits
GET    /admin/trips
GET    /admin/payments

WS     /ws/{user_id}?token=<jwt>    Real-time events
```

---

## WebSocket Events

Connect: `ws://localhost:8000/ws/{user_id}?token=<access_token>`

### Server → Client

| Event             | Recipient   | Payload                                          |
|-------------------|-------------|--------------------------------------------------|
| `trip_request`    | Driver      | `trip_id, passenger_name, origin, dest, fare`   |
| `trip_matched`    | Passenger   | `trip_id, driver_name, phone, lat, lng, vehicle`|
| `trip_started`    | Passenger   | `trip_id`                                        |
| `trip_completed`  | Both        | `trip_id, fare_credits`                          |
| `trip_cancelled`  | Both        | `trip_id, reason`                                |
| `driver_location` | Passenger   | `trip_id, lat, lng`                              |
| `pong`            | Sender      | (ping response)                                  |

### Client → Server

```json
{ "event": "location_update", "trip_id": "...", "lat": -29.31, "lng": 27.48 }
{ "event": "ping" }
```

---

## Credit Ledger

The `credit_ledger` table is **append-only** (never updated or deleted). Every credit movement creates a new row with `balance_after`. This gives a full, auditable history of all credit flows on the platform.

---

## Database Migrations

Migrations run automatically on container start via:
```
alembic upgrade head
```

To create a new migration after changing models:
```bash
docker compose exec backend alembic revision --autogenerate -m "description"
```

---

## Production Checklist

- [ ] Set strong `SECRET_KEY` (64+ random chars)
- [ ] Set strong `DB_PASSWORD`
- [ ] Set `ENVIRONMENT=production`
- [ ] Configure real payment API keys
- [ ] Set up TLS (Let's Encrypt via Certbot or Cloudflare)
- [ ] Update CORS origins in `backend/app/main.py`
- [ ] Set up log aggregation (Loki / CloudWatch)
- [ ] Configure backups for `postgres_data` volume
- [ ] Enable Redis auth (`requirepass` in redis config)
- [ ] Add rate limiting to nginx for payment callbacks

---

## Project Structure

```
ntabolele/
├── .idx/dev.nix              Firebase Studio config
├── docker-compose.yml        Full stack (5 services)
├── nginx.conf                Reverse proxy
├── .env.example              All env vars documented
│
├── backend/
│   ├── app/
│   │   ├── main.py           FastAPI app + WebSocket endpoint
│   │   ├── models.py         SQLAlchemy models (all tables)
│   │   ├── schemas.py        Pydantic request/response schemas
│   │   ├── config.py         Settings (pydantic-settings)
│   │   ├── database.py       DB session + Base
│   │   ├── deps.py           Auth dependencies + Redis
│   │   ├── matching.py       Haversine geo-matching algorithm
│   │   ├── routes/
│   │   │   ├── auth.py       Register, login, refresh, logout
│   │   │   ├── drivers.py    Driver profile, location, availability
│   │   │   ├── trips.py      Hail, accept, start, complete, cancel
│   │   │   ├── credits.py    Balance, ledger, deduct/add helpers
│   │   │   ├── payments.py   Deposit + Mpesa/EcoCash/C-Pay + callbacks
│   │   │   ├── coordinators.py  Swap management
│   │   │   └── admin.py      Stats, user management, adjustments
│   │   └── websockets/
│   │       └── manager.py    ConnectionManager + Redis pub/sub
│   ├── alembic/versions/     DB migrations
│   └── seed_data.py          Demo data seeder
│
├── frontend/
│   └── src/
│       ├── App.tsx           Router + protected routes
│       ├── store/authStore   Zustand auth (persisted)
│       ├── hooks/
│       │   ├── useAuth.ts    Login/register/logout + token refresh
│       │   └── useTrip.ts    Real-time trip state
│       ├── services/
│       │   ├── api.ts        All API calls (TanStack Query)
│       │   └── websocket.ts  WS client + auto-reconnect
│       └── components/
│           ├── passenger/    Hail form, active trip, nearby drivers
│           ├── driver/       Online toggle, trip accept/start/complete
│           ├── coordinator/  Swap facilitation queue
│           ├── admin/        Stats, user & trip management
│           ├── credits/      Ledger viewer
│           └── payments/     Deposit modal (Mpesa/EcoCash/C-Pay)
│
└── scripts/
    ├── dev.sh                Start everything
    ├── seed.sh               Seed demo data
    ├── reset-db.sh           Wipe + re-migrate
    ├── logs.sh               Tail logs
    └── tunnel.sh             ngrok for payment callbacks
```
# ntabolele
