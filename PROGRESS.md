# PROGRESS.md

Tracking architectural decisions, completed milestones, and remaining tasks for the **Event Ticket Booking System** kata.

---

## 1. Finalized Decisions

| Area | Decision | Rationale |
| :--- | :--- | :--- |
| **Backend** | Node.js + TypeScript + Express | Shared TypeScript language across stack; minimal magic makes SOLID boundaries (`routes` → `controllers` → `services` → `repositories`) transparent and easy to test with TDD. |
| **Database & ORM** | PostgreSQL + Prisma ORM | Avoids SQLite ephemeral-disk data loss on free-tier deployment; ensures 100% dev/prod parity (e.g., case-insensitive search, decimal/date handling, atomic transactions for seat booking/cancellation). |
| **Local DB Environment** | Docker (`postgres:16-alpine` via `docker-compose.yml`) | Isolated, reproducible one-command local setup with separate `dev` and `test` databases. |
| **Production DB** | Managed PostgreSQL (Neon or Supabase free tier) | Persistent free-tier Postgres compatible with `DATABASE_URL` and Prisma migrations. |
| **Frontend** | React + Vite + TypeScript + Tailwind CSS + React Router | Pure SPA matching assessment requirements (`HTML5, CSS3, Tailwind, and React`), fast dev/build, type-safe API integration. |
| **Auth & RBAC** | Stateless JWT (`Bearer` token) + `bcrypt` + `USER`/`ADMIN` roles | Standard REST authentication; public registration enforces `USER` role while admin account is provisioned via seed script. |
| **Testing** | Vitest + Supertest (Backend) / Vitest + React Testing Library (Frontend) | Fast TypeScript-native test runner across both workspaces; supports unit tests, real Postgres integration tests, UI tests, and coverage/test reports. |
| **Git & AI Co-Authorship** | Red-Green-Refactor milestones gated by user review + `Co-authored-by: Gemini <noreply@google.com>` | Keeps TDD history clean and transparent; commits only occur after showing diff + observed vs. expected test results and receiving explicit user approval. |

---

## 2. Completed Tasks

- [x] Read and extract original PDF into `assessment.md` without summarizing or altering requirements.
- [x] Verify `assessment.md` against the original PDF (1,229 / 1,229 token match).
- [x] Inspect local toolchain (`node v24.20.0`, `npm 11.19.0`, `git 2.54.0`, Docker Desktop binary).
- [x] Finalize tech stack, database strategy, layered architecture, testing strategy, and roadmap.
- [x] Finalize AI co-author trailer (`Co-authored-by: Gemini <noreply@google.com>`).
- [x] Create `AGENTS.md` and `PROGRESS.md`.

---

## 3. Pending Tasks

### Phase 0: Repository & Project Setup
- [x] Initialize fresh Git repository (`git init`) and `.gitignore`.
- [x] Create `docker-compose.yml` for local PostgreSQL (`dev` and `test` databases) and `.env.example` files.
- [x] Scaffold `backend/` (TypeScript, Express, Prisma + PostgreSQL schema, Vitest, Supertest, ESLint/Prettier).
- [x] Scaffold `frontend/` (Vite, React, TypeScript, Tailwind CSS, React Router, Vitest, React Testing Library).
- [x] Create `prompts/` folder at repository root.

### Phase 1: Authentication & RBAC (TDD: Red → Green → Refactor)
- [x] Design Prisma `User` model (`id`, `name`, `email`, `passwordHash`, `role`, timestamps) and run initial migration.
- [x] Password hashing & JWT utility tests + implementation.
- [x] `POST /api/auth/register` (validation, duplicate email check, forced `USER` role).
- [x] `POST /api/auth/login` (credential check, JWT issuance).
- [x] `requireAuth` and `requireAdmin` middleware (`401` / `403` enforcement).
- [x] Admin + sample events seed script (`seed.ts`).

### Phase 2: Events Management & Search (TDD: Red → Green → Refactor)
- [x] Design Prisma `Event` model (`id`, `eventCode`, `name`, `venue`, `category`, `dateTime`, `ticketPrice`, `seatsAvailable`, timestamps) and migrate.
- [x] `POST /api/events` (Admin only; unique `eventCode` enforcement).
- [x] `GET /api/events` (Protected; list upcoming events).
- [x] `GET /api/events/search` (Protected; filter by `name`, `venue`, `category`, date range, price range).
- [x] `PUT /api/events/:id` (Admin only; unique `eventCode` check on update).
- [x] `DELETE /api/events/:id` (Admin only; safe handling if event does not exist or has bookings).
- [x] `POST /api/events/:id/add-seats` (Admin only; positive whole number `{ "seats": ... }` validation).

