import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../src/errors/app-error';
import type { EventRecord, IEventRepository } from '../../src/repositories/event.repository';
import { EventService } from '../../src/services/event.service';

function createMockEventRepo(): IEventRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByEventCode: vi.fn(),
    findUpcoming: vi.fn(),
    findAll: vi.fn(),
    search: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    addSeats: vi.fn(),
  };
}

function makeEvent(overrides: Partial<EventRecord> = {}): EventRecord {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return {
    id: 'evt-uuid-1',
    eventCode: 'EVT-001',
    name: 'Summer Rock Concert',
    venue: 'Madison Square Garden',
    category: 'concert',
    dateTime: future,
    ticketPrice: 75.5,
    seatsAvailable: 100,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('EventService (Unit)', () => {
  let eventRepo: IEventRepository;
  let eventService: EventService;

  beforeEach(() => {
    eventRepo = createMockEventRepo();
    eventService = new EventService(eventRepo);
  });

  describe('createEvent', () => {
    it('normalizes eventCode and category, trims strings, and persists future event', async () => {
      const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      vi.mocked(eventRepo.findByEventCode).mockResolvedValue(null);
      vi.mocked(eventRepo.create).mockImplementation(async (data) =>
        makeEvent({ ...data, id: 'evt-new' }),
      );

      const created = await eventService.createEvent({
        eventCode: '  evt-101 ',
        name: '  Tech Summit  ',
        venue: '  Convention Hall  ',
        category: '  Conference ',
        dateTime: future,
        ticketPrice: 120.25,
        seatsAvailable: 200,
      });

      expect(eventRepo.findByEventCode).toHaveBeenCalledWith('EVT-101');
      expect(eventRepo.create).toHaveBeenCalledWith({
        eventCode: 'EVT-101',
        name: 'Tech Summit',
        venue: 'Convention Hall',
        category: 'conference',
        dateTime: future,
        ticketPrice: 120.25,
        seatsAvailable: 200,
      });
      expect(created.id).toBe('evt-new');
      expect(created.eventCode).toBe('EVT-101');
    });

    it('throws ConflictError (409) when normalized eventCode already exists', async () => {
      vi.mocked(eventRepo.findByEventCode).mockResolvedValue(makeEvent({ eventCode: 'EVT-101' }));

      await expect(
        eventService.createEvent({
          eventCode: 'evt-101',
          name: 'Dup Event',
          venue: 'Venue',
          category: 'concert',
          dateTime: new Date(Date.now() + 86_400_000),
          ticketPrice: 50,
          seatsAvailable: 10,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('throws BadRequestError (400) when dateTime is in the past', async () => {
      const past = new Date(Date.now() - 60_000);

      await expect(
        eventService.createEvent({
          eventCode: 'EVT-PAST',
          name: 'Past Event',
          venue: 'Venue',
          category: 'sports',
          dateTime: past,
          ticketPrice: 20,
          seatsAvailable: 10,
        }),
      ).rejects.toBeInstanceOf(BadRequestError);
    });
  });

  describe('listUpcomingEvents', () => {
    it('queries repository for upcoming events relative to current time', async () => {
      const upcoming = [makeEvent()];
      vi.mocked(eventRepo.findUpcoming).mockResolvedValue(upcoming);

      const result = await eventService.listUpcomingEvents();

      expect(eventRepo.findUpcoming).toHaveBeenCalledWith(expect.any(Date));
      expect(result).toHaveLength(1);
      expect(result[0].eventCode).toBe('EVT-001');
    });
  });

  describe('searchEvents', () => {
    it('passes normalized search filters to repository', async () => {
      const startDate = new Date(Date.now() + 86_400_000);
      const endDate = new Date(Date.now() + 5 * 86_400_000);
      vi.mocked(eventRepo.search).mockResolvedValue([makeEvent()]);

      const results = await eventService.searchEvents({
        name: '  Rock ',
        venue: ' Garden ',
        category: ' CONCERT ',
        startDate,
        endDate,
        minPrice: 20,
        maxPrice: 150,
      });

      expect(eventRepo.search).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Rock',
          venue: 'Garden',
          category: 'concert',
          startDate,
          endDate,
          minPrice: 20,
          maxPrice: 150,
          upcomingAfter: expect.any(Date),
        }),
      );
      expect(results).toHaveLength(1);
    });

    it('throws BadRequestError when minPrice > maxPrice or startDate > endDate', async () => {
      await expect(
        eventService.searchEvents({ minPrice: 100, maxPrice: 50 }),
      ).rejects.toBeInstanceOf(BadRequestError);

      await expect(
        eventService.searchEvents({
          startDate: new Date(Date.now() + 5 * 86_400_000),
          endDate: new Date(Date.now() + 86_400_000),
        }),
      ).rejects.toBeInstanceOf(BadRequestError);
    });
  });

  describe('updateEvent', () => {
    it('allows updating an event while keeping its own eventCode', async () => {
      const existing = makeEvent({ id: 'evt-1', eventCode: 'EVT-001' });
      vi.mocked(eventRepo.findById).mockResolvedValue(existing);
      vi.mocked(eventRepo.findByEventCode).mockResolvedValue(existing);
      vi.mocked(eventRepo.update).mockResolvedValue({ ...existing, name: 'Updated Name' });

      const updated = await eventService.updateEvent('evt-1', {
        eventCode: 'evt-001',
        name: 'Updated Name',
      });

      expect(eventRepo.update).toHaveBeenCalledWith('evt-1', {
        eventCode: 'EVT-001',
        name: 'Updated Name',
      });
      expect(updated.name).toBe('Updated Name');
    });

    it('throws ConflictError (409) when changing eventCode to one belonging to another event', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(
        makeEvent({ id: 'evt-1', eventCode: 'EVT-001' }),
      );
      vi.mocked(eventRepo.findByEventCode).mockResolvedValue(
        makeEvent({ id: 'evt-2', eventCode: 'EVT-002' }),
      );

      await expect(
        eventService.updateEvent('evt-1', { eventCode: 'EVT-002' }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('throws NotFoundError (404) when event does not exist', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValue(null);

      await expect(
        eventService.updateEvent('missing-id', { name: 'New Name' }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('deleteEvent', () => {
    it('throws NotFoundError (404) when event does not exist and deletes otherwise', async () => {
      vi.mocked(eventRepo.findById).mockResolvedValueOnce(null);
      await expect(eventService.deleteEvent('missing-id')).rejects.toBeInstanceOf(NotFoundError);

      vi.mocked(eventRepo.findById).mockResolvedValueOnce(makeEvent({ id: 'evt-1' }));
      vi.mocked(eventRepo.delete).mockResolvedValue();
      await expect(eventService.deleteEvent('evt-1')).resolves.toBeUndefined();
      expect(eventRepo.delete).toHaveBeenCalledWith('evt-1');
    });
  });

  describe('addSeats', () => {
    it('rejects non-integer, zero, or negative seat additions', async () => {
      for (const badSeats of [0, -5, 2.5]) {
        await expect(eventService.addSeats('evt-1', badSeats)).rejects.toBeInstanceOf(
          BadRequestError,
        );
      }
    });

    it('throws NotFoundError (404) if event does not exist', async () => {
      vi.mocked(eventRepo.addSeats).mockResolvedValue(null);

      await expect(eventService.addSeats('missing-id', 25)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('atomically increments seats when event exists and seats >= 1', async () => {
      vi.mocked(eventRepo.addSeats).mockResolvedValue(makeEvent({ seatsAvailable: 150 }));

      const updated = await eventService.addSeats('evt-1', 50);

      expect(eventRepo.addSeats).toHaveBeenCalledWith('evt-1', 50);
      expect(updated.seatsAvailable).toBe(150);
    });
  });

  describe('listEvents', () => {
    it('returns upcoming events by default and allows ADMIN to list all events including past', async () => {
      const upcoming = [makeEvent({ id: 'evt-upcoming' })];
      const all = [makeEvent({ id: 'evt-past' }), ...upcoming];
      vi.mocked(eventRepo.findUpcoming).mockResolvedValue(upcoming);
      vi.mocked(eventRepo.findAll).mockResolvedValue(all);

      await expect(eventService.listEvents()).resolves.toEqual(upcoming);
      await expect(
        eventService.listEvents({ includePast: true, callerRole: 'ADMIN' }),
      ).resolves.toEqual(all);
      await expect(
        eventService.listEvents({ includePast: true, callerRole: 'USER' }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('updateEvent totalCapacity', () => {
    it('forwards totalCapacity updates cleanly to repository', async () => {
      const existing = makeEvent({ id: 'evt-1', seatsAvailable: 10, confirmedBooked: 5 });
      vi.mocked(eventRepo.findById).mockResolvedValue(existing);
      vi.mocked(eventRepo.update).mockResolvedValue({ ...existing, seatsAvailable: 15 });

      const updated = await eventService.updateEvent('evt-1', { totalCapacity: 20 });

      expect(eventRepo.update).toHaveBeenCalledWith('evt-1', { totalCapacity: 20 });
      expect(updated.seatsAvailable).toBe(15);
    });
  });
});
