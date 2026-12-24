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
});
