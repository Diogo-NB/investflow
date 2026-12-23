import { Controller, Get, Query } from '@nestjs/common';
import { SkipTransaction } from '@investflow/shared-infrastructure';
import { GetLatestPublishedIndexValuesQueryHandler } from '../queries/get-latest-published-index-values.query-handler';
import { ListPublishedIndexValuesQueryHandler } from '../queries/list-published-index-values.query-handler';
import { ListPublishedIndexValuesRequest } from './requests/list-published-index-values.request';

@Controller('market-data/published-index-values')
export class PublishedIndexValuesController {
  constructor(
    private readonly getLatestPublishedIndexValues: GetLatestPublishedIndexValuesQueryHandler,
    private readonly listPublishedIndexValues: ListPublishedIndexValuesQueryHandler,
  ) {}

  @Get()
  @SkipTransaction()
  list(@Query() query: ListPublishedIndexValuesRequest) {
    return this.listPublishedIndexValues.execute(query);
  }

  @Get('latest')
  @SkipTransaction()
  getLatest() {
    return this.getLatestPublishedIndexValues.execute();
  }
}
