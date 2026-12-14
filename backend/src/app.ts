import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import {
  type IBookingRepository,
  PrismaBookingRepository,
} from './repositories/booking.repository';
import { type IEventRepository, PrismaEventRepository } from './repositories/event.repository';
import { type IUserRepository, PrismaUserRepository } from './repositories/user.repository';
import { createAuthRouter } from './routes/auth.routes';
import { createBookingRouter } from './routes/booking.routes';
import { createEventRouter } from './routes/event.routes';

export interface AppDependencies {
  userRepository?: IUserRepository;
  eventRepository?: IEventRepository;
  bookingRepository?: IBookingRepository;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  const userRepository = deps.userRepository ?? new PrismaUserRepository(prisma);
  const eventRepository = deps.eventRepository ?? new PrismaEventRepository(prisma);
  const bookingRepository = deps.bookingRepository ?? new PrismaBookingRepository(prisma);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(userRepository));
  app.use('/api/events', createEventRouter(eventRepository, bookingRepository, userRepository));
  app.use('/api/bookings', createBookingRouter(bookingRepository, eventRepository, userRepository));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();