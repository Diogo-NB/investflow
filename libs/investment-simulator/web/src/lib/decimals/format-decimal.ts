import { shiftDecimal } from './decimal-string';

// Intl formats numeric strings exactly, rounding only the displayed digits.
type NumericString = `${number}`;

const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

// The Banco Central publishes the dollar with four decimal places.
const exchangeRate = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const percent = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 4,
});

const twoDecimalPercent = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(decimal: string): string {
  return money.format(decimal as NumericString);
}

export function formatExchangeRate(decimal: string): string {
  return exchangeRate.format(decimal as NumericString);
}

/** Formats a fraction as a percentage number: "1.1" → "110", "0.125" → "12,5". */
export function formatPercentOf(fraction: string): string {
  return percent.format(shiftDecimal(fraction, 2) as NumericString);
}

export function formatReturnPercent(fraction: string): string {
  return `${twoDecimalPercent.format(shiftDecimal(fraction, 2) as NumericString)}%`;
}

/** A change that can be negative, such as a month's inflation. */
export function formatVariationPercent(fraction: string): string {
  return fraction.startsWith('-')
    ? `−${formatReturnPercent(fraction.slice(1))}`
    : formatReturnPercent(fraction);
}

// A part of a whole, such as the principal with daily liquidity.
export function formatSharePercent(fraction: string): string {
  return `${twoDecimalPercent.format(shiftDecimal(fraction, 2) as NumericString)}%`;
}

/** A difference between two rates of return, in percentage points. */
export function formatPercentagePoints(fraction: string): string {
  return `${twoDecimalPercent.format(shiftDecimal(fraction, 2) as NumericString)} p.p.`;
}
