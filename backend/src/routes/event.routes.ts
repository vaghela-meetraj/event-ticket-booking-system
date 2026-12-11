import { Router } from 'express';
import { BookingController } from '../controllers/booking.controller';
import { EventController } from '../controllers/event.controller';
import { prisma } from '../lib/prisma';
import { requireAdmin, requireAuth } from '../middleware/auth.middleware';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import {
  type IBookingRepository,
  PrismaBookingRepository,
} from '../repositories/booking.repository';
import { type IEventRepository, PrismaEventRepository } from '../repositories/event.repository';
import { BookingService } from '../services/booking.service';
import { EventService } from '../services/event.service';
import { bookTicketsSchema } from '../validators/booking.validator';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../validators/event.validator';

export function createEventRouter(
  eventRepository: IEventRepository = new PrismaEventRepository(prisma),
  bookingRepository: IBookingRepository = new PrismaBookingRepository(prisma),
): Router {
  const router = Router();
  const eventService = new EventService(eventRepository);
  const eventController = new EventController(eventService);
  const bookingService = new BookingService(bookingRepository, eventRepository);
  const bookingController = new BookingController(bookingService);

  router.use(requireAuth);

  // Register static /search before parameterised /:id routes to avoid ambiguity.
  router.get('/search', validateQuery(searchEventsQuerySchema), eventController.search);
  router.get('/', eventController.listUpcoming);

  router.post(
    '/:id/book',
    validateParams(eventIdParamSchema),
    validateBody(bookTicketsSchema),
    bookingController.book,
  );

  router.post('/', requireAdmin, validateBody(createEventSchema), eventController.create);
  router.put(
    '/:id',
    requireAdmin,
    validateParams(eventIdParamSchema),
    validateBody(updateEventSchema),
    eventController.update,
  );
  router.delete(
    '/:id',
    requireAdmin,
    validateParams(eventIdParamSchema),
    eventController.remove,
  );
  router.post(
    '/:id/add-seats',
    requireAdmin,
    validateParams(eventIdParamSchema),
    validateBody(addSeatsSchema),
    eventController.addSeats,
  );

  return router;
}
