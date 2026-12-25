import type { AppliedSurvey } from '@investflow/investment-simulator-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { IndexForecastMapper } from '../persistence/index-forecast.mapper';

export type IndexForecastOrigin = 'SYSTEM' | 'OWN';

export interface ForecastSurveyOutput {
  readonly date: string;
  // The last date surveyed.
  readonly endDate: string;
}

export interface MarketForecastSummary {
  readonly id: string;
  // Null before the first survey.
  readonly survey: ForecastSurveyOutput | null;
}

// A user sees the market's forecasts and their own.
export function visibleForecastWhere(
  viewerId: string,
): Prisma.IndexForecastWhereInput {
  return { deletedAt: null, OR: [{ ownerId: null }, { ownerId: viewerId }] };
}

// Reads the market's forecast of each index, which there are only three of.
export async function findMarketForecasts(
  prisma: PrismaService,
): Promise<ReadonlyMap<PersistedEconomicIndex, MarketForecastSummary>> {
  const forecasts = await prisma.client.indexForecast.findMany({
    where: { ownerId: null, deletedAt: null },
    select: { id: true, index: true, surveyDate: true, surveyEndDate: true },
  });
  return new Map(
    forecasts.map(({ id, index, ...survey }) => [
      index,
      { id, survey: toSurveyOutput(survey) },
    ]),
  );
}

export function toSurveyOutput(
  record: Parameters<typeof IndexForecastMapper.surveyToDomain>[0],
): ForecastSurveyOutput | null {
  return toAppliedSurveyOutput(IndexForecastMapper.surveyToDomain(record));
}

export function toAppliedSurveyOutput(
  survey: AppliedSurvey | null,
): ForecastSurveyOutput | null {
  return (
    survey && {
      date: survey.date.toIsoString(),
      endDate: survey.endDate.toIsoString(),
    }
  );
}
