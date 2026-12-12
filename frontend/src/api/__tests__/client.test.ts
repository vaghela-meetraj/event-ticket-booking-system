import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../auth.api';
import * as clientModule from '../client';
import {
  ApiClientError,
  apiRequest,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../client';

describe('API Client & Auth API', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('attaches Authorization Bearer header when token is stored and omits it when absent', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/api/health');
    const firstHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(firstHeaders.get('Authorization')).toBeNull();

    setStoredToken('jwt-abc-123');
    expect(getStoredToken()).toBe('jwt-abc-123');

    await apiRequest('/api/events', { method: 'POST', body: { name: 'Test' } });
    const secondInit = fetchMock.mock.calls[1][1] as RequestInit;
    const secondHeaders = new Headers(secondInit.headers);
    expect(secondHeaders.get('Authorization')).toBe('Bearer jwt-abc-123');
    expect(secondHeaders.get('Content-Type')).toBe('application/json');
    expect(secondInit.body).toBe(JSON.stringify({ name: 'Test' }));

    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });

  it('parses structured backend error JSON into ApiClientError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: 'Email already exists', code: 'CONFLICT', details: [] }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(apiRequest('/api/auth/register', { method: 'POST', body: {} })).rejects.toMatchObject(
      {
        name: 'ApiClientError',
        status: 409,
        message: 'Email already exists',
        code: 'CONFLICT',
      },
    );
  });

  it('handles non-JSON error responses and network failures cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })),
    );

    await expect(apiRequest('/api/events')).rejects.toBeInstanceOf(ApiClientError);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/api/events')).rejects.toMatchObject({
      status: 0,
      message: 'Unable to reach server. Please check your connection.',
    });
  });

  it('authApi calls expected register, login, and me endpoints', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ user: { id: 'u1' }, token: 'tok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await authApi.register({ name: 'Alice', email: 'a@b.com', password: 'Password1' });
    await authApi.login({ email: 'a@b.com', password: 'Password1' });
    setStoredToken('tok');
    await authApi.getMe();

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/register$/);
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('POST');
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/auth\/login$/);
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('POST');
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/auth\/me$/);
  });

  it('invokes unauthorized handler on protected 401 responses, but skips it on login/register 401', async () => {
    const onUnauthorized = vi.fn();
    const setUnauthorizedHandler = (
      clientModule as unknown as { setUnauthorizedHandler: (fn: (() => void) | null) => void }
    ).setUnauthorizedHandler;
    expect(typeof setUnauthorizedHandler).toBe('function');
    setUnauthorizedHandler(onUnauthorized);

    setStoredToken('expired-jwt');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(apiRequest('/api/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(apiRequest('/api/events')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    setUnauthorizedHandler(null);
  });
});
