import type { AppliedSurvey } from '@investflow/investment-simulator-domain';
import { Prisma } from '@prisma/client';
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
