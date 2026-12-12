import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../api/client';
import { AuthFormShell } from '../components/AuthFormShell';
import { PasswordField } from '../components/PasswordField';
import { useAuth } from '../context/AuthContext';
import { getAuthDestination, type AuthRouteState } from '../utils/auth-navigation';
import {
  validateEmailField,
  validateNameField,
  validatePasswordField,
} from '../utils/auth-validation';

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = getAuthDestination(location.state as AuthRouteState | null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={destination} replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const validationError =
      validateNameField(name) ??
      validateEmailField(email) ??
      validatePasswordField(password, true);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      navigate(destination, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to create account. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormShell title="Create your account" error={error}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="register-name" className="block text-sm font-medium text-slate-700">
            Full Name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            data-initial-focus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alice Johnson"
            className="field-control mt-1.5"
          />
        </div>

        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="field-control mt-1.5"
          />
        </div>

        <PasswordField
          id="register-password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder="8–72 characters, no spaces"
        />

        <button
          type="submit"
          disabled={submitting}
          className="button-primary mt-2 w-full"
        >
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>
    </AuthFormShell>
  );
}
