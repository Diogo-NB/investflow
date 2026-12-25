import { formatIsoDate, parseBrazilianMonth } from '../../dates/calendar-date';
import {
  fitsDecimalStorage,
  isAboveMinusOne,
  parseBrazilianDecimal,
  shiftDecimal,
  toBrazilianInput,
} from '../../decimals/decimal-string';
import { formatPercentOf } from '../../decimals/format-decimal';
import type { EconomicIndex } from '../../offers/models/offer-terms';

export const INDEXES: readonly EconomicIndex[] = ['CDI', 'SELIC', 'IPCA'];

export const INDEX_LABELS: Record<EconomicIndex, string> = {
  CDI: 'CDI',
  SELIC: 'SELIC efetiva',
  IPCA: 'IPCA',
};

export const CONVENTION_LABELS: Record<EconomicIndex, string> = {
  CDI: 'Taxa anual efetiva, base 252',
  SELIC: 'Taxa anual efetiva, base 252',
  IPCA: 'Variação mensal',
};

export const VALUE_UNITS: Record<EconomicIndex, string> = {
  CDI: '% a.a.',
  SELIC: '% a.a.',
  IPCA: '% no mês',
};

// IPCA intervals cover whole months, typed as MM/AAAA.
export function isMonthly(index: EconomicIndex): boolean {
  return index === 'IPCA';
}

export function formatCurveValue(index: EconomicIndex, fraction: string) {
  return `${formatPercentOf(fraction)}${VALUE_UNITS[index]}`;
}

/** A date as the index's values are dated: a day, or MM/AAAA. */
export function formatIndexDate(index: EconomicIndex, isoDate: string): string {
  return isMonthly(index) ? monthInput(isoDate) : formatIsoDate(isoDate);
}

export function monthInput(isoDate: string): string {
  const [year, month] = isoDate.split('-');
  return `${month}/${year}`;
}

/** "01/2027" → "2027-01-01", or null when it is not a real month. */
export function parseMonthInput(text: string): string | null {
  const month = parseBrazilianMonth(text);
  return month && `${month}-01`;
}

/**
 * A typed percentage as a decimal fraction ("-0,25" → "-0.0025"), or null
 * when it is not a number. Only monthly variations may be negative.
 */
export function parseIndexPercent(
  index: EconomicIndex,
  text: string,
): string | null {
  const parsed = parseBrazilianDecimal(text);
  if (parsed === null) return null;
  if (parsed.startsWith('-') && !isMonthly(index)) return null;
  return shiftDecimal(parsed, -2);
}

export function indexPercentInput(fraction: string): string {
  return toBrazilianInput(shiftDecimal(fraction, 2));
}

/** What to fix in a typed value of the index; null when it is valid. */
export function indexPercentProblem(
  index: EconomicIndex,
  text: string,
): string | null {
  const monthly = isMonthly(index);
  if (text.trim() === '') {
    return monthly ? 'Informe a variação.' : 'Informe a taxa.';
  }
  const fraction = parseIndexPercent(index, text);
  if (fraction === null) {
    return /^\s*[-−]/.test(text) && !monthly
      ? 'As taxas não podem ser negativas.'
      : 'Use apenas números, como 12,5.';
  }
  if (!isAboveMinusOne(fraction)) {
    // Below -100% the balance would turn negative.
    return 'A variação deve ser maior que -100%.';
  }
  return fitsDecimalStorage(fraction)
    ? null
    : 'Valor com casas decimais demais.';
}
