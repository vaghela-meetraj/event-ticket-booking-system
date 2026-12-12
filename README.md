# Evento

Evento is a full-stack ticket booking application built for the Event Ticket Booking System TDD kata. Attendees can discover upcoming events, reserve tickets, and manage their bookings. Administrators can publish events and manage their capacity. The API uses PostgreSQL transactions to keep seat inventory and booking records consistent when requests overlap.

[Open the live Evento app](https://event-ticket-booking-system-tau-gules.vercel.app)<br>
**Note:** The backend is hosted on Render's free tier, so the first API request after a period of inactivity may take up to a minute.

[Run locally](#run-locally) · [Screenshots](#screenshots) · [Architecture](#architecture) · [API reference](#api-reference) · [Tests](#tests-and-verification) · [My AI Usage](#my-ai-usage)

## What you can do

| Area | Features |
| --- | --- |
| Event discovery | Browse upcoming events and combine filters for event name, venue, category, date range, and price range. Cards show the ticket price and seats remaining. |
| Booking | Choose a whole-number ticket quantity, see the total before confirming, and view confirmed and cancelled bookings. Sold-out and started events cannot be booked. |
| Cancellation | Cancel your own confirmed booking before the event starts. The booking stays in your history, and its seats return to the event. |
| Administration | Create and edit events, add custom categories, increase the available seats, adjust total capacity, and include past events in the management view. |
| Accounts and navigation | Register or sign in through a dialog on the landing page. The responsive header keeps navigation visible during scroll, and the active underline respects reduced-motion settings. |

## Run locally

You need Node.js with npm and Docker with Compose. Use Google Chrome for the Playwright suite. The project was verified with Node.js 24.20.0, npm 11.19.0, and PostgreSQL 16. Run the setup commands from the repository root.

### 1. Install dependencies and start the database

```sh
npm --prefix backend ci
npm --prefix frontend ci
docker compose up -d --wait
```

Compose exposes PostgreSQL on port `5433`. On first startup it creates `event_booking_dev` for the app and `event_booking_test` for integration tests.

### 2. Configure the workspaces

On a fresh checkout, create the local environment files and generate a signing secret directly into the ignored backend file.

```sh
{
  sed '/^JWT_SECRET=/d' backend/.env.example
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)"
} > backend/.env
cp frontend/.env.example frontend/.env
```

The API requires `JWT_SECRET` at startup in every environment. Use a unique, randomly generated value of at least 32 bytes without leading or trailing whitespace. The other example values are ready for the default local ports.

| File | Variable | Local value or purpose |
| --- | --- | --- |
| `backend/.env` | `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/event_booking_dev?schema=public` |
| `backend/.env` | `JWT_SECRET` | Locally generated secret for signing access tokens |
| `backend/.env` | `JWT_EXPIRES_IN` | `1d` |
| `backend/.env` | `PORT` | `3000` |
| `backend/.env` | `CORS_ORIGIN` | `http://localhost:5173` |
| `frontend/.env` | `VITE_API_URL` | `http://localhost:3000` |

### 3. Apply migrations and seed sample data

```sh
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:migrate:deploy
SEED_ADMIN_EMAIL='tester@example.test' \
  SEED_ADMIN_PASSWORD='TesterDemo123!' \
  npm --prefix backend run seed
```

The command seeds four upcoming events, including a sold-out theatre listing, and creates a local demo admin with these example credentials.

| Local demo login | Value |
| --- | --- |
| Email | `tester@example.test` |
| Password | `TesterDemo123!` |

You can supply your own `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_ADMIN_NAME` when creating an account. Re-running the seed leaves existing accounts and sample records intact.

### 4. Start the backend

In the first terminal, start the Express API on port `3000`.

```sh
npm --prefix backend run dev
```

The [health endpoint](http://localhost:3000/api/health) should return `{"status":"ok"}`.

```sh
curl --fail --silent --show-error http://localhost:3000/api/health
```

### 5. Start the frontend

Keep the backend running and start Vite in a second terminal.

```sh
npm --prefix frontend run dev -- --strictPort
```

Open [Evento on port 5173](http://localhost:5173). Vite uses `VITE_API_URL` from `frontend/.env` to connect to the API.

### Try the main workflows

1. **Attendee.** Select **Book a ticket**, create an account, and open **Events**. Filter by category or price, book two tickets for an available event, then open **My Bookings**. Cancel the booking to see its status change and its seats return.
2. **Admin.** Sign out and use the local demo admin login. Open **Admin Panel** to create an event, add seats, edit its total capacity, or enable **Show past events**. An event with no booking history can be deleted from the panel.

## Screenshots

These screenshots were captured from the running app with a separate PostgreSQL database seeded with demo data.

### Landing page

![Evento landing page with a monochrome concert photo and a Book a ticket action](docs/screenshots/00-landing-page.png)

### Event discovery and booking

![Events dashboard with search filters, ticket prices, and a sold-out event](docs/screenshots/02-events-dashboard.png)

![Booking dialog showing the live total for two tickets](docs/screenshots/03-book-tickets-modal.png)

<details>
<summary>Sign-in and booking history</summary>

![Sign-in dialog centered over the blurred landing page](docs/screenshots/01-login-page.png)

![My Bookings page showing one confirmed booking, one cancelled booking, and the Cancel Booking action](docs/screenshots/04-my-bookings.png)

</details>

### Administration

![Admin Panel with event status, price, seats left, and management actions](docs/screenshots/06-admin-panel.png)

<details>
<summary>Create and edit events</summary>

![Create Event dialog with fields for a custom category and ticket price](docs/screenshots/05-admin-create-event-modal.png)

![Edit Event dialog showing a total capacity of 120 and a minimum capacity of two confirmed tickets](docs/screenshots/07-admin-edit-event-modal.png)

</details>

### Mobile layouts

At 430 × 932, the landing text and photo stack vertically. On the events page, the search filters sit above a single column of event cards.

| Landing page | Upcoming events |
| --- | --- |
| <img src="docs/screenshots/08-mobile-landing.png" width="320" alt="Mobile landing page with a navigation menu button, headline, and concert photo"> | <img src="docs/screenshots/09-mobile-events.png" width="320" alt="Mobile events page with stacked filters and a bookable event card"> |

## Architecture

| Layer | Responsibility |
| --- | --- |
| [Frontend](frontend/src/) | React, TypeScript, Vite, Tailwind CSS, and React Router. Pages and shared components render the interface. The API client sends authenticated requests, and route guards support attendee and admin navigation. |
| [Routes and middleware](backend/src/routes/) | Express routes attach JWT authentication, role checks, and Zod validation before calling a controller. Shared error middleware returns consistent JSON responses. |
| [Controllers](backend/src/controllers/) | Translate HTTP input into service calls and return the correct response shape and status. |
| [Services](backend/src/services/) | Enforce booking and event rules through repository interfaces, which keeps business logic independently testable. |
| [Repositories and database](backend/src/repositories/) | Prisma repositories execute queries and transactions. PostgreSQL stores users, events, and bookings and enforces unique keys and foreign-key relationships. |

### Data model

| Model | What it stores |
| --- | --- |
| `User` | Unique email, name, bcrypt password hash, and `USER` or `ADMIN` role. |
| `Event` | Unique event code, name, venue, category, start time, decimal ticket price, and available seats. |
| `Booking` | Attendee and event IDs, ticket quantity, booking-time total, booking timestamp, and `confirmed` or `cancelled` status. |

The models and database mappings are defined in the [Prisma schema](backend/prisma/schema.prisma).

### Business rules and access control

- **Event codes.** The service trims and uppercases event codes. A unique database constraint protects against duplicates even when creates or updates run concurrently.
- **Seat inventory.** The API accepts positive whole-number ticket quantities for future events with enough seats. It conditionally decrements inventory and writes the booking in one transaction. Rejected requests leave seat counts intact.
- **Price history.** The stored total is the unit price at booking multiplied by the ticket quantity. Later ticket price edits leave that total intact.
- **Cancellation.** The booking owner can cancel a confirmed booking before the event starts. A conditional status update and seat restoration run in the same transaction, so concurrent cancellation requests can restore seats only once.
- **Capacity and deletion.** The admin specifies total capacity, which must cover confirmed tickets. The API derives the remaining seats from that capacity and the confirmed count. Events with booking history return `409 Conflict` on deletion, including when every associated booking has been cancelled.
- **Authorization.** Public registration always creates a standard user. For protected API requests, the server verifies the JWT and checks the account and its current role in the database. Only an admin can manage events or list past events.

## API reference

The local base URL is `http://localhost:3000`. Sign-in and registration return a token. Send it with protected requests as `Authorization: Bearer <token>`. Requests with JSON bodies use `Content-Type: application/json`.

| Method and endpoint | Access | Result |
| --- | --- | --- |
| `GET /api/health` | Public | Check that the API is responding. |
| `POST /api/auth/register` | Public | Register with `name`, `email`, and `password`. |
| `POST /api/auth/login` | Public | Authenticate with `email` and `password`. |
| `GET /api/auth/me` | Signed in | Read the current account and role. |
| `GET /api/events` | Signed in | List upcoming events. Admins can pass `includePast=true`. |
| `GET /api/events/search` | Signed in | Search upcoming events using any combination of supported filters. |
| `POST /api/events/:id/book` | Signed in | Book a quantity such as `{"tickets": 2}`. |
| `GET /api/bookings/me` | Signed in | List the caller’s booking history. |
| `POST /api/bookings/:id/cancel` | Booking owner | Cancel a confirmed booking before the event starts. |
| `POST /api/events` | Admin | Create an event with initial `seatsAvailable`. |
| `PUT /api/events/:id` | Admin | Update event details or set `totalCapacity`. |
| `POST /api/events/:id/add-seats` | Admin | Increase available seats with a body such as `{"seats": 50}`. |
| `DELETE /api/events/:id` | Admin | Delete an event that has no booking history. |

Search supports `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, and `maxPrice`. A date-only range uses UTC boundaries, with the entire end date included. The query `/api/events/search?category=concert&maxPrice=200` returns upcoming concerts priced at 200 rupees or less.

Failed requests return a JSON `error` and a machine-readable `code`. Validation errors use `400`, authentication failures use `401`, and role or ownership failures use `403`. Missing records use `404`. A duplicate event code or a booking request that exceeds the available seats uses `409`.

## Tests and verification

### Prepare the integration test database

Apply the migrations to `event_booking_test` and create the ignored `backend/.env.test` with a separate signing secret. Run the file creation command when setting up a fresh test environment.

```sh
DATABASE_URL='postgresql://postgres:postgres@localhost:5433/event_booking_test?schema=public' \
  npm --prefix backend run prisma:migrate:deploy
```

```sh
{
  printf '%s\n' 'DATABASE_URL=postgresql://postgres:postgres@localhost:5433/event_booking_test?schema=public'
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)"
  printf '%s\n' 'JWT_EXPIRES_IN=1d'
} > backend/.env.test
```

### Run the checks

| Check | Command from the repository root |
| --- | --- |
| Backend unit and integration tests | `npm --prefix backend test` |
| Backend coverage | `npm --prefix backend run test:coverage` |
| Frontend unit and component tests | `npm --prefix frontend test` |
| Frontend coverage | `npm --prefix frontend run test:coverage` |
| Playwright in Chrome | `npm --prefix frontend run test:e2e` |
| Backend typecheck, lint, and build | `npm --prefix backend run typecheck`, `npm --prefix backend run lint`, `npm --prefix backend run build` |
| Frontend typecheck and production build | `npm --prefix frontend run typecheck`, `npm --prefix frontend run build` |

Backend integration tests use the separate test database. For Playwright, keep both development servers running and run `npm --prefix backend run seed` with the `SEED_ADMIN_*` overrides unset. This creates the built-in local admin that the browser tests use. The browser tests cover sign-in, registration, search, booking and cancellation, admin event management, and responsive navigation.

| Suite | Latest passing tests | Line coverage |
| --- | ---: | ---: |
| Backend (Vitest and Supertest) | 114 | 96.05% |
| Frontend (Vitest and React Testing Library) | 56 | 90.86% |
| Browser end-to-end (Playwright) | 12 | — |

The booking concurrency test sent 20 requests for five seats and confirmed exactly five bookings. The responsive tests include a 1470 × 725 desktop window, checks at phone and tablet widths, and reduced-motion behavior. The [test report](docs/TEST_REPORT.md) lists the commands, coverage breakdown, and verified scenarios.

The JWT startup change followed a separate test-first cycle. Red commit `d236426` added the configuration tests and exposed four failure cases. Green commit `8a84d5f` removed the fallback and required a valid signing secret. All six configuration tests passed with the fix.

## My AI Usage

### Google Gemini (Antigravity)

I used Gemini in Antigravity for the initial development of the project. I used it to discuss the project architecture, plan the database structure, implement the backend and frontend, and follow the Red-Green-Refactor approach throughout development.

It also helped me identify and write test cases for scenarios like concurrent bookings, repeated cancellations, invalid inputs, and event capacity management. I reviewed the implementation and verified the results using integration tests against a real PostgreSQL database.

[Antigravity conversation archive](prompts/Antigravity/transcript_full.jsonl)

### OpenAI Codex

I used Codex to continue the development and improve the frontend design. I provided a landing page from one of my own projects as a reference and explored different design variations before finalizing the design for Evento.

I provided feedback on typography, navigation, spacing, colours, and the sign-in dialog. Codex helped me implement these changes and test the application across different screen sizes. It also helped me add Playwright regression tests for keyboard interactions, shorter viewports, and sticky navigation.

Codex also helped test the JWT startup change and verify sign-in and protected requests with the rotated local configuration.

[Codex conversation archive](prompts/Codex/codex_chat.md)

### OpenAI Image Generation

I used OpenAI image generation to explore different landing page designs and generate the black-and-white concert image used on the landing page. I compared the generated designs with my reference and provided feedback until I was satisfied with the overall appearance.

### Claude

I used Claude in one independent review session to evaluate my test cases and test report. I asked it to review my work from the perspective of an experienced software craftsperson and identify missing test cases, potential issues, and areas of improvement.

It helped me identify additional edge cases related to concurrent bookings, authentication, event capacity, session expiry, and test coverage.

[Claude assessment review](prompts/Claude/claude_review.json)

### How AI Helped Me

Using AI helped me speed up the development process and explore different approaches before implementing a solution. It also helped me identify edge cases that I might have missed, improve code reusability, debug issues, and strengthen my test coverage.

I reviewed the suggestions, provided feedback, and verified the implementation through testing. This process helped me understand the importance of writing meaningful tests, maintaining clean code, and considering different scenarios before implementing a feature.

The AI conversation history used for this assessment is available in the [`prompts/` folder](prompts/).
