# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**SAMTA** (Stress Assessment & Multilingual Turn Analysis) is a voice-enabled PSS-10 psychometric assessment platform supporting English and Hindi. Users answer 10 stress-scale questions via voice; the system transcribes, scores, and responds with synthesized speech.

## Commands

### Backend (`backend/`)
```bash
npm run dev          # Dev server with nodemon (port 5000)
npm start            # Production server
npm run seed         # Seed PSS-10 questions
npm run seed:admin   # Create default admin user
npm test             # Jest tests (--runInBand --forceExit)
npm run test:watch   # Watch mode
npm run test:coverage
```

### Frontend (`frontend/`)
```bash
npm run dev          # Vite dev server (port 5173)
npm run build        # Production build
npm test             # Vitest
npm run test:watch
npm run test:coverage
```

### Docker (local dev)
```bash
docker compose up --build   # Starts PostgreSQL (port 5433) + backend
```

### Single test
```bash
# Backend
cd backend && npx jest tests/path/to/file.test.js

# Frontend
cd frontend && npx vitest run src/path/to/file.test.jsx
```

## Architecture

### Turn Loop (Core Flow)
```
User audio → POST /api/sessions/:id/turn (multipart: audio + language)
  → Sarvam STT (saaras:v3) → transcript
  → Orchestrator (3-tier):
      Tier 1: keyword match → extract score directly (no LLM)
      Tier 2: no match, retryCount < 2 → send retry prompt (no LLM)
      Tier 3: retryCount ≥ 2 or clarification keyword → Sarvam-M LLM
  → TTS (bulbul:v3) → base64 audio
  → Response with next question + audio
  → After 10 questions → session closed, score stored
```

### Backend Structure (`backend/src/`)
- **`app.js`** — Express setup: CORS (localhost:5173, 3000, ALLOWED_ORIGIN), Helmet, rate limiting (100/15min general, 10/15min auth), 1MB body limit
- **`routes/`** → **`controllers/`** → **`services/`** — strict separation
- **`services/orchestrator.service.js`** — 3-tier classifier; core business logic
- **`services/scoring.service.js`** — PSS-10 scoring: 0–4 per question, reverse-score for items 4,5,7,8
- **`services/sarvam.service.js`** — TTS/STT WebSocket (bulbul:v3 / saaras:v3); speakers: en='shubh', hi='meera'
- **`services/sarvam-chat.service.js`** — Sarvam-M REST for Tier 3 clarifications
- **`middleware/authenticate.js`** — JWT verification, attaches user to `req`
- **`middleware/requireAdmin.js`** — Role gate for admin routes

### Database (Prisma + PostgreSQL)
- **User**: `uid` (SAMTA-XXXX format), `name`, `passwordHash`, `role` ('user'|'admin')
- **Session**: `userId`, `language`, `status` (IN_PROGRESS|COMPLETED|ABANDONED), `currentQuestionIndex`, `totalScore`
- **Question**: `orderIndex` (1–10), `textEn`, `textHi`, `isReversed`
- **Response**: `sessionId`, `questionId`, `transcription`, `rawScore`, `retryCount`, `clarificationUsed`, `turnType`

No in-memory server state — all state persisted in PostgreSQL.

### Frontend Structure (`frontend/src/`)
- **`App.jsx`** — React Router 6 routes with `ProtectedRoute`
- **`context/AuthContext.jsx`** — Global auth state (JWT storage/retrieval)
- **`hooks/useAssessmentSession.js`** — Session state and question progression
- **`hooks/useMediaRecorder.js`** — Audio capture
- **`services/api.js`** — HTTP client to backend
- **`pages/AssessmentPage.jsx`** — Main voice assessment flow

### Environment Variables
Backend requires (validated at startup — fails fast if missing):
```
DATABASE_URL, JWT_SECRET (min 32 chars), SARVAM_TTS_API_KEY, SARVAM_STT_API_KEY, SARVAM_CHAT_API_KEY
```
Frontend: `VITE_API_BASE_URL=http://localhost:5000/api`

See `backend/.env.example` and root `.env.example` for full list.

## Key Docs
- `docs/API_CONTRACT.md` — all endpoint specs
- `docs/ARCHITECTURE_DECISIONS.md` — design rationale
- `docs/architecture.md` — turn loop diagram
- `docs/deployment-guide.md` — Render.com deployment
