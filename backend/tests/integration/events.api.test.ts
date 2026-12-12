import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { signAccessToken } from '../../src/utils/jwt';
import { hashPassword } from '../../src/utils/password';

function futureIso(daysAhead: number, hourOffset = 0): string {
  return new Date(Date.now() + daysAhead * 86_400_000 + hourOffset * 3_600_000).toISOString();
}

function pastIso(daysAgo = 2): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString();
}

describe('Events API (Integration)', () => {
  const app = createApp();
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const admin = await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@events.test',
        passwordHash: await hashPassword('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    const standardUser = await prisma.user.create({
      data: {
        name: 'Standard User',
        email: 'user@events.test',
        passwordHash: await hashPassword('UserPass123!'),
        role: 'USER',
      },
    });

    adminToken = signAccessToken({ userId: admin.id, email: admin.email, role: 'ADMIN' });
    userToken = signAccessToken({ userId: standardUser.id, email: standardUser.email, role: 'USER' });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('Authentication & RBAC', () => {
    it('returns 401 on all event endpoints when unauthenticated or with invalid token', async () => {
      const dummyId = '00000000-0000-4000-8000-000000000000';
      const checks = [
        request(app).post('/api/events').send({}),
        request(app).get('/api/events'),
        request(app).get('/api/events/search'),
        request(app).put(`/api/events/${dummyId}`).send({ name: 'X' }),
        request(app).delete(`/api/events/${dummyId}`),
        request(app).post(`/api/events/${dummyId}/add-seats`).send({ seats: 10 }),
      ];

      for (const reqPromise of checks) {
        const res = await reqPromise;
        expect(res.status).toBe(401);
      }

      const badTokenRes = await request(app)
        .get('/api/events')
        .set('Authorization', 'Bearer invalid.token.here');
      expect(badTokenRes.status).toBe(401);
    });

    it('returns 403 when a standard USER calls Admin-only event endpoints', async () => {
      const dummyId = '00000000-0000-4000-8000-000000000000';
      const adminOnlyChecks = [
        request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${userToken}`)
          .send({
            eventCode: 'EVT-USER',
            name: 'Blocked',
            venue: 'Hall',
            category: 'concert',
            dateTime: futureIso(5),
            ticketPrice: 25,
            seatsAvailable: 10,
          }),
        request(app)
          .put(`/api/events/${dummyId}`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ name: 'Blocked' }),
        request(app)
          .delete(`/api/events/${dummyId}`)
          .set('Authorization', `Bearer ${userToken}`),
        request(app)
          .post(`/api/events/${dummyId}/add-seats`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ seats: 10 }),
      ];

      for (const reqPromise of adminOnlyChecks) {
        const res = await reqPromise;
        expect(res.status).toBe(403);
      }
    });
  });

  describe('POST /api/events', () => {
    it('creates an event with all required fields and returns 201', async () => {
      const dateStr = futureIso(10);
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: '  evt-rock-1 ',
          name: '  Summer Rock Fest  ',
          venue: '  Wembley Stadium  ',
          category: '  Concert ',
          dateTime: dateStr,
          ticketPrice: 49.99,
          seatsAvailable: 250,
        });

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        eventCode: 'EVT-ROCK-1',
        name: 'Summer Rock Fest',
        venue: 'Wembley Stadium',
        category: 'concert',
        ticketPrice: 49.99,
        seatsAvailable: 250,
      });
      expect(res.body.event.id).toBeTruthy();
      expect(new Date(res.body.event.dateTime).toISOString()).toBe(dateStr);
    });

    it('supports free events (ticketPrice: 0) and 0 initial seatsAvailable', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-FREE-0',
          name: 'Community Meetup',
          venue: 'City Library',
          category: 'conference',
          dateTime: futureIso(4),
          ticketPrice: 0,
          seatsAvailable: 0,
        });

      expect(res.status).toBe(201);
      expect(res.body.event.ticketPrice).toBe(0);
      expect(res.body.event.seatsAvailable).toBe(0);
    });

    it('rejects duplicate eventCode (including case/whitespace variants) with 409', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-101',
          name: 'First Event',
          venue: 'Arena A',
          category: 'sports',
          dateTime: futureIso(5),
          ticketPrice: 30,
          seatsAvailable: 50,
        });

      const dup = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: ' evt-101 ',
          name: 'Duplicate Event',
          venue: 'Arena B',
          category: 'sports',
          dateTime: futureIso(6),
          ticketPrice: 40,
          seatsAvailable: 60,
        });

      expect(dup.status).toBe(409);
      expect(dup.body.error).toBeTruthy();
    });

    it('handles concurrent POST /api/events with identical eventCode cleanly (201 + 409)', async () => {
      const payload = {
        eventCode: 'EVT-RACE-1',
        name: 'Concurrent Event',
        venue: 'Main Hall',
        category: 'theatre',
        dateTime: futureIso(8),
        ticketPrice: 60,
        seatsAvailable: 100,
      };

      const [r1, r2] = await Promise.all([
        request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(payload),
        request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(payload),
      ]);

      expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    });

    it('validates empty/oversized strings, internal spaces in eventCode, past dates, and invalid numbers', async () => {
      const base = {
        eventCode: 'EVT-VAL-1',
        name: 'Valid Event',
        venue: 'Valid Venue',
        category: 'concert',
        dateTime: futureIso(5),
        ticketPrice: 25.5,
        seatsAvailable: 20,
      };

      const invalidPayloads = [
        { ...base, eventCode: '' },
        { ...base, eventCode: '   ' },
        { ...base, eventCode: 'EVT 101' },
        { ...base, eventCode: 'E'.repeat(51) },
        { ...base, name: '   ' },
        { ...base, name: 'N'.repeat(151) },
        { ...base, venue: '' },
        { ...base, venue: 'V'.repeat(151) },
        { ...base, category: '   ' },
        { ...base, category: 'C'.repeat(51) },
        { ...base, dateTime: 'not-a-date' },
        { ...base, dateTime: pastIso(1) },
        { ...base, ticketPrice: -1 },
        { ...base, ticketPrice: 12.345 },
        { ...base, ticketPrice: '25' },
        { ...base, seatsAvailable: -1 },
        { ...base, seatsAvailable: 10.5 },
        { ...base, seatsAvailable: '10' },
      ];

      for (const payload of invalidPayloads) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(payload);
        expect(res.status).toBe(400);
      }
    });
  });

  describe('GET /api/events', () => {
    it('returns only upcoming events sorted chronologically, including sold-out upcoming events', async () => {
      await prisma.event.createMany({
        data: [
          {
            eventCode: 'EVT-PAST',
            name: 'Past Show',
            venue: 'Old Hall',
            category: 'concert',
            dateTime: new Date(pastIso(1)),
            ticketPrice: 30,
            seatsAvailable: 50,
          },
          {
            eventCode: 'EVT-LATER',
            name: 'Later Show',
            venue: 'Arena',
            category: 'sports',
            dateTime: new Date(futureIso(10)),
            ticketPrice: 80,
            seatsAvailable: 10,
          },
          {
            eventCode: 'EVT-SOON-SOLDOUT',
            name: 'Soon Sold Out Show',
            venue: 'Club',
            category: 'theatre',
            dateTime: new Date(futureIso(2)),
            ticketPrice: 45,
            seatsAvailable: 0,
          },
        ],
      });

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-SOON-SOLDOUT',
        'EVT-LATER',
      ]);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await prisma.event.createMany({
        data: [
          {
            eventCode: 'SRCH-PAST',
            name: 'Past Rock Concert',
            venue: 'Old Stadium',
            category: 'concert',
            dateTime: new Date(pastIso(3)),
            ticketPrice: 50,
            seatsAvailable: 10,
          },
          {
            eventCode: 'SRCH-1',
            name: 'Midnight Rock Symphony',
            venue: 'Royal Albert Hall',
            category: 'concert',
            dateTime: new Date(futureIso(5)),
            ticketPrice: 60,
            seatsAvailable: 100,
          },
          {
            eventCode: 'SRCH-2',
            name: 'Global Dev Conference',
            venue: 'Moscone Center',
            category: 'conference',
            dateTime: new Date(futureIso(12)),
            ticketPrice: 150,
            seatsAvailable: 300,
          },
          {
            eventCode: 'SRCH-3',
            name: 'Championship Finals',
            venue: 'Wembley Arena',
            category: 'sports',
            dateTime: new Date(futureIso(20)),
            ticketPrice: 95,
            seatsAvailable: 50,
          },
        ],
      });
    });

    it('filters by name, venue, category, date range, price range, and combined criteria', async () => {
      const byName = await request(app)
        .get('/api/events/search?name=rock')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byName.status).toBe(200);
      expect(byName.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SRCH-1']);

      const byVenue = await request(app)
        .get('/api/events/search?venue=moscone')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byVenue.status).toBe(200);
      expect(byVenue.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SRCH-2']);

      const byCategory = await request(app)
        .get('/api/events/search?category=SPORTS')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byCategory.status).toBe(200);
      expect(byCategory.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SRCH-3']);

      const byDateRange = await request(app)
        .get(
          `/api/events/search?startDate=${encodeURIComponent(futureIso(10))}&endDate=${encodeURIComponent(futureIso(15))}`,
        )
        .set('Authorization', `Bearer ${userToken}`);
      expect(byDateRange.status).toBe(200);
      expect(byDateRange.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'SRCH-2',
      ]);

      const byPriceRange = await request(app)
        .get('/api/events/search?minPrice=60&maxPrice=95')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byPriceRange.status).toBe(200);
      expect(byPriceRange.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'SRCH-1',
        'SRCH-3',
      ]);

      const combined = await request(app)
        .get('/api/events/search?name=finals&category=sports&minPrice=90&maxPrice=100')
        .set('Authorization', `Bearer ${userToken}`);
      expect(combined.status).toBe(200);
      expect(combined.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'SRCH-3',
      ]);
    });

    it('supports YYYY-MM-DD endDate inclusively and returns empty array or all upcoming events appropriately', async () => {
      const targetDate = new Date(futureIso(5));
      const yyyyMmDd = targetDate.toISOString().slice(0, 10);

      const dateOnly = await request(app)
        .get(`/api/events/search?startDate=${yyyyMmDd}&endDate=${yyyyMmDd}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(dateOnly.status).toBe(200);
      expect(dateOnly.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SRCH-1']);

      const noMatch = await request(app)
        .get('/api/events/search?name=nonexistentxyz')
        .set('Authorization', `Bearer ${userToken}`);
      expect(noMatch.status).toBe(200);
      expect(noMatch.body.events).toEqual([]);

      const emptyQuery = await request(app)
        .get('/api/events/search')
        .set('Authorization', `Bearer ${userToken}`);
      expect(emptyQuery.status).toBe(200);
      expect(emptyQuery.body.events).toHaveLength(3);
    });

    it('rejects invalid search query parameters with 400', async () => {
      const badQueries = [
        '/api/events/search?minPrice=-5',
        '/api/events/search?minPrice=abc',
        '/api/events/search?minPrice=100&maxPrice=50',
        '/api/events/search?startDate=not-a-date',
        `/api/events/search?startDate=${encodeURIComponent(futureIso(10))}&endDate=${encodeURIComponent(futureIso(5))}`,
      ];

      for (const url of badQueries) {
        const res = await request(app).get(url).set('Authorization', `Bearer ${userToken}`);
        expect(res.status).toBe(400);
      }
    });
  });

  describe('PUT /api/events/:id', () => {
    it('updates event details, keeps own eventCode, and rejects collision with another event', async () => {
      const evt1 = await prisma.event.create({
        data: {
          eventCode: 'UPD-1',
          name: 'Original Name',
          venue: 'Venue 1',
          category: 'concert',
          dateTime: new Date(futureIso(5)),
          ticketPrice: 40,
          seatsAvailable: 100,
        },
      });
      await prisma.event.create({
        data: {
          eventCode: 'UPD-2',
          name: 'Other Event',
          venue: 'Venue 2',
          category: 'theatre',
          dateTime: new Date(futureIso(6)),
          ticketPrice: 55,
          seatsAvailable: 80,
        },
      });

      const okRes = await request(app)
        .put(`/api/events/${evt1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'upd-1', name: 'Renamed Show', ticketPrice: 45.5 });
      expect(okRes.status).toBe(200);
      expect(okRes.body.event).toMatchObject({
        id: evt1.id,
        eventCode: 'UPD-1',
        name: 'Renamed Show',
        ticketPrice: 45.5,
      });

      const conflictRes = await request(app)
        .put(`/api/events/${evt1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'UPD-2' });
      expect(conflictRes.status).toBe(409);
    });

    it('returns 400 for empty body, invalid UUID, or invalid fields, and 404 for unknown ID', async () => {
      const evt = await prisma.event.create({
        data: {
          eventCode: 'UPD-VAL',
          name: 'Val Event',
          venue: 'Venue',
          category: 'concert',
          dateTime: new Date(futureIso(5)),
          ticketPrice: 20,
          seatsAvailable: 10,
        },
      });

      expect(
        (
          await request(app)
            .put(`/api/events/${evt.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({})
        ).status,
      ).toBe(400);

      expect(
        (
          await request(app)
            .put('/api/events/not-a-uuid')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'X' })
        ).status,
      ).toBe(400);

      expect(
        (
          await request(app)
            .put(`/api/events/${evt.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ dateTime: pastIso(1) })
        ).status,
      ).toBe(400);

      expect(
        (
          await request(app)
            .put('/api/events/00000000-0000-4000-8000-000000000000')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'Ghost' })
        ).status,
      ).toBe(404);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('deletes an existing event and handles invalid UUID (400) or missing ID (404)', async () => {
      const evt = await prisma.event.create({
        data: {
          eventCode: 'DEL-1',
          name: 'To Delete',
          venue: 'Hall',
          category: 'sports',
          dateTime: new Date(futureIso(5)),
          ticketPrice: 30,
          seatsAvailable: 15,
        },
      });

      const delRes = await request(app)
        .delete(`/api/events/${evt.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);

      const inDb = await prisma.event.findUnique({ where: { id: evt.id } });
      expect(inDb).toBeNull();

      expect(
        (
          await request(app)
            .delete(`/api/events/${evt.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
        ).status,
      ).toBe(404);

      expect(
        (
          await request(app)
            .delete('/api/events/invalid-id')
            .set('Authorization', `Bearer ${adminToken}`)
        ).status,
      ).toBe(400);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('adds seats atomically (including from 0 seats), rejects invalid counts, and handles concurrency', async () => {
      const evt = await prisma.event.create({
        data: {
          eventCode: 'SEAT-1',
          name: 'Sold Out Event',
          venue: 'Club',
          category: 'concert',
          dateTime: new Date(futureIso(5)),
          ticketPrice: 25,
          seatsAvailable: 0,
        },
      });

      for (const badBody of [{}, { seats: 0 }, { seats: -10 }, { seats: 2.5 }, { seats: '50' }]) {
        const badRes = await request(app)
          .post(`/api/events/${evt.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(badBody);
        expect(badRes.status).toBe(400);
      }

      const addRes = await request(app)
        .post(`/api/events/${evt.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });
      expect(addRes.status).toBe(200);
      expect(addRes.body.event.seatsAvailable).toBe(50);

      const [c1, c2] = await Promise.all([
        request(app)
          .post(`/api/events/${evt.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: 10 }),
        request(app)
          .post(`/api/events/${evt.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: 15 }),
      ]);
      expect(c1.status).toBe(200);
      expect(c2.status).toBe(200);

      const finalEvt = await prisma.event.findUnique({ where: { id: evt.id } });
      expect(finalEvt?.seatsAvailable).toBe(75);

      expect(
        (
          await request(app)
            .post('/api/events/00000000-0000-4000-8000-000000000000/add-seats')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ seats: 10 })
        ).status,
      ).toBe(404);

      expect(
        (
          await request(app)
            .post('/api/events/not-a-uuid/add-seats')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ seats: 10 })
        ).status,
      ).toBe(400);
    });
  });

  describe('Hardening & Boundary Cases', () => {
    it('prevents stale PUT metadata updates from overwriting seatsAvailable and enforces totalCapacity floor', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'CAP-1',
          name: 'Capacity Guard Show',
          venue: 'Main Hall',
          category: 'concert',
          dateTime: futureIso(5),
          ticketPrice: 40,
          seatsAvailable: 10,
        },
      });

      // User books 4 tickets -> 4 confirmed, 6 remaining (total capacity = 10)
      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });
      expect(bookRes.status).toBe(201);

      // Metadata-only PUT (even if a stale client tried to include seatsAvailable) must not overwrite 6 remaining seats
      const metaUpdate = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 55, seatsAvailable: 10 });
      expect(metaUpdate.status).toBe(200);
      expect(metaUpdate.body.event.seatsAvailable).toBe(6);

      // Trying to reduce totalCapacity to 0 (or 3 < 4 booked) must be rejected with exact minimum message
      const belowBooked = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ totalCapacity: 0 });
      expect(belowBooked.status).toBe(409);
      expect(belowBooked.body.error).toContain('4');

      // Setting totalCapacity to 8 (4 booked + 4 remaining) succeeds atomically
      const validReduce = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ totalCapacity: 8 });
      expect(validReduce.status).toBe(200);
      expect(validReduce.body.event.seatsAvailable).toBe(4);
    });

    it('handles concurrent PUT updates colliding on the same eventCode cleanly (200 + 409)', async () => {
      const [e1, e2] = await Promise.all([
        prisma.event.create({
          data: {
            eventCode: 'CONC-U1',
            name: 'Event 1',
            venue: 'Hall',
            category: 'concert',
            dateTime: futureIso(5),
            ticketPrice: 20,
            seatsAvailable: 10,
          },
        }),
        prisma.event.create({
          data: {
            eventCode: 'CONC-U2',
            name: 'Event 2',
            venue: 'Hall',
            category: 'concert',
            dateTime: futureIso(6),
            ticketPrice: 20,
            seatsAvailable: 10,
          },
        }),
      ]);

      const [r1, r2] = await Promise.all([
        request(app)
          .put(`/api/events/${e1.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ eventCode: 'CONC-SHARED' }),
        request(app)
          .put(`/api/events/${e2.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ eventCode: 'CONC-SHARED' }),
      ]);

      expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([200, 409]);
    });

    it('guards add-seats against exceeding maximum total capacity (1,000,000)', async () => {
      const evt = await prisma.event.create({
        data: {
          eventCode: 'CAP-MAX',
          name: 'Max Capacity',
          venue: 'Mega Dome',
          category: 'sports',
          dateTime: futureIso(5),
          ticketPrice: 10,
          seatsAvailable: 999_990,
        },
      });

      const overflowRes = await request(app)
        .post(`/api/events/${evt.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(overflowRes.status).toBe(400);
      const dbEvt = await prisma.event.findUnique({ where: { id: evt.id } });
      expect(dbEvt?.seatsAvailable).toBe(999_990);
    });

    it('allows ADMIN to view past events via GET /api/events?includePast=true while forbidding USER', async () => {
      await prisma.event.createMany({
        data: [
          {
            eventCode: 'PAST-TOGGLE',
            name: 'Old Concert',
            venue: 'Arena',
            category: 'concert',
            dateTime: new Date(pastIso(2)),
            ticketPrice: 25,
            seatsAvailable: 10,
          },
          {
            eventCode: 'FUT-TOGGLE',
            name: 'New Concert',
            venue: 'Arena',
            category: 'concert',
            dateTime: new Date(futureIso(4)),
            ticketPrice: 25,
            seatsAvailable: 10,
          },
        ],
      });

      const userForbidden = await request(app)
        .get('/api/events?includePast=true')
        .set('Authorization', `Bearer ${userToken}`);
      expect(userForbidden.status).toBe(403);

      const adminAll = await request(app)
        .get('/api/events?includePast=true')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminAll.status).toBe(200);
      expect(adminAll.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'PAST-TOGGLE',
        'FUT-TOGGLE',
      ]);
    });

    it('evaluates YYYY-MM-DD endDate boundaries strictly in UTC for midnight IST events', async () => {
      // 2027-06-15 01:00 IST == 2027-06-14 19:30:00Z (falls on June 14 UTC, not June 15 UTC)
      await prisma.event.create({
        data: {
          eventCode: 'IST-MIDNIGHT',
          name: 'Midnight IST Show',
          venue: 'Mumbai Club',
          category: 'concert',
          dateTime: new Date('2027-06-15T01:00:00+05:30'),
          ticketPrice: 30,
          seatsAvailable: 20,
        },
      });

      const june14Utc = await request(app)
        .get('/api/events/search?startDate=2027-06-14&endDate=2027-06-14')
        .set('Authorization', `Bearer ${userToken}`);
      expect(june14Utc.status).toBe(200);
      expect(june14Utc.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'IST-MIDNIGHT',
      ]);
    });
  });
});
