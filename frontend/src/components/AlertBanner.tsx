import type { ReactNode } from 'react';

interface AlertBannerProps {
  variant?: 'error' | 'success';
  children: ReactNode;
  action?: ReactNode;
}

export function AlertBanner({ variant = 'error', children, action }: AlertBannerProps) {
  const isError = variant === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        isError
          ? 'border-rose-200 bg-rose-50 text-rose-700'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
      }`}
    >
      <span>{children}</span>
      {action}
    </div>
  );
}
