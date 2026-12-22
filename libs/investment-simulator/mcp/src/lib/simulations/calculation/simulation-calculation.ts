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
    default:
      return 'A calculation is running, and any result shown is from before it.';
  }
}
