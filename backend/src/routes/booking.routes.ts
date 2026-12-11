import { Router } from 'express';
import { BookingController } from '../controllers/booking.controller';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth.middleware';
import { validateParams } from '../middleware/validate.middleware';
import {
  type IBookingRepository,
  PrismaBookingRepository,
} from '../repositories/booking.repository';
import { type IEventRepository, PrismaEventRepository } from '../repositories/event.repository';
import { BookingService } from '../services/booking.service';
import { bookingIdParamSchema } from '../validators/booking.validator';

export function createBookingRouter(
  bookingRepository: IBookingRepository = new PrismaBookingRepository(prisma),
  eventRepository: IEventRepository = new PrismaEventRepository(prisma),
): Router {
  const router = Router();
  const bookingService = new BookingService(bookingRepository, eventRepository);
  const bookingController = new BookingController(bookingService);

  router.use(requireAuth);

  router.get('/me', bookingController.listMyBookings);
  router.post('/:id/cancel', validateParams(bookingIdParamSchema), bookingController.cancel);

  return router;
}
