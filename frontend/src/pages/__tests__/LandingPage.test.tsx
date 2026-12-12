import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LandingPage } from '../LandingPage';

describe('LandingPage', () => {
  it('renders the approved Evento hero and Book a ticket link', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /the good stuff\s*happens live/i,
    );
    expect(screen.getByRole('link', { name: 'Book a ticket' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('img')).toBeVisible();
  });
});
