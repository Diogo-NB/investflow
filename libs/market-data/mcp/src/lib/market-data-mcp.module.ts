import { Module } from '@nestjs/common';
import { PublishedIndexValuesApi } from './published-index-values/api/published-index-values-api';
import { PublishedIndexValuesTools } from './published-index-values/tools/published-index-values.tools';

@Module({ providers: [PublishedIndexValuesApi, PublishedIndexValuesTools] })
export class MarketDataMcpModule {}
