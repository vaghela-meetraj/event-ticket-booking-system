import type { Request, Response } from 'express';
import type {
  CreateEventInput,
  EventService,
  SearchEventsInput,
  UpdateEventInput,
} from '../services/event.service';

/**
 * HTTP controller mapping Event and seat-management requests to EventService.
 */
export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const event = await this.eventService.createEvent(req.body as CreateEventInput);
    res.status(201).json({ event });
  };

  listUpcoming = async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validatedQuery ?? {}) as { includePast?: boolean };
    const events = await this.eventService.listEvents({
      includePast: query.includePast,
      callerRole: req.user?.role,
    });
    res.status(200).json({ events });
  };

  search = async (_req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validatedQuery ?? {}) as SearchEventsInput;
    const events = await this.eventService.searchEvents(query);
    res.status(200).json({ events });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const id = String(req.params.id);
    const event = await this.eventService.updateEvent(id, req.body as UpdateEventInput);
    res.status(200).json({ event });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const id = String(req.params.id);
    await this.eventService.deleteEvent(id);
    res.status(200).json({ message: 'Event deleted successfully' });
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const id = String(req.params.id);
    const { seats } = req.body as { seats: number };
    const event = await this.eventService.addSeats(id, seats);
    res.status(200).json({ event });
  };
}
