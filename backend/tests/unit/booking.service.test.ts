import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../src/errors/app-error';
import type { BookingRecord, IBookingRepository } from '../../src/repositories/booking.repository';
import type { EventRecord, IEventRepository } from '../../src/repositories/event.repository';
import { BookingService } from '../../src/services/booking.service';

function createMockBookingRepo(): IBookingRepository {
  return {
    findById: vi.fn(),
    findByUserId: vi.fn(),
    createBookingWithSeatDecrement: vi.fn(),
    cancelBookingWithSeatRestore: vi.fn(),
  };
}

function createMockEventRepo(): IEventRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByEventCode: vi.fn(),
    findUpcoming: vi.fn(),
    search: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    addSeats: vi.fn(),
  };
}

function makeEvent(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 'evt-1',
    eventCode: 'EVT-001',
    name: 'Jazz Night',
    venue: 'Blue Note',
    category: 'concert',
    dateTime: new Date(Date.now() + 7 * 86_400_000),
    ticketPrice: 19.99,
    seatsAvailable: 10,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  const event = makeEvent();
  return {
    id: 'bkg-1',
    userId: 'user-1',
    eventId: event.id,
    tickets: 2,
    totalPrice: 39.98,
    bookedAt: new Date(),
    status: 'confirmed',
    event: {
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime,
      ticketPrice: event.ticketPrice,
      seatsAvailable: event.seatsAvailable,
    },
    ...overrides,
  };
}

