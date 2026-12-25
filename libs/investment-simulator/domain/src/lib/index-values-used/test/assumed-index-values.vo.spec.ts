import { CalendarDate } from '@investflow/shared-domain';
import {
  type AssumedForecast,
  AssumedIndexValues,
} from '../assumed-index-values.vo';

const market = (surveyEndDate: string | null): AssumedForecast => ({
  ownerId: null,
  surveyEndDate: surveyEndDate ? CalendarDate.of(surveyEndDate) : null,
});

const OWN: AssumedForecast = { ownerId: 'user-1', surveyEndDate: null };

function assumed({
  lastDateRead,
  lastDeclaredDate,
  forecast,
}: {
  readonly lastDateRead: string;
  readonly lastDeclaredDate: string;
  readonly forecast: AssumedForecast | null;
}) {
  const { usedFrom, heldFrom } = AssumedIndexValues.of({
    lastDateRead: CalendarDate.of(lastDateRead),
    lastDeclaredDate: CalendarDate.of(lastDeclaredDate),
    forecast,
  });
  return [usedFrom?.toIsoString() ?? null, heldFrom?.toIsoString() ?? null];
}

describe('AssumedIndexValues', () => {
  it('assumes nothing while the published values reach the last date read', () => {
    for (const forecast of [null, market('2030-12-31'), OWN]) {
      expect(
        assumed({
          lastDateRead: '2026-11-30',
          lastDeclaredDate: '2026-11-30',
          forecast,
        }),
      ).toEqual([null, null]);
    }
  });

  it.each([
    ['without a forecast', null],
    ['before the first survey', market(null)],
  ])('holds the last published value %s', (_case, forecast) => {
    expect(
      assumed({
        lastDateRead: '2026-10-19',
        lastDeclaredDate: '2026-10-16',
        forecast,
      }),
    ).toEqual([null, '2026-10-17']);
  });

  it("follows the market up to the survey's end, then holds its last value", () => {
    const forecast = market('2030-12-31');

    expect(
      assumed({
        lastDateRead: '2028-05-31',
        lastDeclaredDate: '2026-11-30',
        forecast,
      }),
    ).toEqual(['2026-12-01', null]);
    expect(
      assumed({
        lastDateRead: '2033-05-31',
        lastDeclaredDate: '2026-11-30',
        forecast,
      }),
    ).toEqual(['2026-12-01', '2031-01-01']);
  });

  it("holds the survey's last value once every date of it is published", () => {
    expect(
      assumed({
        lastDateRead: '2026-10-19',
        lastDeclaredDate: '2026-10-16',
        forecast: market('2026-10-16'),
      }),
    ).toEqual(['2026-10-17', '2026-10-17']);
  });

  it("follows a user's forecast to the end, whose last value is meant to go on", () => {
    expect(
      assumed({
        lastDateRead: '2045-05-31',
        lastDeclaredDate: '2026-11-30',
        forecast: OWN,
      }),
    ).toEqual(['2026-12-01', null]);
  });
});
