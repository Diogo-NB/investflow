import { Injectable } from '@nestjs/common';
import {
  IndexForecastSurveyFetchError,
  IndexForecastSurveyReader,
} from '@investflow/market-data-application';
import {
  EPublishedIndex,
  ForecastIndex,
  ForecastMedian,
  IndexForecastSurveyProps,
} from '@investflow/market-data-domain';
import { CalendarDate, CalendarMonth, Result } from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { z } from 'zod';

const FOCUS_URL =
  'https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata';
const FETCH_TIMEOUT_MS = 20_000;
// The last four surveys of the longer list, which has 25 months in each.
const MAX_ROWS = 100;

// The name the survey gives each index, whose medians are percentages.
const FOCUS_INDICATOR_BY_INDEX: Readonly<Record<ForecastIndex, string>> = {
  [EPublishedIndex.IPCA]: 'IPCA',
};

const focusMedians = (period: RegExp) =>
  z.object({
    value: z
      .array(
        z.object({
          Data: z.iso.date(),
          DataReferencia: z.string().regex(period),
          Mediana: z.number(),
        }),
      )
      .min(1),
  });

const monthlyMedians = focusMedians(/^(0[1-9]|1[0-2])\/\d{4}$/);
const annualMedians = focusMedians(/^\d{4}$/);

// Reads the Focus survey, published every business day.
@Injectable()
export class BcbFocusIndexForecastSurveyReader extends IndexForecastSurveyReader {
  fetchLatest(
    index: ForecastIndex,
  ): Promise<Result<IndexForecastSurveyProps, IndexForecastSurveyFetchError>> {
    return Result.fromPromise(
      () => this.fetchSurvey(index),
      (error) => new IndexForecastSurveyFetchError(index, error),
    );
  }

  private async fetchSurvey(
    index: ForecastIndex,
  ): Promise<IndexForecastSurveyProps> {
    const indicator = FOCUS_INDICATOR_BY_INDEX[index];
    const [months, years] = await Promise.all([
      this.fetchMedians('ExpectativaMercadoMensais', indicator),
      this.fetchMedians('ExpectativasMercadoAnuais', indicator),
    ]);
    const monthly = monthlyMedians.parse(months).value;
    const annual = annualMedians.parse(years).value;
    // Nothing says the two lists are updated together, so the newest survey may
    // be in only one of them.
    const surveyDate = monthly.find(({ Data }) =>
      annual.some((median) => median.Data === Data),
    )?.Data;
    if (!surveyDate) throw new Error('No recent survey has months and years');

    return {
      index,
      surveyDate: CalendarDate.of(surveyDate),
      medians: [
        ...monthly
          .filter(({ Data }) => Data === surveyDate)
          .map(({ DataReferencia, Mediana }) => {
            const [month, year] = DataReferencia.split('/');
            return ForecastMedian.ofMonth(
              CalendarMonth.containing(CalendarDate.of(`${year}-${month}-01`)),
              toFraction(Mediana),
            );
          }),
        ...annual
          .filter(({ Data }) => Data === surveyDate)
          .map(({ DataReferencia, Mediana }) =>
            ForecastMedian.ofYear(Number(DataReferencia), toFraction(Mediana)),
          ),
      ],
    };
  }

  // Newest survey first. baseCalculo 0 counts the answers of the last 30 days;
  // 1, only of the last 5 business days.
  private async fetchMedians(
    resource: string,
    indicator: string,
  ): Promise<unknown> {
    const query = new URLSearchParams({
      $filter: `Indicador eq '${indicator}' and baseCalculo eq 0`,
      $orderby: 'Data desc',
      $top: String(MAX_ROWS),
      $select: 'Data,DataReferencia,Mediana',
      $format: 'json',
    });
    // Olinda reads a plus sign literally, not as a space.
    const url = `${FOCUS_URL}/${resource}?${query}`.replaceAll('+', '%20');
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Focus answered ${response.status}`);
    return response.json();
  }
}

function toFraction(percentage: number): Decimal {
  return new Decimal(percentage).dividedBy(100);
}
