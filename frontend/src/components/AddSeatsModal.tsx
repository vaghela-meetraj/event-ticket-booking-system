import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import type { EventDto } from '../types/api';
import { AlertBanner } from './AlertBanner';

interface AddSeatsModalProps {
  event: EventDto;
  onClose: () => void;
  onSeatsAdded: (updatedEvent: EventDto) => void;
}

const PRESETS = [10, 25, 50];

export function AddSeatsModal({ event, onClose, onSeatsAdded }: AddSeatsModalProps) {
  const [seatsInput, setSeatsInput] = useState('25');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedSeats = Number(seatsInput);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      setError('Seats to add must be a whole number of at least 1.');
      return;
    }

    setSubmitting(true);
    try {
      const { event: updated } = await eventsApi.addSeats(event.id, parsedSeats);
      onSeatsAdded(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to add seats.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-seats-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 id="add-seats-title" className="text-xl font-bold text-slate-900">
              Add Seats
            </h2>
            <p className="mt-1 text-sm font-medium text-indigo-700">{event.name}</p>
            <p className="text-xs text-slate-500">
              Currently available: {event.seatsAvailable} seats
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
          <div className="mt-4">
            <AlertBanner variant="error">{error}</AlertBanner>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div className="flex items-center gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSeatsInput(String(preset))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                +{preset}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="seats-to-add" className="block text-sm font-medium text-slate-700">
              Seats to add
            </label>
            <input
              id="seats-to-add"
              type="number"
              min="1"
              step="1"
              value={seatsInput}
              onChange={(e) => setSeatsInput(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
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
              {submitting ? 'Adding...' : 'Confirm Add Seats'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
