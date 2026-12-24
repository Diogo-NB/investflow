import { formatIsoDate } from '../../dates/calendar-date';
import type { SelectGroup, SelectOption } from '../../ui/select-field';
import {
  issuerAndNameLabel,
  offerTermsLabel,
  TITLE_TYPE_LABELS,
} from '../models/offer-terms';
import type { ContentOrigin, OfferSummary } from '../models/offer.types';

export const ORIGIN_LABELS: Record<ContentOrigin, string> = {
  SYSTEM: 'Do sistema',
  OWN: 'Minhas',
};

function offerOption(offer: OfferSummary): SelectOption {
  return {
    value: offer.id,
    label: offerTermsLabel(offer),
    detail: `${issuerAndNameLabel(offer)} · vence em ${formatIsoDate(offer.maturityDate)}`,
  };
}

// Offers arrive ordered by title type and origin, so groups keep that order.
export function offerSelectGroups(
  offers: readonly OfferSummary[],
): SelectGroup[] {
  const groups = new Map<string, SelectOption[]>();
  for (const offer of offers) {
    const label = `${TITLE_TYPE_LABELS[offer.titleType]} · ${ORIGIN_LABELS[offer.origin]}`;
    groups.set(label, [...(groups.get(label) ?? []), offerOption(offer)]);
  }
  return [...groups].map(([label, options]) => ({ label, options }));
}
