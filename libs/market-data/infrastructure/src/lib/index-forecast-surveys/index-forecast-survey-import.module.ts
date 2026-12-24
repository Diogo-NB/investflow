import { Module } from '@nestjs/common';
import {
  FetchNewIndexForecastSurveyUseCase,
  IndexForecastSurveyReader,
  IndexForecastSurveyRepository,
  RecordIndexForecastSurveyUseCase,
} from '@investflow/market-data-application';
import { BcbFocusIndexForecastSurveyReader } from './bcb/bcb-focus-index-forecast-survey-reader.service';
import { IndexForecastSurveyImportJob } from './jobs/index-forecast-survey-import.job';
import { PrismaIndexForecastSurveyRepository } from './persistence/prisma-index-forecast-survey.repository';

// Needs Clock, PrismaService, UnitOfWork, and DomainEventRecorder from the host.
@Module({
  providers: [
    {
      provide: IndexForecastSurveyRepository,
      useClass: PrismaIndexForecastSurveyRepository,
    },
    {
      provide: IndexForecastSurveyReader,
      useClass: BcbFocusIndexForecastSurveyReader,
    },
    FetchNewIndexForecastSurveyUseCase,
    RecordIndexForecastSurveyUseCase,
    IndexForecastSurveyImportJob,
  ],
  exports: [IndexForecastSurveyImportJob],
})
export class IndexForecastSurveyImportModule {}
