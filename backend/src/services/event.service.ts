import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app-error';
import type {
  CreateEventRecordInput,
  EventRecord,
  IEventRepository,
  UpdateEventRecordInput,
} from '../repositories/event.repository';
import type { UserRole } from '../utils/jwt';

export type CreateEventInput = CreateEventRecordInput;
export type UpdateEventInput = UpdateEventRecordInput;

export interface SearchEventsInput {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
}

export type EventDto = EventRecord;

function normalizeEventCode(code: string): string {
  return code.trim().toUpperCase();
}

function normalizeCategory(category: string): string {
  return category.trim().toLowerCase();
}

function assertFutureDateTime(dateTime: Date): void {
  if (dateTime.getTime() <= Date.now()) {
    throw new BadRequestError('Event date and time must be in the future');
  }
}

/**
 * Pure domain rules for managing events, enforcing unique event codes, search filters, and seat additions.
 */
export class EventService {
  constructor(private readonly eventRepository: IEventRepository) {}

  async createEvent(input: CreateEventInput): Promise<EventDto> {
    assertFutureDateTime(input.dateTime);

    const eventCode = normalizeEventCode(input.eventCode);
    const existing = await this.eventRepository.findByEventCode(eventCode);
    if (existing) {
      throw new ConflictError(`Event code '${eventCode}' already exists`);
    }

    return this.eventRepository.create({
      eventCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
      category: normalizeCategory(input.category),
      dateTime: input.dateTime,
      ticketPrice: input.ticketPrice,
      seatsAvailable: input.seatsAvailable,
    });
  }

  async listUpcomingEvents(): Promise<EventDto[]> {
    return this.listEvents({ includePast: false });
  }

  /**
   * Lists upcoming events by default, or all events (including started/past) when requested by an ADMIN.
   */
  async listEvents(options: { includePast?: boolean; callerRole?: UserRole } = {}): Promise<EventDto[]> {
    if (options.includePast) {
      if (options.callerRole !== 'ADMIN') {
        throw new ForbiddenError('Only admins can view past events');
      }
      return this.eventRepository.findAll();
    }

    return this.eventRepository.findUpcoming(new Date());
  }

  async searchEvents(input: SearchEventsInput): Promise<EventDto[]> {
    if (
      input.minPrice !== undefined &&
      input.maxPrice !== undefined &&
      input.minPrice > input.maxPrice
    ) {
      throw new BadRequestError('minPrice cannot be greater than maxPrice');
    }

    if (
      input.startDate !== undefined &&
      input.endDate !== undefined &&
      input.startDate.getTime() > input.endDate.getTime()
    ) {
      throw new BadRequestError('startDate cannot be after endDate');
    }

    return this.eventRepository.search({
      name: input.name?.trim() || undefined,
      venue: input.venue?.trim() || undefined,
      category: input.category ? normalizeCategory(input.category) : undefined,
      startDate: input.startDate,
      endDate: input.endDate,
      minPrice: input.minPrice,
      maxPrice: input.maxPrice,
      upcomingAfter: new Date(),
    });
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<EventDto> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    if (input.dateTime !== undefined) {
      assertFutureDateTime(input.dateTime);
    }

    const normalizedCode =
      input.eventCode !== undefined ? normalizeEventCode(input.eventCode) : undefined;

    if (normalizedCode !== undefined) {
      const codeOwner = await this.eventRepository.findByEventCode(normalizedCode);
      if (codeOwner && codeOwner.id !== id) {
        throw new ConflictError(`Event code '${normalizedCode}' already exists`);
      }
    }

    const updatePayload: UpdateEventRecordInput = {
      ...(normalizedCode !== undefined ? { eventCode: normalizedCode } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.venue !== undefined ? { venue: input.venue.trim() } : {}),
      ...(input.category !== undefined ? { category: normalizeCategory(input.category) } : {}),
      ...(input.dateTime !== undefined ? { dateTime: input.dateTime } : {}),
      ...(input.ticketPrice !== undefined ? { ticketPrice: input.ticketPrice } : {}),
      ...(input.totalCapacity !== undefined ? { totalCapacity: input.totalCapacity } : {}),
    };

    const updated = await this.eventRepository.update(id, updatePayload);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }

    return updated;
  }

  async deleteEvent(id: string): Promise<void> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }
    await this.eventRepository.delete(id);
  }

  async addSeats(id: string, seats: number): Promise<EventDto> {
    if (!Number.isInteger(seats) || seats < 1) {
      throw new BadRequestError('Seats to add must be a whole number of at least 1');
    }

    const updated = await this.eventRepository.addSeats(id, seats);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }

    return updated;
  }
}
