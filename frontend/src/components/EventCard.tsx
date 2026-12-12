import { Calendar, MapPin, Ticket } from 'lucide-react';
import type { EventDto } from '../types/api';
import { formatDateTime, formatPrice, isPastEvent } from '../utils/formatters';

interface EventCardProps {
  event: EventDto;
  onBookClick: (event: EventDto) => void;
}

export function EventCard({ event, onBookClick }: EventCardProps) {
  const hasStarted = isPastEvent(event.dateTime);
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
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white"
    >
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 break-words text-xs font-semibold capitalize text-neutral-700">
              {event.category}
            </span>
            <span className="font-mono text-xs text-slate-500">{event.eventCode}</span>
          </div>

          <h2 className="mt-3 text-lg font-bold text-slate-900">{event.name}</h2>

          <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <dd className="min-w-0 break-words">{event.venue}</dd>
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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-4">
          <div>
            <span className="text-xs text-slate-500 block">Price</span>
            <span className="text-lg font-bold text-slate-900">{formatPrice(event.ticketPrice)}</span>
          </div>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => onBookClick(event)}
            className="button-primary"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
