import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateIndexForecastCommand,
  CreateIndexForecastOutput,
  CreateIndexForecastUseCase,
  DeleteIndexForecastCommand,
  DeleteIndexForecastUseCase,
  EditIndexForecastCommand,
  EditIndexForecastUseCase,
} from '@investflow/investment-simulator-application';
import { AppError, Result } from '@investflow/shared-domain';
import {
  CurrentUser,
  SkipTransaction,
} from '@investflow/shared-infrastructure';
import type { AuthenticatedUser } from '@investflow/shared-types';
import { GetIndexForecastQueryHandler } from '../queries/get-index-forecast.query-handler';
import { ListIndexForecastsQueryHandler } from '../queries/list-index-forecasts.query-handler';
import { CreateIndexForecastRequest } from './requests/create-index-forecast.request';
import { EditIndexForecastRequest } from './requests/edit-index-forecast.request';
import { ListIndexForecastsRequest } from './requests/list-index-forecasts.request';
import { IndexForecastIdRequest } from './requests/index-forecast-id.request';

@Controller('investment-simulator/index-forecasts')
export class IndexForecastController {
  constructor(
    private readonly createForecast: CreateIndexForecastUseCase,
    private readonly editForecast: EditIndexForecastUseCase,
    private readonly deleteForecast: DeleteIndexForecastUseCase,
    private readonly listForecasts: ListIndexForecastsQueryHandler,
    private readonly getForecast: GetIndexForecastQueryHandler,
  ) {}

  @Get()
  @SkipTransaction()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListIndexForecastsRequest,
  ) {
    return this.listForecasts.execute({ ...query, viewerId: user.userId });
  }

  @Get(':forecastId')
  @SkipTransaction()
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: IndexForecastIdRequest,
  ) {
    return this.getForecast.execute({ ...params, viewerId: user.userId });
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: CreateIndexForecastRequest,
  ): Promise<Result<CreateIndexForecastOutput, AppError>> {
    return this.createForecast.execute(
      CreateIndexForecastCommand.fromRequest(user.userId, request),
    );
  }

  @Patch(':forecastId')
  @HttpCode(HttpStatus.NO_CONTENT)
  edit(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: IndexForecastIdRequest,
    @Body() request: EditIndexForecastRequest,
  ): Promise<Result<void, AppError>> {
    return this.editForecast.execute(
      EditIndexForecastCommand.fromRequest(user.userId, params, request),
    );
  }

  @Delete(':forecastId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: IndexForecastIdRequest,
  ): Promise<Result<void, AppError>> {
    return this.deleteForecast.execute(
      DeleteIndexForecastCommand.fromRequest(user.userId, params),
    );
  }
}
