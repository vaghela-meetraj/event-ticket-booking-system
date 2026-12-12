import { Pencil, Plus, PlusCircle, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events.api';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { AlertBanner } from '../components/AlertBanner';
import { EventFormModal } from '../components/EventFormModal';
import type { EventDto } from '../types/api';
import {
  formatDateTime,
  formatPrice,
  getAvailableCategories,
  getCategoryBadgeClass,
} from '../utils/formatters';

export function AdminEventsPage() {
  const [events, setEvents] = useState<EventDto[]>([]);
  const [includePast, setIncludePast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventDto | null>(null);
  const [seatsEvent, setSeatsEvent] = useState<EventDto | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = includePast
        ? await eventsApi.listUpcoming({ includePast: true })
        : await eventsApi.listUpcoming();
      setEvents(res.events);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load events.'));
    } finally {
      setLoading(false);
    }
  }, [includePast]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  function openCreateModal() {
    setEditingEvent(null);
    setFormModalOpen(true);
  }

  function openEditModal(event: EventDto) {
    setEditingEvent(event);
    setFormModalOpen(true);
  }

  function handleSaved(saved: EventDto, mode: 'create' | 'edit') {
    setEvents((prev) => {
      if (mode === 'create') {
        return [...prev, saved].sort(
          (a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime(),
        );
      }
      return prev.map((e) => (e.id === saved.id ? saved : e));
    });
    setFormModalOpen(false);
    setEditingEvent(null);
    setSuccessMessage(
      mode === 'create'
        ? `Created event "${saved.name}".`
        : `Updated event "${saved.name}".`,
    );
  }

  function handleSeatsAdded(updated: EventDto) {
    setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    setSeatsEvent(null);
    setSuccessMessage(`Updated seats for "${updated.name}" (${updated.seatsAvailable} available).`);
  }

  async function handleDelete(eventId: string) {
    setError(null);
    setSuccessMessage(null);
    setDeletingId(eventId);
    try {
      await eventsApi.delete(eventId);
      setEvents((prev) => prev.filter((e) => e.id !== eventId));
      setConfirmDeleteId(null);
      setSuccessMessage('Event deleted successfully.');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete event.'));
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Manage Events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create upcoming events, update details, add capacity, or remove events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePast}
              onChange={(e) => setIncludePast(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Show past events
          </label>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create Event
          </button>
        </div>
      </div>

      {successMessage && <AlertBanner variant="success">{successMessage}</AlertBanner>}

      {error && (
        <AlertBanner
          variant="error"
          action={
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="rounded-lg bg-rose-100 px-3 py-1 font-semibold text-rose-800 hover:bg-rose-200 cursor-pointer"
            >
              Retry
            </button>
          }
        >
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <div role="status" className="py-12 text-center text-sm font-medium text-slate-500">
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-medium text-slate-700">No upcoming events to manage.</p>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;Create Event&rdquo; to publish your first event.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((evt) => (
            <div
              key={evt.id}
              data-testid={`admin-event-row-${evt.id}`}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${getCategoryBadgeClass(evt.category)}`}
                  >
                    {evt.category}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{evt.eventCode}</span>
                  {new Date(evt.dateTime).getTime() <= Date.now() && (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      Past
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold text-slate-900">{evt.name}</h2>
                <p className="text-sm text-slate-600">
                  {evt.venue} • {formatDateTime(evt.dateTime)}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                <div className="flex items-center gap-6 text-sm">
                  <div>
                    <span className="block text-xs text-slate-500">Price</span>
                    <span className="font-semibold text-slate-900">
                      {formatPrice(evt.ticketPrice)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500">Seats</span>
                    <span className="font-semibold text-slate-900">{evt.seatsAvailable}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSeatsEvent(evt)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    Add Seats
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(evt)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  {confirmDeleteId === evt.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === evt.id}
                        onClick={() => void handleDelete(evt.id)}
                        className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingId === evt.id ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(evt.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {formModalOpen && (
        <EventFormModal
          eventToEdit={editingEvent}
          availableCategories={getAvailableCategories(events)}
          onClose={() => {
            setFormModalOpen(false);
            setEditingEvent(null);
          }}
          onSaved={handleSaved}
        />
      )}

      {seatsEvent && (
        <AddSeatsModal
          event={seatsEvent}
          onClose={() => setSeatsEvent(null)}
          onSeatsAdded={handleSeatsAdded}
        />
      )}
    </div>
  );
}
