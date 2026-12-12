import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingsApi } from '../bookings.api';
import { setStoredToken } from '../client';
import { eventsApi } from '../events.api';

describe('Events & Bookings API clients', () => {
  beforeEach(() => {
    localStorage.clear();
    setStoredToken('jwt-token');
    vi.restoreAllMocks();
  });

  it('eventsApi.listUpcoming calls GET /api/events', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ events: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await eventsApi.listUpcoming();

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/events$/);
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('GET');
  });

  it('eventsApi.search omits blank filters and encodes active query parameters', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ events: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await eventsApi.search({
      name: ' Rock & Roll ',
      venue: '',
      category: 'concert',
      minPrice: '20',
      maxPrice: '',
    });

    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/api/events/search?');
    expect(calledUrl).toContain('name=Rock+%26+Roll');
    expect(calledUrl).toContain('category=concert');
    expect(calledUrl).toContain('minPrice=20');
    expect(calledUrl).not.toContain('venue=');
    expect(calledUrl).not.toContain('maxPrice=');

    await eventsApi.search({});
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/events\/search$/);
  });

  it('bookingsApi calls book, getMyBookings, and cancel endpoints', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ booking: {}, bookings: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await bookingsApi.bookTickets('evt-123', 3);
    await bookingsApi.getMyBookings();
    await bookingsApi.cancelBooking('bkg-456');

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/events\/evt-123\/book$/);
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('POST');
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBe(JSON.stringify({ tickets: 3 }));

    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/bookings\/me$/);
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('GET');

    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/bookings\/bkg-456\/cancel$/);
    expect((fetchMock.mock.calls[2][1] as RequestInit).method).toBe('POST');
  });
});
