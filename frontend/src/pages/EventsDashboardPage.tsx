import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { eventsApi, type EventSearchFilters } from '../api/events.api';
import { AlertBanner } from '../components/AlertBanner';
import { BookTicketsModal } from '../components/BookTicketsModal';
import { EventCard } from '../components/EventCard';
import { EventSearchBar } from '../components/EventSearchBar';
import type { BookingDto, EventDto } from '../types/api';
import { getAvailableCategories } from '../utils/formatters';

export function EventsDashboardPage() {
  const [events, setEvents] = useState<EventDto[]>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>(() =>
    getAvailableCategories([]),
  );
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventDto | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadUpcoming = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await eventsApi.listUpcoming();
      setEvents(res.events);
      setAvailableCategories(getAvailableCategories(res.events));
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load upcoming events.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUpcoming();
  }, [loadUpcoming]);

  async function handleSearch(filters: EventSearchFilters) {
    setSearching(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await eventsApi.search(filters);
      setEvents(res.events);
    } catch (err) {
      setError(getErrorMessage(err, 'Search failed.'));
    } finally {
      setSearching(false);
    }
  }

  function handleBooked(booking: BookingDto) {
    setEvents((prev) =>
      prev.map((evt) =>
        evt.id === booking.eventId
          ? { ...evt, seatsAvailable: booking.event.seatsAvailable }
          : evt,
      ),
    );
    setSelectedEvent(null);
    setSuccessMessage(
      `Booked ${booking.tickets} ticket${booking.tickets > 1 ? 's' : ''} for ${booking.event.name}!`,
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Upcoming Events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse live concerts, conferences, sports matches, and theatre performances.
          </p>
        </div>
      </div>

      <EventSearchBar
        onSearch={(filters) => void handleSearch(filters)}
        onReset={() => {
          setSuccessMessage(null);
          void loadUpcoming();
        }}
        isSearching={searching}
        availableCategories={availableCategories}
      />

      {successMessage && (
        <AlertBanner
          variant="success"
          action={
            <Link to="/bookings" className="font-semibold underline hover:text-emerald-900">
              View My Bookings
            </Link>
          }
        >
          {successMessage}
        </AlertBanner>
      )}

      {error && (
        <AlertBanner
          variant="error"
          action={
            <button
              type="button"
              onClick={() => void loadUpcoming()}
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
          Loading upcoming events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-medium text-slate-700">No upcoming events found.</p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search filters or check back soon.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((evt) => (
            <EventCard key={evt.id} event={evt} onBookClick={setSelectedEvent} />
          ))}
        </div>
      )}

      {selectedEvent && (
        <BookTicketsModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onBooked={handleBooked}
        />
      )}
    </div>
  );
}
