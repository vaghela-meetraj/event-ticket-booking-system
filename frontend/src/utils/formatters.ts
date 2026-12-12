export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

export function getAvailableCategories(events: Array<{ category: string }>): string[] {
  const seen = new Set<string>(EVENT_CATEGORIES);
  for (const evt of events) {
    const normalized = evt.category.trim().toLowerCase();
    if (normalized) {
      seen.add(normalized);
    }
  }
  return Array.from(seen);
}

export function formatCategoryLabel(category: string): string {
  const trimmed = category.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : '';
}

export function isPastEvent(isoDateTime: string): boolean {
  const ts = new Date(isoDateTime).getTime();
  return !Number.isNaN(ts) && ts <= Date.now();
}

export function formatPrice(amount: number): string {
  if (amount === 0) {
    return 'Free';
  }
  return `₹${amount.toFixed(2)}`;
}

export function calculateLiveTotal(unitPrice: number, tickets: number): string {
  if (!Number.isInteger(tickets) || tickets < 1) {
    return formatPrice(unitPrice);
  }
  if (unitPrice === 0) {
    return 'Free';
  }
  const totalCents = Math.round(unitPrice * 100) * tickets;
  return `₹${(totalCents / 100).toFixed(2)}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getCategoryBadgeClass(category: string): string {
  switch (category.toLowerCase()) {
    case 'concert':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'conference':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'sports':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'theatre':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
