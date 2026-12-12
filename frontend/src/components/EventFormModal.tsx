import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import type { EventDto } from '../types/api';
import { getAvailableCategories } from '../utils/formatters';
import { AlertBanner } from './AlertBanner';
import { ModalShell } from './ModalShell';

const CUSTOM_CATEGORY_VALUE = '__custom__';

interface EventFormModalProps {
  eventToEdit: EventDto | null;
  availableCategories?: string[];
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

export function EventFormModal({
  eventToEdit,
  availableCategories = [],
  onClose,
  onSaved,
}: EventFormModalProps) {
  const isEditing = eventToEdit !== null;
  const confirmedBooked = eventToEdit?.confirmedBooked ?? 0;

  const categoryOptions = Array.from(
    new Set([
      ...getAvailableCategories([]),
      ...availableCategories.map((c) => c.trim().toLowerCase()).filter(Boolean),
      ...(eventToEdit ? [eventToEdit.category.trim().toLowerCase()] : []),
    ]),
  );

  const [eventCode, setEventCode] = useState(eventToEdit?.eventCode ?? '');
  const [name, setName] = useState(eventToEdit?.name ?? '');
  const [venue, setVenue] = useState(eventToEdit?.venue ?? '');
  const [category, setCategory] = useState(
    eventToEdit ? eventToEdit.category.trim().toLowerCase() : 'concert',
  );
  const [customCategory, setCustomCategory] = useState('');
  const [dateTimeLocal, setDateTimeLocal] = useState(
    eventToEdit ? toDateTimeLocalValue(eventToEdit.dateTime) : defaultFutureLocalDate(),
  );
  const [ticketPrice, setTicketPrice] = useState(
    eventToEdit ? String(eventToEdit.ticketPrice) : '0',
  );
  const [capacityInput, setCapacityInput] = useState(
    eventToEdit ? String(eventToEdit.seatsAvailable + confirmedBooked) : '50',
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

    const resolvedCategory =
      category === CUSTOM_CATEGORY_VALUE ? customCategory.trim().toLowerCase() : category.trim().toLowerCase();
    if (!resolvedCategory || resolvedCategory.length > 60) {
      setError('Category must be between 1 and 60 characters.');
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

    const parsedCapacity = Number(capacityInput);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 0) {
      setError(
        `${isEditing ? 'Total capacity' : 'Seats available'} must be a whole number of at least 0.`,
      );
      return;
    }

    if (isEditing && parsedCapacity < confirmedBooked) {
      setError(
        `Cannot reduce total capacity to ${parsedCapacity} because ${confirmedBooked} ticket(s) are already booked. Minimum capacity you can reduce to is ${confirmedBooked}.`,
      );
      return;
    }

    const commonPayload = {
      eventCode: trimmedCode.toUpperCase(),
      name: name.trim(),
      venue: venue.trim(),
      category: resolvedCategory,
      dateTime: parsedDate.toISOString(),
      ticketPrice: parsedPrice,
    };

    setSubmitting(true);
    try {
      const res = isEditing
        ? await eventsApi.update(eventToEdit.id, {
            ...commonPayload,
            totalCapacity: parsedCapacity,
          })
        : await eventsApi.create({
            ...commonPayload,
            seatsAvailable: parsedCapacity,
          });
      onSaved(res.event, isEditing ? 'edit' : 'create');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save event. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalShell
      titleId="event-form-title"
      title={isEditing ? 'Edit Event' : 'Create Event'}
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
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
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
              <option value={CUSTOM_CATEGORY_VALUE}>+ Add custom category...</option>
            </select>
          </div>
        </div>

        {category === CUSTOM_CATEGORY_VALUE && (
          <div>
            <label htmlFor="custom-category" className="block text-sm font-medium text-slate-700">
              Custom Category
            </label>
            <input
              id="custom-category"
              type="text"
              maxLength={60}
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="e.g. Workshop, Comedy"
              className={FIELD_CLASS}
            />
          </div>
        )}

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
              Ticket Price (₹)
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
              {isEditing ? 'Total Capacity' : 'Seats Available'}
            </label>
            <input
              id="event-seats"
              type="number"
              min={isEditing ? confirmedBooked : 0}
              step="1"
              value={capacityInput}
              onChange={(e) => setCapacityInput(e.target.value)}
              className={FIELD_CLASS}
            />
            {isEditing && confirmedBooked > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                {confirmedBooked} ticket(s) booked • Min capacity: {confirmedBooked}
              </p>
            )}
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
    </ModalShell>
  );
}
