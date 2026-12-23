import {
  formatPercentagePoints,
  formatReturnPercent,
} from '../../decimals/format-decimal';
import type { PublishedIndexValueChange } from '../api/latest-published-index-values-api';

export interface IndexValueChangeLabel {
  readonly direction: 'UP' | 'DOWN' | 'NONE';
  // Without a sign: the direction says it.
  readonly size: string;
}

/** A change too small for the displayed digits has no direction. */
export function indexValueChangeLabel({
  value,
  unit,
}: PublishedIndexValueChange): IndexValueChangeLabel {
  const format =
    unit === 'FRACTION_OF_PREVIOUS_VALUE'
      ? formatReturnPercent
      : formatPercentagePoints;
  const isFall = value.startsWith('-');
  const size = format(isFall ? value.slice(1) : value);
  if (size === format('0')) return { direction: 'NONE', size };
  return { direction: isFall ? 'DOWN' : 'UP', size };
}
