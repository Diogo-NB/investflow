import { roundedAmount, roundedFraction } from './common-fields';

describe('roundedAmount', () => {
  it.each([
    ['26620.740480032594894', '26620.74'],
    ['0.005', '0.01'],
    ['10000', '10000.00'],
    ['-0.001', '0.00'],
    // More digits than a JavaScript number holds.
    ['12345678901234567.895', '12345678901234567.90'],
  ])('rounds %s to %s', (calculated, rounded) => {
    expect(roundedAmount.parse(calculated)).toBe(rounded);
  });
});

describe('roundedFraction', () => {
  it.each([
    ['0.1297906648350385174', '0.129791'],
    ['0.1500', '0.15'],
  ])('rounds %s to %s', (calculated, rounded) => {
    expect(roundedFraction.parse(calculated)).toBe(rounded);
  });
});
