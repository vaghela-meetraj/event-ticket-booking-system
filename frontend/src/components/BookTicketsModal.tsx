import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { bookingsApi } from '../api/bookings.api';
import { ApiClientError } from '../api/client';
import type { BookingDto, EventDto } from '../types/api';
import { calculateLiveTotal, formatDateTime, formatPrice } from '../utils/formatters';

interface BookTicketsModalProps {
  event: EventDto;
  onClose: () => void;
  onBooked: (booking: BookingDto) => void;
}

export function BookTicketsModal({ event, onClose, onBooked }: BookTicketsModalProps) {
  const [ticketsInput, setTicketsInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsedTickets = Number(ticketsInput);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!Number.isInteger(parsedTickets) || parsedTickets < 1) {
      setError('Number of tickets must be a whole number of at least 1.');
      return;
    }

    if (parsedTickets > event.seatsAvailable) {
      setError(`Requested tickets cannot exceed ${event.seatsAvailable} available seats.`);
      return;
    }

    setSubmitting(true);
    try {
      const { booking } = await bookingsApi.bookTickets(event.id, parsedTickets);
      onBooked(booking);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to complete booking. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="book-modal-title" className="text-xl font-bold text-slate-900">
              Book Tickets
            </h2>
            <p className="mt-1 text-sm font-medium text-indigo-700">{event.name}</p>
            <p className="text-xs text-slate-500">
              {event.venue} • {formatDateTime(event.dateTime)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
          >
            {error}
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
      </div>
    </div>
  );
}
