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
| **Git & AI Co-Authorship** | Red-Green-Refactor milestones gated by user review, with trailers for the AI tools that contributed | Commits follow review of the diff and observed versus expected test results. Both Gemini and Codex are credited where they contributed. |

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
- [x] Update `EventFormModal` edit flow to send `totalCapacity` and surface confirmed booking minimums cleanly.
- [x] Admin UI: custom category input/creation + past-events toggle (`includePast=true`).
- [x] Optional public Landing Page on `/` for unauthenticated visitors and currency display polish.
- [x] Frontend tests for mid-session `401` token expiration and double-click booking guard.
- [x] Split Playwright E2E tests into `auth.spec.ts`, `booking.spec.ts`, and `admin.spec.ts`.

### Phase 5 & Milestones C–D: Deployment, Verification & Deliverables

> **Handoff note** (updated 2026-12-13 IST).
> Review `AGENTS.md` and `assessment.md` before edits. Follow **Red → Green → Refactor** and use Conventional Commits. The installed Git collapses consecutive blank lines with `--cleanup=whitespace`. Use the approved `--cleanup=verbatim` to preserve the two empty lines before `Co-authored-by:`. Staging, committing, and pushing require explicit approval.

---

## 4. Current Repository & Environment Snapshot (Handoff State)

### Git State (`main`)
- **Remote (`origin/main`):** `2e2debe` (`refactor(frontend): extract ModalShell and shared EVENT_CATEGORIES constant`).
- **Application commits on `main` (9 ahead of `origin/main` at the start of Milestone C):**
  1. `08f5417` — Milestone A **Red**: `Booking.totalPrice` widened to `@db.Decimal(16, 2)` + failing hardening/race/boundary tests.
  2. `c5b6090` — Milestone A **Green**: live DB user/role check in `createRequireAuth`, `totalCapacity >= confirmedBooked` guard on `PUT /api/events/:id`, `MAX_SEATS_CAPACITY` overflow check on `add-seats`, and `ADMIN`-only `GET /api/events?includePast=true`.
  3. `59b60ea` — Milestone A **Refactor**: `listMany()` helper in `PrismaEventRepository`, `listUpcomingEvents()` delegation in `EventService`, unit mock/test completion, and `PROGRESS.md` update.
  4. `d7d80fc` — Milestone B **Red**: failing Vitest/RTL tests for `₹` INR formatting, `LandingPage`, `totalCapacity` edit validation, custom categories, `includePast` toggle, mid-session `401` auto-logout, and double-click booking guard.
  5. `c0dd7ba` — Milestone B **Green**: implemented INR (`₹`), `LandingPage` at `/`, capacity-safe `EventFormModal`, custom categories, Admin **Show past events** toggle, mid-session `401` logout + `submittingRef` guard, and modular Playwright specs (`auth.spec.ts`, `booking.spec.ts`, `admin.spec.ts`).
  6. `5e03fa9` — Milestone B **Refactor**: shared formatting and extracted event-form validation.
  7. `1933c77` — Evento **Red**: specified navigation, protected-route return, account and booking dialogs, and responsive behavior.
  8. `429d201` — Evento **Red** follow-up: covered the sticky navbar, sliding underline, compact desktop layout, and cards without photos.
  9. `42ccb89` — Evento **Green**: implemented the approved responsive design, sticky navigation, reduced-motion support, and account dialogs.
- **JWT startup follow-up on `main` (11 commits ahead of `origin/main` as of this update):**
  1. `d236426` — **Red**: added six configuration tests and reproduced four startup validation failures.
  2. `8a84d5f` — **Green**: removed the signing-secret fallback and required a valid value at startup.
- **Ignored Files (Never Commit):** `assessment.md`, `Event Ticket Booking System Incubyte Assessment.pdf`, `.env`, `test-results/`, `playwright-report/`.

### Local Infrastructure & Verified Baseline
- **Docker PostgreSQL (`docker-compose.yml`):** Container `etbs-kata-postgres` (`postgres:16-alpine`) on port **`5433`** with `event_booking_dev` and `event_booking_test`. Latest migration `20261212161021_widen_booking_total_price_decimal` is already applied to both databases.
  - Ensure Docker container is running when resuming: `docker compose up -d` (Docker binary on this Mac: `/Applications/Docker.app/Contents/Resources/bin/docker`).
