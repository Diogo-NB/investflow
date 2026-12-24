import { indexValueChangeLabel } from './index-value-change';

const previousReferenceDate = '2026-12-22';

it.each([
  ['0.0025', 'FRACTION_PER_YEAR', 'UP', '0,25 p.p.'],
  ['-0.005', 'FRACTION_PER_YEAR', 'DOWN', '0,50 p.p.'],
  ['-0.0039', 'FRACTION_PER_MONTH', 'DOWN', '0,39 p.p.'],
  ['-0.00118301404', 'FRACTION_OF_PREVIOUS_VALUE', 'DOWN', '0,12%'],
  ['0', 'FRACTION_PER_YEAR', 'NONE', '0,00 p.p.'],
  ['-0.00001', 'FRACTION_OF_PREVIOUS_VALUE', 'NONE', '0,00%'],
] as const)('labels %s in %s', (value, unit, direction, size) => {
  expect(indexValueChangeLabel({ value, unit, previousReferenceDate })).toEqual(
    { direction, size },
  );
});
