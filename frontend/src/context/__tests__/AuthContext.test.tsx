import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../../api/auth.api';
import { apiRequest, getStoredToken, setStoredToken } from '../../api/client';
import { AuthProvider, useAuth } from '../AuthContext';

vi.mock('../../api/auth.api', () => ({
  authApi: {
    register: vi.fn(),
    login: vi.fn(),
    getMe: vi.fn(),
  },
}));

function AuthProbe() {
  const { user, isLoading, login, register, logout } = useAuth();
  if (isLoading) return <div>loading-auth</div>;
  return (
    <div>
      <span data-testid="user-email">{user ? user.email : 'anonymous'}</span>
      <button onClick={() => void login({ email: 'a@b.com', password: 'Password1' })}>
        do-login
      </button>
      <button
        onClick={() =>
          void register({ name: 'Alice', email: 'a@b.com', password: 'Password1' })
        }
      >
        do-register
      </button>
      <button onClick={logout}>do-logout</button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('skips getMe when no token is in localStorage and resolves anonymous', async () => {
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');
    expect(authApi.getMe).not.toHaveBeenCalled();
  });

  it('hydrates user via getMe when a valid token is stored', async () => {
    setStoredToken('valid-token');
    vi.mocked(authApi.getMe).mockResolvedValue({
      user: {
        id: 'u1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'USER',
        createdAt: '2026-12-12T00:00:00Z',
      },
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent('alice@example.com');
    });
  });

  it('clears stale token and resets user when getMe rejects', async () => {
    setStoredToken('expired-token');
    vi.mocked(authApi.getMe).mockRejectedValue(new Error('Unauthorized'));

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');
    });
    expect(getStoredToken()).toBeNull();
  });

  it('updates state and localStorage on login, register, and logout', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValue({
      user: {
        id: 'u1',
        name: 'Alice',
        email: 'a@b.com',
        role: 'USER',
        createdAt: '2026-12-12T00:00:00Z',
      },
      token: 'tok-login',
    });
    vi.mocked(authApi.register).mockResolvedValue({
      user: {
        id: 'u2',
        name: 'Alice Reg',
        email: 'reg@b.com',
        role: 'USER',
        createdAt: '2026-12-12T00:00:00Z',
      },
      token: 'tok-register',
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await user.click(screen.getByText('do-login'));
    expect(screen.getByTestId('user-email')).toHaveTextContent('a@b.com');
    expect(getStoredToken()).toBe('tok-login');

    await user.click(screen.getByText('do-register'));
    expect(screen.getByTestId('user-email')).toHaveTextContent('reg@b.com');
    expect(getStoredToken()).toBe('tok-register');

    await user.click(screen.getByText('do-logout'));
    expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');
    expect(getStoredToken()).toBeNull();
  });

  it('clears token and logs user out automatically when a protected API call returns 401 mid-session', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValue({
      user: {
        id: 'u1',
        name: 'Alice',
        email: 'a@b.com',
        role: 'USER',
        createdAt: '2026-12-12T00:00:00Z',
      },
      token: 'tok-live',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Token expired', code: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await user.click(screen.getByText('do-login'));
    expect(screen.getByTestId('user-email')).toHaveTextContent('a@b.com');

    await act(async () => {
      await expect(apiRequest('/api/events')).rejects.toMatchObject({ status: 401 });
    });

    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');
    });
    expect(getStoredToken()).toBeNull();
  });
});
