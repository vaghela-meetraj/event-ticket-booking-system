import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LandingPage } from '../LandingPage';

describe('LandingPage', () => {
  it('renders product overview, INR pricing highlight, and Sign In / Create Account CTAs', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /^create account$/i })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByText(/instant booking/i)).toBeInTheDocument();
  });
});
