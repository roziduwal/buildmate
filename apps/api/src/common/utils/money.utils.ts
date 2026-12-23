import { Decimal } from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export function d(value: Decimal.Value | null | undefined): Decimal {
  if (value === null || value === undefined) return new Decimal(0);
  return new Decimal(value.toString());
}

export function roundMoney(value: Decimal.Value, dp = 4): string {
  return d(value).toDecimalPlaces(dp, Decimal.ROUND_HALF_UP).toFixed(dp);
}

export function roundDisplayMoney(value: Decimal.Value, dp = 2): string {
  return d(value).toDecimalPlaces(dp, Decimal.ROUND_HALF_UP).toFixed(dp);
}

export function toDbDecimalString(value: Decimal.Value): string {
  return roundMoney(value, 4);
}

export { Decimal };
