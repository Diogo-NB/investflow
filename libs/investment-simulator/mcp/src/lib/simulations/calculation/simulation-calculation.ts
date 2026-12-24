import type { Simulation } from '../api/simulation.schema';

type CalculationState = Pick<Simulation, 'isSettled' | 'calculation'>;

// Calculations follow every save and every change to an offer or curve; an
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
        'The result shown is from before a change to the offer, curve, or calculation ' +
        'rules. If nothing was just changed, calling edit_simulation with the same values ' +
        'recalculates it.'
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
  priceIndexUpdate,
}: Pick<
  Simulation,
  'isSettled' | 'offer' | 'result' | 'curve' | 'priceIndexUpdate'
>): string[] {
  if (!isSettled) return [];
  const notes: string[] = [];
  const isTreasuryBond = offer.titleType === 'TREASURY_BOND';
  if (result && result.term.paymentDate !== result.term.maturityDate) {
    notes.push(
      `The maturity, ${result.term.maturityDate}, is not a business day: the title is paid on ` +
        `${result.term.paymentDate}, with no earnings after the maturity.`,
    );
  }
  if (isTreasuryBond) {
    notes.push(
      'The net result also deducts the custody fee of B3 (custodyFee).' +
        (offer.remunerationTerms.kind === 'SELIC_PLUS'
          ? ' B3 exempts part of what an investor holds in Tesouro Selic, and this simulation ' +
            'is taken as all the user holds. get_simulation_rules has the exempt balance.'
          : ''),
    );
  }
  if (priceIndexUpdate) {
    const { index, dayOfMonth, indexLagMonths } = priceIndexUpdate;
    notes.push(
      `The balance is corrected every month on day ${dayOfMonth} by the ${index} of ` +
        `${indexLagMonths} month(s) before` +
        // Each bank writes its own contract; every bond follows this one.
        (isTreasuryBond
          ? '.'
          : ", the default contract of B3. The user's title may use another one, and should " +
            'be checked.'),
    );
  }
  if (!curve) return notes;
  const { lastIntervalEnd, assumedValues } = curve;
  if (assumedValues.forecast) {
    notes.push(
      `After ${lastIntervalEnd} the curve follows the market forecast surveyed on ` +
        `${assumedValues.forecast.surveyDate}, which may not come true.`,
    );
  }
  if (assumedValues.heldFrom) {
    notes.push(
      `From ${assumedValues.heldFrom} on, the last value of the curve is assumed to hold.`,
    );
  }
  return notes;
}
