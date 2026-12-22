import { pageOf, InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  offer,
  type redemptionTerms,
  type remunerationTerms,
  type titleType,
} from './offer.schema';

const PATH = '/investment-simulator/offers';

export const offerPage = pageOf(offer);
const createdOffer = z.object({ offerId: z.string() });

export interface OfferSearch {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly titleType?: z.infer<typeof titleType>;
  readonly origin?: 'SYSTEM' | 'OWN';
}

export interface OfferTermsInput {
  readonly name?: string | null;
  readonly issuerName?: string | null;
  readonly maturityDate: string;
  readonly redemptionTerms: z.infer<typeof redemptionTerms>;
  readonly remunerationTerms: z.infer<typeof remunerationTerms>;
}

@Injectable()
export class OfferApi {
  constructor(private readonly api: InvestFlowApi) {}

  async list(search: OfferSearch) {
    return offerPage.parse(await this.api.get(PATH, { ...search }));
  }

  async get(offerId: string) {
    return offer.parse(await this.api.get(`${PATH}/${offerId}`));
  }

  async create(
    input: OfferTermsInput & { readonly titleType: z.infer<typeof titleType> },
  ) {
    return createdOffer.parse(await this.api.post(PATH, input));
  }

  // Terms one simulation keeps for itself, never listed with the offers.
  async createSimulationScoped(
    input: OfferTermsInput & {
      readonly titleType: z.infer<typeof titleType>;
      readonly basedOnOfferId?: string;
    },
  ) {
    return createdOffer.parse(
      await this.api.post(`${PATH}/simulation-scoped`, input),
    );
  }

  async moveToCatalog(
    offerId: string,
    input: { readonly revision: number; readonly name?: string },
  ): Promise<void> {
    await this.api.post(`${PATH}/${offerId}/move-to-catalog`, input);
  }

  // Fields left out keep their values.
  async edit(
    offerId: string,
    changes: Partial<OfferTermsInput> & { readonly revision: number },
  ): Promise<void> {
    await this.api.patch(`${PATH}/${offerId}`, changes);
  }

  delete(offerId: string): Promise<void> {
    return this.api.delete(`${PATH}/${offerId}`);
  }
}
