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
  signDisplay: 'negative',
});

const twoDecimalPercent = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'negative',
});

// Intl writes a hyphen, which reads as a range beside digits.
function formatShifted(format: Intl.NumberFormat, fraction: string): string {
  return format
    .format(shiftDecimal(fraction, 2) as NumericString)
    .replace('-', '−');
}

export function formatMoney(decimal: string): string {
  return money.format(decimal as NumericString);
}

export function formatExchangeRate(decimal: string): string {
  return exchangeRate.format(decimal as NumericString);
}

/** Formats a fraction as a percentage number: "1.1" → "110", "0.125" → "12,5". */
export function formatPercentOf(fraction: string): string {
  return formatShifted(percent, fraction);
}

export function formatReturnPercent(fraction: string): string {
  return `${formatShifted(twoDecimalPercent, fraction)}%`;
}

// A part of a whole, such as the principal with daily liquidity.
export function formatSharePercent(fraction: string): string {
  return `${formatShifted(twoDecimalPercent, fraction)}%`;
}

/** A difference between two rates of return, in percentage points. */
export function formatPercentagePoints(fraction: string): string {
  return `${formatShifted(twoDecimalPercent, fraction)} p.p.`;
}
