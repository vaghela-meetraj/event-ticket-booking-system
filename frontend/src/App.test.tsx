import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStoredToken } from './api/client';
import App from './App';

describe('App routing & Landing page', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders the public landing page on / for unauthenticated visitors without calling protected APIs', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /^create account$/i })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redirects unauthenticated visitors on protected routes like /bookings to /login', () => {
    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('renders the upcoming events dashboard on / when authenticated', async () => {
    setStoredToken('valid-token');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.endsWith('/api/auth/me')) {
          return new Response(
            JSON.stringify({
              user: {
                id: 'u1',
                name: 'Alice',
                email: 'alice@example.com',
                role: 'USER',
                createdAt: '2026-12-12T00:00:00Z',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ events: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    });
  });
});
