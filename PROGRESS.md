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
- [x] Update `EventFormModal` edit flow to send `totalCapacity` and surface confirmed booking minimums cleanly.
- [x] Admin UI: custom category input/creation + past-events toggle (`includePast=true`).
- [x] Optional public Landing Page on `/` for unauthenticated visitors and currency display polish.
- [x] Frontend tests for mid-session `401` token expiration and double-click booking guard.
- [x] Split Playwright E2E tests into `auth.spec.ts`, `booking.spec.ts`, and `admin.spec.ts`.

### Phase 5 & Milestones C–D: Deployment, Verification & Deliverables

> **Handoff Note for Next IDE / AI Session** (Updated: 2026-12-12 22:30 IST):
> Review `AGENTS.md` and `assessment.md` before making edits. Follow strict **Red → Green → Refactor** TDD, use Conventional Commits with **two blank lines** before `Co-authored-by:` (`git commit --cleanup=whitespace ...`), and **never** commit or push without explicit user instruction.

---

## 4. Current Repository & Environment Snapshot (Handoff State)

### Git State (`main`)
- **Remote (`origin/main`):** `2e2debe` (`refactor(frontend): extract ModalShell and shared EVENT_CATEGORIES constant`).
- **Local Commits on `main` (5 unpushed commits ahead of `origin/main`):**
  1. `08f5417` — Milestone A **Red**: `Booking.totalPrice` widened to `@db.Decimal(16, 2)` + failing hardening/race/boundary tests.
  2. `c5b6090` — Milestone A **Green**: live DB user/role check in `createRequireAuth`, `totalCapacity >= confirmedBooked` guard on `PUT /api/events/:id`, `MAX_SEATS_CAPACITY` overflow check on `add-seats`, and `ADMIN`-only `GET /api/events?includePast=true`.
  3. `59b60ea` — Milestone A **Refactor**: `listMany()` helper in `PrismaEventRepository`, `listUpcomingEvents()` delegation in `EventService`, unit mock/test completion, and `PROGRESS.md` update.
  4. `d7d80fc` — Milestone B **Red**: failing Vitest/RTL tests for `₹` INR formatting, `LandingPage`, `totalCapacity` edit validation, custom categories, `includePast` toggle, mid-session `401` auto-logout, and double-click booking guard.
  5. `c0dd7ba` — Milestone B **Green**: implemented INR (`₹`), `LandingPage` at `/`, capacity-safe `EventFormModal`, custom categories, Admin **Show past events** toggle, mid-session `401` logout + `submittingRef` guard, and modular Playwright specs (`auth.spec.ts`, `booking.spec.ts`, `admin.spec.ts`).
- **Modified Tracked Files (Uncommitted — Ready for Milestone B Refactor Commit):**
  - `frontend/src/utils/formatters.ts` (added `formatCategoryLabel`, `isPastEvent`)
  - `frontend/src/components/EventCard.tsx` (reuses `isPastEvent`)
  - `frontend/src/components/EventSearchBar.tsx` (reuses `formatCategoryLabel`)
  - `frontend/src/components/EventFormModal.tsx` (extracted pure `validateEventForm`, reuses `getAvailableCategories` & `formatCategoryLabel`)
  - `frontend/src/pages/AdminEventsPage.tsx` (reuses `isPastEvent`)
  - `PROGRESS.md` (this file)
- **Untracked Files in Working Tree (Hold for Milestone C Commits):**
  - `docs/TEST_REPORT.md` and `docs/screenshots/01-login-page.png` .. `06-admin-panel.png` (pre-Milestone-B snapshot; refresh in Milestone C before committing)
  - `prompts/transcript.jsonl` and `prompts/transcript_full.jsonl` (keep raw/unedited; append next IDE session transcript in Milestone C)
- **Ignored Files (Never Commit):** `assessment.md`, `Event Ticket Booking System Incubyte Assessment.pdf`, `.env`, `test-results/`, `playwright-report/`.

### Local Infrastructure & Verified Baseline
- **Docker PostgreSQL (`docker-compose.yml`):** Container `etbs-kata-postgres` (`postgres:16-alpine`) on port **`5433`** with `event_booking_dev` and `event_booking_test`. Latest migration `20261212161021_widen_booking_total_price_decimal` is already applied to both databases.
  - Ensure Docker container is running when resuming: `docker compose up -d` (Docker binary on this Mac: `/Applications/Docker.app/Contents/Resources/bin/docker`).
- **Latest Verified Passing Suites (before this `PROGRESS.md` edit):**
  - **Backend (`npm --prefix backend test`):** `10` test files passed, **`108/108`** tests passed (`typecheck`, `lint`, and `build` also exit `0`).
  - **Frontend (`npm --prefix frontend test`):** `13` test files passed, **`51/51`** tests passed (`typecheck` and `vite build` exit `0`).
  - **Playwright E2E (`npm --prefix frontend run test:e2e`):** `3` specs passed (`auth.spec.ts`, `booking.spec.ts`, `admin.spec.ts`). Note: `playwright.config.ts` supports `PLAYWRIGHT_BASE_URL` and `helpers.ts` supports `PLAYWRIGHT_API_URL` if custom ports are needed.

