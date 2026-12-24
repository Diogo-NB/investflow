import { InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { economicIndex } from '../../curves/api/curve.schema';
import {
  userIndexForecast,
  userIndexForecastListItem,
  type forecastStep,
} from './user-index-forecast.schema';

const PATH = '/investment-simulator/user-index-forecasts';

const savedForecast = z.object({ userForecastId: z.string() });

export interface UserIndexForecastContentInput {
  readonly name: string;
  readonly steps: readonly z.infer<typeof forecastStep>[];
}

@Injectable()
export class UserIndexForecastApi {
  constructor(private readonly api: InvestFlowApi) {}

  async list(index?: z.infer<typeof economicIndex>) {
    return z
      .array(userIndexForecastListItem)
      .parse(await this.api.get(PATH, { index }));
  }

  async get(userForecastId: string) {
    return userIndexForecast.parse(
      await this.api.get(`${PATH}/${userForecastId}`),
    );
  }

  async create(
    input: UserIndexForecastContentInput & {
      readonly index: z.infer<typeof economicIndex>;
    },
  ) {
    return savedForecast.parse(await this.api.post(PATH, input));
  }

  // Fields left out keep their values.
  async edit(
    userForecastId: string,
    changes: Partial<UserIndexForecastContentInput> & {
      readonly revision: number;
    },
  ): Promise<void> {
    await this.api.patch(`${PATH}/${userForecastId}`, changes);
  }

  delete(userForecastId: string): Promise<void> {
    return this.api.delete(`${PATH}/${userForecastId}`);
  }
}
