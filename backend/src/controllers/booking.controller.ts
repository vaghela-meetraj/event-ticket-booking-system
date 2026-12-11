import type { Request, Response } from 'express';
import { UnauthorizedError } from '../errors/app-error';
import type { BookingService } from '../services/booking.service';

/**
 * HTTP controller mapping booking and cancellation requests to BookingService.
 */
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    const eventId = String(req.params.id);
    const { tickets } = req.body as { tickets: number };
    const booking = await this.bookingService.bookTickets(req.user.userId, eventId, tickets);
    res.status(201).json({ booking });
  };

  listMyBookings = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    const bookings = await this.bookingService.getMyBookings(req.user.userId);
    res.status(200).json({ bookings });
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    const bookingId = String(req.params.id);
    const booking = await this.bookingService.cancelBooking(req.user.userId, bookingId);
    res.status(200).json({ booking });
  };
}
