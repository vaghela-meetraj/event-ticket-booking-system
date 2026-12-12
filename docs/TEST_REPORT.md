# Test Report

Verified locally on December 13, 2026 (IST) through application commit `8a84d5f`. Backend integration tests used the Docker PostgreSQL 16 `event_booking_test` database. Frontend tests used React Testing Library and `jsdom`. Playwright ran in headless Chrome against the local frontend and API with a seeded development database. The layout regression cases use controlled API fixtures where needed.

## Results

| Suite | Command from repository root | Files | Passed | Failed |
| --- | --- | ---: | ---: | ---: |
| Backend | `npm --prefix backend run test:coverage` | 11 | 114 | 0 |
| Frontend | `npm --prefix frontend run test:coverage` | 13 | 56 | 0 |
| Browser E2E | `npm --prefix frontend run test:e2e` | 4 | 12 | 0 |
| **Total** | | **28** | **182** | **0** |

Backend typecheck, lint, and build passed. Frontend typecheck and production build passed.

## JWT startup test cycle

| Phase | Commit | Expected and observed result |
| --- | --- | --- |
| Red | `d236426` | Four tests failed as expected. The existing config accepted an unset, whitespace-only, short, or padded secret. The empty and valid-boundary cases passed. |
| Green | `8a84d5f` | All six tests passed after requiring an explicit signing secret of at least 32 bytes with no surrounding whitespace. The full suites passed with 182 tests. |

## V8 coverage

| Workspace or module | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| **Backend overall** | **96.05%** | **90.51%** | **99.08%** | **96.05%** |
| Backend services | 99.17% | 96.33% | 100% | 99.17% |
| Backend controllers | 100% | 93.10% | 100% | 100% |
| Backend routes | 100% | 100% | 100% | 100% |
| Backend validators | 100% | 97.61% | 100% | 100% |
| Backend middleware | 96.94% | 94.23% | 100% | 96.94% |
| Backend repositories | 92.06% | 82.75% | 100% | 92.06% |
| **Frontend overall** | **90.86%** | **85.98%** | **89.43%** | **90.86%** |
| Frontend pages | 98.91% | 92.30% | 90.90% | 98.91% |
| Frontend API client | 98.76% | 90.19% | 100% | 98.76% |
| Frontend auth context | 97.43% | 95.00% | 100% | 97.43% |
| Frontend components | 95.93% | 81.16% | 90.38% | 95.93% |
| Frontend utilities | 81.55% | 90.47% | 90.90% | 81.55% |

The overall rows use the Vitest `All files` totals as reported. Frontend coverage measures the Vitest run. It includes the Playwright config and helpers in its file list, and Playwright execution is reported separately. The coverage commands produce detailed local reports in each workspace’s `coverage/` directory.

## Backend rules verified

- **JWT startup configuration.** The backend requires a configured signing secret of at least 32 bytes without leading or trailing whitespace. The environment tests cover unset, empty, whitespace-only, short, padded, and valid inputs. A production-mode smoke test verified startup failure for invalid configuration and successful health, sign-in, account, and event requests with valid local configuration.
- **Authentication and role checks.** Registration always assigns `USER`. A valid token for a deleted user returns `401`. A demoted admin’s token loses admin access immediately. The error middleware returns a generic `500` for unexpected errors.
- **Event management and search.** Duplicate event codes are rejected under concurrent creates and updates. Capacity cannot fall below confirmed bookings or exceed 1,000,000 seats through add-seats. Historical event listing requires admin access. Date-only `endDate` includes the full UTC day, including the tested midnight-in-India boundary.
- **Booking and price snapshots.** Invalid quantities leave seats unchanged. The booking service rejects a request at the exact event start time. Twenty concurrent single-ticket requests against five seats produced five successful bookings, with zero seats remaining. Stored prices retain the booking-time value after an event price changes, and a large total fits in `DECIMAL(16, 2)`.
- **Cancellation.** Only the booking owner can cancel a confirmed booking before its start time. Concurrent cancellation requests restore seats once. Existing booking history, including cancelled bookings, prevents event deletion and returns `409`.

## Frontend behavior verified

The React suites cover the public landing page, protected routes, and sign-in and registration dialogs. They verify returning to the requested page after sign-in, closing dialogs with Escape and restoring focus, filtering with custom categories, disabling booking for sold-out or started events, calculating live `₹` totals, and rendering event and booking cards without photos. They also cover automatic logout after a mid-session `401`, protection against duplicate booking submissions, and the admin form’s confirmed-booking capacity floor.

## Playwright browser flows

| Spec | Verified flow |
| --- | --- |
| `auth.spec.ts` | Landing page links, registration, user role routing restrictions, logout, and sign-in |
| `booking.spec.ts` | Category search and reset, sold-out state, a two-ticket booking with a live `₹119.98` total, booking history, and cancellation |
| `admin.spec.ts` | Create an event with a custom category, add seats, edit total capacity, toggle past events, and delete the event |
| `responsive.spec.ts` | Landing and sign-in at five viewport widths, a 1470 × 725 landing page with no overflow, sticky navigation on mobile and desktop, and a sliding active underline with reduced-motion support |

## Screenshot evidence

The [final screenshots](screenshots/) were captured in Chrome against the local app and a separately migrated and seeded PostgreSQL database. Eight desktop captures use a 1440 × 1000 viewport, and the mobile landing and events captures use 430 × 932. The booking screenshot shows two tickets at ₹59.99 each. The booking history shows the confirmed ₹119.98 total and a separate cancelled booking. The admin edit screenshot shows 120 total seats with two already booked, matching the 118 available seats shown in the admin panel.
