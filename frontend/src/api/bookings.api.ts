import type { BookingDto } from '../types/api';
import { apiRequest } from './client';

export const bookingsApi = {
  bookTickets(eventId: string, tickets: number): Promise<{ booking: BookingDto }> {
    return apiRequest<{ booking: BookingDto }>(`/api/events/${eventId}/book`, {
      method: 'POST',
      body: { tickets },
    });
  },

  getMyBookings(): Promise<{ bookings: BookingDto[] }> {
    return apiRequest<{ bookings: BookingDto[] }>('/api/bookings/me');
  },

  cancelBooking(bookingId: string): Promise<{ booking: BookingDto }> {
    return apiRequest<{ booking: BookingDto }>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
    });
  },
};
