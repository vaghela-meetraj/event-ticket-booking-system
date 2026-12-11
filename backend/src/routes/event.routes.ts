import { Router } from 'express';
import { EventController } from '../controllers/event.controller';
import { prisma } from '../lib/prisma';
import { requireAdmin, requireAuth } from '../middleware/auth.middleware';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import { type IEventRepository, PrismaEventRepository } from '../repositories/event.repository';
import { EventService } from '../services/event.service';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../validators/event.validator';

export function createEventRouter(
  eventRepository: IEventRepository = new PrismaEventRepository(prisma),
): Router {
  const router = Router();
  const eventService = new EventService(eventRepository);
  const eventController = new EventController(eventService);

  router.use(requireAuth);

  // Register static /search before parameterised /:id routes to avoid ambiguity.
  router.get('/search', validateQuery(searchEventsQuerySchema), eventController.search);
  router.get('/', eventController.listUpcoming);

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
