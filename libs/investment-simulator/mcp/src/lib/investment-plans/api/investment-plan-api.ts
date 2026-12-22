import { InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { investmentPlan, investmentPlanPage } from './investment-plan.schema';

const PATH = '/investment-simulator/investment-plans';

const createdPlan = z.object({ investmentPlanId: z.string() });

export interface InvestmentPlanSearch {
  readonly page: number;
  readonly pageSize: number;
  readonly simulationId?: string;
}

export interface InvestmentPlanDetailsInput {
  readonly name: string;
  readonly description?: string | null;
}

@Injectable()
export class InvestmentPlanApi {
  constructor(private readonly api: InvestFlowApi) {}

  async list(search: InvestmentPlanSearch) {
    return investmentPlanPage.parse(await this.api.get(PATH, { ...search }));
  }

  async get(investmentPlanId: string) {
    return investmentPlan.parse(
      await this.api.get(`${PATH}/${investmentPlanId}`),
    );
  }

  async create(
    input: InvestmentPlanDetailsInput & {
      readonly simulationIds?: readonly string[];
    },
  ) {
    return createdPlan.parse(await this.api.post(PATH, input));
  }

  // Fields left out keep their values.
  async edit(
    investmentPlanId: string,
    changes: Partial<InvestmentPlanDetailsInput> & {
      readonly revision: number;
    },
  ): Promise<void> {
    await this.api.patch(`${PATH}/${investmentPlanId}`, changes);
  }

  // Safe to repeat: simulations already in the plan are ignored.
  async addSimulations(
    investmentPlanId: string,
    simulationIds: readonly string[],
  ): Promise<void> {
    await this.api.post(`${PATH}/${investmentPlanId}/simulations`, {
      simulationIds,
    });
  }

  // Safe to repeat: a simulation outside the plan changes nothing.
  removeSimulation(
    investmentPlanId: string,
    simulationId: string,
  ): Promise<void> {
    return this.api.delete(
      `${PATH}/${investmentPlanId}/simulations/${simulationId}`,
    );
  }

  delete(investmentPlanId: string): Promise<void> {
    return this.api.delete(`${PATH}/${investmentPlanId}`);
  }
}
