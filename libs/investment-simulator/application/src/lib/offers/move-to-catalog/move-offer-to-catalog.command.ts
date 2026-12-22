import { MoveOfferToCatalogCommandInput } from '../shared/offer-command-input.type';

export class MoveOfferToCatalogCommand {
  private constructor(
    readonly actorId: string,
    readonly offerId: string,
    readonly revision: number,
    // Undefined keeps the name the terms have.
    readonly name?: string | null,
  ) {}

  static fromRequest(
    actorId: string,
    offerId: string,
    request: MoveOfferToCatalogCommandInput,
  ): MoveOfferToCatalogCommand {
    return new MoveOfferToCatalogCommand(
      actorId,
      offerId,
      request.revision,
      request.name,
    );
  }
}
