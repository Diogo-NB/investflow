import { Injectable } from '@nestjs/common';
import { InvestmentPlan } from '@investflow/investment-simulator-domain';
import { CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { SimulationNotFoundError } from '../../simulations/simulation-not-found.error';
import { SimulationRepository } from '../../simulations/simulation.repository';
import { InvestmentPlanRepository } from '../investment-plan.repository';
import { CreateInvestmentPlanCommand } from './create-investment-plan.command';

export interface CreateInvestmentPlanOutput {
  readonly investmentPlanId: string;
}

// Changes only the plan; the simulations are only checked to be the owner's
// and live.
@Injectable()
export class CreateInvestmentPlanUseCase
  implements
    CommandHandler<CreateInvestmentPlanCommand, CreateInvestmentPlanOutput>
{
  constructor(
    private readonly plans: InvestmentPlanRepository,
    private readonly simulations: SimulationRepository,
  ) {}

  async execute(
    command: CreateInvestmentPlanCommand,
  ): Promise<Result<CreateInvestmentPlanOutput, AppError>> {
    const plan = InvestmentPlan.create({
      ownerId: command.ownerId,
      name: command.name,
      description: command.description,
    });
    if (plan.isErr()) return plan;
    if (command.simulationIds.length > 0) {
      const owned = await this.simulations.findIdsOwnedBy(
        command.ownerId,
        command.simulationIds,
      );
      if (owned.isErr()) return owned;
      const missing = command.simulationIds.find(
        (id) => !owned.value.includes(id),
      );
      if (missing) return Result.err(new SimulationNotFoundError(missing));
      const added = plan.value.addSimulations(command.simulationIds);
      if (added.isErr()) return added;
    }

    const saved = await this.plans.save(plan.value);
    return saved.map(() => ({ investmentPlanId: plan.value.id }));
  }
}
