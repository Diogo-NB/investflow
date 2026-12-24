import { Injectable } from '@nestjs/common';
import {
  PublishedIndexValuesFetchError,
  PublishedIndexValuesFetchInput,
  PublishedIndexValuesReader,
} from '@investflow/market-data-application';
import {
  EPublishedIndex,
  PublishedIndexValue,
} from '@investflow/market-data-domain';
import { CalendarDate, Result } from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { z } from 'zod';

const SGS_URL = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs';
const FETCH_TIMEOUT_MS = 10_000;

interface SgsSeries {
  readonly code: number;
  readonly unit: 'PERCENT' | 'BRL';
}

// CDI and SELIC are the annualized, base-252 series, in the convention of the
// curves. SELIC_TARGET lists every calendar day, up to the next Copom decision.
// USD_PTAX_SELL is the closing PTAX rate, in reais per US dollar. IPCA is the
// change in each month, dated its first day.
const SGS_SERIES_BY_INDEX: Readonly<Record<EPublishedIndex, SgsSeries>> = {
  [EPublishedIndex.CDI]: { code: 4389, unit: 'PERCENT' },
  [EPublishedIndex.SELIC]: { code: 1178, unit: 'PERCENT' },
  [EPublishedIndex.SELIC_TARGET]: { code: 432, unit: 'PERCENT' },
  [EPublishedIndex.USD_PTAX_SELL]: { code: 1, unit: 'BRL' },
  [EPublishedIndex.IPCA]: { code: 433, unit: 'PERCENT' },
};

const sgsResponse = z.array(
  z.object({
    data: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
    valor: z.string().min(1),
  }),
);

@Injectable()
export class BcbPublishedIndexValuesReader extends PublishedIndexValuesReader {
  fetchBetween(
    input: PublishedIndexValuesFetchInput,
  ): Promise<
    Result<readonly PublishedIndexValue[], PublishedIndexValuesFetchError>
  > {
    return Result.fromPromise(
      () => this.fetchValues(input),
      (error) => new PublishedIndexValuesFetchError(input.index, error),
    );
  }

  private async fetchValues({
    index,
    range,
  }: PublishedIndexValuesFetchInput): Promise<readonly PublishedIndexValue[]> {
    const { code, unit } = SGS_SERIES_BY_INDEX[index];
    const query = new URLSearchParams({
      formato: 'json',
      dataInicial: range.start.toPtBrString(),
      dataFinal: range.end.toPtBrString(),
    });
    const response = await fetch(`${SGS_URL}.${code}/dados?${query}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    // SGS answers 404 "Value(s) not found" for a range with nothing published.
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`SGS answered ${response.status}`);

    // SGS answers a monthly series with every month the range touches, so a
    // range that starts after the first of a month still brings that month.
    return sgsResponse
      .parse(await response.json())
      .map(({ data, valor }) => {
        const [day, month, year] = data.split('/');
        return PublishedIndexValue.of(
          CalendarDate.of(`${year}-${month}-${day}`),
          unit === 'PERCENT'
            ? new Decimal(valor).dividedBy(100)
            : new Decimal(valor),
        );
      })
      .filter(({ referenceDate }) => range.contains(referenceDate));
  }
}
