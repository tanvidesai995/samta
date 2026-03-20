# SAMTA

**Stress Assessment & Multilingual Turn Analysis** — a voice-enabled PSS-10 psychometric assessment platform delivering a fully automated, bilingual (EN/HI) assessment via conversational voice interaction.

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js 20, Express 4, Prisma 5, PostgreSQL 16 |
| Frontend | React 18, Vite, React Router 6 |
| Speech-to-Text | Sarvam saaras:v3 (WebSocket) |
| Text-to-Speech | Sarvam bulbul:v3 (WebSocket) |
| LLM (Tier 3) | Sarvam-M chat completions (REST) |
| Security | Helmet, express-rate-limit |
| Containerisation | Docker, Docker Compose (local dev only) |
| Deployment | Render.com (backend: Web Service, frontend: Static Site) |

## Prerequisites

- Node.js 20+
- PostgreSQL 16 (or Docker)
- Sarvam AI API keys (TTS, STT, Chat)

## Local Setup

```bash
# 1. Clone and install dependencies
git clone <repo-url>
cd samta

cd backend && npm install
cd ../frontend && npm install

# 2. Configure environment
cp backend/.env.example backend/.env
# Fill in the values below in backend/.env

# 3. Run migrations and seed
cd backend
npx prisma migrate dev
npm run seed         # Seeds PSS-10 questions
npm run seed:admin   # Creates default admin user

# 4. Start dev servers (two terminals)
cd backend && npm run dev      # http://localhost:5000
cd frontend && npm run dev     # http://localhost:5173
```

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/samta` |
| `JWT_SECRET` | JWT signing secret (≥32 chars) | `your_long_random_secret` |
| `JWT_EXPIRES_IN` | JWT expiry duration | `7d` |
| `SARVAM_TTS_API_KEY` | Sarvam bulbul:v3 TTS key | `sk-...` |
| `SARVAM_STT_API_KEY` | Sarvam saaras:v3 STT key | `sk-...` |
| `SARVAM_CHAT_API_KEY` | Sarvam-M chat key | `sk-...` |
| `PORT` | Backend port | `5000` |
| `ALLOWED_ORIGIN` | CORS allowed origin (production) | `https://samta.yourdomain.com` |
| `VITE_API_BASE_URL` | Backend URL (frontend env var) | `https://samta-api.onrender.com/api` |

## Running Tests

```bash
# Backend
cd backend && npm test

# Frontend
cd frontend && npm test
```

## Docker Compose (Local Dev)

```bash
# From project root
docker compose up --build

# Verify backend is healthy
curl http://localhost:5000/api/health
# → {"status":"ok","timestamp":"...","service":"samta-backend"}
```

> **Note:** Docker Compose is for local development only. Render deployment does not use it.

## Render Deployment

1. **Create Render PostgreSQL** → copy `DATABASE_URL`
2. **Create Render Web Service** for backend:
   - Build: `npm install && npx prisma generate`
   - Start: `npx prisma migrate deploy && npm run seed && npm run seed:admin && npm start`
   - Set all env vars from the table above
3. **Create Render Static Site** for frontend:
   - Build: `npm run build`
   - Publish dir: `dist`
   - Set `VITE_API_BASE_URL` to backend service URL (e.g. `https://samta-api.onrender.com/api`)

## Admin Panel

Default admin credentials (change after first login):
- **UID:** `SAMTA-ADMIN`
- **Password:** `changeme123`

Navigate to `/admin` after logging in.

## Architecture

See [`docs/architecture.md`](./docs/architecture.md) for the full turn loop diagram and scoring logic.

### 3-Tier Orchestrator (summary)

| Tier | Trigger | Cost |
|---|---|---|
| **1** Keyword match | Score extracted from transcript | ₹0 |
| **2** No match (retry < 2) | Prompt user to repeat | ₹0 |
| **3** Clarification / retry ≥ 2 | Sarvam-M explains question | ₹0 |
