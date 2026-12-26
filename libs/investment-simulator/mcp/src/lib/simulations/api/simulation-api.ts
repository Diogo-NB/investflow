import { InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type {
  remunerationKind,
  titleType,
  titleTerms,
} from '../../offers/api/offer.schema';
import {
  monthlyBalance,
  simulation,
  simulationRules,
  simulationPage,
  type calculationStatus,
} from './simulation.schema';

const BASE = '/investment-simulator';

const createdSimulation = z.object({ simulationId: z.string() });
const monthlyBalances = z.object({ items: z.array(monthlyBalance) });

export interface SimulationSearch {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly titleType?: z.infer<typeof titleType>;
  readonly remunerationKind?: z.infer<typeof remunerationKind>;
  readonly calculationStatus?: z.infer<typeof calculationStatus>;
  readonly offerId?: string;
  readonly forecastId?: string;
  readonly investmentPlanId?: string;
  readonly sort?: 'netAnnualReturn';
}

export type SimulationInput = (
  | { readonly offerId: string }
  | {
      readonly ownTerms: Omit<z.infer<typeof titleTerms>, 'issuerName'> & {
        readonly issuerName?: string | null;
      };
      readonly basedOnOfferId?: string | null;
    }
) & {
  readonly investment: {
    readonly principal: string;
    readonly investmentDate: string;
    readonly forecastId: string | null;
  };
};

@Injectable()
export class SimulationApi {
  constructor(private readonly api: InvestFlowApi) {}

  // The offers and forecasts it also answers are left to their own tools, which
  // can page and filter them.
  async getRules() {
    return simulationRules.parse(
      await this.api.get(`${BASE}/simulation-options`),
    );
  }

  async list(search: SimulationSearch) {
    return simulationPage.parse(
      await this.api.get(`${BASE}/simulations`, { ...search }),
    );
  }

  async get(simulationId: string) {
    return simulation.parse(
      await this.api.get(`${BASE}/simulation-workspaces/${simulationId}`),
    );
  }

  async listMonthlyBalances(simulationId: string) {
    const { items } = monthlyBalances.parse(
      await this.api.get(
        `${BASE}/simulations/${simulationId}/monthly-balances`,
      ),
    );
    return items;
  }

  async create(input: SimulationInput) {
    return createdSimulation.parse(
      await this.api.post(`${BASE}/simulations`, input),
    );
  }

  async edit(
    simulationId: string,
    input: SimulationInput & { readonly revision: number },
  ): Promise<void> {
    await this.api.patch(`${BASE}/simulations/${simulationId}`, input);
  }

  delete(simulationId: string): Promise<void> {
    return this.api.delete(`${BASE}/simulations/${simulationId}`);
  }
}
