import { Menu, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { UserDto } from '../types/api';

interface SiteHeaderProps {
  user: UserDto | null;
  logout: () => void;
  accountDialogOpen: boolean;
}

export function SiteHeader({ user, logout, accountDialogOpen }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useLayoutEffect(() => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    if (!nav || !indicator) return;

    const alignIndicator = () => {
      const current = nav.querySelector<HTMLElement>('[aria-current="page"], .home-under-dialog');
      if (!current?.offsetWidth) {
        indicator.removeAttribute('style');
        return;
      }

      const lineWidth = current.offsetWidth / 2;
      indicator.style.width = `${lineWidth}px`;
      indicator.style.left = `${current.offsetLeft + lineWidth / 2}px`;
      indicator.style.top = `${current.offsetTop + current.offsetHeight}px`;
    };

    alignIndicator();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(alignIndicator);
    observer.observe(nav);
    nav.querySelectorAll('a').forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [location.pathname, menuOpen, user?.role]);

  function closeMenu() {
    setMenuOpen(false);
  }

  function handleLogout() {
    closeMenu();
    logout();
    navigate('/', { replace: true });
  }

  return (
    <header className="site-header">
      <div className="page-frame site-header-row">
        <Link to="/" className="wordmark" onClick={closeMenu}>
          Evento<span>.</span>
        </Link>
        <button
          type="button"
          className="nav-toggle"
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuOpen}
          aria-controls="site-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav
          id="site-navigation"
          ref={navRef}
          aria-label="Main navigation"
          className={menuOpen ? 'site-nav is-open' : 'site-nav'}
        >
          <NavLink
            to="/"
            end
            className={accountDialogOpen ? 'home-under-dialog' : undefined}
            onClick={closeMenu}
          >
            Home
          </NavLink>
          <NavLink to="/events" end data-auth-trigger="events" onClick={closeMenu}>
            Events
          </NavLink>
          <NavLink to="/bookings" end data-auth-trigger="bookings" onClick={closeMenu}>
            My Bookings
          </NavLink>
          {user?.role === 'ADMIN' && <NavLink to="/admin" end onClick={closeMenu}>Admin Panel</NavLink>}
          <span ref={indicatorRef} className="site-nav-indicator" aria-hidden="true" />
        </nav>
        {user ? (
          <button type="button" className="button-primary header-action" onClick={handleLogout}>
            Log out
          </button>
        ) : (
          <Link
            to="/login"
            className="button-primary header-action"
            data-auth-trigger="book"
            onClick={closeMenu}
          >
            Book a ticket
          </Link>
        )}
      </div>
    </header>
  );
}
