import { useEffect, useRef } from 'react';
import { matchPath, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import type { AuthRouteState } from '../utils/auth-navigation';
import { LoadingScreen } from './LoadingScreen';
import { SiteHeader } from './SiteHeader';

export function Layout() {
  const { user, isLoading, logout } = useAuth();
  const location = useLocation();
  const { pathname } = location;
  const dialogOpen = Boolean(matchPath('/login', pathname) || matchPath('/register', pathname));
  const onLanding = dialogOpen || Boolean(matchPath('/', pathname));
  const canvas = useRef<HTMLDivElement>(null);
  const wasDialogOpen = useRef(false);

  useEffect(() => {
    if (wasDialogOpen.current && !dialogOpen && onLanding) {
      const state = location.state as AuthRouteState | null;
      const trigger = canvas.current?.querySelector<HTMLElement>(
        `[data-auth-trigger="${state?.restoreFocus ?? 'book'}"]`,
      );
      trigger?.focus();
      if (document.activeElement !== trigger) {
        canvas.current?.querySelector<HTMLElement>('[data-auth-trigger="book"]')?.focus();
      }
    }
    wasDialogOpen.current = dialogOpen;
  }, [dialogOpen, location.state, onLanding]);

  if (isLoading) {
    return <LoadingScreen message="Checking your session..." />;
  }

  return (
    <>
      <div
        ref={canvas}
        className={onLanding ? 'site-canvas landing-canvas' : 'site-canvas'}
        inert={dialogOpen}
      >
        <SiteHeader user={user} logout={logout} accountDialogOpen={dialogOpen} />
        {onLanding ? <LandingPage /> : <main className="page-frame workspace-main"><Outlet /></main>}
      </div>
      {dialogOpen && <Outlet />}
    </>
  );
}
