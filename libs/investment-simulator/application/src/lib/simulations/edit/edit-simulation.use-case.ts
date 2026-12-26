import { Injectable } from '@nestjs/common';
import {
  ESimulationCalculationCauseKind,
  SimulationCalculationService,
  TitleTerms,
  type SimulationTermsSource,
} from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { SimulationRepository } from '../simulation.repository';
import { SimulationPremisesService } from '../shared/simulation-premises.service';
import { EditSimulationCommand } from './edit-simulation.command';

export interface EditSimulationOutput {
  readonly revision: number;
}

// Saving always queues a calculation, so the result follows the current
// premises even when nothing changed.
@Injectable()
export class EditSimulationUseCase
  implements CommandHandler<EditSimulationCommand, EditSimulationOutput>
{
  constructor(
    private readonly simulationRepository: SimulationRepository,
    private readonly premises: SimulationPremisesService,
    private readonly calculation: SimulationCalculationService,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: EditSimulationCommand,
  ): Promise<Result<EditSimulationOutput, AppError>> {
    const found = await this.simulationRepository.findOwned(
      command.simulationId,
      command.ownerId,
    );
    if (found.isErr()) return found;
    const current = found.value.assertRevision(command.revision);
    if (current.isErr()) return current;

    const source = command.termsSource;
    let termsSource: SimulationTermsSource;
    if (source.ownTerms) {
      const terms = TitleTerms.create(source.ownTerms);
      if (terms.isErr()) return terms;
      termsSource = {
        offerId: null,
        ownTerms: terms.value,
        basedOnOfferId: source.basedOnOfferId,
      };
    } else {
      termsSource = {
        offerId: source.offerId,
        ownTerms: null,
        basedOnOfferId: null,
      };
    }
    const { basedOnOfferId } = termsSource;
    if (basedOnOfferId && !current.value.isBasedOn(basedOnOfferId)) {
      const base = await this.premises.findVisibleOffer(
        command.ownerId,
        basedOnOfferId,
      );
      if (base.isErr()) return base;
    }

    const premises = await this.premises.resolve({
      ownerId: command.ownerId,
      termsSource,
      forecastId: command.investment.forecastId,
    });
    if (premises.isErr()) return premises;
    const investment = command.investment.withForecast(
      premises.value.indexValues?.forecast.id ?? null,
    );
    const valid = this.calculation.validate(investment, premises.value);
    if (valid.isErr()) return valid;

    const edited = current.value.edit({
      termsSource,
      investment,
      cause: {
        kind: ESimulationCalculationCauseKind.SIMULATION_EDITED,
        actorId: command.ownerId,
      },
      occurredAt: this.clock.now(),
    });
    if (edited.isErr()) return edited;

    const saved = await this.simulationRepository.save(edited.value);
    return saved.map(() => ({ revision: edited.value.revision }));
  }
}
