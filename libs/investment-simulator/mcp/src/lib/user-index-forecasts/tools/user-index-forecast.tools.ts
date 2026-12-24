import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { UserIndexForecastApi } from '../api/user-index-forecast-api';
import {
  userIndexForecast,
  userIndexForecastListItem,
  type UserIndexForecast,
} from '../api/user-index-forecast.schema';
import { CreateUserIndexForecastRequest } from './requests/create-user-index-forecast.request';
import { EditUserIndexForecastRequest } from './requests/edit-user-index-forecast.request';
import { ListUserIndexForecastsRequest } from './requests/list-user-index-forecasts.request';
import { UserIndexForecastIdRequest } from './requests/user-index-forecast-id.request';

const forecastWithWarning = userIndexForecast.extend({
  warning: z
    .string()
    .nullable()
    .describe('What the user may not expect of its values; tell the user'),
});

@Injectable()
export class UserIndexForecastTools {
  constructor(
    private readonly forecasts: UserIndexForecastApi,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'list_user_index_forecasts',
    title: 'Listar minhas previsões',
    description:
      'Lists what the user themself expects of the CDI, the Selic, or the IPCA, saved to ' +
      'simulate with. Look here before creating one, for a forecast the user mentions by name ' +
      'or that already says the same. What the market expects is not here: simulations use it ' +
      'by default (MARKET in create_simulation), and get_curve shows its values. Read the ' +
      'steps with get_user_index_forecast.',
    effect: 'read',
    output: z.object({ items: z.array(userIndexForecastListItem) }),
  })
  async list({ index }: ListUserIndexForecastsRequest) {
    return { items: await this.forecasts.list(index) };
  }

  @InvestFlowTool({
    name: 'get_user_index_forecast',
    title: 'Ver minha previsão',
    description:
      "Reads one of the user's index forecasts: its steps, the revision " +
      'edit_user_index_forecast needs, and valuesUsed, what a simulation on it reads now. ' +
      'Published values are used up to publishedThrough even where a step says otherwise, ' +
      'then the last published value until the first step (repeated), then the steps ' +
      '(expected). Values are a rate per year for CDI and SELIC, and the change in each month ' +
      'for IPCA. Tell the user its warning. For the published values use list_index_values.',
    effect: 'read',
    output: forecastWithWarning,
  })
  async get({ userForecastId }: UserIndexForecastIdRequest) {
    return withWarning(await this.forecasts.get(userForecastId));
  }

  @InvestFlowTool({
    name: 'create_user_index_forecast',
    title: 'Criar previsão',
    description:
      'Saves what the user expects of an index from some date on, such as "the CDI falls to ' +
      '9% in July 2028", and returns its userForecastId for create_simulation ' +
      '(USER_FORECAST). Use it when the user says what they expect; when they do not, ' +
      'simulate with MARKET and create nothing. Send only the changes: the app fills in the ' +
      'published values and keeps replacing expected ones as they are published. For a ' +
      'variation of what the market expects, read the curve that followsMarket with get_curve ' +
      'and send the intervals of its forecast with the changes; for CDI and SELIC leave out ' +
      'the first one when it repeats the last published value. An IPCA value is one month: ' +
      'for a yearly inflation, send its monthly equivalent and start at the first month not ' +
      'yet published. Tell the user the values assumed, and its warning.',
    effect: 'create',
    output: pendingWorkAnswer(forecastWithWarning),
  })
  async create(request: CreateUserIndexForecastRequest) {
    const { userForecastId } = await this.forecasts.create(request);
    return this.readAfterSaving(userForecastId);
  }

  @InvestFlowTool({
    name: 'edit_user_index_forecast',
    title: 'Editar previsão',
    description:
      "Changes one of the user's index forecasts; the fields left out keep their values, but " +
      'steps are replaced as a whole. When they change, every simulation on the forecast is ' +
      'recalculated in the background: check them first with list_simulations ' +
      '(userForecastId), tell the user, and read them afterwards with get_simulation. To try ' +
      'other values without changing those, use create_user_index_forecast. ' +
      'USER_INDEX_FORECAST_REVISION_CONFLICT means it was changed elsewhere: read it again ' +
      'and confirm with the user. Tell the user its warning.',
    effect: 'change',
    output: pendingWorkAnswer(forecastWithWarning),
  })
  async edit({ userForecastId, ...changes }: EditUserIndexForecastRequest) {
    await this.forecasts.edit(userForecastId, changes);
    return this.readAfterSaving(userForecastId);
  }

  @InvestFlowTool({
    name: 'delete_user_index_forecast',
    title: 'Excluir previsão',
    description:
      "Permanently deletes one of the user's index forecasts. It cannot be undone: confirm " +
      'with the user, naming it. USER_INDEX_FORECAST_IN_USE means simulations still use it, ' +
      'and nothing was deleted: show them with list_simulations (userForecastId) and ask ' +
      'whether to move them to MARKET or another forecast with edit_simulation first.',
    effect: 'change',
    output: z.object({ deletedUserForecastId: z.string() }),
  })
  async delete({ userForecastId }: UserIndexForecastIdRequest) {
    await this.forecasts.delete(userForecastId);
    return { deletedUserForecastId: userForecastId };
  }

  private readAfterSaving(userForecastId: string) {
    return this.pendingWork.answerAfterSaving({
      reference: { userForecastId },
      readLaterWith: 'get_user_index_forecast',
      read: () => this.forecasts.get(userForecastId),
      isPending: () => false,
      toOutcome: withWarning,
    });
  }
}

// One unusual month would count for every month until the first step. Holding
// the current rate until it changes is what a CDI or Selic forecast means.
function withWarning(forecast: UserIndexForecast) {
  const { repeated } = forecast.valuesUsed;
  return {
    ...forecast,
    warning:
      forecast.index === 'IPCA' && repeated
        ? `From ${repeated.startDate} to ${repeated.endDate} the forecast repeats the last ` +
          `published IPCA, ${repeated.value} in every month, because its first step is later. ` +
          `Unless the user wants that, add a step from ${repeated.startDate} with ` +
          'edit_user_index_forecast.'
        : null,
  };
}
