import { EPublishedIndex } from '@investflow/market-data-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { parseImporterOptions } from './importer-options';

describe('parseImporterOptions', () => {
  it('leaves out the dates that were not given', () => {
    expect(parseImporterOptions(['--index=CDI'])).toEqual({
      index: EPublishedIndex.CDI,
      startDate: null,
      endDate: null,
    });
  });

  it.each([
    ['2023-01-01', '2023-12-31'],
    ['2023-01-01', '2023-01-01'],
  ])('reads a range from %s to %s', (startDate, endDate) => {
    expect(
      parseImporterOptions([
        `--end-date=${endDate}`,
        '--index=IPCA',
        `--start-date=${startDate}`,
      ]),
    ).toEqual({
      index: EPublishedIndex.IPCA,
      startDate: CalendarDate.of(startDate),
      endDate: CalendarDate.of(endDate),
    });
  });

  it.each([
    [[], 'Invalid or missing --index'],
    [['--index=IGPM'], 'Invalid or missing --index'],
    [['--index=CDI', '--until=2026-12-31'], '--until=2026-12-31'],
    [['--index=CDI', '--start-date=31/12/2026'], 'Invalid --start-date'],
    [['--index=CDI', '--end-date=2026-02-30'], 'Invalid --end-date'],
    [
      ['--index=CDI', '--start-date=2026-02-01', '--end-date=2026-01-31'],
      '--end-date is before --start-date',
    ],
  ])('rejects %j with the usage', (args, reason) => {
    expect(() => parseImporterOptions(args)).toThrow(reason);
    expect(() => parseImporterOptions(args)).toThrow('Usage:');
  });
});
