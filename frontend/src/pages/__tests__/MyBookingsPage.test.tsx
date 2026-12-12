import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingsApi } from '../../api/bookings.api';
import { ApiClientError } from '../../api/client';
import type { BookingDto } from '../../types/api';
import { MyBookingsPage } from '../MyBookingsPage';

vi.mock('../../api/bookings.api', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    cancelBooking: vi.fn(),
  },
}));

function makeBooking(overrides: Partial<BookingDto> = {}): BookingDto {
  const future = new Date(Date.now() + 4 * 86_400_000).toISOString();
  return {
    id: 'bkg-1',
    userId: 'u1',
    eventId: 'evt-1',
    tickets: 2,
    totalPrice: 99.98,
    bookedAt: new Date().toISOString(),
    status: 'confirmed',
    event: {
      id: 'evt-1',
      eventCode: 'EVT-001',
      name: 'Jazz Night',
      venue: 'Blue Note',
      category: 'concert',
      dateTime: future,
      ticketPrice: 49.99,
      seatsAvailable: 10,
    },
    ...overrides,
  };
}

function renderBookings() {
  return render(
    <MemoryRouter>
      <MyBookingsPage />
    </MemoryRouter>,
  );
}

describe('MyBookingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty state with link to events when user has no bookings', async () => {
    vi.mocked(bookingsApi.getMyBookings).mockResolvedValue({ bookings: [] });

    renderBookings();

    await waitFor(() => {
      expect(screen.getByText(/you have no bookings yet/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /browse events/i })).toHaveAttribute('href', '/events');
  });

  it('renders booking details and shows Cancel button only for confirmed upcoming bookings', async () => {
    const pastIso = new Date(Date.now() - 3_600_000).toISOString();
    const upcomingBooking = makeBooking({ id: 'b-active', status: 'confirmed' });
    const cancelledBooking = makeBooking({
      id: 'b-cancelled',
      status: 'cancelled',
      event: { ...upcomingBooking.event, id: 'e2', name: 'Cancelled Show' },
    });
    const pastBooking = makeBooking({
      id: 'b-past',
      status: 'confirmed',
      event: { ...upcomingBooking.event, id: 'e3', name: 'Started Show', dateTime: pastIso },
    });

    vi.mocked(bookingsApi.getMyBookings).mockResolvedValue({
      bookings: [upcomingBooking, cancelledBooking, pastBooking],
    });

    renderBookings();

    await waitFor(() => {
      expect(screen.getByText('Jazz Night')).toBeInTheDocument();
    });

    const activeCard = screen.getByTestId('booking-card-b-active');
    const cancelledCard = screen.getByTestId('booking-card-b-cancelled');
    const pastCard = screen.getByTestId('booking-card-b-past');

    expect(within(activeCard).getByText('₹99.98')).toBeInTheDocument();
    expect(activeCard.querySelector('img')).not.toBeInTheDocument();

    expect(within(activeCard).getByRole('button', { name: /cancel booking/i })).toBeEnabled();
    expect(within(cancelledCard).queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
    expect(within(pastCard).queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
    expect(within(pastCard).getByText(/event started/i)).toBeInTheDocument();
  });

  it('cancels a booking in place when clicked and shows loading state', async () => {
    const user = userEvent.setup();
    const activeBooking = makeBooking({ id: 'b-1', status: 'confirmed' });
    let resolveCancel!: (value: { booking: BookingDto }) => void;

    vi.mocked(bookingsApi.getMyBookings).mockResolvedValue({ bookings: [activeBooking] });
    vi.mocked(bookingsApi.cancelBooking).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCancel = resolve;
        }),
    );

    renderBookings();
    await waitFor(() => {
      expect(screen.getByText('Jazz Night')).toBeInTheDocument();
    });

    const card = screen.getByTestId('booking-card-b-1');
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));

    expect(within(card).getByRole('button', { name: /cancelling/i })).toBeDisabled();

    resolveCancel({ booking: { ...activeBooking, status: 'cancelled' } });

    await waitFor(() => {
      expect(within(card).getByText(/cancelled/i)).toBeInTheDocument();
    });
    expect(bookingsApi.cancelBooking).toHaveBeenCalledWith('b-1');
    expect(within(card).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('displays error alert if cancellation fails and keeps booking confirmed', async () => {
    const user = userEvent.setup();
    const activeBooking = makeBooking({ id: 'b-err', status: 'confirmed' });
    vi.mocked(bookingsApi.getMyBookings).mockResolvedValue({ bookings: [activeBooking] });
    vi.mocked(bookingsApi.cancelBooking).mockRejectedValue(
      new ApiClientError(400, 'Cannot cancel after event start', 'BAD_REQUEST'),
    );

    renderBookings();
    await waitFor(() => {
      expect(screen.getByText('Jazz Night')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /cancel booking/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Cannot cancel after event start');
    });
    expect(screen.getByTestId('booking-card-b-err')).toHaveTextContent(/confirmed/i);
  });
});
