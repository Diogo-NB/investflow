import { InvestFlowTool } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { OfferApi, offerPage } from '../api/offer-api';
import { offer } from '../api/offer.schema';
import { CreateOfferRequest } from './requests/create-offer.request';
import { EditOfferRequest } from './requests/edit-offer.request';
import { ListOffersRequest } from './requests/list-offers.request';
import { OfferIdRequest } from './requests/offer-id.request';

@Injectable()
export class OfferTools {
  constructor(private readonly offers: OfferApi) {}

  @InvestFlowTool({
    name: 'list_offers',
    title: 'Listar ofertas',
    description:
      'Searches the fixed-income offers the user can simulate: their own and the ' +
      'read-only ones everybody sees (SYSTEM).',
    effect: 'read',
    output: offerPage,
  })
  list(request: ListOffersRequest) {
    return this.offers.list(request);
  }

  @InvestFlowTool({
    name: 'get_offer',
    title: 'Ver oferta',
    description:
      'Reads the current terms and revision of one offer. The terms a simulation keeps ' +
      'for itself (offer scope SIMULATION) are not found here; read them with ' +
      'get_simulation.',
    effect: 'read',
    output: offer,
  })
  get({ offerId }: OfferIdRequest) {
    return this.offers.get(offerId);
  }

  @InvestFlowTool({
    name: 'create_offer',
    title: 'Criar oferta',
    description:
      "Saves a fixed-income offer in the user's catalog, visible only to them, and returns " +
      'its offerId for create_simulation. Look for one with the same terms in list_offers ' +
      'first, and do not guess terms the user did not give.',
    effect: 'create',
    output: z.object({ offerId: z.string() }),
  })
  create(request: CreateOfferRequest) {
    return this.offers.create(request);
  }

  @InvestFlowTool({
    name: 'edit_offer',
    title: 'Editar oferta',
    description:
      "Changes one of the user's own offers; the fields left out keep their values. When " +
      'its maturity or remuneration changes, every simulation that uses it is recalculated ' +
      'in the background: check them first with list_simulations (offerId), tell the user, ' +
      'and read them afterwards with get_simulation. To try other terms without changing ' +
      'those, use create_offer. The title type cannot change. OFFER_REVISION_CONFLICT means ' +
      'it was changed elsewhere: read it again and confirm with the user. Every edit raises ' +
      'the revision, so read the offer again before the next one.',
    effect: 'change',
    output: z.object({ editedOfferId: z.string() }),
  })
  async edit({ offerId, ...changes }: EditOfferRequest) {
    await this.offers.edit(offerId, changes);
    return { editedOfferId: offerId };
  }

  @InvestFlowTool({
    name: 'delete_offer',
    title: 'Excluir oferta',
    description:
      "Permanently deletes one of the user's own offers. The simulations that use it stay, " +
      'but cannot be calculated until edit_simulation gives them another offer, so check ' +
      'them first with list_simulations (offerId). It cannot be undone: confirm with the ' +
      'user, naming the offer and how many simulations use it.',
    effect: 'change',
    output: z.object({ deletedOfferId: z.string() }),
  })
  async delete({ offerId }: OfferIdRequest) {
    await this.offers.delete(offerId);
    return { deletedOfferId: offerId };
  }
}
