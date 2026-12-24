import { EPublishedIndex } from '@investflow/market-data-domain';
import { EAppErrorCode } from '@investflow/shared-domain';
import { BcbFocusIndexForecastSurveyReader } from './bcb-focus-index-forecast-survey-reader.service';

const MONTHS = [
  { Data: '2026-12-18', DataReferencia: '12/2026', Mediana: 0.41 },
  { Data: '2026-12-18', DataReferencia: '02/2028', Mediana: -0.05 },
  { Data: '2026-12-17', DataReferencia: '12/2026', Mediana: 0.4 },
];
const YEARS = [
  { Data: '2026-12-18', DataReferencia: '2030', Mediana: 3.95 },
  { Data: '2026-12-17', DataReferencia: '2030', Mediana: 3.9 },
];

function respondWith(months: unknown, years: unknown = YEARS, status = 200) {
  const answer = (value: unknown) =>
    new Response(JSON.stringify({ value }), { status });
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(answer(months))
    .mockResolvedValueOnce(answer(years));
}

describe('BcbFocusIndexForecastSurveyReader', () => {
  const fetchLatest = () =>
    new BcbFocusIndexForecastSurveyReader().fetchLatest(EPublishedIndex.IPCA);

  afterEach(() => vi.restoreAllMocks());

  it('asks for the newest surveys of months and of years', async () => {
    const fetchMock = respondWith(MONTHS);

    await fetchLatest();

    const urls = fetchMock.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.map(({ pathname }) => pathname.split('/').at(-1))).toEqual([
      'ExpectativaMercadoMensais',
      'ExpectativasMercadoAnuais',
    ]);
    for (const { search, searchParams } of urls) {
      expect(searchParams.get('$filter')).toBe(
        "Indicador eq 'IPCA' and baseCalculo eq 0",
      );
      expect(searchParams.get('$orderby')).toBe('Data desc');
      expect(search).not.toContain('+');
    }
  });

  it('converts the medians of the newest survey to fractions of their periods', async () => {
    respondWith(MONTHS);

    const survey = (await fetchLatest()).value;

    expect(survey.surveyDate.toIsoString()).toBe('2026-12-18');
    expect(
      survey.medians.map(({ period, value }) => [
        period.start.toIsoString(),
        period.end.toIsoString(),
        value.toFixed(),
      ]),
    ).toEqual([
      ['2026-12-01', '2026-12-31', '0.0041'],
      ['2028-02-01', '2028-02-29', '-0.0005'],
      ['2030-01-01', '2030-12-31', '0.0395'],
    ]);
  });

  it.each([
    ['months', [{ ...MONTHS[0], Data: '2026-12-21' }, ...MONTHS], YEARS],
    ['years', MONTHS, [{ ...YEARS[0], Data: '2026-12-21' }, ...YEARS]],
  ])(
    'uses the newest survey both lists have when the %s are a day ahead',
    async (_, months, years) => {
      respondWith(months, years);

      const survey = (await fetchLatest()).value;

      expect(survey.surveyDate.toIsoString()).toBe('2026-12-18');
      expect(survey.medians).toHaveLength(3);
    },
  );

  it.each([
    ['a failed request', () => respondWith(MONTHS, YEARS, 503)],
    ['no survey', () => respondWith([])],
    [
      'no survey with months and years',
      () => respondWith(MONTHS, [{ ...YEARS[0], Data: '2026-12-01' }]),
    ],
    [
      'an unknown period',
      () => respondWith([{ ...MONTHS[0], DataReferencia: '13/2026' }]),
    ],
  ])('reports %s', async (_, respond) => {
    respond();

    expect((await fetchLatest()).error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_SURVEY_FETCH_FAILED,
    );
  });

  describe('of the target SELIC', () => {
    // The survey asks for 16 meetings, wherever in a year they end.
    const MEETINGS = [
      { Data: '2026-07-10', Reuniao: 'R3/2028', Mediana: 11.5 },
      { Data: '2026-07-10', Reuniao: 'R8/2027', Mediana: 12 },
      { Data: '2026-07-10', Reuniao: 'R5/2026', Mediana: 14 },
      { Data: '2026-07-09', Reuniao: 'R5/2026', Mediana: 14.25 },
    ];
    const YEAR_ENDS = [
      { Data: '2026-07-10', DataReferencia: '2027', Mediana: 12 },
      { Data: '2026-07-10', DataReferencia: '2028', Mediana: 10.5 },
      { Data: '2026-07-10', DataReferencia: '2029', Mediana: 10 },
    ];
    // The last day of answers for each meeting.
    const DATES = [
      ['R8/2027', '2027-12-03'],
      ['R7/2027', '2027-10-22'],
      ['R6/2027', '2027-09-17'],
      ['R5/2027', '2027-07-30'],
      ['R4/2027', '2027-06-11'],
      ['R3/2027', '2027-04-23'],
      ['R2/2027', '2027-03-12'],
      ['R1/2027', '2027-01-22'],
      ['R6/2026', '2026-09-11'],
      ['R5/2026', '2026-07-31'],
    ].map(([periodo, DataReferencia2]) => ({ periodo, DataReferencia2 }));

    // By resource, since the reader makes its requests at the same time.
    function respondWithTargetSelic(
      dates: unknown = DATES,
      meetings: unknown = MEETINGS,
    ) {
      const answers: Readonly<Record<string, unknown>> = {
        ExpectativasMercadoSelic: meetings,
        ExpectativasMercadoAnuais: YEAR_ENDS,
        DatasReferencia: dates,
      };
      return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        const resource = new URL(String(url)).pathname.split('/').at(-1) ?? '';
        return new Response(JSON.stringify({ value: answers[resource] }));
      });
    }

    const fetchTargetSelic = () =>
      new BcbFocusIndexForecastSurveyReader().fetchLatest(
        EPublishedIndex.SELIC_TARGET,
      );

    it('dates each median from its Copom meeting, and a year from its last one', async () => {
      const fetchMock = respondWithTargetSelic();

      const survey = (await fetchTargetSelic()).value;

      expect(survey.surveyDate.toIsoString()).toBe('2026-07-10');
      expect(
        survey.medians.map(({ period, value }) => [
          period.start.toIsoString(),
          period.end.toIsoString(),
          value.toFixed(),
        ]),
      ).toEqual([
        ['2028-04-27', '2028-06-15', '0.115'],
        ['2027-12-09', '2027-12-31', '0.12'],
        ['2026-08-06', '2026-09-16', '0.14'],
        ['2028-12-07', '2028-12-31', '0.105'],
        ['2029-12-06', '2029-12-31', '0.1'],
      ]);
      for (const [url] of fetchMock.mock.calls) {
        expect(new URL(String(url)).searchParams.get('$filter')).toContain(
          "Indicador eq 'Selic'",
        );
      }
    });

    it.each([
      ['median', DATES, [{ ...MEETINGS[0], Reuniao: 'R9/2027' }]],
      ['date', [{ ...DATES[0], periodo: 'R9/2027' }, ...DATES], MEETINGS],
    ])(
      'fails on the %s of a meeting that does not exist',
      async (_, dates, meetings) => {
        respondWithTargetSelic(dates, meetings);

        expect((await fetchTargetSelic()).error.code).toBe(
          EAppErrorCode.INDEX_FORECAST_SURVEY_FETCH_FAILED,
        );
      },
    );

    it('fails when the date of a meeting cannot even be estimated', async () => {
      respondWithTargetSelic(DATES.slice(0, 3));

      expect((await fetchTargetSelic()).error.code).toBe(
        EAppErrorCode.INDEX_FORECAST_SURVEY_FETCH_FAILED,
      );
    });
  });
});
