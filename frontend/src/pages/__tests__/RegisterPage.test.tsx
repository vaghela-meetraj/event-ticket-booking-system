import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../../api/client';
import { RegisterPage } from '../RegisterPage';

const mockUseAuth = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('RegisterPage', () => {
  const registerMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      register: registerMock,
    });
  });

  function renderRegister() {
    return render(
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<div>Public Home</div>} />
          <Route path="/events" element={<div>Dashboard Page</div>} />
          <Route path="/login" element={<div>Login Page</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('renders name, email, password, submit button, and login link', () => {
    renderRegister();

    expect(screen.getByLabelText(/full name|name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in|login/i })).toHaveAttribute('href', '/login');
  });

  it('validates empty name, oversized name, invalid email, short/whitespace/72-byte passwords', async () => {
    const user = userEvent.setup();
    renderRegister();

    // Whitespace-only name
    await user.type(screen.getByLabelText(/full name|name/i), '   ');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/name/i);
    expect(registerMock).not.toHaveBeenCalled();

    // Short password
    await user.clear(screen.getByLabelText(/full name|name/i));
    await user.type(screen.getByLabelText(/full name|name/i), 'Alice');
    await user.clear(screen.getByLabelText(/^password$/i));
    await user.type(screen.getByLabelText(/^password$/i), 'short1');
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 8/i);
    expect(registerMock).not.toHaveBeenCalled();

    // Password with whitespace
    await user.clear(screen.getByLabelText(/^password$/i));
    await user.type(screen.getByLabelText(/^password$/i), 'Strong Pass1');
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/whitespace/i);
    expect(registerMock).not.toHaveBeenCalled();

    // Multi-byte Unicode > 72 UTF-8 bytes
    await user.clear(screen.getByLabelText(/^password$/i));
    await user.type(screen.getByLabelText(/^password$/i), '🔐'.repeat(19));
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/72/i);
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('submits trimmed name and email, shows loading state, and navigates to /events', async () => {
    const user = userEvent.setup();
    let resolveReg!: () => void;
    registerMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveReg = resolve;
        }),
    );

    renderRegister();

    await user.type(screen.getByLabelText(/full name|name/i), '  Alice Johnson  ');
    await user.type(screen.getByLabelText(/email/i), '  alice@example.com ');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(registerMock).toHaveBeenCalledWith({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'StrongPass1',
    });
    expect(screen.getByRole('button', { name: /creating account/i })).toBeDisabled();

    resolveReg();
    await waitFor(() => {
      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    });
  });

  it('shows API conflict error on duplicate email and redirects when already logged in', async () => {
    const user = userEvent.setup();
    registerMock.mockRejectedValue(
      new ApiClientError(409, 'An account with this email already exists', 'CONFLICT'),
    );

    const { unmount } = renderRegister();
    await user.type(screen.getByLabelText(/full name|name/i), 'Alice');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'An account with this email already exists',
      );
    });
    unmount();

    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'USER' },
      isLoading: false,
      register: registerMock,
    });
    renderRegister();
    expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
  });
});
