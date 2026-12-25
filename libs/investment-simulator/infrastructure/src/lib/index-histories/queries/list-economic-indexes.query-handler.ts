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

export type ListEconomicIndexesOutput = readonly (Omit<
  EconomicIndexProjection,
  'intervals'
> & { readonly lastValue: string })[];

@Injectable()
export class ListEconomicIndexesQueryHandler
  implements QueryHandler<void, ListEconomicIndexesOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  execute(): Promise<
    Result<ListEconomicIndexesOutput, EconomicIndexQueryError>
  > {
    return Result.fromPromise(
      () =>
        Promise.all(
          Object.values(EEconomicIndex).map(async (index) => {
            const { intervals, ...summary } = await readEconomicIndex(
              this.prisma,
              index,
            );
            return {
              ...summary,
              lastValue: intervals[intervals.length - 1].value,
            };
          }),
        ),
      (cause) => new EconomicIndexQueryError(cause),
    );
  }
}
