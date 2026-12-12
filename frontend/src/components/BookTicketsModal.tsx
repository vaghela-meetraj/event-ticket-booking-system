import { useRef, useState, type FormEvent } from 'react';
import { bookingsApi } from '../api/bookings.api';
import { getErrorMessage } from '../api/client';
import type { BookingDto, EventDto } from '../types/api';
import { calculateLiveTotal, formatDateTime, formatPrice } from '../utils/formatters';
import { AlertBanner } from './AlertBanner';
import { ModalShell } from './ModalShell';

interface BookTicketsModalProps {
  event: EventDto;
  onClose: () => void;
  onBooked: (booking: BookingDto) => void;
}

export function BookTicketsModal({ event, onClose, onBooked }: BookTicketsModalProps) {
  const [ticketsInput, setTicketsInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const parsedTickets = Number(ticketsInput);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current) {
      return;
    }
    setError(null);

    if (!Number.isInteger(parsedTickets) || parsedTickets < 1) {
      setError('Number of tickets must be a whole number of at least 1.');
      return;
    }

    if (parsedTickets > event.seatsAvailable) {
      setError(`Requested tickets cannot exceed ${event.seatsAvailable} available seats.`);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const { booking } = await bookingsApi.bookTickets(event.id, parsedTickets);
      onBooked(booking);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to complete booking. Please try again.'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <ModalShell
      titleId="book-modal-title"
      title="Book Tickets"
      subtitle={
        <>
          <p className="mt-1 text-sm font-medium text-indigo-700">{event.name}</p>
          <p className="text-xs text-slate-500">
            {event.venue} • {formatDateTime(event.dateTime)}
          </p>
        </>
      }
      onClose={onClose}
    >
      {error && (
        <div className="mt-4">
          <AlertBanner variant="error">{error}</AlertBanner>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <span className="text-slate-600">Price per ticket</span>
          <span className="font-semibold text-slate-900">{formatPrice(event.ticketPrice)}</span>
        </div>

        <div>
          <label htmlFor="ticket-quantity" className="block text-sm font-medium text-slate-700">
            Number of tickets (max {event.seatsAvailable})
          </label>
          <input
            id="ticket-quantity"
            type="number"
            min={1}
            max={event.seatsAvailable}
            step={1}
            value={ticketsInput}
            onChange={(e) => setTicketsInput(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="text-sm font-medium text-slate-600">Total</span>
          <span className="text-xl font-bold text-slate-900">
            {calculateLiveTotal(event.ticketPrice, parsedTickets)}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Booking...' : 'Confirm Booking'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