---

## 5. Detailed Remaining Work Roadmap

### Step 1 (Immediate): Close & Commit Milestone B Refactor
- [ ] Re-run verification across both workspaces after handoff edits:
  - `npm --prefix backend run typecheck && npm --prefix backend run lint && npm --prefix backend test`
  - `npm --prefix frontend test && npm --prefix frontend run typecheck && npm --prefix frontend run build`
  - Optionally re-run Playwright E2E (`npm --prefix frontend run test:e2e`) with dev servers (`npm --prefix backend run dev`, `npm --prefix frontend run dev`) and seeded DB (`npm --prefix backend run seed`).
- [ ] With user approval, stage and commit the 6 verified **Milestone B Refactor** files (`PROGRESS.md`, `frontend/src/utils/formatters.ts`, `frontend/src/components/EventCard.tsx`, `frontend/src/components/EventSearchBar.tsx`, `frontend/src/components/EventFormModal.tsx`, `frontend/src/pages/AdminEventsPage.tsx`) using `--cleanup=whitespace` and the `Co-authored-by:` trailer (keep `docs/` and `prompts/` out of this commit).
- [ ] Push `main` commits (`08f5417` through Milestone B Refactor) to `origin/main` when explicitly instructed by the user.

### Milestone C: Test Report, Screenshots, `README.md`, & Prompts Archive
- [ ] **C.1 Refresh Coverage & `docs/TEST_REPORT.md`:**
  - Run `npm --prefix backend run test:coverage` (`108` tests) and `npm --prefix frontend run test:coverage` (`51` tests) plus `npm --prefix frontend run test:e2e` (`3` specs).
  - Rewrite/update `docs/TEST_REPORT.md` with post-Milestone-A & post-Milestone-B counts, coverage percentages, concurrency/hardening verification notes, INR (`₹`) currency, and split Playwright E2E summary.
- [ ] **C.2 Refresh UI Screenshots (`docs/screenshots/`):**
  - Capture fresh Playwright screenshots against the updated UI showing:
    - Public Landing Page (`/`) with Sign In / Create Account CTAs (`00-landing-page.png`)
    - Login Page (`01-login-page.png`)
    - Events Dashboard with `₹` INR pricing & custom categories filter (`02-events-dashboard.png`)
    - Book Tickets Modal with live `₹` total (`03-book-tickets-modal.png`)
    - My Bookings with `₹` total paid & Cancel action (`04-my-bookings.png`)
    - Admin Create/Edit Modal showing custom category & `Total Capacity` (`05-admin-create-event-modal.png`)
    - Admin Panel with `Show past events` toggle & management actions (`06-admin-panel.png`)
  - Commit updated `docs/TEST_REPORT.md` and `docs/screenshots/`.
- [ ] **C.3 Create Comprehensive `README.md`:**
  - Project overview, SOLID layered backend architecture (`routes` → `controllers` → `services` → `repositories`), and React SPA structure.
  - Domain & security design notes: JWT live DB user/role check, atomic seat decrement/restore, `totalCapacity >= confirmedBooked` guard, `totalPrice` historical snapshot, why cancelled-booking deletion returns `409` (audit integrity), and UTC `endDate` inclusivity.
  - Local setup guide: Docker (`docker compose up -d`), `backend/.env` (`PORT=3000`, `DATABASE_URL` on port `5433`, `JWT_SECRET`, `CORS_ORIGIN`), Prisma migrations & seed (`npm run prisma:migrate`, `npm run seed`, seeded admin credentials `admin@eventbook.local`), frontend `.env` (`VITE_API_URL`), and all test/coverage/E2E commands.
  - Embedded screenshots (`docs/screenshots/...`), link to `docs/TEST_REPORT.md`, and live deployment URL (populated in Milestone D).
  - **Mandatory `"My AI Usage"` section** (per `assessment.md`): tools used (Gemini / Antigravity + any IDE assistant used to finish Milestones C–D), concrete examples of how AI was used (TDD Red-Green-Refactor test/code generation, concurrency & edge-case analysis, E2E automation, debugging), and personal reflection on workflow impact and verification discipline.
- [ ] **C.4 Finalize `prompts/` Archive:**
  - Keep existing raw exports (`prompts/transcript.jsonl`, `prompts/transcript_full.jsonl`) unmodified (only redact personal info, secrets, or sensitive local paths if needed—never summarize or convert).
  - Export and add the complete raw transcript(s) from the new IDE session(s) used for Milestones B wrap-up, C, and D before final submission.

### Milestone D: Cloud Deployment & Final Assessment Audit
- [ ] **D.1 SPA Routing & Production Config Check:**
  - Add `frontend/vercel.json` SPA rewrite (`{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`) so direct browser refreshes on `/login`, `/register`, `/bookings`, or `/admin` do not return `404` in production.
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
  - Confirm `git status` is clean, `.env` / secrets are excluded, `assessment.md` and PDF are untouched/ignored, and all commits are pushed to GitHub.
  - Share public GitHub repository URL, or create & verify a Git bundle if submitting offline:
    ```bash
    git bundle create <your-full-name>.bundle --all
    git bundle verify <your-full-name>.bundle
    ```
