# Krikbuzz Live

A real-time cricket match centre featuring live scoreboard updates, ball-by-ball AI commentary, over predictions, a live leaderboard, AI-moderated fan chat, and an "Ask the Match" AI assistant.

---

## 1. Project Overview & Objectives
Krikbuzz Live is a full-stack, real-time cricket match platform designed to deliver low-latency match updates and interactive fan engagement using a clean, modular architecture:
- Real-time delivery simulation and scoreboard calculation in cricket notation (`overs.balls`).
- Race-safe WebSocket broadcasting with sequence-based replay and automatic client reconnection.
- Role-based JWT authentication (`FAN` and `ADMIN`).
- Server-locked over predictions with automated scoring and live leaderboard updates.
- Rate-limited fan chat with fail-closed Gemini AI moderation.
- Non-blocking Gemini AI ball commentary and grounded "Ask the Match" Q&A.

---

## 2. Main Features
- **Authentication & Roles:** Secure signup/login (`bcrypt` + `JWT`), `FAN` and `ADMIN` role enforcement.
- **Live Match Engine:** Permanent `demo` match (`India vs Australia — Live T20`) with server-side simulator (`2.5s` interval), innings transitions, and accurate cricket overs/run-rate calculation.
- **Native WebSocket Hub (`/ws`):** Replay missed deliveries (`?matchId=demo&since=<seq>`), live broadcast (`ball`, `over_completed`, `leaderboard_update`, `chat_message`, `commentary_update`, `match_reset`), and automatic frontend re-sync.
- **Fan Predictions & Leaderboard:** Predict runs (`0-5`, `6-10`, `11+`) per upcoming over, automatic locking when an over begins, `10`/`3`/`0` point scoring, and live-sorted leaderboard.
- **AI-Moderated Fan Chat:** Sliding-window rate limit (5 messages / 10s per user) + fail-closed Gemini moderation before PostgreSQL persistence and WebSocket broadcast.
- **AI Ball Commentary & Ask the Match:** Asynchronous non-blocking Gemini commentary with deterministic fallback, plus grounded Q&A (`10` questions/minute rate limit) with prompt-injection protection.
- **Admin Simulator Controls:** Protected UI & API controls to `start`, `stop`, `step`, and `reset` the demo match.

---

## 3. Technology Stack
- **Frontend:** React.js (`19.x`) + Vite (`8.x`)
- **Backend:** Node.js + Express.js (`5.x`)
- **Database:** PostgreSQL (`pg`)
- **Real-Time:** Native WebSockets (`ws`)
- **Authentication:** JSON Web Tokens (`jsonwebtoken`) + `bcrypt`
- **AI:** Google Gemini API (`generateContent` REST)

---

## 4. System Architecture
```text
[React + Vite Frontend]
   ├── REST (HTTP/JSON + Bearer JWT) ──▶ [Express.js API Server]
   │                                           ├── Auth & Role Middleware
   │                                           ├── Rate Limiters (Chat & Ask)
   │                                           ├── Gemini AI (Moderation, Commentary, Ask)
   │                                           └── [PostgreSQL (pg Pool)]
   │                                                 ├── users, matches, innings
   │                                                 └── balls, predictions, chat_messages
   └── Native WebSocket (/ws?matchId=demo&since=N) ◀── [ws Hub + Ball Simulator]
```

---

