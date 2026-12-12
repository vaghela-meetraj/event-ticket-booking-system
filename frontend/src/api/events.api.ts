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

export const eventsApi = {
  listUpcoming(): Promise<{ events: EventDto[] }> {
    return apiRequest<{ events: EventDto[] }>('/api/events');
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
};
