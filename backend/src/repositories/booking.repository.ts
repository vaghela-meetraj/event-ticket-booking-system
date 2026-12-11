import type { Booking as PrismaBooking, Event as PrismaEvent, PrismaClient } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app-error';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  event: BookingEventSummary;
}

export interface CreateBookingTransactionInput {
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  now: Date;
}

export interface CancelBookingTransactionInput {
  bookingId: string;
  userId: string;
  eventId: string;
  tickets: number;
  now: Date;
}

export interface IBookingRepository {
  findById(id: string): Promise<BookingRecord | null>;
  findByUserId(userId: string): Promise<BookingRecord[]>;
  createBookingWithSeatDecrement(input: CreateBookingTransactionInput): Promise<BookingRecord>;
  cancelBookingWithSeatRestore(input: CancelBookingTransactionInput): Promise<BookingRecord>;
}

type BookingWithEvent = PrismaBooking & { event: PrismaEvent };

function toBookingRecord(row: BookingWithEvent): BookingRecord {
  return {
    id: row.id,
    userId: row.userId,
    eventId: row.eventId,
    tickets: row.tickets,
    totalPrice: Number(row.totalPrice),
    bookedAt: row.bookedAt,
    status: row.status,
    event: {
      id: row.event.id,
      eventCode: row.event.eventCode,
      name: row.event.name,
      venue: row.event.venue,
      category: row.event.category,
      dateTime: row.event.dateTime,
      ticketPrice: Number(row.event.ticketPrice),
      seatsAvailable: row.event.seatsAvailable,
    },
  };
}

/**
 * Prisma-backed repository executing booking seat decrements and cancellations in atomic transactions.
 */
export class PrismaBookingRepository implements IBookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<BookingRecord | null> {
    const row = await this.prisma.booking.findUnique({
      where: { id },
      include: { event: true },
    });
    return row ? toBookingRecord(row) : null;
  }

  async findByUserId(userId: string): Promise<BookingRecord[]> {
    const rows = await this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toBookingRecord);
  }

  async createBookingWithSeatDecrement(
    input: CreateBookingTransactionInput,
  ): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Conditional atomic update guarantees seatsAvailable can never go negative under concurrency.
      const updated = await tx.event.updateMany({
        where: {
          id: input.eventId,
          seatsAvailable: { gte: input.tickets },
          dateTime: { gt: input.now },
        },
        data: {
          seatsAvailable: { decrement: input.tickets },
        },
      });

      if (updated.count === 0) {
        const event = await tx.event.findUnique({ where: { id: input.eventId } });
        if (!event) {
          throw new NotFoundError('Event not found');
        }
        if (event.dateTime.getTime() <= input.now.getTime()) {
          throw new BadRequestError('Cannot book tickets for a past or already started event');
        }
        throw new ConflictError('Not enough seats available');
      }

      const created = await tx.booking.create({
        data: {
          userId: input.userId,
          eventId: input.eventId,
          tickets: input.tickets,
          totalPrice: input.totalPrice,
          status: 'confirmed',
        },
        include: { event: true },
      });

      return toBookingRecord(created);
    });
  }

  async cancelBookingWithSeatRestore(
    input: CancelBookingTransactionInput,
  ): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Conditional state transition prevents concurrent double-cancellations from restoring seats twice.
      const transitioned = await tx.booking.updateMany({
        where: {
          id: input.bookingId,
          userId: input.userId,
          status: 'confirmed',
        },
        data: {
          status: 'cancelled',
        },
      });

      if (transitioned.count === 0) {
        const existing = await tx.booking.findUnique({ where: { id: input.bookingId } });
        if (!existing) {
          throw new NotFoundError('Booking not found');
        }
        if (existing.userId !== input.userId) {
          throw new ForbiddenError('You can only cancel your own bookings');
        }
        throw new ConflictError('Booking has already been cancelled');
      }

      const event = await tx.event.findUnique({ where: { id: input.eventId } });
      if (!event || event.dateTime.getTime() <= input.now.getTime()) {
        throw new BadRequestError('Cannot cancel a booking after the event has started');
      }

      await tx.event.update({
        where: { id: input.eventId },
        data: {
          seatsAvailable: { increment: input.tickets },
        },
      });

      const updated = await tx.booking.findUniqueOrThrow({
        where: { id: input.bookingId },
        include: { event: true },
      });

      return toBookingRecord(updated);
    });
  }
}
