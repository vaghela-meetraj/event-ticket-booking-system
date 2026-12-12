import { useState, type FormEvent } from 'react';
import type { EventSearchFilters } from '../api/events.api';
import { EVENT_CATEGORIES, formatCategoryLabel } from '../utils/formatters';

interface EventSearchBarProps {
  onSearch: (filters: EventSearchFilters) => void;
  onReset: () => void;
  isSearching: boolean;
  availableCategories?: string[];
}

const INITIAL_FILTERS: EventSearchFilters = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

const INPUT_CLASS = 'field-control mt-1';

export function EventSearchBar({
  onSearch,
  onReset,
  isSearching,
  availableCategories = [...EVENT_CATEGORIES],
}: EventSearchBarProps) {
  const [filters, setFilters] = useState<EventSearchFilters>(INITIAL_FILTERS);
  const [validationError, setValidationError] = useState<string | null>(null);

  function updateField(field: keyof EventSearchFilters, value: string) {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setValidationError(null);

    const min = filters.minPrice?.trim();
    const max = filters.maxPrice?.trim();
    if (min && max && Number(min) > Number(max)) {
      setValidationError('Min price cannot exceed max price.');
      return;
    }

    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      setValidationError('Start date cannot be after end date.');
      return;
    }

    onSearch(filters);
  }

  function handleReset() {
    setFilters(INITIAL_FILTERS);
    setValidationError(null);
    onReset();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"
    >
      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
        >
          {validationError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="search-name" className="block text-xs font-medium text-slate-600">
            Event name
          </label>
          <input
            id="search-name"
            type="text"
            value={filters.name ?? ''}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="Concert, Summit..."
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="search-venue" className="block text-xs font-medium text-slate-600">
            Venue
          </label>
          <input
            id="search-venue"
            type="text"
            value={filters.venue ?? ''}
            onChange={(e) => updateField('venue', e.target.value)}
            placeholder="Arena, Stadium..."
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="search-category" className="block text-xs font-medium text-slate-600">
            Category
          </label>
          <select
            id="search-category"
            value={filters.category ?? ''}
            onChange={(e) => updateField('category', e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">All Categories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {formatCategoryLabel(cat)}
              </option>
            ))}
          </select>
        </div>

      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid w-full grid-cols-2 gap-3 sm:flex-1 sm:grid-cols-4">
          <div className="min-w-0">
            <label htmlFor="search-start-date" className="block text-xs font-medium text-slate-600">
              Start Date
            </label>
            <input
              id="search-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => updateField('startDate', e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="search-end-date" className="block text-xs font-medium text-slate-600">
              End Date
            </label>
            <input
              id="search-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => updateField('endDate', e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="search-min-price" className="block text-xs font-medium text-slate-600">
              Min Price
            </label>
            <input
              id="search-min-price"
              type="number"
              min="0"
              step="0.01"
              value={filters.minPrice ?? ''}
              onChange={(e) => updateField('minPrice', e.target.value)}
              placeholder="0"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="search-max-price" className="block text-xs font-medium text-slate-600">
              Max Price
            </label>
            <input
              id="search-max-price"
              type="number"
              min="0"
              step="0.01"
              value={filters.maxPrice ?? ''}
              onChange={(e) => updateField('maxPrice', e.target.value)}
              placeholder="500"
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="button-secondary"
          >
            Reset
          </button>
          <button
            type="submit"
            disabled={isSearching}
            className="button-primary"
          >
            {isSearching ? 'Searching...' : 'Search'}
          </button>
        </div>
      </div>
    </form>
  );
}
