import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setStoredToken } from '../client';
import { eventsApi } from '../events.api';

describe('Admin Events API client methods', () => {
  beforeEach(() => {
    localStorage.clear();
    setStoredToken('admin-jwt');
    vi.restoreAllMocks();
  });

  it('calls create, update, delete, and addSeats endpoints with expected methods and payloads', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ event: {}, message: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const createPayload = {
      eventCode: 'EVT-99',
      name: 'Launch Gala',
      venue: 'Main Hall',
      category: 'conference',
      dateTime: '2027-01-15T18:00:00.000Z',
      ticketPrice: 75,
      seatsAvailable: 100,
    };

    await eventsApi.create(createPayload);
    await eventsApi.update('evt-99', { name: 'Updated Gala', ticketPrice: 85 });
    await eventsApi.delete('evt-99');
    await eventsApi.addSeats('evt-99', 50);

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/events$/);
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('POST');
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBe(JSON.stringify(createPayload));

    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/events\/evt-99$/);
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('PUT');

    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/events\/evt-99$/);
    expect((fetchMock.mock.calls[2][1] as RequestInit).method).toBe('DELETE');

    expect(fetchMock.mock.calls[3][0]).toMatch(/\/api\/events\/evt-99\/add-seats$/);
    expect((fetchMock.mock.calls[3][1] as RequestInit).method).toBe('POST');
    expect((fetchMock.mock.calls[3][1] as RequestInit).body).toBe(JSON.stringify({ seats: 50 }));
  });

  it('supports optional includePast query parameter on listUpcoming for admins', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ events: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await eventsApi.listUpcoming();
    await eventsApi.listUpcoming({ includePast: true });

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/events$/);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/events\?includePast=true$/);
  });
});
