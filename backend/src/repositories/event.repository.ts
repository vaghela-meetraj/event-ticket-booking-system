import { type Prisma, type Event as PrismaEvent, type PrismaClient } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../errors/app-error';
import { isPrismaErrorCode } from '../utils/prisma-errors';
import { MAX_SEATS_CAPACITY } from '../validators/event.validator';

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
  confirmedBooked?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventRecordInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface UpdateEventRecordInput {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: Date;
  ticketPrice?: number;
  totalCapacity?: number;
}

export interface EventSearchCriteria {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
  upcomingAfter: Date;
}

export interface IEventRepository {
  create(data: CreateEventRecordInput): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  findByEventCode(eventCode: string): Promise<EventRecord | null>;
  findUpcoming(now: Date): Promise<EventRecord[]>;
  findAll(): Promise<EventRecord[]>;
  search(criteria: EventSearchCriteria): Promise<EventRecord[]>;
  update(id: string, data: UpdateEventRecordInput): Promise<EventRecord | null>;
  delete(id: string): Promise<void>;
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
}

type EventWithConfirmedBookings = PrismaEvent & {
  bookings?: Array<{ tickets: number }>;
};

function toEventRecord(row: EventWithConfirmedBookings): EventRecord {
  const confirmedBooked = row.bookings
    ? row.bookings.reduce((sum, b) => sum + b.tickets, 0)
    : 0;
  return {
    id: row.id,
    eventCode: row.eventCode,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.dateTime,
    ticketPrice: Number(row.ticketPrice),
    seatsAvailable: row.seatsAvailable,
    confirmedBooked,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const CONFIRMED_BOOKINGS_INCLUDE = {
  bookings: {
    where: { status: 'confirmed' as const },
    select: { tickets: true },
  },
};

/**
 * Prisma-backed repository for Event persistence, search filtering, and atomic seat updates.
 */
export class PrismaEventRepository implements IEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: CreateEventRecordInput): Promise<EventRecord> {
    try {
      const created = await this.prisma.event.create({ data });
      return toEventRecord(created);
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictError(`Event code '${data.eventCode}' already exists`);
      }
      throw error;
    }
  }

  async findById(id: string): Promise<EventRecord | null> {
    const row = await this.prisma.event.findUnique({
      where: { id },
      include: CONFIRMED_BOOKINGS_INCLUDE,
    });
    return row ? toEventRecord(row) : null;
  }

  async findByEventCode(eventCode: string): Promise<EventRecord | null> {
    const row = await this.prisma.event.findUnique({ where: { eventCode } });
    return row ? toEventRecord(row) : null;
  }

  async findUpcoming(now: Date): Promise<EventRecord[]> {
    const rows = await this.prisma.event.findMany({
      where: { dateTime: { gt: now } },
      include: CONFIRMED_BOOKINGS_INCLUDE,
      orderBy: { dateTime: 'asc' },
    });
    return rows.map(toEventRecord);
  }

  async findAll(): Promise<EventRecord[]> {
    const rows = await this.prisma.event.findMany({
      include: CONFIRMED_BOOKINGS_INCLUDE,
      orderBy: { dateTime: 'asc' },
    });
    return rows.map(toEventRecord);
  }

  async search(criteria: EventSearchCriteria): Promise<EventRecord[]> {
    const dateFilter: Prisma.DateTimeFilter = {
      gt: criteria.upcomingAfter,
      ...(criteria.startDate ? { gte: criteria.startDate } : {}),
      ...(criteria.endDate ? { lte: criteria.endDate } : {}),
    };

    const priceFilter: Prisma.DecimalFilter | undefined =
      criteria.minPrice !== undefined || criteria.maxPrice !== undefined
        ? {
            ...(criteria.minPrice !== undefined ? { gte: criteria.minPrice } : {}),
            ...(criteria.maxPrice !== undefined ? { lte: criteria.maxPrice } : {}),
          }
        : undefined;

    const where: Prisma.EventWhereInput = {
      dateTime: dateFilter,
      ...(criteria.name ? { name: { contains: criteria.name, mode: 'insensitive' } } : {}),
      ...(criteria.venue ? { venue: { contains: criteria.venue, mode: 'insensitive' } } : {}),
      ...(criteria.category
        ? { category: { equals: criteria.category, mode: 'insensitive' } }
        : {}),
      ...(priceFilter ? { ticketPrice: priceFilter } : {}),
    };

    const rows = await this.prisma.event.findMany({
      where,
      include: CONFIRMED_BOOKINGS_INCLUDE,
      orderBy: { dateTime: 'asc' },
    });
    return rows.map(toEventRecord);
  }

  async update(id: string, data: UpdateEventRecordInput): Promise<EventRecord | null> {
    const { totalCapacity, ...metadata } = data;

    try {
      if (totalCapacity === undefined) {
        const updated = await this.prisma.event.update({
          where: { id },
          data: metadata,
          include: CONFIRMED_BOOKINGS_INCLUDE,
        });
        return toEventRecord(updated);
      }

      // Compute confirmed bookings inside a transaction so capacity reductions never drop below sold seats.
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.event.findUnique({ where: { id } });
        if (!existing) {
          return null;
        }

        const agg = await tx.booking.aggregate({
          where: { eventId: id, status: 'confirmed' },
          _sum: { tickets: true },
        });
        const confirmedBooked = agg._sum.tickets ?? 0;

        if (totalCapacity < confirmedBooked) {
          throw new ConflictError(
            `Cannot reduce total capacity to ${totalCapacity} because ${confirmedBooked} ticket(s) are already booked. Minimum capacity you can reduce to is ${confirmedBooked}.`,
          );
        }

        const updated = await tx.event.update({
          where: { id },
          data: {
            ...metadata,
            seatsAvailable: totalCapacity - confirmedBooked,
          },
          include: CONFIRMED_BOOKINGS_INCLUDE,
        });
        return toEventRecord(updated);
      });
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictError(`Event code '${data.eventCode ?? ''}' already exists`);
      }
      if (isPrismaErrorCode(error, 'P2025')) {
        return null;
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2025')) {
        throw new NotFoundError('Event not found');
      }
      if (isPrismaErrorCode(error, 'P2003')) {
        throw new ConflictError('Cannot delete an event that has existing bookings');
      }
      throw error;
    }
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.event.updateMany({
        where: {
          id,
          seatsAvailable: { lte: MAX_SEATS_CAPACITY - seats },
        },
        data: {
          seatsAvailable: { increment: seats },
        },
      });

      if (updated.count === 0) {
        const existing = await tx.event.findUnique({ where: { id } });
        if (!existing) {
          return null;
        }
        throw new BadRequestError(
          `Adding ${seats} seats would exceed the maximum capacity of ${MAX_SEATS_CAPACITY}`,
        );
      }

      const fresh = await tx.event.findUniqueOrThrow({
        where: { id },
        include: CONFIRMED_BOOKINGS_INCLUDE,
      });
      return toEventRecord(fresh);
    });
  }
}
