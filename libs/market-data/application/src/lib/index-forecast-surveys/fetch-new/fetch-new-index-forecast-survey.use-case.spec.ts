import {
  EPublishedIndex,
  IndexForecastSurvey,
  IndexForecastSurveyProps,
} from '@investflow/market-data-domain';
import { AppError, CalendarDate, Result } from '@investflow/shared-domain';
import { IndexForecastSurveyReader } from '../index-forecast-survey-reader.port';
import {
  IndexForecastSurveyFetchError,
  IndexForecastSurveyNotFoundError,
} from '../index-forecast-survey.error';
import { IndexForecastSurveyRepository } from '../index-forecast-survey.repository';
import { FetchNewIndexForecastSurveyCommand } from './fetch-new-index-forecast-survey.command';
import { FetchNewIndexForecastSurveyUseCase } from './fetch-new-index-forecast-survey.use-case';

const surveyOf = (date: string): IndexForecastSurveyProps => ({
  index: EPublishedIndex.IPCA,
  surveyDate: CalendarDate.of(date),
  medians: [],
});

const LATEST = surveyOf('2026-12-18');

function fetchNew(
  stored: Result<IndexForecastSurvey, AppError>,
  fetched: Result<
    IndexForecastSurveyProps,
    IndexForecastSurveyFetchError
  > = Result.ok(LATEST),
) {
  const useCase = new FetchNewIndexForecastSurveyUseCase(
    {
      findLatest: async () => stored,
    } as unknown as IndexForecastSurveyRepository,
    { fetchLatest: async () => fetched } as IndexForecastSurveyReader,
  );
  return useCase.execute(
    FetchNewIndexForecastSurveyCommand.of(EPublishedIndex.IPCA),
  );
}

const storedOn = (date: string) =>
  Result.ok(
    IndexForecastSurvey.reconstitute({ id: 'survey-1', ...surveyOf(date) }),
  );

describe('FetchNewIndexForecastSurveyUseCase', () => {
  it('returns the latest survey when none or an older one is stored', async () => {
    const none = Result.err(new IndexForecastSurveyNotFoundError({}));

    expect((await fetchNew(none)).value).toBe(LATEST);
    expect((await fetchNew(storedOn('2026-11-20'))).value).toBe(LATEST);
  });

  it('returns nothing when the latest survey is already stored', async () => {
    expect((await fetchNew(storedOn('2026-12-18'))).value).toBeNull();
  });

  it('reports a failed read or fetch', async () => {
    const failure = new IndexForecastSurveyFetchError(
      EPublishedIndex.IPCA,
      new Error('down'),
    );

    expect((await fetchNew(Result.err(failure))).error).toBe(failure);
    expect(
      (await fetchNew(storedOn('2026-11-20'), Result.err(failure))).error,
    ).toBe(failure);
  });
});