## 5. Project Folder Structure
```text
Krikbuzz-Live/
├── backend/
│   ├── src/
│   │   ├── config/          # env.js, db.js
│   │   ├── controllers/     # auth, match, prediction, chat, ask
│   │   ├── db/              # schema.sql, initDb.js
│   │   ├── middleware/      # auth.middleware.js, rateLimit.middleware.js
│   │   ├── routes/          # health.routes.js, auth.routes.js, match.routes.js
│   │   ├── services/        # scoreboard, simulator, prediction, geminiCommentary, geminiModeration, askMatch
│   │   ├── websocket/       # wsServer.js
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # AdminSimulatorPanel, AskMatchPanel, CommentaryFeed, FanChatPanel, Layout, LeaderboardCard, Navbar, PredictionsPanel, ProtectedRoute, ScoreboardCard, StatusCard
│   │   ├── config/          # env.js
│   │   ├── context/         # AuthContext.jsx
│   │   ├── hooks/           # useMatchWebSocket.js
│   │   ├── pages/           # LoginPage.jsx, SignupPage.jsx
│   │   ├── services/        # askService, authService, chatService, healthService, matchService, predictionService, simulatorService
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## 6. PostgreSQL Installation & Database Setup
1. Install PostgreSQL (v14+ / v18) and ensure the service is running on `localhost:5432`.
2. Create the database:
   ```sql
   CREATE DATABASE krikbuzz_live;
   ```
3. Tables (`users`, `matches`, `innings`, `balls`, `predictions`, `chat_messages`) and the `demo` match are created automatically and idempotently on backend startup via `backend/src/db/initDb.js`.

---

## 7. Backend Installation & Startup
```bash
cd backend
cp .env.example .env   # Fill in your PostgreSQL password, JWT_SECRET, ADMIN_*, and GEMINI_API_KEY
npm install
npm run dev            # Development (node --watch src/server.js)
# npm start            # Production (node src/server.js)
```
Backend runs on `http://localhost:5000` with WebSocket at `ws://localhost:5000/ws`.

---

## 8. Frontend Installation & Startup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev            # Development server at http://localhost:5173
# npm run build        # Production build into frontend/dist
```

---

## 9. Environment Variable Configuration

### Backend (`backend/.env`)
| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `PORT` | HTTP/WS server port | `5000` |
| `NODE_ENV` | `development` or `production` | `development` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |
| `DATABASE_URL` | Full Postgres connection string (optional in local dev) | `postgresql://user:pass@host:5432/krikbuzz_live` |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Local PostgreSQL credentials | `localhost`, `5432`, `krikbuzz_live`, `postgres`, `...` |
| `JWT_SECRET` | Secret key for signing JWTs | Strong random string |
| `JWT_EXPIRES_IN` | Token expiration window | `7d` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional initial `ADMIN` user seed | `Krikbuzz Admin`, `admin@krikbuzz.live`, `...` |
| `GEMINI_API_KEY` | Google Gemini API key | Your Gemini key |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |

### Frontend (`frontend/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Backend REST base URL | `http://localhost:5000` |
| `VITE_WS_URL` | Backend WebSocket URL | `ws://localhost:5000/ws` |

---

## 10. API Endpoint Documentation

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{"status":"ok"}` |
| `POST` | `/api/auth/signup` | Public | Register a `FAN` account; returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Login; returns `{ token, user }` |
| `GET` | `/api/auth/me` | JWT | Returns authenticated `{ user }` |
| `GET` | `/api/auth/admin-test` | JWT (`ADMIN`) | Role verification endpoint |
| `GET` | `/api/matches` | Public | List all matches with scoreboards |
| `GET` | `/api/matches/:id` | Public | Match details, innings, and scoreboard |
| `GET` | `/api/matches/:id/balls?since=0` | Public | Deliveries in ascending `seq` order |
| `POST` | `/api/matches/:id/simulate` | JWT (`ADMIN`) | Body `{ action: "start" \| "stop" \| "step" \| "reset" }` |
| `POST` | `/api/matches/:id/predictions` | JWT (`FAN`) | Body `{ innings, over, bucket: "0-5" \| "6-10" \| "11+" }` |
| `GET` | `/api/matches/:id/predictions/me` | JWT | Authenticated user's predictions |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard |
| `GET` | `/api/matches/:id/chat?limit=50` | Public | Chronological approved chat history |
| `POST` | `/api/matches/:id/chat` | JWT (`FAN`) | Rate-limited (5/10s) + Gemini-moderated chat |
| `POST` | `/api/matches/:id/ask` | JWT (`FAN` \| `ADMIN`) | Rate-limited (10/min) grounded Gemini Q&A |

---

## 11. JWT Authentication & User Roles
- Passwords are hashed with `bcrypt` (10 salt rounds); `password_hash` is never returned.
- Public signup always assigns `role = 'FAN'`.
- `ADMIN` accounts are seeded exclusively via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`.
- `authenticate` verifies `Authorization: Bearer <token>` and loads the current user from PostgreSQL.
- `requireRole(...)` enforces `403 Forbidden` for unauthorized roles.

