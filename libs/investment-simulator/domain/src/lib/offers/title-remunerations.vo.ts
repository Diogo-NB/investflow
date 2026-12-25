import { ValueObject } from '@investflow/shared-domain';
import type { CustodyFeePolicy } from '../custody/custody-fee-policy.domain-service';
import { EEconomicIndex } from '../index-histories/economic-index.enum';
import {
  EIndexedRemunerationForm,
  IndexedRemuneration,
  type RemunerationBasis,
  type RemunerationTerms,
} from './terms/remuneration/remuneration-terms.vo';

export interface TitleRemunerationRule {
  readonly basis: RemunerationBasis;
  // Every title with this remuneration matures on this day of the month; null
  // for any day.
  readonly maturityDay: number | null;
  // Null when keeping the title costs nothing.
  readonly custodyFee: CustodyFeePolicy | null;
}

// The remunerations a type of title is sold with, and the rules that depend on
// which one it pays.
export class TitleRemunerations extends ValueObject<TitleRemunerations> {
  private constructor(readonly rules: readonly TitleRemunerationRule[]) {
    super();
  }

  static of(rules: readonly TitleRemunerationRule[]): TitleRemunerations {
    return new TitleRemunerations([...rules]);
  }

  // Every remuneration a title can pay, maturing on any day, with no custody
  // fee.
  static unrestricted(): TitleRemunerations {
    const bases: readonly RemunerationBasis[] = [
      null,
      ...Object.values(EEconomicIndex).flatMap((index) =>
        Object.values(EIndexedRemunerationForm)
          .filter((form) => IndexedRemuneration.isContractable(index, form))
          .map((form) => ({ index, form })),
      ),
    ];
    return new TitleRemunerations(
      bases.map((basis) => ({ basis, maturityDay: null, custodyFee: null })),
    );
  }

  // Null when the title is not sold with this remuneration.
  ruleFor({ basis }: RemunerationTerms): TitleRemunerationRule | null {
    return this.rules.find((rule) => sameBasis(rule.basis, basis)) ?? null;
  }

  equals(other: TitleRemunerations): boolean {
    return (
      this.rules.length === other.rules.length &&
      this.rules.every((rule, index) => {
        const theirs = other.rules[index];
        return (
          sameBasis(rule.basis, theirs.basis) &&
          rule.maturityDay === theirs.maturityDay &&
          rule.custodyFee === theirs.custodyFee
        );
      })
    );
  }
}

function sameBasis(a: RemunerationBasis, b: RemunerationBasis): boolean {
  return a?.index === b?.index && a?.form === b?.form;
}
