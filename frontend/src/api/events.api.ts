import type { EventDto } from '../types/api';
import { apiRequest } from './client';

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export type UpdateEventPayload = Partial<Omit<CreateEventPayload, 'seatsAvailable'>> & {
  totalCapacity?: number;
};

export const eventsApi = {
  listUpcoming(options?: { includePast?: boolean }): Promise<{ events: EventDto[] }> {
    const query = options?.includePast ? '?includePast=true' : '';
    return apiRequest<{ events: EventDto[] }>(`/api/events${query}`);
  },

  search(filters: EventSearchFilters): Promise<{ events: EventDto[] }> {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(filters)) {
      const trimmed = typeof value === 'string' ? value.trim() : '';
      if (trimmed) {
        params.set(key, trimmed);
      }
    }

    const qs = params.toString();
    return apiRequest<{ events: EventDto[] }>(qs ? `/api/events/search?${qs}` : '/api/events/search');
  },

  create(payload: CreateEventPayload): Promise<{ event: EventDto }> {
    return apiRequest<{ event: EventDto }>('/api/events', {
      method: 'POST',
      body: payload,
    });
  },

  update(id: string, payload: UpdateEventPayload): Promise<{ event: EventDto }> {
    return apiRequest<{ event: EventDto }>(`/api/events/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  delete(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/api/events/${id}`, {
      method: 'DELETE',
    });
  },

  addSeats(id: string, seats: number): Promise<{ event: EventDto }> {
    return apiRequest<{ event: EventDto }>(`/api/events/${id}/add-seats`, {
      method: 'POST',
      body: { seats },
    });
  },
};
