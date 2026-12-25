import type { Simulation } from '../api/simulation.schema';

type CalculationState = Pick<Simulation, 'isSettled' | 'calculation'>;

// Calculations follow every save and every change to an offer, curve, or forecast; an
// INVALID or FAILED one lasts until the user changes something.
export function isCalculationPending({
  isSettled,
  calculation: { status },
}: CalculationState): boolean {
  return !isSettled && status !== 'INVALID' && status !== 'FAILED';
}

export function outdatedResultWarning({
  isSettled,
  calculation: { status },
}: CalculationState): string | null {
  if (isSettled) return null;
  switch (status) {
    case 'INVALID':
      return (
        'The current terms cannot be calculated; calculation.reason says why. Any result ' +
        'shown is from earlier terms.'
      );
    case 'FAILED':
      return (
        'The calculation failed, and any result shown is outdated. Calling edit_simulation ' +
        'with the same values tries again.'
      );
    case 'PENDING':
      return 'A calculation is running, and any result shown is from before it.';
    case 'CALCULATED':
      // A premise change recalculates on its own; a change of calculation rules
      // does not, and the API does not say which it was.
      return (
        'The result shown is from before a change to the offer, index values, or calculation ' +
        'rules. The new one normally replaces it by itself in a moment; if this is still so ' +
        'when read again, calling edit_simulation with the same values recalculates it.'
      );
  }
}

// In the answer because assistants may not be shown the output schema. None for
// a result that is not current: the simulation describes its current terms, and
// that result may come from others, such as another index.
export function resultBasisNotes({
  isSettled,
  offer,
  result,
  curve,
  forecast,
  priceIndexUpdate,
  custodyFeeRule,
}: Pick<
  Simulation,
  | 'isSettled'
  | 'offer'
  | 'result'
  | 'curve'
  | 'forecast'
  | 'priceIndexUpdate'
  | 'custodyFeeRule'
>): string[] {
  if (!isSettled) return [];
  const notes: string[] = [];
  if (result && result.term.paymentDate !== result.term.maturityDate) {
    notes.push(
      `The maturity, ${result.term.maturityDate}, is not a business day: the title is paid on ` +
        `${result.term.paymentDate}, with no earnings after the maturity.`,
    );
  }
  if (custodyFeeRule) {
    const { annualRate, exemptBalance } = custodyFeeRule;
    const fee =
      'The net result also deducts the custody fee of the title (custodyFee), a yearly ' +
      `fraction of ${annualRate} of the balance`;
    notes.push(
      Number(exemptBalance) > 0
        ? `${fee} above R$ ${exemptBalance}. This is a simplification: that exemption is for ` +
            'everything the user holds in this kind of title together, and each simulation gets it ' +
            'in full, as if it were the only one. If the user holds more, or simulates several, ' +
            'the real fee can be higher.'
        : `${fee}.`,
    );
  }
  if (priceIndexUpdate) {
    const { index, dayOfMonth, indexLagMonths } = priceIndexUpdate;
    notes.push(
      `The balance is corrected every month on day ${dayOfMonth} by the ${index} of ` +
        `${indexLagMonths} month(s) before` +
        // Each bank writes its own contract; every bond follows this one.
        (offer.titleType === 'TREASURY_BOND'
          ? '.'
          : ", the default contract of B3. The user's title may use another one, and should " +
            'be checked.'),
    );
  }
  if (forecast?.usedFrom) {
    notes.push(
      forecast.origin === 'SYSTEM'
        ? `From ${forecast.usedFrom} on, the values are not published yet, and the result uses ` +
            'what the market expects' +
            (forecast.surveyDate
              ? `, surveyed on ${forecast.surveyDate}, which may not come true.`
              : ', which may not come true.')
        : `From ${forecast.usedFrom} on, the values are not published yet, and the result uses ` +
            `the user's own forecast "${forecast.name}".`,
    );
  }
  const heldFrom = (forecast ?? curve)?.heldFrom;
  if (heldFrom) {
    notes.push(
      `From ${heldFrom} on, the last value of the ` +
        `${forecast ? 'forecast' : 'curve'} is assumed to hold.`,
    );
  }
  return notes;
}
