import { Prisma, type Event as PrismaEvent, type PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../errors/app-error';

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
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
  seatsAvailable?: number;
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
  search(criteria: EventSearchCriteria): Promise<EventRecord[]>;
  update(id: string, data: UpdateEventRecordInput): Promise<EventRecord | null>;
  delete(id: string): Promise<void>;
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
}

function toEventRecord(row: PrismaEvent): EventRecord {
  return {
    id: row.id,
    eventCode: row.eventCode,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.dateTime,
    ticketPrice: Number(row.ticketPrice),
    seatsAvailable: row.seatsAvailable,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

/**
 * Prisma-backed repository for Event persistence, search filtering, and atomic seat additions.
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
    const row = await this.prisma.event.findUnique({ where: { id } });
    return row ? toEventRecord(row) : null;
  }

  async findByEventCode(eventCode: string): Promise<EventRecord | null> {
    const row = await this.prisma.event.findUnique({ where: { eventCode } });
    return row ? toEventRecord(row) : null;
  }

  async findUpcoming(now: Date): Promise<EventRecord[]> {
    const rows = await this.prisma.event.findMany({
      where: { dateTime: { gt: now } },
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
      orderBy: { dateTime: 'asc' },
    });
    return rows.map(toEventRecord);
  }

  async update(id: string, data: UpdateEventRecordInput): Promise<EventRecord | null> {
    try {
      const updated = await this.prisma.event.update({
        where: { id },
        data,
      });
      return toEventRecord(updated);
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
    try {
      const updated = await this.prisma.event.update({
        where: { id },
        data: { seatsAvailable: { increment: seats } },
      });
      return toEventRecord(updated);
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2025')) {
        return null;
      }
      throw error;
    }
  }
}
