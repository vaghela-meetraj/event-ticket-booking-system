import { Plus } from 'lucide-react';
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
  isPastEvent,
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
          <h1 className="workspace-title">Manage Events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create events, update details, and manage seat availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePast}
              onChange={(e) => setIncludePast(e.target.checked)}
              className="h-4 w-4 accent-neutral-900"
            />
            Show past events
          </label>
          <button
            type="button"
            onClick={openCreateModal}
            className="button-primary"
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
        <table className="admin-events-table" aria-label="Events to manage">
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Date</th>
              <th scope="col">Status</th>
              <th scope="col">Price</th>
              <th scope="col">Seats left</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {events.map((evt) => {
              const isPast = isPastEvent(evt.dateTime);
              const isUpcoming = !isPast && evt.seatsAvailable > 0;

              return (
                <tr key={evt.id} data-testid={`admin-event-row-${evt.id}`}>
                  <td className="admin-event-name">
                    <h2 className="text-lg font-bold">{evt.name}</h2>
                    <span className="text-sm text-neutral-600">
                      <span className="capitalize">{evt.category}</span> · {evt.venue}
                    </span>
                    <span className="block break-all text-xs text-neutral-500">{evt.eventCode}</span>
                  </td>
                  <td data-label="Date">{formatDateTime(evt.dateTime)}</td>
                  <td data-label="Status">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isUpcoming ? 'bg-emerald-50 text-emerald-800' : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      {isPast ? 'Past' : isUpcoming ? 'Upcoming' : 'Sold out'}
                    </span>
                  </td>
                  <td data-label="Price">{formatPrice(evt.ticketPrice)}</td>
                  <td data-label="Seats left">{evt.seatsAvailable}</td>
                  <td className="admin-event-actions">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSeatsEvent(evt)}
                        className="button-secondary"
                      >
                        Add Seats
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(evt)}
                        className="button-secondary"
                      >
                        Edit
                      </button>
                      {confirmDeleteId === evt.id ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingId === evt.id}
                            onClick={() => void handleDelete(evt.id)}
                            className="button-danger"
                          >
                            {deletingId === evt.id ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="button-secondary"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(evt.id)}
                          className="button-danger"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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
