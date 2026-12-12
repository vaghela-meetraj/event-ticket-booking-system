import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { UserDto } from '../../types/api';
import { AdminRoute } from '../AdminRoute';
import { Layout } from '../Layout';
import { ProtectedRoute } from '../ProtectedRoute';

const mockUseAuth = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const regularUser: UserDto = {
  id: 'u1',
  name: 'Alice User',
  email: 'alice@example.com',
  role: 'USER',
  createdAt: '2026-12-12T00:00:00Z',
};

const adminUser: UserDto = {
  id: 'a1',
  name: 'Boss Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
  createdAt: '2026-12-12T00:00:00Z',
};

describe('ProtectedRoute, AdminRoute & Layout', () => {
  it('shows loading state while hydrating and redirects unauthenticated users to /login', () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: true, logout: vi.fn() });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <div>Private Home</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Login Screen</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue({ user: null, isLoading: false, logout: vi.fn() });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <div>Private Home</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Login Screen</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('AdminRoute blocks standard USER accounts and allows ADMIN accounts', () => {
    mockUseAuth.mockReturnValue({ user: regularUser, isLoading: false, logout: vi.fn() });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/" element={<div>Public Home</div>} />
          <Route path="/events" element={<div>Events Home</div>} />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Admin Secret</div>
              </AdminRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Events Home')).toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue({ user: adminUser, isLoading: false, logout: vi.fn() });
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Admin Secret</div>
              </AdminRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Admin Secret')).toBeInTheDocument();
  });

  it('Layout hides Admin Panel for USER, shows it for ADMIN, and logs out on click', async () => {
    const user = userEvent.setup();
    const logoutFn = vi.fn();
    mockUseAuth.mockReturnValue({ user: regularUser, isLoading: false, logout: logoutFn });

    const layout = () => (
      <MemoryRouter initialEntries={['/events']}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<></>} />
            <Route path="events" element={<div>Page Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    const { rerender } = render(layout());

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /events/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();

    mockUseAuth.mockReturnValue({ user: adminUser, isLoading: false, logout: logoutFn });
    rerender(layout());

    expect(screen.getByRole('link', { name: /admin/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /log\s*out/i }));
    expect(logoutFn).toHaveBeenCalledTimes(1);
  });
});
