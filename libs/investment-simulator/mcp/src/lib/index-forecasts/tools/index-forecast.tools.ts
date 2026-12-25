import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { IndexForecastApi } from '../api/index-forecast-api';
import {
  indexForecast,
  indexForecastListItem,
  type IndexForecast,
} from '../api/index-forecast.schema';
import { CreateIndexForecastRequest } from './requests/create-index-forecast.request';
import { EditIndexForecastRequest } from './requests/edit-index-forecast.request';
import { ListIndexForecastsRequest } from './requests/list-index-forecasts.request';
import { IndexForecastIdRequest } from './requests/index-forecast-id.request';

const forecastWithWarning = indexForecast.extend({
  warning: z
    .string()
    .nullable()
    .describe('What the user may not expect of its values; tell the user'),
});

@Injectable()
export class IndexForecastTools {
  constructor(
    private readonly forecasts: IndexForecastApi,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'list_index_forecasts',
    title: 'Listar previsões',
    description:
      'Lists what is expected of the CDI, the Selic, and the IPCA after their published ' +
      'values: what the market expects of each (SYSTEM, read-only), and what the user expects ' +
      '(OWN), saved to simulate with. Look here before creating one, for a forecast the user ' +
      "mentions by name or that already says the same. Simulations use the market's by " +
      'default (MARKET in create_simulation), so listing is not needed for that. Read the ' +
      'values with get_index_forecast.',
    effect: 'read',
    output: z.object({ items: z.array(indexForecastListItem) }),
  })
  async list({ index }: ListIndexForecastsRequest) {
    return { items: await this.forecasts.list(index) };
  }

  @InvestFlowTool({
    name: 'get_index_forecast',
    title: 'Ver previsão',
    description:
      "Reads one index forecast, the market's or the user's: its steps, the revision " +
      'edit_index_forecast needs, and valuesUsed, what a simulation on it reads now. ' +
      'Published values are used up to publishedThrough even where a step says otherwise, ' +
      'then the last published value until the first step (repeated), then the steps ' +
      '(expected). Values are a rate per year for CDI and SELIC, and the change in each month ' +
      "for IPCA. The market's (SYSTEM) comes from the Banco Central Focus survey of " +
      'survey.date: it is not published, so say which dates rest on it. For CDI and SELIC it ' +
      'is the target Selic expected at each Copom meeting, less 0.10 points; meetings with no ' +
      'date announced yet are estimated, and in later years the rate moves to each surveyed ' +
      'year end in equal steps, so do not present those dates as Copom decisions. heldValue ' +
      'is the value of every later date. Tell the user its warning. For the published values ' +
      'use list_index_values.',
    effect: 'read',
    output: forecastWithWarning,
  })
  async get({ forecastId }: IndexForecastIdRequest) {
    return withWarning(await this.forecasts.get(forecastId));
  }

  @InvestFlowTool({
    name: 'create_index_forecast',
    title: 'Criar previsão',
    description:
      'Saves what the user expects of an index from some date on, such as "the CDI falls to ' +
      '9% in July 2028", and returns its forecastId for create_simulation ' +
      '(FORECAST). Use it when the user says what they expect; when they do not, ' +
      'simulate with MARKET and create nothing. Send only the changes: the app fills in the ' +
      'published values and keeps replacing expected ones as they are published. It cannot ' +
      'give values to dates before the published ones, so an investment older than them ' +
      '(get_index_history) cannot be simulated. For a ' +
      "variation of what the market expects, read the market's with get_index_forecast and " +
      'send each startDate and value of valuesUsed.expected with the changes. An IPCA value is one month: ' +
      'for a yearly inflation, send its monthly equivalent and start at the first month not ' +
      'yet published. Tell the user the values assumed, and its warning.',
    effect: 'create',
    output: pendingWorkAnswer(forecastWithWarning),
  })
  async create(request: CreateIndexForecastRequest) {
    const { forecastId } = await this.forecasts.create(request);
    return this.readAfterSaving(forecastId);
  }

  @InvestFlowTool({
    name: 'edit_index_forecast',
    title: 'Editar previsão',
    description:
      "Changes one of the user's own index forecasts; the fields left out keep their values, but " +
      'steps are replaced as a whole. When they change, every simulation on the forecast is ' +
      'recalculated in the background: check them first with list_simulations ' +
      '(forecastId), tell the user, and read them afterwards with get_simulation. To try ' +
      'other values without changing those, use create_index_forecast. ' +
      'INDEX_FORECAST_REVISION_CONFLICT means it was changed elsewhere: read it again ' +
      'and confirm with the user. INDEX_FORECAST_READ_ONLY means it is what the market ' +
      'expects: save a variation with create_index_forecast instead. Tell the user its warning.',
    effect: 'change',
    output: pendingWorkAnswer(forecastWithWarning),
  })
  async edit({ forecastId, ...changes }: EditIndexForecastRequest) {
    await this.forecasts.edit(forecastId, changes);
    return this.readAfterSaving(forecastId);
  }

  @InvestFlowTool({
    name: 'delete_index_forecast',
    title: 'Excluir previsão',
    description:
      "Permanently deletes one of the user's own index forecasts. It cannot be undone: confirm " +
      'with the user, naming it. INDEX_FORECAST_IN_USE means simulations still use it, ' +
      'and nothing was deleted: show them with list_simulations (forecastId) and ask ' +
      'whether to move them to MARKET or another forecast with edit_simulation first.',
    effect: 'change',
    output: z.object({ deletedForecastId: z.string() }),
  })
  async delete({ forecastId }: IndexForecastIdRequest) {
    await this.forecasts.delete(forecastId);
    return { deletedForecastId: forecastId };
  }

  private readAfterSaving(forecastId: string) {
    return this.pendingWork.answerAfterSaving({
      reference: { forecastId },
      readLaterWith: 'get_index_forecast',
      read: () => this.forecasts.get(forecastId),
      isPending: () => false,
      toOutcome: withWarning,
    });
  }
}

// Only on a forecast of the user's, who can fill the gap. One unusual month would
// count for every month until the first step, while holding the current rate until
// it changes is what a CDI or Selic forecast means.
function withWarning(forecast: IndexForecast) {
  const { repeated } = forecast.valuesUsed;
  return {
    ...forecast,
    warning:
      forecast.origin === 'OWN' && forecast.index === 'IPCA' && repeated
        ? `From ${repeated.startDate} to ${repeated.endDate} the forecast repeats the last ` +
          `published IPCA, ${repeated.value} in every month, because its first step is later. ` +
          `Unless the user wants that, add a step from ${repeated.startDate} with ` +
          'edit_index_forecast.'
        : null,
  };
}