- **Verified baseline for `42ccb89` (2026-12-13 IST)**
  - Backend coverage run: **108/108** tests in 10 files. Typecheck, lint, and build passed.
  - Frontend coverage run: **56/56** tests in 13 files. Typecheck and build passed.
  - Playwright: **12/12** tests in 4 specs covering auth, booking, admin, and responsive behavior.
  - See the [test report](docs/TEST_REPORT.md) for coverage and the [README](README.md) for reproduction steps.
- **Verified baseline for `8a84d5f` (2026-12-13 IST)**. Passed 114 backend, 56 frontend, and 12 Playwright tests, plus lint, type checks, builds, and a production-mode API smoke check on localhost.

---

## 5. Detailed Remaining Work Roadmap

### Milestone C: Test Report, Screenshots, README, and Prompts Archive

- [x] **C.1 Test report.** Refreshed coverage and documented 114 backend, 56 frontend, and 12 Playwright passes in [docs/TEST_REPORT.md](docs/TEST_REPORT.md).
- [x] **C.2 Final screenshots.** Captured the landing page, sign-in dialog, event dashboard, booking dialog, booking history, admin panel, and create/edit dialogs using the running app and a seeded PostgreSQL database. The screenshots show INR pricing, a custom category, and the capacity floor. Added mobile captures of the landing and events pages at 430 × 932.
- [x] **C.3 README.** Added the project overview, architecture, Docker and database setup, test commands, screenshots, and the required **My AI Usage** section.
- [x] **C.4 Prompts.** The original Antigravity export, Codex conversation, and standalone Claude assessment review are archived and linked from the README. Refresh the archives after further AI-assisted work.
- [x] **C.5 Commit deliverables.** The README, test report, final screenshots, and assessment conversation archives are included in the Milestone C commit.

### Milestone D: Cloud Deployment & Final Assessment Audit
- [ ] **D.1 SPA Routing & Production Config Check:**
  - The SPA rewrite in `frontend/vercel.json` is already committed. Verify that direct visits and refreshes work for `/events`, `/login`, `/register`, `/bookings`, and `/admin` on the deployed frontend.
  - Verify `backend/src/app.ts` `cors()` config handles the deployed frontend origin cleanly (no trailing slash mismatch in `CORS_ORIGIN`).
  - Confirm `prisma/seed.ts` sets strong production admin credentials (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`) via env vars when run in production.
- [ ] **D.2 Provision Managed PostgreSQL (Neon or Supabase free tier):**
  - Copy pooled/direct connection string into production `DATABASE_URL`.
  - Run `npx prisma migrate deploy` and `npm run seed` against the production database.
- [ ] **D.3 Deploy Backend API (Render / Railway) & Frontend SPA (Vercel):**
  - Backend env vars: `NODE_ENV=production`, `DATABASE_URL`, strong `JWT_SECRET`, `JWT_EXPIRES_IN=1d`, `CORS_ORIGIN=https://<your-vercel-domain>`. Verify `GET /api/health` returns `200 {"status":"ok"}`.
  - Frontend env vars: `VITE_API_URL=https://<your-backend-domain>`.
  - Run full live smoke verification on deployed app (Landing Page → Register → Browse/Search → Book in `₹` → My Bookings → Cancel → Admin Login → Create Custom Category Event → Add Seats → Edit `Total Capacity` → Toggle Past Events → Delete Event).
  - Update `README.md` with the live deployed URLs and commit.
- [ ] **D.4 Final Assessment Audit & Submission Packaging (`assessment.md`):**
  - Verify every functional, business-rule, security, TDD commit history (`Red → Green → Refactor`), `Co-authored-by:` two-blank-line format, `README.md`, `docs/TEST_REPORT.md`, screenshots, and `prompts/` requirement in `assessment.md`.
  - All 31 application commits have AI co-author trailers. The first 25 use one blank line before the trailer. The six most recent commits use two. Correcting the older commit messages changes historical commit hashes and requires approval.
  - Confirm the working tree is clean and that the original assessment, environment files, and secrets remain excluded. Refresh the AI archive with any additional deployment or submission work. Push to GitHub with explicit approval if submitting a repository link.
  - Share public GitHub repository URL, or create & verify a Git bundle if submitting offline:
    ```bash
    git bundle create <your-full-name>.bundle --all
    git bundle verify <your-full-name>.bundle
    ```
