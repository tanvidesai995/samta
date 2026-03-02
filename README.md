# Samta — Voice-Enabled Psychometric Assessment Platform (PoC)

A voice-first platform for administering the PSS-10 (Perceived Stress Scale) assessment in English and Hindi using Sarvam AI's TTS and STT APIs.

---

## Project Structure

```
samta/
├── backend/         Node.js + Express + Prisma + PostgreSQL
└── frontend/        React + Vite
```

---

## Tech Stack

| Layer      | Technology                          |
|------------|-------------------------------------|
| Frontend   | React.js, Vite, React Router v6     |
| Backend    | Node.js, Express.js                 |
| ORM        | Prisma                              |
| Database   | PostgreSQL                          |
| Auth       | JWT + bcrypt                        |
| Voice      | Sarvam AI (TTS: bulbul:v3, STT: saaras:v3) |
| Testing    | Jest + Supertest (BE), Vitest + RTL (FE) |

---

## Milestones

- **Milestone 1 (current)** — Foundation & Core Infrastructure
- Milestone 2 — Voice Engine & Full Assessment Flow
- Milestone 3 — Admin Panel, Export, Hardening & Deployment

---

## Prerequisites

- Node.js >= 18
- PostgreSQL >= 14
- A Sarvam AI account with API keys ([dashboard.sarvam.ai](https://dashboard.sarvam.ai))

---

## Getting Started

### 1. Clone & Install

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 2. Environment Variables

Copy the example env files and fill in your values:

```bash
# Root level
cp .env.example .env

# Backend
cd backend && cp .env.example .env
```

See `.env.example` files for all required variables.

### 3. Database Setup

```bash
cd backend

# Run migrations
npx prisma migrate dev --name init

# Seed PSS-10 questions
npm run seed
```

### 4. Run in Development

```bash
# Terminal 1 — Backend (port 5000)
cd backend && npm run dev

# Terminal 2 — Frontend (port 5173)
cd frontend && npm run dev
```

---

## Authentication

Users are identified by a system-generated **UID** in the format `SAMTA-XXXX` (e.g. `SAMTA-4F2X`).

- **Register**: `POST /api/auth/register` — provide `name` + `password`, receive `uid`
- **Login**: `POST /api/auth/login` — provide `uid` + `password`, receive JWT
- All protected routes require `Authorization: Bearer <token>` header

---

## Database Schema

| Model    | Key Fields                                                         |
|----------|--------------------------------------------------------------------|
| User     | id, uid, name, passwordHash, createdAt                            |
| Session  | id, userId, language, status, startedAt, completedAt, totalScore  |
| Question | id, orderIndex, textEn, textHi, isReversed                        |
| Response | id, sessionId, questionId, audioUrl, transcription, rawScore      |

---

## Sarvam AI Integration

Service wrappers live in `backend/src/services/sarvam.service.js`.

| Service | Model      | WebSocket |
|---------|------------|-----------|
| TTS     | bulbul:v3  | Streaming WebSocket — send config + text, receive audio chunks |
| STT     | saaras:v3  | Streaming WebSocket — send WAV audio, receive transcript |

**Supported audio formats (STT):** WAV, PCM (pcm_s16le, pcm_l16, pcm_raw)  
**TTS voices:** `shubh` (English), `meera` (Hindi)

> ⚠️ MediaRecorder captures `audio/wav` via the `useMediaRecorder` hook (16kHz). Ensure browser compatibility is tested before Milestone 2 integration.

---

## Running Tests

```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test
```

---

## Environment Variables Reference

### Backend (`backend/.env`)

```
DATABASE_URL=postgresql://user:password@localhost:5432/samta
JWT_SECRET=your_jwt_secret_here
JWT_EXPIRES_IN=7d
SARVAM_TTS_API_KEY=your_sarvam_tts_key
SARVAM_STT_API_KEY=your_sarvam_stt_key
PORT=5000
NODE_ENV=development
```

### Frontend (`frontend/.env`)

```
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## Folder Conventions

- `src/services/` — external API integrations (Sarvam, etc.)
- `src/controllers/` — request/response handling
- `src/middleware/` — Express middleware (auth, error handling)
- `src/utils/` — pure utility functions
- `tests/` — all test files mirroring `src/` structure

---

## Notes for Future Milestones

- Milestone 2 will implement full streaming TTS playback during question delivery and live STT transcription of participant responses.
- Language can be switched mid-assessment; the active `language` field on the current `Session` will be updated and the Sarvam service layer will re-configure accordingly.
- PSS-10 reverse scoring logic (items 4, 5, 7, 8) is seeded via `isReversed` flag — scoring engine to be implemented in Milestone 3.
