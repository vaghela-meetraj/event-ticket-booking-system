import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingsApi } from '../../api/bookings.api';
import { ApiClientError } from '../../api/client';
import { eventsApi } from '../../api/events.api';
import type { EventDto } from '../../types/api';
import { EventsDashboardPage } from '../EventsDashboardPage';

vi.mock('../../api/events.api', () => ({
  eventsApi: {
    listUpcoming: vi.fn(),
    search: vi.fn(),
  },
}));

vi.mock('../../api/bookings.api', () => ({
  bookingsApi: {
    bookTickets: vi.fn(),
  },
}));

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
  return {
    id: 'evt-1',
    eventCode: 'EVT-001',
    name: 'Indie Lights Live',
    venue: 'Grand Civic Arena',
    category: 'concert',
    dateTime: future,
    ticketPrice: 19.99,
    seatsAvailable: 12,
    createdAt: future,
    updatedAt: future,
    ...overrides,
  };
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <EventsDashboardPage />
    </MemoryRouter>,
  );
}

describe('EventsDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads and renders upcoming events with details and Free label for ₹0 events', async () => {
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({
      events: [
        makeEvent({ id: 'e1', eventCode: 'EVT-01', name: 'Jazz Gala', ticketPrice: 49.5, seatsAvailable: 8 }),
        makeEvent({ id: 'e2', eventCode: 'EVT-02', name: 'Open Meetup', ticketPrice: 0, seatsAvailable: 40 }),
      ],
    });

    renderDashboard();
    expect(screen.getByRole('status')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Jazz Gala')).toBeInTheDocument();
    });

    expect(screen.getByText('EVT-01')).toBeInTheDocument();
    expect(screen.getByText('₹49.50')).toBeInTheDocument();
    expect(screen.getByText('Open Meetup')).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByTestId('event-card-e1').querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('event-card-e2').querySelector('img')).not.toBeInTheDocument();
  });

  it('displays error banner with retry option when loading fails, and empty state when none match', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming)
      .mockRejectedValueOnce(new ApiClientError(500, 'Failed to fetch events', 'SERVER_ERROR'))
      .mockResolvedValueOnce({ events: [] });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Failed to fetch events');
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events found/i)).toBeInTheDocument();
    });
  });

  it('disables Book button when event is sold out or has already started', async () => {
    const pastIso = new Date(Date.now() - 3_600_000).toISOString();
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({
      events: [
        makeEvent({ id: 'e-ok', name: 'Open Concert', seatsAvailable: 5 }),
        makeEvent({ id: 'e-sold', name: 'Sold Out Show', seatsAvailable: 0 }),
        makeEvent({ id: 'e-past', name: 'Started Show', seatsAvailable: 20, dateTime: pastIso }),
      ],
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Open Concert')).toBeInTheDocument();
    });

    const openCard = screen.getByTestId('event-card-e-ok');
    const soldCard = screen.getByTestId('event-card-e-sold');
    const pastCard = screen.getByTestId('event-card-e-past');

    expect(within(openCard).getByRole('button', { name: /book/i })).toBeEnabled();
    expect(within(soldCard).getByRole('button', { name: /sold out/i })).toBeDisabled();
    expect(within(pastCard).getByRole('button', { name: /started/i })).toBeDisabled();
  });

  it('searches with multi-filter criteria, validates invalid ranges, and resets back to listUpcoming', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [makeEvent()] });
    vi.mocked(eventsApi.search).mockResolvedValue({
      events: [makeEvent({ id: 'e-search', name: 'Filtered Rock' })],
    });

    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText('Indie Lights Live')).toBeInTheDocument();
    });

    // Invalid price range client-side check
    await user.type(screen.getByLabelText(/min price/i), '100');
    await user.type(screen.getByLabelText(/max price/i), '50');
    await user.click(screen.getByRole('button', { name: /search/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/min price cannot exceed max price/i);
    expect(eventsApi.search).not.toHaveBeenCalled();

    // Valid search
    await user.clear(screen.getByLabelText(/min price/i));
    await user.clear(screen.getByLabelText(/max price/i));
    await user.type(screen.getByLabelText(/event name/i), 'Rock');
    await user.selectOptions(screen.getByLabelText(/category/i), 'concert');
    await user.click(screen.getByRole('button', { name: /search/i }));

    await waitFor(() => {
      expect(screen.getByText('Filtered Rock')).toBeInTheDocument();
    });
    expect(eventsApi.search).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Rock', category: 'concert' }),
    );

    // Reset
    await user.click(screen.getByRole('button', { name: /reset/i }));
    await waitFor(() => {
      expect(eventsApi.listUpcoming).toHaveBeenCalledTimes(2);
    });
  });

  it('opens booking modal, validates ticket count, calculates live total, books, and updates seats', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent({ id: 'e-book', ticketPrice: 19.99, seatsAvailable: 5 });
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [initialEvent] });
    vi.mocked(bookingsApi.bookTickets).mockResolvedValue({
      booking: {
        id: 'b1',
        userId: 'u1',
        eventId: 'e-book',
        tickets: 3,
        totalPrice: 59.97,
        bookedAt: new Date().toISOString(),
        status: 'confirmed',
        event: {
          ...initialEvent,
          seatsAvailable: 2,
        },
      },
    });

    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText('Indie Lights Live')).toBeInTheDocument();
    });

    await user.click(within(screen.getByTestId('event-card-e-book')).getByRole('button', { name: /book/i }));

    const dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/number of tickets/i) as HTMLInputElement;
    expect(within(dialog).getAllByText('₹19.99')).toHaveLength(2);

    // Over-capacity validation
    await user.clear(qtyInput);
    await user.type(qtyInput, '6');
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/cannot exceed 5/i);
    expect(bookingsApi.bookTickets).not.toHaveBeenCalled();

    // Valid quantity 3 -> live total ₹59.97
    await user.clear(qtyInput);
    await user.type(qtyInput, '3');
    expect(within(dialog).getByText('₹59.97')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(bookingsApi.bookTickets).toHaveBeenCalledWith('e-book', 3);
    expect(screen.getByRole('status')).toHaveTextContent(/booked 3 ticket/i);
    expect(screen.getByTestId('event-card-e-book')).toHaveTextContent(/2 seats left/i);
  });

  it('displays API error inside booking modal without closing when booking fails', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({
      events: [makeEvent({ id: 'e-fail', seatsAvailable: 3 })],
    });
    vi.mocked(bookingsApi.bookTickets).mockRejectedValue(
      new ApiClientError(409, 'Not enough seats available', 'CONFLICT'),
    );

    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText('Indie Lights Live')).toBeInTheDocument();
    });

    await user.click(within(screen.getByTestId('event-card-e-fail')).getByRole('button', { name: /book/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Not enough seats available');
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes the booking dialog on Escape and returns focus to the event action', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [makeEvent()] });
    renderDashboard();

    const bookButton = await screen.findByRole('button', { name: 'Book Tickets' });
    await user.click(bookButton);
    expect(screen.getByRole('dialog', { name: 'Book Tickets' })).toBeVisible();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bookButton).toHaveFocus();
    expect(bookingsApi.bookTickets).not.toHaveBeenCalled();
  });

  it('populates custom event categories from loaded events in search filter dropdown', async () => {
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({
      events: [makeEvent({ id: 'e-custom', name: 'Pottery Workshop', category: 'workshop' })],
    });

    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText('Pottery Workshop')).toBeInTheDocument();
    });

    const categorySelect = screen.getByLabelText(/category/i);
    expect(within(categorySelect).getByRole('option', { name: /workshop/i })).toBeInTheDocument();
  });

  it('prevents duplicate booking submissions when Confirm Booking is double-clicked', async () => {
    const user = userEvent.setup();
    let resolveBooking: ((value: { booking: never }) => void) | undefined;
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({
      events: [makeEvent({ id: 'e-dbl', seatsAvailable: 5 })],
    });
    vi.mocked(bookingsApi.bookTickets).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBooking = resolve as typeof resolveBooking;
        }),
    );

    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText('Indie Lights Live')).toBeInTheDocument();
    });

    await user.click(
      within(screen.getByTestId('event-card-e-dbl')).getByRole('button', { name: /book/i }),
    );
    const dialog = screen.getByRole('dialog');
    const confirmBtn = within(dialog).getByRole('button', { name: /confirm booking/i });

    await user.dblClick(confirmBtn);
    expect(bookingsApi.bookTickets).toHaveBeenCalledTimes(1);

    resolveBooking?.({
      booking: {
        id: 'b-dbl',
        userId: 'u1',
        eventId: 'e-dbl',
        tickets: 1,
        totalPrice: 19.99,
        bookedAt: new Date().toISOString(),
        status: 'confirmed',
        event: makeEvent({ id: 'e-dbl', seatsAvailable: 4 }),
      } as never,
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
