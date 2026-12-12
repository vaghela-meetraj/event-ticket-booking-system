import type { Location } from 'react-router-dom';

export interface AuthRouteState {
  from?: Pick<Location, 'pathname' | 'search' | 'hash'>;
  restoreFocus?: 'events' | 'bookings' | 'book';
}

/** Preserves the requested internal page when a guest finishes signing in. */
export function getAuthDestination(state: AuthRouteState | null) {
  const from = state?.from;
  if (from && ['/events', '/bookings', '/admin'].includes(from.pathname)) {
    return { pathname: from.pathname, search: from.search, hash: from.hash };
  }
  return '/events';
}
