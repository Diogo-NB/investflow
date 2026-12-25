import { InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { economicIndex } from '../../index-histories/api/index-history.schema';
import {
  indexForecast,
  indexForecastListItem,
  type forecastStep,
} from './index-forecast.schema';

const PATH = '/investment-simulator/index-forecasts';

const savedForecast = z.object({ forecastId: z.string() });

export interface IndexForecastContentInput {
  readonly name: string;
  readonly steps: readonly z.infer<typeof forecastStep>[];
}

@Injectable()
export class IndexForecastApi {
  constructor(private readonly api: InvestFlowApi) {}

  async list(index?: z.infer<typeof economicIndex>) {
    return z
      .array(indexForecastListItem)
      .parse(await this.api.get(PATH, { index }));
  }

  async get(forecastId: string) {
    return indexForecast.parse(await this.api.get(`${PATH}/${forecastId}`));
  }

  async create(
    input: IndexForecastContentInput & {
      readonly index: z.infer<typeof economicIndex>;
    },
  ) {
    return savedForecast.parse(await this.api.post(PATH, input));
  }

  // Fields left out keep their values.
  async edit(
    forecastId: string,
    changes: Partial<IndexForecastContentInput> & {
      readonly revision: number;
    },
  ): Promise<void> {
    await this.api.patch(`${PATH}/${forecastId}`, changes);
  }

  delete(forecastId: string): Promise<void> {
    return this.api.delete(`${PATH}/${forecastId}`);
  }
}
