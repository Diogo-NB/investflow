import { Injectable } from '@nestjs/common';
import {
  ESimulationCalculationCauseKind,
  Simulation,
  SimulationCalculationService,
  TitleTerms,
  type SimulationTermsSource,
} from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { SimulationRepository } from '../simulation.repository';
import { SimulationPremisesService } from '../shared/simulation-premises.service';
import { CreateSimulationCommand } from './create-simulation.command';

export interface CreateSimulationOutput {
  readonly simulationId: string;
}

// The calculation itself runs after the response.
@Injectable()
export class CreateSimulationUseCase
  implements CommandHandler<CreateSimulationCommand, CreateSimulationOutput>
{
  constructor(
    private readonly simulationRepository: SimulationRepository,
    private readonly premises: SimulationPremisesService,
    private readonly calculation: SimulationCalculationService,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: CreateSimulationCommand,
  ): Promise<Result<CreateSimulationOutput, AppError>> {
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
    if (basedOnOfferId) {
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

    const simulation = Simulation.create({
      ownerId: command.ownerId,
      termsSource,
      investment,
      cause: {
        kind: ESimulationCalculationCauseKind.CREATED,
        actorId: command.ownerId,
      },
      occurredAt: this.clock.now(),
    });

    const saved = await this.simulationRepository.save(simulation);
    return saved.map(() => ({ simulationId: simulation.id }));
  }
}
