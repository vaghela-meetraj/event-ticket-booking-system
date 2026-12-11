import { BadRequestError, ConflictError, NotFoundError } from '../errors/app-error';
import type {
  CreateEventRecordInput,
  EventRecord,
  IEventRepository,
  UpdateEventRecordInput,
} from '../repositories/event.repository';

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

export interface EventDto {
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

function normalizeEventCode(code: string): string {
  return code.trim().toUpperCase();
}

function normalizeCategory(category: string): string {
  return category.trim().toLowerCase();
}

function toEventDto(record: EventRecord): EventDto {
  return {
    id: record.id,
    eventCode: record.eventCode,
    name: record.name,
    venue: record.venue,
    category: record.category,
    dateTime: record.dateTime,
    ticketPrice: record.ticketPrice,
    seatsAvailable: record.seatsAvailable,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/**
 * Pure domain rules for managing events, enforcing unique event codes, search filters, and seat additions.
 */
export class EventService {
  constructor(private readonly eventRepository: IEventRepository) {}

  async createEvent(input: CreateEventInput): Promise<EventDto> {
    if (input.dateTime.getTime() <= Date.now()) {
      throw new BadRequestError('Event date and time must be in the future');
    }

    const eventCode = normalizeEventCode(input.eventCode);
    const existing = await this.eventRepository.findByEventCode(eventCode);
    if (existing) {
      throw new ConflictError(`Event code '${eventCode}' already exists`);
    }

    const created = await this.eventRepository.create({
      eventCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
      category: normalizeCategory(input.category),
      dateTime: input.dateTime,
      ticketPrice: input.ticketPrice,
      seatsAvailable: input.seatsAvailable,
    });

    return toEventDto(created);
  }

  async listUpcomingEvents(): Promise<EventDto[]> {
    const rows = await this.eventRepository.findUpcoming(new Date());
    return rows.map(toEventDto);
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

    const rows = await this.eventRepository.search({
      name: input.name?.trim() || undefined,
      venue: input.venue?.trim() || undefined,
      category: input.category ? normalizeCategory(input.category) : undefined,
      startDate: input.startDate,
      endDate: input.endDate,
      minPrice: input.minPrice,
      maxPrice: input.maxPrice,
      upcomingAfter: new Date(),
    });

    return rows.map(toEventDto);
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<EventDto> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    if (input.dateTime !== undefined && input.dateTime.getTime() <= Date.now()) {
      throw new BadRequestError('Event date and time must be in the future');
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
      ...(input.seatsAvailable !== undefined ? { seatsAvailable: input.seatsAvailable } : {}),
    };

    const updated = await this.eventRepository.update(id, updatePayload);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }

    return toEventDto(updated);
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

    return toEventDto(updated);
  }
}
