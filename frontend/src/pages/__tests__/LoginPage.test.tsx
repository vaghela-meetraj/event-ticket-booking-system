import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../../api/client';
import { LoginPage } from '../LoginPage';

const mockUseAuth = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('LoginPage', () => {
  const loginMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      login: loginMock,
    });
  });

  function renderLogin() {
    return render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Public Home</div>} />
          <Route path="/events" element={<div>Dashboard Page</div>} />
          <Route path="/register" element={<div>Register Page</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('renders email, password with show/hide toggle, submit button, and register link', () => {
    renderLogin();

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /create (an )?account|register/i })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('validates invalid email, empty password, and whitespace in password client-side', async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);
    expect(loginMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'bad pass');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/whitespace/i);
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('submits trimmed email, shows loading state, and navigates to /events on success', async () => {
    const user = userEvent.setup();
    let resolveLogin!: () => void;
    loginMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveLogin = resolve;
        }),
    );

    renderLogin();

    await user.type(screen.getByLabelText(/email/i), '  alice@example.com  ');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(loginMock).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'StrongPass1',
    });
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();

    resolveLogin();
    await waitFor(() => {
      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    });
  });

  it('displays server error banner when login fails and redirects already logged-in users', async () => {
    const user = userEvent.setup();
    loginMock.mockRejectedValue(new ApiClientError(401, 'Invalid email or password', 'UNAUTHORIZED'));

    const { unmount } = renderLogin();
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
    unmount();

    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'USER' },
      isLoading: false,
      login: loginMock,
    });
    renderLogin();
    expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
  });
});
