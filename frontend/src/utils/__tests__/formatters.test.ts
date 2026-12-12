import { describe, expect, it } from 'vitest';
import { calculateLiveTotal, formatPrice } from '../formatters';

describe('formatters (INR currency)', () => {
  it('formats zero price as Free and non-zero prices in Indian Rupees (₹)', () => {
    expect(formatPrice(0)).toBe('Free');
    expect(formatPrice(49.5)).toBe('₹49.50');
    expect(formatPrice(1000)).toBe('₹1000.00');
  });

  it('calculates live booking totals in ₹ without floating-point drift', () => {
    expect(calculateLiveTotal(19.99, 3)).toBe('₹59.97');
    expect(calculateLiveTotal(0, 4)).toBe('Free');
    expect(calculateLiveTotal(100, 0)).toBe('₹100.00');
  });
});
