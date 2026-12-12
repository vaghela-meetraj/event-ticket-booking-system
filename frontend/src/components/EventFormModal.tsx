import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import type { EventDto } from '../types/api';
import { AlertBanner } from './AlertBanner';

interface EventFormModalProps {
  eventToEdit: EventDto | null;
  onClose: () => void;
  onSaved: (event: EventDto, mode: 'create' | 'edit') => void;
}

function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultFutureLocalDate(): string {
  return toDateTimeLocalValue(new Date(Date.now() + 7 * 86_400_000).toISOString());
}

const FIELD_CLASS =
  'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

export function EventFormModal({ eventToEdit, onClose, onSaved }: EventFormModalProps) {
  const isEditing = eventToEdit !== null;

  const [eventCode, setEventCode] = useState(eventToEdit?.eventCode ?? '');
  const [name, setName] = useState(eventToEdit?.name ?? '');
  const [venue, setVenue] = useState(eventToEdit?.venue ?? '');
  const [category, setCategory] = useState(eventToEdit?.category ?? 'concert');
  const [dateTimeLocal, setDateTimeLocal] = useState(
    eventToEdit ? toDateTimeLocalValue(eventToEdit.dateTime) : defaultFutureLocalDate(),
  );
  const [ticketPrice, setTicketPrice] = useState(
    eventToEdit ? String(eventToEdit.ticketPrice) : '0',
  );
  const [seatsAvailable, setSeatsAvailable] = useState(
    eventToEdit ? String(eventToEdit.seatsAvailable) : '50',
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedCode = eventCode.trim();
    if (!trimmedCode || /\s/.test(trimmedCode)) {
      setError('Event code is required and cannot contain whitespace.');
      return;
    }
    if (!name.trim()) {
      setError('Event name cannot be empty.');
      return;
    }
    if (!venue.trim()) {
      setError('Venue cannot be empty.');
      return;
    }

    const parsedDate = new Date(dateTimeLocal);
    if (!dateTimeLocal || Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      setError('Event date and time must be in the future.');
      return;
    }

    const parsedPrice = Number(ticketPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Ticket price must be a non-negative number.');
      return;
    }

    const parsedSeats = Number(seatsAvailable);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 0) {
      setError('Seats available must be a whole number of at least 0.');
      return;
    }

    const payload = {
      eventCode: trimmedCode.toUpperCase(),
      name: name.trim(),
      venue: venue.trim(),
      category: category.trim().toLowerCase(),
      dateTime: parsedDate.toISOString(),
      ticketPrice: parsedPrice,
      seatsAvailable: parsedSeats,
    };

    setSubmitting(true);
    try {
      const res = isEditing
        ? await eventsApi.update(eventToEdit.id, payload)
        : await eventsApi.create(payload);
      onSaved(res.event, isEditing ? 'edit' : 'create');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save event. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-form-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 id="event-form-title" className="text-xl font-bold text-slate-900">
            {isEditing ? 'Edit Event' : 'Create Event'}
          </h2>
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
          <div className="mt-4">
            <AlertBanner variant="error">{error}</AlertBanner>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-code" className="block text-sm font-medium text-slate-700">
                Event Code
              </label>
              <input
                id="event-code"
                type="text"
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value)}
                placeholder="EVT-2027-01"
                className={FIELD_CLASS}
              />
            </div>

            <div>
              <label htmlFor="event-category" className="block text-sm font-medium text-slate-700">
                Category
              </label>
              <select
                id="event-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="event-name" className="block text-sm font-medium text-slate-700">
              Event Name
            </label>
            <input
              id="event-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Summer Rock Festival"
              className={FIELD_CLASS}
            />
          </div>

          <div>
            <label htmlFor="event-venue" className="block text-sm font-medium text-slate-700">
              Venue
            </label>
            <input
              id="event-venue"
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Grand Civic Arena"
              className={FIELD_CLASS}
            />
          </div>

          <div>
            <label htmlFor="event-datetime" className="block text-sm font-medium text-slate-700">
              Date & Time
            </label>
            <input
              id="event-datetime"
              type="datetime-local"
              value={dateTimeLocal}
              onChange={(e) => setDateTimeLocal(e.target.value)}
              className={FIELD_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-price" className="block text-sm font-medium text-slate-700">
                Ticket Price ($)
              </label>
              <input
                id="event-price"
                type="number"
                min="0"
                step="0.01"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                className={FIELD_CLASS}
              />
            </div>

            <div>
              <label htmlFor="event-seats" className="block text-sm font-medium text-slate-700">
                Seats Available
              </label>
              <input
                id="event-seats"
                type="number"
                min="0"
                step="1"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                className={FIELD_CLASS}
              />
            </div>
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
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
