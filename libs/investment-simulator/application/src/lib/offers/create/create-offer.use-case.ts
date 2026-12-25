import { Injectable } from '@nestjs/common';
import { Offer, TitleTerms } from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { OfferRepository } from '../offer.repository';
import { CreateOfferCommand } from './create-offer.command';

export interface CreateOfferOutput {
  readonly offerId: string;
}

@Injectable()
export class CreateOfferUseCase
  implements CommandHandler<CreateOfferCommand, CreateOfferOutput>
{
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: CreateOfferCommand,
  ): Promise<Result<CreateOfferOutput, AppError>> {
    const terms = TitleTerms.create({
      titleType: command.titleType,
      issuerName: command.issuerName ?? null,
      maturityDate: command.maturityDate,
      redemptionTerms: command.redemptionTerms,
      remunerationTerms: command.remunerationTerms,
    });
    if (terms.isErr()) return terms;
    const offer = Offer.create({
      ownerId: command.actorId,
      name: command.name,
      terms: terms.value,
      occurredAt: this.clock.now(),
    });
    const saved = await this.offerRepository.save(offer);
    return saved.map(() => ({ offerId: offer.id }));
  }
}
