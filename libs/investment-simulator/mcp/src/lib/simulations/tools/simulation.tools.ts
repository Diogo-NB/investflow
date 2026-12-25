import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { OfferApi } from '../../offers/api/offer-api';
import { SimulationApi } from '../api/simulation-api';
import {
  monthlyBalance,
  simulationPage,
  simulationRules,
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
import { toInvestmentInput } from './requests/investment.request';
import { ListSimulationsRequest } from './requests/list-simulations.request';
import { SimulationIdRequest } from './requests/simulation-id.request';
import type { SimulationTerms } from './requests/simulation-terms';

@Injectable()
export class SimulationTools {
  constructor(
    private readonly simulations: SimulationApi,
    private readonly offers: OfferApi,
    private readonly results: SimulationResultReader,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'get_simulation_rules',
    title: 'Regras de simulação',
    description:
      'Reads the rules simulations follow: the title types with how each pays income tax ' +
      'and its minimum term, the kinds of remuneration, and the IOF and income tax rates ' +
      'by term. A REGRESSIVE title type follows the brackets by term. ' +
      'FLAT_FROM_INVESTMENT_DATE (LCI and LCA) pays its rate when the investment date is ' +
      'on or after taxedFromInvestmentDate and is exempt when it is earlier. ' +
      'minimumTermMonths is null when there is none, and minimumTermMonthsWithPriceIndex ' +
      'applies to IPCA_PLUS instead. The remunerations of each title type say on which day of ' +
      'the month it matures (null for any) and its yearly custody fee, charged on the ' +
      'balance above exemptBalance. Each simulation gets that exemption in full, though it is ' +
      'one for everything the user holds in that title. Use it to explain a tax, a fee, or a rule to the user. It is ' +
      'not needed before create_simulation, which applies the rules itself.',
    effect: 'read',
    output: simulationRules,
  })
  getRules() {
    return this.simulations.getRules();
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
      'Reads one simulation: its investment, offer, index values (what the market expects, a ' +
      "forecast of the user's, or a curve), revision, and result at " +
      'maturity, gross and net of IOF, income tax, and the custody fee ' +
      'of the titles that have one. offer.scope is CATALOG when it follows ' +
      'an offer, and SIMULATION when its terms are its own, with offer.basedOn the offer they ' +
      'came from. When warning is not null, the result is not current: tell the user why. Tell ' +
      'the user what its notes say.',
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
      "Saves a simulation of an investment until its maturity, in the user's account, and " +
      'returns it with its result. It takes an offer or, for a question such as "what would a ' +
      '12% CDB return by 2028?" or "and the Tesouro IPCA+ 2032 at 7.4%?", terms of its own. No ' +
      'real investment is made. An offer that pays an index follows what the market expects ' +
      '(MARKET) unless the user says what they expect: then use create_index_forecast ' +
      'first. Tell the user what you assumed and what its notes say. To change a simulation that ' +
      'exists use edit_simulation, and to tell which of several is better use ' +
      'compare_simulations.',
    effect: 'create',
    output: pendingWorkAnswer(calculatedSimulation),
  })
  async create({ terms, investment }: CreateSimulationRequest) {
    const { simulationId } = await this.simulations.create({
      offerId: await this.saveTerms(terms),
      investment: toInvestmentInput(investment),
    });
    return this.results.readAfterSaving(simulationId);
  }

  @InvestFlowTool({
    name: 'edit_simulation',
    title: 'Editar simulação',
    description:
      'Replaces the terms and investment of a simulation, recalculates it, and returns it ' +
      'with its result. Read it with get_simulation first and send every field, keeping the ' +
      'values that do not change. If offer.scope is SIMULATION, it already has terms of its ' +
      'own: change them with edit_offer instead. SIMULATION_REVISION_CONFLICT means it was changed ' +
      'elsewhere: read it again and confirm with the user before saving over that change.',
    effect: 'change',
    output: pendingWorkAnswer(calculatedSimulation),
  })
  async edit({
    simulationId,
    revision,
    terms,
    investment,
  }: EditSimulationRequest) {
    await this.simulations.edit(simulationId, {
      revision,
      offerId: await this.saveTerms(terms),
      investment: toInvestmentInput(investment),
    });
    return this.results.readAfterSaving(simulationId);
  }

  @InvestFlowTool({
    name: 'delete_simulation',
    title: 'Excluir simulação',
    description:
      'Permanently deletes a simulation, also from the investment plans that include it. ' +
      'Its offer, curve, and forecast stay. It cannot be undone, so confirm with the user which one ' +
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

  // Own terms are saved first, one aggregate per request. If the simulation is
  // then refused, they stay unused and invisible, as after leaving own terms.
  private async saveTerms(terms: SimulationTerms): Promise<string> {
    if (terms.kind === 'OFFER') return terms.offerId;
    const { offerId } = await this.offers.createSimulationScoped({
      basedOnOfferId: terms.basedOnOfferId,
      titleType: terms.titleType,
      name: terms.name,
      issuerName: terms.issuerName,
      maturityDate: terms.maturityDate,
      redemptionTerms: terms.redemptionTerms,
      remunerationTerms: terms.remunerationTerms,
    });
    return offerId;
  }
}
