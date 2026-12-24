import { Injectable } from '@nestjs/common';
import {
  IndexForecastSurveyFetchError,
  IndexForecastSurveyReader,
} from '@investflow/market-data-application';
import {
  CopomCalendar,
  CopomMeeting,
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
// The last four surveys of the longest list, which has 25 months in each, and
// the Copom meetings of 12 years.
const MAX_ROWS = 100;

// One question of the survey, asked for several periods.
interface FocusQuestion {
  readonly resource: string;
  readonly periodField: string;
  readonly period: RegExp;
}

const EACH_MONTH: FocusQuestion = {
  resource: 'ExpectativaMercadoMensais',
  periodField: 'DataReferencia',
  period: /^(0[1-9]|1[0-2])\/\d{4}$/,
};
const EACH_YEAR: FocusQuestion = {
  resource: 'ExpectativasMercadoAnuais',
  periodField: 'DataReferencia',
  period: /^\d{4}$/,
};
const EACH_COPOM_MEETING: FocusQuestion = {
  resource: 'ExpectativasMercadoSelic',
  periodField: 'Reuniao',
  period: /^R[1-8]\/\d{4}$/,
};

interface FocusMedian {
  readonly surveyDate: string;
  readonly period: string;
  readonly value: Decimal;
}

const copomMeetingDates = z.object({
  value: z
    .array(
      z.object({
        periodo: z.string().regex(EACH_COPOM_MEETING.period),
        DataReferencia2: z.iso.date(),
      }),
    )
    .min(1),
});

type FocusSurvey = Omit<IndexForecastSurveyProps, 'index'>;

// Reads the Focus survey. Each business day has one, and those of a week are
// released together, on the Monday after it.
@Injectable()
export class BcbFocusIndexForecastSurveyReader extends IndexForecastSurveyReader {
  // What the survey asks about each index, and how its answers become medians.
  private readonly fetchSurveyOf: Readonly<
    Record<ForecastIndex, () => Promise<FocusSurvey>>
  > = {
    [EPublishedIndex.IPCA]: () => this.fetchIpca(),
    [EPublishedIndex.SELIC_TARGET]: () => this.fetchTargetSelic(),
  };

  fetchLatest(
    index: ForecastIndex,
  ): Promise<Result<IndexForecastSurveyProps, IndexForecastSurveyFetchError>> {
    return Result.fromPromise(
      async () => ({ index, ...(await this.fetchSurveyOf[index]()) }),
      (error) => new IndexForecastSurveyFetchError(index, error),
    );
  }

  private async fetchIpca(): Promise<FocusSurvey> {
    const survey = await this.fetchNewestWithBoth('IPCA', EACH_MONTH);
    return {
      surveyDate: survey.date,
      medians: [
        ...survey.medians.map(({ period, value }) => {
          const [month, year] = period.split('/');
          return ForecastMedian.ofMonth(
            CalendarMonth.containing(CalendarDate.of(`${year}-${month}-01`)),
            value,
          );
        }),
        ...survey.yearMedians.map(({ period, value }) =>
          ForecastMedian.ofYear(Number(period), value),
        ),
      ],
    };
  }

  // The survey asks for the rate at the end of each year, which is the one its
  // last meeting decides. In the years that have that meeting too, the two
  // answers are the same.
  private async fetchTargetSelic(): Promise<FocusSurvey> {
    const [survey, calendar] = await Promise.all([
      this.fetchNewestWithBoth('Selic', EACH_COPOM_MEETING),
      this.fetchCopomCalendar(),
    ]);
    const meetings = survey.medians.map(({ period, value }) => ({
      meeting: copomMeetingOf(period),
      value,
    }));
    const lastMeetings = survey.yearMedians
      .map(({ period, value }) => ({
        meeting: CopomMeeting.lastOf(Number(period)),
        value,
      }))
      .filter(
        (last) => !meetings.some(({ meeting }) => meeting.equals(last.meeting)),
      );
    return {
      surveyDate: survey.date,
      medians: [...meetings, ...lastMeetings].map(({ meeting, value }) =>
        ForecastMedian.ofMeeting(meeting, calendar, value),
      ),
    };
  }

  // Nothing says the two lists are updated together, so the newest survey may
  // be in only one of them.
  private async fetchNewestWithBoth(
    indicator: string,
    question: FocusQuestion,
  ): Promise<{
    readonly date: CalendarDate;
    readonly medians: readonly FocusMedian[];
    readonly yearMedians: readonly FocusMedian[];
  }> {
    const [medians, yearMedians] = await Promise.all([
      this.fetchMedians(indicator, question),
      this.fetchMedians(indicator, EACH_YEAR),
    ]);
    const newest = medians.find(({ surveyDate }) =>
      yearMedians.some((median) => median.surveyDate === surveyDate),
    )?.surveyDate;
    if (!newest) {
      throw new Error(`No recent survey has ${question.resource} and years`);
    }
    const isOfNewest = ({ surveyDate }: FocusMedian) => surveyDate === newest;
    return {
      date: CalendarDate.of(newest),
      medians: medians.filter(isOfNewest),
      yearMedians: yearMedians.filter(isOfNewest),
    };
  }

  // Newest survey first. baseCalculo 0 counts the answers of the last 30 days;
  // 1, only of the last 5 business days.
  private async fetchMedians(
    indicator: string,
    { resource, periodField, period }: FocusQuestion,
  ): Promise<readonly FocusMedian[]> {
    const rows = await this.fetchRows(resource, {
      $filter: `Indicador eq '${indicator}' and baseCalculo eq 0`,
      $orderby: 'Data desc',
      $select: `Data,${periodField},Mediana`,
    });
    const answered = z
      .object({
        value: z
          .array(z.looseObject({ Data: z.iso.date(), Mediana: z.number() }))
          .min(1),
      })
      .parse(rows);
    return answered.value.map((row) => ({
      surveyDate: row.Data,
      period: z.string().regex(period).parse(row[periodField]),
      value: new Decimal(row.Mediana).dividedBy(100),
    }));
  }

  // DataReferencia2 is the last day whose answers count for a meeting, always
  // in the week before it.
  private async fetchCopomCalendar(): Promise<CopomCalendar> {
    const rows = await this.fetchRows('DatasReferencia', {
      $filter: "Indicador eq 'Selic'",
      $orderby: 'DataReferencia2 desc',
      $select: 'periodo,DataReferencia2',
    });
    return CopomCalendar.of(
      copomMeetingDates.parse(rows).value.map((row) => ({
        meeting: copomMeetingOf(row.periodo),
        date: CopomCalendar.decisionDateAfter(
          CalendarDate.of(row.DataReferencia2),
        ),
      })),
    );
  }

  private async fetchRows(
    resource: string,
    options: Readonly<Record<string, string>>,
  ): Promise<unknown> {
    const query = new URLSearchParams({
      ...options,
      $top: String(MAX_ROWS),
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

// From the survey's name of a meeting, such as R1/2027.
function copomMeetingOf(period: string): CopomMeeting {
  const [number, year] = period.slice(1).split('/');
  return CopomMeeting.of(Number(number), Number(year));
}
