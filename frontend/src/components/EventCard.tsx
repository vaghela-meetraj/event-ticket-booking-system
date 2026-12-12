import { Calendar, MapPin, Ticket } from 'lucide-react';
import type { EventDto } from '../types/api';
import { formatDateTime, formatPrice, getCategoryBadgeClass } from '../utils/formatters';

interface EventCardProps {
  event: EventDto;
  onBookClick: (event: EventDto) => void;
}

export function EventCard({ event, onBookClick }: EventCardProps) {
  const hasStarted = new Date(event.dateTime).getTime() <= Date.now();
  const isSoldOut = event.seatsAvailable <= 0;
  const isDisabled = hasStarted || isSoldOut;

  let buttonLabel = 'Book Tickets';
  if (hasStarted) {
    buttonLabel = 'Started';
  } else if (isSoldOut) {
    buttonLabel = 'Sold Out';
  }

  return (
    <article
      data-testid={`event-card-${event.id}`}
      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${getCategoryBadgeClass(event.category)}`}
          >
            {event.category}
          </span>
          <span className="font-mono text-xs text-slate-500">{event.eventCode}</span>
        </div>

        <h2 className="mt-3 text-lg font-bold text-slate-900">{event.name}</h2>

        <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <dd className="truncate">{event.venue}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <dd>{formatDateTime(event.dateTime)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 shrink-0 text-slate-400" />
            <dd>
              {isSoldOut ? (
                <span className="font-medium text-rose-600">Sold out</span>
              ) : (
                <span className={event.seatsAvailable <= 10 ? 'font-medium text-amber-700' : ''}>
                  {event.seatsAvailable} seats left
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <span className="text-xs text-slate-500 block">Price</span>
          <span className="text-lg font-bold text-slate-900">{formatPrice(event.ticketPrice)}</span>
        </div>

        <button
          type="button"
          disabled={isDisabled}
          onClick={() => onBookClick(event)}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
        >
          {buttonLabel}
        </button>
      </div>
    </article>
  );
}
