import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app-error';
import type { BookingRecord, IBookingRepository } from '../repositories/booking.repository';
import type { IEventRepository } from '../repositories/event.repository';

function calculateTotalPrice(ticketPrice: number, tickets: number): number {
  const unitCents = Math.round(ticketPrice * 100);
  return Number(((unitCents * tickets) / 100).toFixed(2));
}

/**
 * Pure domain rules for ticket booking, price snapshots, and cancellation ownership/state guards.
 */
export class BookingService {
  constructor(
    private readonly bookingRepository: IBookingRepository,
    private readonly eventRepository: IEventRepository,
  ) {}

  async bookTickets(userId: string, eventId: string, tickets: number): Promise<BookingRecord> {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new BadRequestError('Number of tickets must be a whole number of at least 1');
    }

    const event = await this.eventRepository.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }

    const now = new Date();
    if (event.dateTime.getTime() <= now.getTime()) {
      throw new BadRequestError('Cannot book tickets for a past or already started event');
    }

    if (tickets > event.seatsAvailable) {
      throw new ConflictError('Not enough seats available');
    }

    const totalPrice = calculateTotalPrice(event.ticketPrice, tickets);

    return this.bookingRepository.createBookingWithSeatDecrement({
      userId,
      eventId,
      tickets,
      totalPrice,
      now,
    });
  }

  async getMyBookings(userId: string): Promise<BookingRecord[]> {
    return this.bookingRepository.findByUserId(userId);
  }

  async cancelBooking(userId: string, bookingId: string): Promise<BookingRecord> {
    const booking = await this.bookingRepository.findById(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenError('You can only cancel your own bookings');
    }

    if (booking.status === 'cancelled') {
      throw new ConflictError('Booking has already been cancelled');
    }

    const now = new Date();
    if (booking.event.dateTime.getTime() <= now.getTime()) {
      throw new BadRequestError('Cannot cancel a booking after the event has started');
    }

    return this.bookingRepository.cancelBookingWithSeatRestore({
      bookingId,
      userId,
      eventId: booking.eventId,
      tickets: booking.tickets,
      now,
    });
  }
}
