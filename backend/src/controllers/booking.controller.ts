import type { Request, Response } from 'express';
import { getAuthenticatedUserId } from '../middleware/auth.middleware';
import type { BookingService } from '../services/booking.service';

/**
 * HTTP controller mapping booking and cancellation requests to BookingService.
 */
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response): Promise<void> => {
    const eventId = String(req.params.id);
    const { tickets } = req.body as { tickets: number };
    const booking = await this.bookingService.bookTickets(
      getAuthenticatedUserId(req),
      eventId,
      tickets,
    );
    res.status(201).json({ booking });
  };

  listMyBookings = async (req: Request, res: Response): Promise<void> => {
    const bookings = await this.bookingService.getMyBookings(getAuthenticatedUserId(req));
    res.status(200).json({ bookings });
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    const bookingId = String(req.params.id);
    const booking = await this.bookingService.cancelBooking(
      getAuthenticatedUserId(req),
      bookingId,
    );
    res.status(200).json({ booking });
  };
}
