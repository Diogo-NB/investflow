import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
  type PendingWork,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { InvestmentPlanApi } from '../api/investment-plan-api';
import {
  investmentPlan,
  investmentPlanPage,
  type InvestmentPlan,
} from '../api/investment-plan.schema';
import { ChangePlanSimulationsRequest } from './requests/change-plan-simulations.request';
import { CreateInvestmentPlanRequest } from './requests/create-investment-plan.request';
import { EditInvestmentPlanRequest } from './requests/edit-investment-plan.request';
import { InvestmentPlanIdRequest } from './requests/investment-plan-id.request';
import { ListInvestmentPlansRequest } from './requests/list-investment-plans.request';

const calculatedPlan = investmentPlan.extend({ warnings: z.array(z.string()) });

type CalculatedPlan = z.output<typeof calculatedPlan>;

// The totals do not say which titles they add, so the plan cannot warn only when
// this happens.
const CUSTODY_FEE_LIMIT =
  'The custody fee can be too low in a plan with several Tesouro Selic simulations: each one ' +
  'gets in full an exemption that is for all of them together. Tell the user when that is the case.';

@Injectable()
export class InvestmentPlanTools {
  constructor(
    private readonly plans: InvestmentPlanApi,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'list_investment_plans',
    title: 'Listar planos de investimento',
    description:
      "Lists the user's investment plans by name. A plan groups up to 50 simulations the user " +
      'would invest in together. Use it to find a plan the user names, or, with simulationId, ' +
      'the plans a simulation is in. For the totals of a plan use get_investment_plan.',
    effect: 'read',
    output: investmentPlanPage,
  })
  list(request: ListInvestmentPlansRequest) {
    return this.plans.list(request);
  }

  @InvestFlowTool({
    name: 'get_investment_plan',
    title: 'Ver plano de investimento',
    description:
      'Reads one plan and its totals: the amount invested, taxes, custody fee, net balance and ' +
      'earnings, ' +
      'what matures in each month, and how much has daily liquidity. The totals add each ' +
      'simulation at its own maturity, without reinvesting. A plan has no rate of return of ' +
      'its own: do not calculate one, and do not say which plan is better. For its ' +
      'simulations use list_simulations (investmentPlanId). Tell the user what warnings say. ' +
      CUSTODY_FEE_LIMIT,
    effect: 'read',
    output: pendingWorkAnswer(calculatedPlan),
  })
  get({ investmentPlanId }: InvestmentPlanIdRequest) {
    return this.pendingWork.answer(this.calculationOf(investmentPlanId));
  }

  @InvestFlowTool({
    name: 'create_investment_plan',
    title: 'Criar plano de investimento',
    description:
      'Saves a plan with the simulations the user would invest in together, and returns it ' +
      'with its totals. Create the simulations first and send their ids. Simulations that ' +
      'are alternatives to each other do not belong in one plan: use compare_simulations. ' +
      'If a simulation is refused, nothing is saved. ' +
      CUSTODY_FEE_LIMIT,
    effect: 'create',
    output: pendingWorkAnswer(calculatedPlan),
  })
  async create(request: CreateInvestmentPlanRequest) {
    const { investmentPlanId } = await this.plans.create(request);
    return this.pendingWork.answerAfterSaving(
      this.calculationOf(investmentPlanId),
    );
  }

  @InvestFlowTool({
    name: 'edit_investment_plan',
    title: 'Editar plano de investimento',
    description:
      'Changes the name or description of a plan and returns it. To change which simulations ' +
      'it has, use change_plan_simulations. INVESTMENT_PLAN_REVISION_CONFLICT means it was ' +
      'changed elsewhere, also by adding or removing simulations: read it again and confirm ' +
      'with the user.',
    effect: 'change',
    output: pendingWorkAnswer(calculatedPlan),
  })
  async edit({ investmentPlanId, ...changes }: EditInvestmentPlanRequest) {
    await this.plans.edit(investmentPlanId, changes);
    return this.pendingWork.answerAfterSaving(
      this.calculationOf(investmentPlanId),
    );
  }

  @InvestFlowTool({
    name: 'change_plan_simulations',
    title: 'Alterar simulações do plano',
    description:
      'Adds simulations to a plan, removes them from it, or both, and returns the plan with ' +
      'its new totals. A removed simulation is not deleted, and one can be in several plans. ' +
      'Removals come first, to make room, and stay even if an addition is then refused. ' +
      'It is safe to repeat. INVESTMENT_PLAN_SIMULATION_LIMIT means the plan is full. ' +
      CUSTODY_FEE_LIMIT,
    effect: 'change',
    output: pendingWorkAnswer(calculatedPlan),
  })
  async changeSimulations({
    investmentPlanId,
    add,
    remove,
  }: ChangePlanSimulationsRequest) {
    // In turn: every change raises the plan's revision, so removals made at
    // once would conflict with each other.
    for (const simulationId of remove) {
      await this.plans.removeSimulation(investmentPlanId, simulationId);
    }
    if (add.length > 0) await this.plans.addSimulations(investmentPlanId, add);
    return this.pendingWork.answerAfterSaving(
      this.calculationOf(investmentPlanId),
    );
  }

  @InvestFlowTool({
    name: 'delete_investment_plan',
    title: 'Excluir plano de investimento',
    description:
      'Permanently deletes a plan. Its simulations stay in the account. It cannot be undone: ' +
      'confirm with the user first, naming the plan and how many simulations it has.',
    effect: 'change',
    output: z.object({ deletedInvestmentPlanId: z.string() }),
  })
  async delete({ investmentPlanId }: InvestmentPlanIdRequest) {
    await this.plans.delete(investmentPlanId);
    return { deletedInvestmentPlanId: investmentPlanId };
  }

  private calculationOf(
    investmentPlanId: string,
  ): PendingWork<InvestmentPlan, CalculatedPlan> {
    return {
      reference: { investmentPlanId },
      readLaterWith: 'get_investment_plan',
      read: () => this.plans.get(investmentPlanId),
      // An outdated result may have no calculation coming, so only those
      // under way are waited for.
      isPending: ({ status }) => status.calculatingCount > 0,
      toOutcome: (plan) => ({ warnings: planWarnings(plan), ...plan }),
    };
  }
}

function planWarnings({ status, totals }: InvestmentPlan): string[] {
  const warnings: string[] = [];
  if (!status.isSettled) warnings.push('The totals are provisional.');
  if (status.calculatingCount > 0) {
    warnings.push(`Being calculated: ${status.calculatingCount}.`);
  }
  if (status.outdatedResultCount > 0) {
    warnings.push(
      `With an outdated result: ${status.outdatedResultCount}. It may be recalculated in a ` +
        'few seconds; read the plan again.',
    );
  }
  if (status.pendingIssueCount > 0) {
    warnings.push(
      `That could not be calculated: ${status.pendingIssueCount}. Find them with ` +
        'list_simulations (investmentPlanId).',
    );
  }
  if (totals && totals.excludedSimulationCount > 0) {
    warnings.push(
      `Without a result, and left out of the totals: ${totals.excludedSimulationCount}.`,
    );
  }
  return warnings;
}
