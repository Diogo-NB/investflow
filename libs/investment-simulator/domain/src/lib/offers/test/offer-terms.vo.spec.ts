import { CalendarDate, EAppErrorCode } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { OfferTerms, OfferTermsProps } from '../offer-terms.vo';
import {
  fixedRate,
  indexPlus,
  percentageOf,
} from '../terms/remuneration/test/remuneration-fixture';
import { ETitleType } from '../title-type.enum';

const { CDI, IPCA } = EEconomicIndex;

const bond = (overrides: Partial<OfferTermsProps> = {}): OfferTermsProps => ({
  titleType: ETitleType.TREASURY_BOND,
  maturityDate: CalendarDate.of('2032-08-15'),
  remuneration: indexPlus(IPCA, '0.0743'),
  ...overrides,
});

describe('OfferTerms', () => {
  it('refuses a remuneration the title is not sold with', () => {
    const { error } = OfferTerms.create(
      bond({ remuneration: percentageOf(CDI, '1.10') }),
    );

    expect(error.code).toBe(EAppErrorCode.OFFER_REMUNERATION_NOT_ALLOWED);
    expect(error.metadata).toEqual({ titleType: ETitleType.TREASURY_BOND });
  });

  it('refuses a maturity on a day the title never matures', () => {
    const { error } = OfferTerms.create(
      bond({ maturityDate: CalendarDate.of('2032-08-16') }),
    );

    expect(error.code).toBe(EAppErrorCode.OFFER_MATURITY_DAY_NOT_ALLOWED);
    expect(error.metadata).toEqual({
      titleType: ETitleType.TREASURY_BOND,
      maturityDay: 15,
    });
  });

  it('accepts any maturity for a title sold on any day', () => {
    const terms = bond({
      titleType: ETitleType.CDB,
      maturityDate: CalendarDate.of('2032-08-16'),
      remuneration: percentageOf(CDI, '1.10'),
    });

    expect(OfferTerms.create(terms).value).toMatchObject(terms);
  });

  it('restores stored terms the title is no longer sold on', () => {
    const terms = bond({ remuneration: percentageOf(CDI, '1.10') });

    expect(OfferTerms.reconstitute(terms)).toMatchObject(terms);
  });

  it('compares the title, the maturity, and the remuneration', () => {
    const terms = OfferTerms.reconstitute(bond());

    expect(
      terms.equals(
        OfferTerms.reconstitute(
          bond({ remuneration: indexPlus(IPCA, '0.07430') }),
        ),
      ),
    ).toBe(true);
    for (const difference of [
      { titleType: ETitleType.CDB },
      { maturityDate: CalendarDate.of('2035-08-15') },
      { remuneration: fixedRate('0.0743') },
    ]) {
      expect(terms.equals(OfferTerms.reconstitute(bond(difference)))).toBe(
        false,
      );
    }
  });
});
