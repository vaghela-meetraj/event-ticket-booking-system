import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setStoredToken } from './api/client';
import App from './App';

const account = {
  id: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  role: 'USER',
  createdAt: '2026-12-12T00:00:00Z',
};

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function jsonResponse(body: object) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Evento routing and account dialogs', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('renders the public landing page without calling protected APIs', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderApp();

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Book a ticket' })).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens sign-in over the landing page, switches to registration, and restores focus on Escape', async () => {
    const user = userEvent.setup();
    renderApp();

    const bookLink = screen.getByRole('link', { name: 'Book a ticket' });
    await user.click(bookLink);

    const signIn = await screen.findByRole('dialog', { name: 'Welcome back' });
    expect(screen.getByRole('main', { hidden: true })).toHaveTextContent(
      /the good stuff\s*happens live/i,
    );
    expect(within(signIn).getByLabelText('Email')).toHaveFocus();
    await user.click(within(signIn).getByRole('link', { name: 'Create account' }));

    const registration = await screen.findByRole('dialog', { name: 'Create your account' });
    expect(within(registration).getByLabelText('Full Name')).toBeVisible();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book a ticket' })).toHaveFocus();
  });

  it.each([
    ['/login', 'Welcome back'],
    ['/register', 'Create your account'],
  ])('opens %s as a dialog on the landing page', async (path, title) => {
    renderApp(path);

    expect(await screen.findByRole('dialog', { name: title })).toBeVisible();
    expect(screen.getByRole('main', { hidden: true })).toHaveTextContent(
      /the good stuff\s*happens live/i,
    );
  });

  it('shows invalid credentials inside the sign-in dialog', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid email or password.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderApp('/login');

    const dialog = await screen.findByRole('dialog', { name: 'Welcome back' });
    await user.type(within(dialog).getByLabelText('Email'), account.email);
    await user.type(within(dialog).getByLabelText('Password'), 'WrongPass123!');
    await user.click(within(dialog).getByRole('button', { name: 'Sign in' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Invalid email or password.');
  });

  it('returns guests to My Bookings after sign-in when they opened a protected bookings URL', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse({ token: 'valid-token', user: account });
      }
      if (url.endsWith('/api/bookings/me')) {
        return jsonResponse({ bookings: [] });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp('/bookings');

    const dialog = await screen.findByRole('dialog', { name: 'Welcome back' });
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText('Email'), account.email);
    await user.type(within(dialog).getByLabelText('Password'), 'StrongPass123!');
    await user.click(within(dialog).getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'My Bookings' })).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My Bookings' })).toHaveAttribute('aria-current', 'page');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps Home separate from the Events dashboard for authenticated users', async () => {
    const user = userEvent.setup();
    setStoredToken('valid-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/api/auth/me')) {
          return jsonResponse({ user: account });
        }
        if (url.endsWith('/api/events')) {
          return jsonResponse({ events: [] });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    renderApp();

    expect(await screen.findByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('heading', { name: /upcoming events/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Events' }));

    expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });
});
