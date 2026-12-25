import { Injectable } from '@nestjs/common';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  type EconomicIndexProjection,
  readEconomicIndex,
} from './economic-index-projection';
import { EconomicIndexQueryError } from './economic-index-query.error';

export interface GetEconomicIndexQuery {
  readonly index: EEconomicIndex;
}

export type GetEconomicIndexOutput = EconomicIndexProjection;

@Injectable()
export class GetEconomicIndexQueryHandler
  implements QueryHandler<GetEconomicIndexQuery, GetEconomicIndexOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  execute({
    index,
  }: GetEconomicIndexQuery): Promise<
    Result<GetEconomicIndexOutput, EconomicIndexQueryError>
  > {
    return Result.fromPromise(
      () => readEconomicIndex(this.prisma, index),
      (cause) => new EconomicIndexQueryError(cause),
    );
  }
}
