import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { SimulationApi } from '../api/simulation-api';
import {
  monthlyBalance,
  simulationOptions,
  simulationPage,
} from '../api/simulation.schema';
import {
  isCalculationPending,
  outdatedResultWarning,
} from '../calculation/simulation-calculation';
import {
  calculatedSimulation,
  SimulationResultReader,
} from '../calculation/simulation-result-reader';
import { CreateSimulationRequest } from './requests/create-simulation.request';
import { EditSimulationRequest } from './requests/edit-simulation.request';
import { ListSimulationsRequest } from './requests/list-simulations.request';
import { SimulationIdRequest } from './requests/simulation-id.request';

@Injectable()
export class SimulationTools {
  constructor(
    private readonly simulations: SimulationApi,
    private readonly results: SimulationResultReader,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'get_simulation_options',
    title: 'Opções de simulação',
    description:
      'Lists what the user can simulate in InvestFlow, a Brazilian fixed-income simulator: ' +
      'the offers and index curves visible to them, the supported title and remuneration ' +
      'types, and the IOF and income tax rules. An offer or remuneration with an ' +
      'unsupportedReason cannot be simulated.',
    effect: 'read',
    output: simulationOptions,
  })
  getOptions() {
    return this.simulations.getOptions();
  }

  @InvestFlowTool({
    name: 'list_simulations',
    title: 'Listar simulações',
    description:
      "Searches the user's saved simulations, newest first, with their terms, net balance " +
      'at maturity, and net annual return. When isSettled is false, read the simulation ' +
      'with get_simulation before quoting its result.',
    effect: 'read',
    output: simulationPage,
  })
  list(request: ListSimulationsRequest) {
    return this.simulations.list(request);
  }

  @InvestFlowTool({
    name: 'get_simulation',
    title: 'Ver simulação',
    description:
      'Reads one simulation: its investment, offer, curve, revision, and result at ' +
      'maturity, gross and net of IOF and income tax.',
    effect: 'read',
    output: pendingWorkAnswer(calculatedSimulation),
  })
  get({ simulationId }: SimulationIdRequest) {
    return this.results.read(simulationId);
  }

  @InvestFlowTool({
    name: 'create_simulation',
    title: 'Criar simulação',
    description:
      "Saves a simulation of investing in an offer until its maturity, in the user's " +
      'account, and returns it with its result. To change one that exists, use ' +
      'edit_simulation. No real investment is made.',
    effect: 'create',
    output: pendingWorkAnswer(calculatedSimulation),
  })
  async create(request: CreateSimulationRequest) {
    const { simulationId } = await this.simulations.create(request);
    return this.results.readAfterSaving(simulationId);
  }

  @InvestFlowTool({
    name: 'edit_simulation',
    title: 'Editar simulação',
    description:
      'Replaces the offer and investment of a simulation, recalculates it, and returns it ' +
      'with its result. Read it with get_simulation first and send every field, keeping the ' +
      'values that do not change. SIMULATION_REVISION_CONFLICT means it was changed ' +
      'elsewhere: read it again and confirm with the user before saving over that change.',
    effect: 'change',
    output: pendingWorkAnswer(calculatedSimulation),
  })
  async edit({ simulationId, ...changes }: EditSimulationRequest) {
    await this.simulations.edit(simulationId, changes);
    return this.results.readAfterSaving(simulationId);
  }

  @InvestFlowTool({
    name: 'delete_simulation',
    title: 'Excluir simulação',
    description:
      'Permanently deletes a simulation, also from the investment plans that include it. ' +
      'Its offer and curve stay. It cannot be undone, so confirm with the user which one ' +
      'first.',
    effect: 'change',
    output: z.object({ deletedSimulationId: z.string() }),
  })
  async delete({ simulationId }: SimulationIdRequest) {
    await this.simulations.delete(simulationId);
    return { deletedSimulationId: simulationId };
  }

  @InvestFlowTool({
    name: 'list_monthly_balances',
    title: 'Evolução mensal da simulação',
    description:
      'Lists how a simulation grows month by month until maturity: gross earnings of the ' +
      'month, accumulated, and closing balance, all before taxes. For amounts net of taxes ' +
      'use get_simulation.',
    effect: 'read',
    output: pendingWorkAnswer(
      z.object({
        warning: calculatedSimulation.shape.warning,
        months: z.array(monthlyBalance),
      }),
    ),
  })
  listMonthlyBalances({ simulationId }: SimulationIdRequest) {
    return this.pendingWork.answer({
      reference: { simulationId },
      readLaterWith: 'list_monthly_balances',
      // The balances do not say whether they are current; the simulation does.
      read: () => this.simulations.get(simulationId),
      isPending: isCalculationPending,
      toOutcome: async (simulation) => ({
        warning: outdatedResultWarning(simulation),
        months: await this.simulations.listMonthlyBalances(simulationId),
      }),
    });
  }
}