---

## 12. Live Cricket Simulator
- Runs every `2500ms` for `demo` while `status === 'LIVE'`.
- Uses PostgreSQL row-level locking (`FOR UPDATE`) and `MAX(seq) + 1` so sequence numbers are strictly increasing and duplicate balls cannot occur across restarts.
- Computes overs in cricket notation (`completedOvers.ballsInOver`, e.g. `5.3`); wides and no-balls do not increment legal ball count.

---

## 13. WebSocket Broadcasting, Replay & Reconnection
- Connect at `/ws?matchId=demo&since=<lastSeq>`.
- Server registers the subscriber immediately, replays missed deliveries (`seq > since`) in ascending order, buffers any concurrent live commits during replay, and deduplicates by `seq`.
- Event types: `connection`, `ball`, `over_completed`, `leaderboard_update`, `chat_message`, `commentary_update`, `match_reset`.
- Frontend (`useMatchWebSocket`) automatically reconnects with `since=<lastSeq>` and triggers chat/leaderboard re-sync.

---

## 14. Prediction System & Leaderboard
- Fans predict `0-5`, `6-10`, or `11+` runs for an upcoming over.
- Server locks predictions as soon as any delivery (`over_number >= over`) exists in PostgreSQL for that over (`409 Conflict`).
- On over completion, points are awarded idempotently (`WHERE points IS NULL`): `10` exact, `3` adjacent, `0` otherwise.

---

## 15. Fan Chat & AI Moderation
- Enforces `5 messages / 10 seconds` per user (`429 Too Many Requests`).
- Gemini AI checks every message before saving; rejected messages return `422` and are never broadcast.
- Fail-closed: if `GEMINI_API_KEY` is missing or Gemini fails, returns `503` without saving or broadcasting.

---

## 16. AI Ball Commentary
- Triggered asynchronously after a ball is committed to PostgreSQL so the simulator is never blocked.
- Deduplicated per `(matchId, seq)` and falls back to deterministic delivery commentary on timeout/error.
- Updates `balls.commentary` and broadcasts `commentary_update`.

---

## 17. Ask the Match
- Retrieves live match metadata, scoreboard, batter/bowler stats, and recent balls from PostgreSQL.
- Uses strict system instructions and untrusted-input delimiters to prevent prompt injection and hallucination.
- Rate-limited to `10` requests per minute per user (`429`).

---

## 18. Admin Simulator Controls
- Visible only to `ADMIN` users in the UI (`AdminSimulatorPanel.jsx`) and enforced on `POST /api/matches/:id/simulate`.
- Supports `Start`, `Stop`, `Step (1 Ball)`, and `Reset Match` (clears balls, predictions, and chat for the match and leaves simulator stopped).

---

## 19. Testing Instructions
- Start PostgreSQL and ensure `backend/.env` is configured.
- Run `npm run build` inside `frontend/` to verify the production bundle.
- Start the backend (`cd backend && npm run dev`) and verify `GET http://localhost:5000/api/health` returns `{"status":"ok"}`.
- Connect a WebSocket client to `ws://localhost:5000/ws?matchId=demo&since=0` to observe live `ball` events.

---

## 20. Production Deployment Requirements
1. Set strong `JWT_SECRET`, valid `GEMINI_API_KEY`, and `ADMIN_EMAIL` / `ADMIN_PASSWORD` on the backend host.
2. Set `NODE_ENV=production` and `CORS_ORIGIN=https://<your-frontend-domain>`.
3. Use `DATABASE_URL` pointing to managed PostgreSQL (SSL enabled automatically when `NODE_ENV=production`).
4. Set `VITE_API_BASE_URL=https://<your-backend-domain>` and `VITE_WS_URL=wss://<your-backend-domain>/ws` on the frontend host.
