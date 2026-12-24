import { Injectable } from '@nestjs/common';
import {
  IndexForecastSurveyNotFoundError,
  IndexForecastSurveyRepository,
} from '@investflow/market-data-application';
import {
  ForecastIndex,
  IndexForecastSurvey,
} from '@investflow/market-data-domain';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import {
  BaseRepository,
  PrismaService,
  RepositoryFindError,
  TransactionalPrismaClient,
} from '@investflow/shared-infrastructure';
import {
  indexForecastSurveyInclude,
  IndexForecastSurveyMapper,
  IndexForecastSurveyRecord,
} from './index-forecast-survey.mapper';

@Injectable()
export class PrismaIndexForecastSurveyRepository
  extends BaseRepository<IndexForecastSurvey>
  implements IndexForecastSurveyRepository
{
  constructor(prisma: PrismaService, events: DomainEventRecorder) {
    super(prisma, events);
  }

  findById(id: string): Promise<Result<IndexForecastSurvey, AppError>> {
    return this.findOne(
      () =>
        this.prisma.client.indexForecastSurvey.findUnique({
          where: { id },
          include: indexForecastSurveyInclude,
        }),
      { id },
    );
  }

  findLatest(
    index: ForecastIndex,
  ): Promise<Result<IndexForecastSurvey, AppError>> {
    return this.findOne(
      () =>
        this.prisma.client.indexForecastSurvey.findFirst({
          where: { index },
          orderBy: { surveyDate: 'desc' },
          include: indexForecastSurveyInclude,
        }),
      { index },
    );
  }

  // A survey never changes, so it is only ever created. A second one of the
  // same index and date breaks the unique constraint.
  protected async persistAggregate(
    survey: IndexForecastSurvey,
    client: TransactionalPrismaClient,
  ): Promise<void> {
    await client.indexForecastSurvey.create({
      data: IndexForecastSurveyMapper.toPersistence(survey),
    });
  }

  private async findOne(
    find: () => Promise<IndexForecastSurveyRecord | null>,
    criteria: Readonly<Record<string, unknown>>,
  ): Promise<Result<IndexForecastSurvey, AppError>> {
    const result = await Result.fromPromise(
      async () => {
        const record = await find();
        return record ? IndexForecastSurveyMapper.toDomain(record) : null;
      },
      (error) =>
        new RepositoryFindError(
          'IndexForecastSurvey',
          JSON.stringify(criteria),
          error,
        ),
    );
    if (result.isErr()) return result;
    return result.value
      ? Result.ok(result.value)
      : Result.err(new IndexForecastSurveyNotFoundError(criteria));
  }
}
