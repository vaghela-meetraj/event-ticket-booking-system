import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

interface ModalShellProps {
  titleId: string;
  title: string;
  subtitle?: ReactNode;
  navigation?: ReactNode;
  maxWidthClass?: string;
  onClose: () => void;
  children: ReactNode;
}

const focusableSelector = 'a[href], button, input, select, textarea, [tabindex]';

function focusableElements(dialog: HTMLElement) {
  return [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter(
    (element) => element.tabIndex >= 0 && !element.matches(':disabled') && !element.closest('[hidden]'),
  );
}

export function ModalShell({
  titleId,
  title,
  subtitle,
  navigation,
  maxWidthClass = 'max-w-md',
  onClose,
  children,
}: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const opener = document.activeElement;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = panel.querySelector<HTMLElement>('[data-initial-focus]') ?? focusableElements(panel)[0];
    (first ?? panel).focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }

      if (event.key !== 'Tab' || !panel) return;
      const focusable = focusableElements(panel);
      const first = focusable[0] ?? panel;
      const last = focusable.at(-1) ?? panel;
      const active = document.activeElement;
      if (!panel.contains(active) || active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
      if (opener instanceof HTMLElement && opener.isConnected && !opener.closest('[inert]')) {
        opener.focus();
      }
    };
  }, []);

  return (
    <div className="dialog-backdrop">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`dialog-panel ${maxWidthClass}`}
      >
        <button type="button" onClick={onClose} aria-label="Close modal" className="dialog-close">
          <X className="h-5 w-5" />
        </button>
        {navigation}
        <h2 id={titleId} className="dialog-title">{title}</h2>
        {subtitle}
        {children}
      </div>
    </div>
  );
}