describe('BookingService (Unit)', () => {
  let bookingRepo: IBookingRepository;
  let eventRepo: IEventRepository;
  let bookingService: BookingService;

  beforeEach(() => {
    bookingRepo = createMockBookingRepo();
    eventRepo = createMockEventRepo();
    bookingService = new BookingService(bookingRepo, eventRepo);
  });

  describe('bookTickets', () => {
    it('rejects non-integer, zero, negative, or NaN ticket counts before touching repositories', async () => {
      for (const badCount of [0, -2, 1.5, Number.NaN]) {
        await expect(
          bookingService.bookTickets('user-1', 'evt-1', badCount),
        ).rejects.toBeInstanceOf(BadRequestError);
      }
      expect(eventRepo.findById).not.toHaveBeenCalled();
      expect(bookingRepo.createBookingWithSeatDecrement).not.toHaveBeenCalled();
    });

    it('throws NotFoundError (404) when event does not exist', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(null);

      await expect(bookingService.bookTickets('user-1', 'missing-evt', 2)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('throws BadRequestError (400) when event dateTime has already passed', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(
        makeEvent({ dateTime: new Date(Date.now() - 60_000), seatsAvailable: 50 }),
      );

      await expect(bookingService.bookTickets('user-1', 'evt-1', 2)).rejects.toBeInstanceOf(
        BadRequestError,
      );
      expect(bookingRepo.createBookingWithSeatDecrement).not.toHaveBeenCalled();
    });

    it('throws ConflictError (409) when requested tickets exceed seatsAvailable', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(makeEvent({ seatsAvailable: 3 }));

      await expect(bookingService.bookTickets('user-1', 'evt-1', 4)).rejects.toBeInstanceOf(
        ConflictError,
      );
      expect(bookingRepo.createBookingWithSeatDecrement).not.toHaveBeenCalled();
    });

    it('computes totalPrice accurately in cents (no IEEE-754 float drift) and books atomically', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(
        makeEvent({ ticketPrice: 19.99, seatsAvailable: 10 }),
      );
      vi.mocked(bookingRepo.createBookingWithSeatDecrement).mockResolvedValue(
        makeBooking({ tickets: 3, totalPrice: 59.97 }),
      );

      const booking = await bookingService.bookTickets('user-1', 'evt-1', 3);

      expect(bookingRepo.createBookingWithSeatDecrement).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          eventId: 'evt-1',
          tickets: 3,
          totalPrice: 59.97,
          now: expect.any(Date),
        }),
      );
      expect(booking.totalPrice).toBe(59.97);
    });

    it('computes totalPrice as 0 for free events', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(
        makeEvent({ ticketPrice: 0, seatsAvailable: 10 }),
      );
      vi.mocked(bookingRepo.createBookingWithSeatDecrement).mockResolvedValue(
        makeBooking({ tickets: 2, totalPrice: 0 }),
      );

      const booking = await bookingService.bookTickets('user-1', 'evt-1', 2);

      expect(bookingRepo.createBookingWithSeatDecrement).toHaveBeenCalledWith(
        expect.objectContaining({ totalPrice: 0 }),
      );
      expect(booking.totalPrice).toBe(0);
    });
  });

  describe('getMyBookings', () => {
    it('returns bookings belonging to the authenticated user', async () => {
      const bookings = [makeBooking()];
      vi.mocked(bookingRepo.findByUserId).mockResolvedValue(bookings);

      const result = await bookingService.getMyBookings('user-1');

      expect(bookingRepo.findByUserId).toHaveBeenCalledWith('user-1');
      expect(result).toEqual(bookings);
    });
  });

  describe('cancelBooking', () => {
    it('throws NotFoundError (404) when booking does not exist', async () => {
      vi.mocked(bookingRepo.findById).mockResolvedValue(null);

      await expect(bookingService.cancelBooking('user-1', 'missing-bkg')).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('throws ForbiddenError (403) when a different user attempts to cancel', async () => {
      vi.mocked(bookingRepo.findById).mockResolvedValue(makeBooking({ userId: 'owner-1' }));

      await expect(bookingService.cancelBooking('other-user', 'bkg-1')).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      expect(bookingRepo.cancelBookingWithSeatRestore).not.toHaveBeenCalled();
    });

    it('throws ConflictError (409) when booking is already cancelled', async () => {
      vi.mocked(bookingRepo.findById).mockResolvedValue(
        makeBooking({ userId: 'user-1', status: 'cancelled' }),
      );

      await expect(bookingService.cancelBooking('user-1', 'bkg-1')).rejects.toBeInstanceOf(
        ConflictError,
      );
      expect(bookingRepo.cancelBookingWithSeatRestore).not.toHaveBeenCalled();
    });

    it('throws BadRequestError (400) when the event has already started or passed', async () => {
      const pastEvent = makeEvent({ dateTime: new Date(Date.now() - 10_000) });
      vi.mocked(bookingRepo.findById).mockResolvedValue(
        makeBooking({
          userId: 'user-1',
          event: {
            id: pastEvent.id,
            eventCode: pastEvent.eventCode,
            name: pastEvent.name,
            venue: pastEvent.venue,
            category: pastEvent.category,
            dateTime: pastEvent.dateTime,
            ticketPrice: pastEvent.ticketPrice,
            seatsAvailable: pastEvent.seatsAvailable,
          },
        }),
      );

      await expect(bookingService.cancelBooking('user-1', 'bkg-1')).rejects.toBeInstanceOf(
        BadRequestError,
      );
      expect(bookingRepo.cancelBookingWithSeatRestore).not.toHaveBeenCalled();
    });

    it('cancels confirmed future booking atomically and restores seats', async () => {
      const existing = makeBooking({ userId: 'user-1', tickets: 4, status: 'confirmed' });
      const cancelled = makeBooking({ userId: 'user-1', tickets: 4, status: 'cancelled' });
      vi.mocked(bookingRepo.findById).mockResolvedValue(existing);
      vi.mocked(bookingRepo.cancelBookingWithSeatRestore).mockResolvedValue(cancelled);

      const result = await bookingService.cancelBooking('user-1', 'bkg-1');

      expect(bookingRepo.cancelBookingWithSeatRestore).toHaveBeenCalledWith({
        bookingId: 'bkg-1',
        userId: 'user-1',
        eventId: existing.eventId,
        tickets: 4,
        now: expect.any(Date),
      });
      expect(result.status).toBe('cancelled');
    });
  });

  describe('Exact start-time boundary (fake clock)', () => {
    it('rejects booking and cancellation when current time equals event dateTime', async () => {
      const exactStart = new Date('2027-06-01T18:00:00.000Z');
      vi.useFakeTimers();
      try {
        vi.setSystemTime(exactStart);

        const boundaryEvent = makeEvent({ dateTime: exactStart, seatsAvailable: 20 });
        vi.mocked(eventRepo.findById).mockResolvedValue(boundaryEvent);

        await expect(bookingService.bookTickets('user-1', 'evt-1', 1)).rejects.toBeInstanceOf(
          BadRequestError,
        );
        expect(bookingRepo.createBookingWithSeatDecrement).not.toHaveBeenCalled();

        vi.mocked(bookingRepo.findById).mockResolvedValue(
          makeBooking({
            userId: 'user-1',
            status: 'confirmed',
            event: {
              id: boundaryEvent.id,
              eventCode: boundaryEvent.eventCode,
              name: boundaryEvent.name,
              venue: boundaryEvent.venue,
              category: boundaryEvent.category,
              dateTime: exactStart,
              ticketPrice: boundaryEvent.ticketPrice,
              seatsAvailable: boundaryEvent.seatsAvailable,
            },
          }),
        );

        await expect(bookingService.cancelBooking('user-1', 'bkg-1')).rejects.toBeInstanceOf(
          BadRequestError,
        );
        expect(bookingRepo.cancelBookingWithSeatRestore).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
