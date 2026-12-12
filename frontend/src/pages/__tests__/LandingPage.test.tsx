import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LandingPage } from '../LandingPage';

describe('LandingPage', () => {
  it('renders the approved Evento hero and photo', () => {
    render(<LandingPage />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /the good stuff\s*happens live/i,
    );
    expect(screen.getByRole('img', { name: /singer performing/i })).toBeVisible();
  });
});
