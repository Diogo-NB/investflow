import { CalendarDate } from '@investflow/shared-domain';
import { AssumedCurveValues } from '../assumed-curve-values.vo';

const SURVEY = '2026-12-18';

function assumed(
  lastDateRead: string,
  lastDeclaredDate: string,
  forecastEnd: string | null = null,
) {
  const { forecast, heldFrom } = AssumedCurveValues.of({
    lastDateRead: CalendarDate.of(lastDateRead),
    lastDeclaredDate: CalendarDate.of(lastDeclaredDate),
    forecast: forecastEnd
      ? {
          surveyDate: CalendarDate.of(SURVEY),
          end: CalendarDate.of(forecastEnd),
        }
      : null,
  });
  return {
    forecast: forecast && [
      forecast.surveyDate.toIsoString(),
      forecast.range.start.toIsoString(),
      forecast.range.end.toIsoString(),
    ],
    heldFrom: heldFrom?.toIsoString() ?? null,
  };
}

describe('AssumedCurveValues', () => {
  it('assumes nothing while the declared values reach the last date read', () => {
    expect(assumed('2026-11-30', '2026-11-30', '2030-12-31')).toEqual({
      forecast: null,
      heldFrom: null,
    });
  });

  it('holds the last declared value when there is no forecast', () => {
    expect(assumed('2026-10-19', '2026-10-16')).toEqual({
      forecast: null,
      heldFrom: '2026-10-17',
    });
  });

  it('follows the forecast up to the last date read, then holds its last value', () => {
    expect(assumed('2028-05-31', '2026-11-30', '2030-12-31')).toEqual({
      forecast: [SURVEY, '2026-12-01', '2028-05-31'],
      heldFrom: null,
    });
    expect(assumed('2033-05-31', '2026-11-30', '2030-12-31')).toEqual({
      forecast: [SURVEY, '2026-12-01', '2030-12-31'],
      heldFrom: '2031-01-01',
    });
  });
});
