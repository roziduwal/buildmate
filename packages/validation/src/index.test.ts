import { describe, expect, it } from 'vitest';
import {
  currencyCodeSchema,
  decimalStringSchema,
  paginationQuerySchema,
  positiveDecimalStringSchema,
  registerSchema,
  slugSchema,
  strongPasswordSchema,
} from './index.js';

describe('@buildmate/validation primitives', () => {
  it('validates exact Decimal(18,4) strings and rejects floats/negatives', () => {
    expect(decimalStringSchema.parse('1450.5000')).toBe('1450.5000');
    expect(decimalStringSchema.parse('0')).toBe('0');
    expect(positiveDecimalStringSchema.safeParse('0.0000').success).toBe(false);
    expect(decimalStringSchema.safeParse('-10.00').success).toBe(false);
    expect(decimalStringSchema.safeParse('12.12345').success).toBe(false);
  });

  it('caps pagination limit at 100 and applies defaults', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationQuerySchema.safeParse({ limit: 250 }).success).toBe(false);
  });

  it('normalizes currency codes and validates slugs/passwords', () => {
    expect(currencyCodeSchema.parse('npr')).toBe('NPR');
    expect(slugSchema.parse('power-tools-and-machinery')).toBe('power-tools-and-machinery');
    expect(slugSchema.safeParse('Invalid Slug!').success).toBe(false);
    expect(strongPasswordSchema.safeParse('BuildMate2026').success).toBe(true);
    expect(strongPasswordSchema.safeParse('weak').success).toBe(false);
  });

  it('normalizes Nepal-formatted phone numbers with spaces and hyphens', () => {
    const parsed = registerSchema.parse({
      email: 'test@example.com',
      password: 'BuildMate2026',
      fullName: 'Test User',
      phone: '+977 9835684255',
    });
    expect(parsed.phone).toBe('+9779835684255');
  });
});
