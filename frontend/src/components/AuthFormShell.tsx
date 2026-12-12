import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { AuthRouteState } from '../utils/auth-navigation';
import { ModalShell } from './ModalShell';

interface AuthFormShellProps {
  title: string;
  error: string | null;
  children: ReactNode;
}

export function AuthFormShell({ title, error, children }: AuthFormShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as AuthRouteState | null;

  function close() {
    const from = state?.from?.pathname;
    const restoreFocus = from === '/events' ? 'events' : from === '/bookings' ? 'bookings' : 'book';
    navigate('/', { replace: true, state: { restoreFocus } });
  }

  return (
    <ModalShell
      titleId="account-dialog-title"
      title={title}
      onClose={close}
      navigation={
        <nav className="account-tabs" aria-label="Account access">
          <NavLink to="/login" end state={state} replace>Sign in</NavLink>
          <NavLink to="/register" end state={state} replace>Create account</NavLink>
        </nav>
      }
    >
      {error && <div role="alert" className="account-error">{error}</div>}
      {children}
    </ModalShell>
  );
}