### Phase 3: Bookings & Cancellation (TDD: Red → Green → Refactor)
- [x] Design Prisma `Booking` model (`id`, `userId`, `eventId`, `tickets`, `totalPrice`, `bookedAt`, `status`) and migrate.
- [x] `POST /api/events/:id/book`:
  - [x] Reject non-integer, `< 1`, or `> seatsAvailable` (verify seats unchanged).
  - [x] Reject past events.
  - [x] Atomic transaction decrementing `seatsAvailable` and storing booking snapshot (`totalPrice`, `confirmed`).
  - [x] Concurrency test for simultaneous bookings competing for remaining seats.
- [x] `GET /api/bookings/me` (Protected; return logged-in user's bookings).
- [x] `POST /api/bookings/:id/cancel`:
  - [x] Reject unauthorized user (`403`).
  - [x] Reject already-cancelled booking (no double-cancellation).
  - [x] Reject cancelling after event start time.
  - [x] Atomic transaction marking `cancelled` and returning seats to `seatsAvailable`.

### Phase 4: Frontend SPA (React + Tailwind CSS)
- [x] API client, AuthContext, and protected route wrappers (User & Admin).
- [x] Registration and Login pages with validation & error feedback.
- [x] Events Dashboard / Homepage showing upcoming events, status badges, and search/filter controls (`name`, `venue`, `category`, date range, price range).
- [x] Booking modal/flow with ticket count selector and disabled "Book" button for sold-out or started/past events.
- [x] "My Bookings" page displaying booking history, total price, status, and conditional "Cancel" button.
- [x] Admin Dashboard / Forms to create, edit, delete events, and add seats.
- [x] Frontend component & flow tests (Vitest + React Testing Library).

### Milestone A: Backend Hardening & Edge-Case Coverage (TDD: Red → Green → Refactor)
- [x] Widen `Booking.totalPrice` to `DECIMAL(16, 2)` via Prisma migration across `dev` and `test` databases.
- [x] Live DB user & role verification in `createRequireAuth(userRepository)` (deleted user `401`, demoted admin immediate `403`).
- [x] Total capacity guard (`totalCapacity >= confirmedBooked`) replacing raw `seatsAvailable` on `PUT /api/events/:id`.
- [x] `POST /api/events/:id/add-seats` maximum capacity overflow guard (`MAX_SEATS_CAPACITY = 1,000,000`).
- [x] Admin-only `GET /api/events?includePast=true` (Admin `200`, standard User `403`).
- [x] Exact `dateTime === now` fake-clock boundary tests, 20-way concurrent booking race test, clean `500` error handler unit test, UTC midnight IST `endDate` boundary test, and cancelled-only booking `DELETE` `409` test.

### Milestone B: Frontend Enhancements & Modular Playwright E2E
- [ ] Update `EventFormModal` edit flow to send `totalCapacity` and surface confirmed booking minimums cleanly.
- [ ] Admin UI: custom category input/creation + past-events toggle (`includePast=true`).
- [ ] Optional public Landing Page on `/` for unauthenticated visitors and currency display polish.
- [ ] Frontend tests for mid-session `401` token expiration and double-click booking guard.
- [ ] Split Playwright E2E tests into `auth.spec.ts`, `booking.spec.ts`, and `admin.spec.ts`.

### Phase 5 & Milestones C–D: Deployment, Verification & Deliverables
- [x] Run full backend + frontend test suites and generate initial test report (`docs/TEST_REPORT.md` + Playwright E2E).
- [x] Capture screenshots of final application in action (`docs/screenshots/`).
- [ ] Refresh `docs/TEST_REPORT.md` & screenshots after Milestone B changes.
- [ ] Deploy PostgreSQL (Neon/Supabase), backend API, and frontend SPA; verify end-to-end live flow.
- [ ] Write comprehensive `README.md` (overview, local setup, screenshots, test report, deployed link, mandatory **"My AI Usage"** section).
- [ ] Place complete, unedited AI session history files in `prompts/`.
- [ ] Final audit against all requirements in `assessment.md` and prepare GitHub link / `.bundle`.
