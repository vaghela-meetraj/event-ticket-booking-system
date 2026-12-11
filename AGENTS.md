# AGENTS.md

Project instructions, agreed architecture, coding guidelines, TDD workflow, and AI co-authorship rules for the **Event Ticket Booking System** kata (see [assessment.md](./assessment.md)).

---

## 1. Agreed Technology Stack & Architecture

### Stack
- **Backend:** Node.js + TypeScript + Express + Prisma ORM
- **Database:** PostgreSQL
  - **Local Dev & Automated Integration Tests:** Docker (`docker-compose.yml` running `postgres:16-alpine` with isolated `dev` and `test` databases)
  - **Production Deployment:** Managed PostgreSQL (e.g., Neon or Supabase free tier) via `DATABASE_URL`
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + React Router
- **Testing:**
  - **Backend Unit & Integration:** Vitest + Supertest (against real PostgreSQL test DB for integration tests; mocked repositories for fast unit tests)
  - **Frontend:** Vitest + React Testing Library + `jsdom`

### Backend Layered Architecture (SOLID)
Follow a strict separation of concerns:
1. **Routes (`routes/`)**: Express route definitions, middleware attachment (`requireAuth`, `requireAdmin`), and validation wiring. No business logic or DB queries.
2. **Controllers (`controllers/`)**: Parse HTTP request (`params`, `query`, `body`, authenticated `req.user`), call a Service, and map results/domain errors to HTTP status codes and JSON responses.
3. **Services (`services/`)**: Pure business rules and orchestration (event code uniqueness, whole-number ticket validation, past-event checks, booking price snapshot, cancellation ownership & state rules, atomic transaction boundaries). Must depend on repository interfaces/abstractions rather than Express `Request`/`Response` objects.
4. **Repositories (`repositories/`)**: Data-access layer wrapping Prisma queries and atomic transactions.
5. **Middleware & Errors (`middleware/`, `errors/`)**: Centralized JWT auth guard, role-based access guard, input validation (e.g., Zod), and typed domain errors (`400`, `401`, `403`, `404`, `409`) handled by one global error-handling middleware.

### Core Security & Data Integrity Rules
- **Passwords & Tokens:** Hash passwords with `bcrypt`; sign stateless JWTs (`Authorization: Bearer <token>`).
- **Role Enforcement:** Public `POST /api/auth/register` must **always** assign the standard `USER` role (never accept client-supplied admin roles). Admin accounts are created via a controlled seed script.
- **Protected Endpoints:** Secure all Events and Bookings endpoints with `requireAuth`; restrict admin endpoints (`POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`) with `requireAdmin`.
- **Transactional Integrity:** Ticket booking and booking cancellation must execute inside atomic database transactions / conditional updates so `seatsAvailable` can never go negative under concurrent requests and a booking can never be cancelled twice.
- **Price Snapshot:** Persist `totalPrice = event.ticketPrice * tickets` at booking time so later price edits do not alter past booking records.

---

## 2. Code Quality Guidelines

- **TypeScript Strictness:** Keep `strict: true` enabled. Avoid `any`; model explicit DTOs, domain types, and API error responses.
- **SOLID & Clean Code:**
  - Single-responsibility functions and classes with shallow nesting and early returns.
  - Extract shared helpers instead of duplicating validation, auth checks, or error mapping.
  - Keep domain rules testable without booting an HTTP server.
- **Documentation & Naming:** Use clear, descriptive names for files, functions, variables, and tests. Add concise JSDoc/docstrings for public services/interfaces and brief comments explaining *why* for non-obvious logic (e.g., concurrency locks or timezone handling). Preserve existing unrelated comments/docstrings.
- **No Unrelated Edits:** Keep changes scoped to the active milestone. Never modify `assessment.md`.

---

## 3. TDD & Git Workflow (Strict Gate)

### Red-Green-Refactor Discipline
Every backend feature and business rule must follow **Red → Green → Refactor**:
1. **Red:** Write failing test(s) specifying the exact requirement or edge case. Run tests and verify they fail for the expected reason.
2. **Green:** Write the minimal production code required to make the failing test(s) pass. Run the test suite and verify all tests pass.
3. **Refactor:** Clean up duplication, improve naming/SOLID boundaries, and verify the full test suite still passes.

### Commit Approval Protocol
- **Never** run `git add`, `git commit`, or `git push` automatically or without explicit permission in the user's current message.
- Before committing any milestone (**Red**, **Green**, or **Refactor**), always present:
  1. Summary of files added/modified (`git status` / diff summary).
  2. **Observed test results vs. expected results** (failing test output for Red; passing test output for Green/Refactor).
  3. The exact proposed commit message.
- Wait for the user's explicit approval before staging or committing.

---

## 4. AI Co-Authorship & Assessment Compliance Policy

- **Commit Format:** Use **Conventional Commits** (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`) with clear, descriptive messages (never vague messages like `"wip"` or `"update"`).
- **Mandatory Co-Author Trailer:** For every commit where AI assisted (boilerplate, tests, implementation, debugging, docs), include **two empty lines** at the end of the commit message followed by the trailer:

  ```text
  git commit -m "test(bookings): add failing tests for ticket count validation

  Added unit tests covering non-integer, zero, negative, and
  over-capacity ticket booking requests.


  Co-authored-by: Gemini <noreply@google.com>"
  ```

- **Prompts Archive (`prompts/`):** Keep all raw, unmodified AI chat exports/transcripts in `prompts/` at the repository root (`.md`, `.json`, `.jsonl`, or `.txt`)—do **not** summarize, edit, or convert them (only credentials, personal info, and local paths may be redacted if needed).
- **README Documentation:** `README.md` must include project explanation, local setup (backend + frontend + Docker DB), screenshots, test report details, and the mandatory **"My AI Usage"** section.
- **Fresh Repository & Original Work:** All commits must belong to this fresh repository created after receiving the assessment; no code copied from external repositories or prior katas.
