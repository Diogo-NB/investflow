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
  CreateUserIndexForecastCommand,
  CreateUserIndexForecastOutput,
  CreateUserIndexForecastUseCase,
  DeleteUserIndexForecastCommand,
  DeleteUserIndexForecastUseCase,
  EditUserIndexForecastCommand,
  EditUserIndexForecastUseCase,
} from '@investflow/investment-simulator-application';
import { AppError, Result } from '@investflow/shared-domain';
import {
  CurrentUser,
  SkipTransaction,
} from '@investflow/shared-infrastructure';
import type { AuthenticatedUser } from '@investflow/shared-types';
import { GetUserIndexForecastQueryHandler } from '../queries/get-user-index-forecast.query-handler';
import { ListUserIndexForecastsQueryHandler } from '../queries/list-user-index-forecasts.query-handler';
import { CreateUserIndexForecastRequest } from './requests/create-user-index-forecast.request';
import { EditUserIndexForecastRequest } from './requests/edit-user-index-forecast.request';
import { ListUserIndexForecastsRequest } from './requests/list-user-index-forecasts.request';
import { UserIndexForecastIdRequest } from './requests/user-index-forecast-id.request';

@Controller('investment-simulator/user-index-forecasts')
export class UserIndexForecastController {
  constructor(
    private readonly createForecast: CreateUserIndexForecastUseCase,
    private readonly editForecast: EditUserIndexForecastUseCase,
    private readonly deleteForecast: DeleteUserIndexForecastUseCase,
    private readonly listForecasts: ListUserIndexForecastsQueryHandler,
    private readonly getForecast: GetUserIndexForecastQueryHandler,
  ) {}

  @Get()
  @SkipTransaction()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListUserIndexForecastsRequest,
  ) {
    return this.listForecasts.execute({ ...query, ownerId: user.userId });
  }

  @Get(':userForecastId')
  @SkipTransaction()
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: UserIndexForecastIdRequest,
  ) {
    return this.getForecast.execute({ ...params, ownerId: user.userId });
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: CreateUserIndexForecastRequest,
  ): Promise<Result<CreateUserIndexForecastOutput, AppError>> {
    return this.createForecast.execute(
      CreateUserIndexForecastCommand.fromRequest(user.userId, request),
    );
  }

  @Patch(':userForecastId')
  @HttpCode(HttpStatus.NO_CONTENT)
  edit(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: UserIndexForecastIdRequest,
    @Body() request: EditUserIndexForecastRequest,
  ): Promise<Result<void, AppError>> {
    return this.editForecast.execute(
      EditUserIndexForecastCommand.fromRequest(user.userId, params, request),
    );
  }

  @Delete(':userForecastId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: UserIndexForecastIdRequest,
  ): Promise<Result<void, AppError>> {
    return this.deleteForecast.execute(
      DeleteUserIndexForecastCommand.fromRequest(user.userId, params),
    );
  }
}
