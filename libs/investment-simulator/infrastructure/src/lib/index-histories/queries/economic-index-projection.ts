import { PUBLISHED_CURVE_NAMES } from '@investflow/investment-simulator-application';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  type MarketForecastSummary,
  toSurveyOutput,
} from '../../index-forecasts/queries/index-forecast-projection';

export interface EconomicIndexProjection {
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  // The first and last dates with a published value.
  readonly coverage: { readonly startDate: string; readonly endDate: string };
  // Published by the Banco Central, in date order and with no gaps.
  readonly intervals: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];
  // What the market expects after them.
  readonly marketForecast: MarketForecastSummary;
}

/** Every index has published values and a market forecast, or this throws. */
export async function readEconomicIndex(
  prisma: PrismaService,
  index: EEconomicIndex,
): Promise<EconomicIndexProjection> {
  const [history, marketForecast] = await Promise.all([
    prisma.client.curve.findFirstOrThrow({
      where: {
        index,
        ownerId: null,
        name: PUBLISHED_CURVE_NAMES[index],
        deletedAt: null,
      },
      select: {
        intervals: {
          select: { startDate: true, endDate: true, value: true },
          orderBy: { startDate: 'asc' },
        },
      },
    }),
    prisma.client.indexForecast.findFirstOrThrow({
      where: { index, ownerId: null },
      select: { id: true, surveyDate: true, surveyEndDate: true },
    }),
  ]);
  const intervals = history.intervals.map(({ startDate, endDate, value }) => ({
    startDate: CalendarDate.fromUtcDate(startDate).value.toIsoString(),
    endDate: CalendarDate.fromUtcDate(endDate).value.toIsoString(),
    value: value.toFixed(),
  }));
  const { id, ...survey } = marketForecast;
  return {
    index,
    coverage: {
      startDate: intervals[0].startDate,
      endDate: intervals[intervals.length - 1].endDate,
    },
    intervals,
    marketForecast: { id, survey: toSurveyOutput(survey) },
  };
}
