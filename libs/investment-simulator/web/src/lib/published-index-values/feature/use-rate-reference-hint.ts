import { formatIsoDate } from '../../dates/calendar-date';
import { formatReturnPercent } from '../../decimals/format-decimal';
import { isMonthly } from '../../index-values/models/index-value-terms';
import {
  REMUNERATIONS,
  type RemunerationKind,
} from '../../offers/models/offer-terms';
import { useLatestPublishedIndexValues } from './use-latest-published-index-values';

/** The latest value to judge a rate by; null never holds a form back. */
export function useRateReferenceHint(kind: RemunerationKind): string | null {
  const { state } = useLatestPublishedIndexValues();
  if (state.status !== 'ready') return null;

  // A prefixed rate is usually compared to the CDI.
  const index = REMUNERATIONS[kind].index ?? 'CDI';
  const latest = state.values.find((value) => value.index === index);
  // One month's variation says nothing about a rate a year.
  if (isMonthly(index) || !latest) return null;
  return `${index} em ${formatIsoDate(latest.referenceDate)}: ${formatReturnPercent(latest.value)} a.a.`;
}
