import { InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { indexHistory, type economicIndex } from './index-history.schema';

@Injectable()
export class IndexHistoryApi {
  constructor(private readonly api: InvestFlowApi) {}

  async get(index: z.infer<typeof economicIndex>) {
    return indexHistory.parse(
      await this.api.get(`/investment-simulator/indexes/${index}`),
    );
  }
}
