import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { signAccessToken } from '../../src/utils/jwt';
import { hashPassword } from '../../src/utils/password';

function futureDate(daysAhead: number): Date {
  return new Date(Date.now() + daysAhead * 86_400_000);
}

function pastDate(daysAgo = 1): Date {
  return new Date(Date.now() - daysAgo * 86_400_000);
}

describe('Bookings API (Integration)', () => {
  const app = createApp();
  let userToken: string;
  let otherUserToken: string;
  let adminToken: string;
  let userId: string;

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const [user, otherUser, admin] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Alice Buyer',
          email: 'alice@bookings.test',
          passwordHash: await hashPassword('UserPass123!'),
          role: 'USER',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Bob Buyer',
          email: 'bob@bookings.test',
          passwordHash: await hashPassword('UserPass123!'),
          role: 'USER',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Admin Buyer',
          email: 'admin@bookings.test',
          passwordHash: await hashPassword('AdminPass123!'),
          role: 'ADMIN',
        },
      }),
    ]);

    userId = user.id;
    userToken = signAccessToken({ userId: user.id, email: user.email, role: 'USER' });
    otherUserToken = signAccessToken({
      userId: otherUser.id,
      email: otherUser.email,
      role: 'USER',
    });
    adminToken = signAccessToken({ userId: admin.id, email: admin.email, role: 'ADMIN' });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('Authentication & Route Validation', () => {
    it('returns 401 on all booking endpoints when unauthenticated or using an invalid token', async () => {
      const dummyId = '00000000-0000-4000-8000-000000000000';
      const checks = [
        request(app).post(`/api/events/${dummyId}/book`).send({ tickets: 1 }),
        request(app).get('/api/bookings/me'),
        request(app).post(`/api/bookings/${dummyId}/cancel`),
        request(app)
          .get('/api/bookings/me')
          .set('Authorization', 'Bearer bad.jwt.token'),
      ];

      for (const reqPromise of checks) {
        const res = await reqPromise;
        expect(res.status).toBe(401);
      }
    });

    it('returns 400 for invalid UUID params and 404 for valid non-existent IDs', async () => {
      const nonExistentId = '00000000-0000-4000-8000-000000000000';

      expect(
        (
          await request(app)
            .post('/api/events/not-a-uuid/book')
            .set('Authorization', `Bearer ${userToken}`)
            .send({ tickets: 1 })
        ).status,
      ).toBe(400);

      expect(
        (
          await request(app)
            .post('/api/bookings/not-a-uuid/cancel')
            .set('Authorization', `Bearer ${userToken}`)
        ).status,
      ).toBe(400);

      expect(
        (
          await request(app)
            .post(`/api/events/${nonExistentId}/book`)
            .set('Authorization', `Bearer ${userToken}`)
            .send({ tickets: 1 })
        ).status,
      ).toBe(404);

      expect(
        (
          await request(app)
            .post(`/api/bookings/${nonExistentId}/cancel`)
            .set('Authorization', `Bearer ${userToken}`)
        ).status,
      ).toBe(404);
    });
  });

  describe('POST /api/events/:id/book', () => {
    it('books tickets, stores booking record with price snapshot, and decrements seatsAvailable', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BKG-1',
          name: 'Symphony Gala',
          venue: 'Grand Hall',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 19.99,
          seatsAvailable: 10,
        },
      });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        userId,
        eventId: event.id,
        tickets: 3,
        totalPrice: 59.97,
        status: 'confirmed',
      });
      expect(res.body.booking.id).toBeTruthy();
      expect(res.body.booking.bookedAt).toBeTruthy();
      expect(res.body.booking.event.seatsAvailable).toBe(7);

      const updatedEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(updatedEvent?.seatsAvailable).toBe(7);
    });

    it('allows booking exact remaining capacity (seatsAvailable -> 0) and blocks subsequent bookings', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BKG-EXACT',
          name: 'Limited Show',
          venue: 'Club',
          category: 'theatre',
          dateTime: futureDate(4),
          ticketPrice: 0,
          seatsAvailable: 4,
        },
      });

      const firstRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ tickets: 4 });
      expect(firstRes.status).toBe(201);
      expect(firstRes.body.booking.totalPrice).toBe(0);

      const secondRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 });
      expect(secondRes.status).toBe(409);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(0);
    });

    it('preserves historical booking totalPrice when admin later updates ticketPrice', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BKG-SNAP',
          name: 'Dynamic Price Show',
          venue: 'Arena',
          category: 'concert',
          dateTime: futureDate(6),
          ticketPrice: 50,
          seatsAvailable: 20,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });
      expect(bookRes.status).toBe(201);
      expect(bookRes.body.booking.totalPrice).toBe(100);

      const updateRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 120 });
      expect(updateRes.status).toBe(200);

      const myRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.bookings[0].totalPrice).toBe(100);
    });

    it('rejects invalid ticket counts (0, negative, float, string, missing, over-capacity) without changing seats', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BKG-VAL',
          name: 'Validation Show',
          venue: 'Hall',
          category: 'conference',
          dateTime: futureDate(5),
          ticketPrice: 30,
          seatsAvailable: 5,
        },
      });

      const badBodies = [
        {},
        { tickets: 0 },
        { tickets: -2 },
        { tickets: 1.5 },
        { tickets: '2' },
        { tickets: null },
        { tickets: 1_000_001 },
      ];

      for (const body of badBodies) {
        const res = await request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send(body);
        expect(res.status).toBe(400);
      }

      const overCapacity = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 6 });
      expect(overCapacity.status).toBe(409);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(5);
    });

    it('rejects booking a past event even when seatsAvailable > 0', async () => {
      const pastEvent = await prisma.event.create({
        data: {
          eventCode: 'BKG-PAST',
          name: 'Yesterday Concert',
          venue: 'Old Venue',
          category: 'concert',
          dateTime: pastDate(1),
          ticketPrice: 40,
          seatsAvailable: 50,
        },
      });

      const res = await request(app)
        .post(`/api/events/${pastEvent.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(400);
      const dbEvent = await prisma.event.findUnique({ where: { id: pastEvent.id } });
      expect(dbEvent?.seatsAvailable).toBe(50);
    });

    it('prevents overbooking under concurrent requests for remaining seats', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BKG-RACE',
          name: 'Hot Ticket',
          venue: 'Stadium',
          category: 'sports',
          dateTime: futureDate(5),
          ticketPrice: 75,
          seatsAvailable: 5,
        },
      });

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 3 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${otherUserToken}`)
          .send({ tickets: 3 }),
      ]);

      expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(2);
    });

    it('allows concurrent bookings that fit within remaining seats atomically', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BKG-CONC-OK',
          name: 'Shared Capacity',
          venue: 'Stadium',
          category: 'sports',
          dateTime: futureDate(5),
          ticketPrice: 25,
          seatsAvailable: 10,
        },
      });

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 4 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${otherUserToken}`)
          .send({ tickets: 6 }),
      ]);

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(0);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns empty array when user has no bookings, and isolates bookings per user', async () => {
      const emptyRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.bookings).toEqual([]);

      const event = await prisma.event.create({
        data: {
          eventCode: 'ME-1',
          name: 'Tech Expo',
          venue: 'Center',
          category: 'conference',
          dateTime: futureDate(7),
          ticketPrice: 50,
          seatsAvailable: 30,
        },
      });

      const b1 = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });
      const b2 = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 });
      await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .send({ tickets: 5 });

      // Cancel the first booking so both confirmed & cancelled appear in history
      await request(app)
        .post(`/api/bookings/${b1.body.booking.id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      const myRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);

      expect(myRes.status).toBe(200);
      expect(myRes.body.bookings).toHaveLength(2);
      expect(myRes.body.bookings.map((b: { id: string }) => b.id)).toEqual([
        b2.body.booking.id,
        b1.body.booking.id,
      ]);
      expect(myRes.body.bookings.map((b: { status: string }) => b.status)).toEqual([
        'confirmed',
        'cancelled',
      ]);
      expect(myRes.body.bookings[0].event.eventCode).toBe('ME-1');
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels confirmed future booking, restores seats, and prevents double cancellation', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'CAN-1',
          name: 'Cancellable Show',
          venue: 'Theatre',
          category: 'theatre',
          dateTime: futureDate(5),
          ticketPrice: 40,
          seatsAvailable: 10,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });
      const bookingId = bookRes.body.booking.id as string;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.status).toBe('cancelled');
      expect(cancelRes.body.booking.event.seatsAvailable).toBe(10);

      const doubleCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(doubleCancel.status).toBe(409);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(10);
    });

    it('rejects cancellation by any other user (including an ADMIN who did not make the booking)', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'CAN-OWN',
          name: 'Owner Only',
          venue: 'Hall',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 30,
          seatsAvailable: 10,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id as string;

      for (const token of [otherUserToken, adminToken]) {
        const res = await request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(403);
      }

      const dbBooking = await prisma.booking.findUnique({ where: { id: bookingId } });
      expect(dbBooking?.status).toBe('confirmed');
      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(8);
    });

    it('prevents restoring seats twice under concurrent double-cancellation requests', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'CAN-RACE',
          name: 'Race Cancel',
          venue: 'Hall',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 30,
          seatsAvailable: 10,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 });
      const bookingId = bookRes.body.booking.id as string;

      const [c1, c2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${userToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${userToken}`),
      ]);

      expect([c1.status, c2.status].sort((a, b) => a - b)).toEqual([200, 409]);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(10);
    });

    it('rejects cancelling a booking after the event has already started', async () => {
      const startedEvent = await prisma.event.create({
        data: {
          eventCode: 'CAN-STARTED',
          name: 'Started Event',
          venue: 'Hall',
          category: 'sports',
          dateTime: pastDate(1),
          ticketPrice: 50,
          seatsAvailable: 8,
        },
      });

      const booking = await prisma.booking.create({
        data: {
          userId,
          eventId: startedEvent.id,
          tickets: 2,
          totalPrice: 100,
          status: 'confirmed',
        },
      });

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(400);
      const dbBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
      expect(dbBooking?.status).toBe('confirmed');
      const dbEvent = await prisma.event.findUnique({ where: { id: startedEvent.id } });
      expect(dbEvent?.seatsAvailable).toBe(8);
    });
  });

  describe('Cross-feature Integrity', () => {
    it('returns 409 Conflict when deleting an event that has existing bookings', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'DEL-GUARD',
          name: 'Booked Event',
          venue: 'Arena',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 60,
          seatsAvailable: 20,
        },
      });

      await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      const delRes = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delRes.status).toBe(409);
      const stillExists = await prisma.event.findUnique({ where: { id: event.id } });
      expect(stillExists).not.toBeNull();
    });

    it('also returns 409 Conflict when deleting an event whose bookings are all cancelled (preserving history)', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'DEL-CAN-ONLY',
          name: 'Cancelled History Event',
          venue: 'Arena',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 40,
          seatsAvailable: 10,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      await request(app)
        .post(`/api/bookings/${bookRes.body.booking.id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      const delRes = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(409);
    });

    it('rejects a deleted user valid JWT with 401 across /book, /me, and /cancel (never 500)', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'DEL-USER-TOK',
          name: 'User Guard Show',
          venue: 'Arena',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 30,
          seatsAvailable: 10,
        },
      });

      await prisma.user.delete({ where: { id: userId } });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });
      expect(bookRes.status).toBe(401);

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);
      expect(meRes.status).toBe(401);

      const cancelRes = await request(app)
        .post('/api/bookings/00000000-0000-4000-8000-000000000000/cancel')
        .set('Authorization', `Bearer ${userToken}`);
      expect(cancelRes.status).toBe(401);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(10);
    });

    it('enforces immediate role demotion (ADMIN -> USER in DB) even with an unexpired ADMIN token', async () => {
      await prisma.user.update({
        where: { email: 'admin@bookings.test' },
        data: { role: 'USER' },
      });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'DEMOTED-1',
          name: 'Blocked Event',
          venue: 'Arena',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 20,
          seatsAvailable: 10,
        });

      expect(res.status).toBe(403);
    });

    it('handles large ticketPrice * tickets multiplication without Decimal overflow (500) and stores valid bookedAt', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BIG-PRICE',
          name: 'VIP Charter',
          venue: 'Island',
          category: 'conference',
          dateTime: futureDate(5),
          ticketPrice: 1_000_000,
          seatsAvailable: 100_000,
        },
      });

      const beforeMs = Date.now() - 5_000;
      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 100_000 });
      const afterMs = Date.now() + 5_000;

      expect(res.status).toBe(201);
      expect(res.body.booking.totalPrice).toBe(100_000_000_000);
      expect(res.body.booking.status).toBe('confirmed');
      const bookedAtMs = Date.parse(res.body.booking.bookedAt as string);
      expect(bookedAtMs).toBeGreaterThanOrEqual(beforeMs);
      expect(bookedAtMs).toBeLessThanOrEqual(afterMs);
    });

    it('allows exactly 5 of 20 concurrent 1-ticket booking requests to succeed on a 5-seat event', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'STRESS-20',
          name: 'Flash Drop',
          venue: 'Arena',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 50,
          seatsAvailable: 5,
        },
      });

      const responses = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          request(app)
            .post(`/api/events/${event.id}/book`)
            .set('Authorization', `Bearer ${i % 2 === 0 ? userToken : otherUserToken}`)
            .send({ tickets: 1 }),
        ),
      );

      const createdCount = responses.filter((r) => r.status === 201).length;
      const conflictCount = responses.filter((r) => r.status === 409).length;

      expect(createdCount).toBe(5);
      expect(conflictCount).toBe(15);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(0);
    });
  });
});
