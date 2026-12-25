import { Controller, Get, Param } from '@nestjs/common';
import { SkipTransaction } from '@investflow/shared-infrastructure';
import { GetEconomicIndexQueryHandler } from '../queries/get-economic-index.query-handler';
import { ListEconomicIndexesQueryHandler } from '../queries/list-economic-indexes.query-handler';
import { EconomicIndexRequest } from './requests/economic-index.request';

@Controller('investment-simulator/indexes')
export class EconomicIndexController {
  constructor(
    private readonly listIndexes: ListEconomicIndexesQueryHandler,
    private readonly getIndex: GetEconomicIndexQueryHandler,
  ) {}

  @Get()
  @SkipTransaction()
  list() {
    return this.listIndexes.execute();
  }

  @Get(':index')
  @SkipTransaction()
  get(@Param() params: EconomicIndexRequest) {
    return this.getIndex.execute(params);
  }
}
