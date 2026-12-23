import {
  FetchNewIndexForecastSurveyUseCase,
  RecordIndexForecastSurveyUseCase,
} from '@investflow/market-data-application';
import {
  EPublishedIndex,
  IndexForecastSurveyProps,
} from '@investflow/market-data-domain';
import {
  AppError,
  CalendarDate,
  EAppErrorCode,
  Result,
} from '@investflow/shared-domain';
import { UnitOfWork } from '@investflow/shared-infrastructure';
import { IndexForecastSurveyImportJob } from './index-forecast-survey-import.job';

vi.mock('@investflow/shared-infrastructure', () => ({ UnitOfWork: class {} }));

const survey: IndexForecastSurveyProps = {
  index: EPublishedIndex.IPCA,
  surveyDate: CalendarDate.of('2026-12-18'),
  medians: [],
};

function setup(
  fetched: Result<IndexForecastSurveyProps | null, AppError>,
  recorded: Result<void, AppError> = Result.ok(undefined),
) {
  const calls: string[] = [];
  const job = new IndexForecastSurveyImportJob(
    {
      execute: async () => {
        calls.push('fetch');
        return fetched;
      },
    } as unknown as FetchNewIndexForecastSurveyUseCase,
    {
      execute: async () => {
        calls.push('record');
        return recorded;
      },
    } as unknown as RecordIndexForecastSurveyUseCase,
    {
      run: async (work: () => Promise<void>) => {
        calls.push('begin');
        await work();
        calls.push('commit');
      },
    } as unknown as UnitOfWork,
  );
  return { job, calls };
}

const failure = new AppError('Falhou.', {
  code: EAppErrorCode.INDEX_FORECAST_SURVEY_FETCH_FAILED,
  kind: 'external',
});

describe('IndexForecastSurveyImportJob', () => {
  it('fetches outside the unit of work that records the survey', async () => {
    const { job, calls } = setup(Result.ok(survey));

    expect(await job.importLatest(EPublishedIndex.IPCA)).toEqual(
      survey.surveyDate,
    );
    expect(calls).toEqual(['fetch', 'begin', 'record', 'commit']);
  });

  it('writes nothing when there is no new survey', async () => {
    const { job, calls } = setup(Result.ok(null));

    expect(await job.importLatest(EPublishedIndex.IPCA)).toBeNull();
    expect(calls).toEqual(['fetch']);
  });

  it('throws failures, rolling back a failed record', async () => {
    const unfetched = setup(Result.err(failure));
    const unrecorded = setup(Result.ok(survey), Result.err(failure));

    await expect(unfetched.job.importLatest(EPublishedIndex.IPCA)).rejects.toBe(
      failure,
    );
    await expect(
      unrecorded.job.importLatest(EPublishedIndex.IPCA),
    ).rejects.toBe(failure);
    expect(unrecorded.calls).not.toContain('commit');
  });
});
