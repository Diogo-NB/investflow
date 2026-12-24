import {
  DomainError,
  EAppErrorCode,
  Money,
  ValueObject,
} from '@investflow/shared-domain';
import type { TaxAssessment } from '../taxes/tax-assessment.type';
import { BalanceEvolution } from './balance-evolution.vo';
import { InvestmentTerm } from './investment-term.vo';
import { MaturityOutcome } from './maturity-outcome.vo';

export interface InvestmentProjectionProps {
  readonly term: InvestmentTerm;
  readonly balanceEvolution: BalanceEvolution;
  readonly taxes: TaxAssessment;
}

// An investment projected to maturity, held to the end. Everything else is
// derived from the evolution of its balance and the taxes, so the gross and net
// outcomes cannot disagree with them.
export class InvestmentProjection extends ValueObject<InvestmentProjection> {
  // Before taxes: the final balance of the evolution.
  readonly gross: MaturityOutcome;
  // After IOF and income tax.
  readonly net: MaturityOutcome;

  private constructor(private readonly props: InvestmentProjectionProps) {
    super();
    const { term, balanceEvolution, taxes } = props;
    const { principal, finalGrossBalance } = balanceEvolution;
    this.gross = MaturityOutcome.of(principal, finalGrossBalance, term);
    this.net = MaturityOutcome.of(
      principal,
      finalGrossBalance.subtract(taxes.total),
      term,
    );
  }

  static create(props: InvestmentProjectionProps): InvestmentProjection {
    const { term, balanceEvolution } = props;
    if (!balanceEvolution.covers(term)) {
      throw new DomainError(
        'Os saldos não correspondem ao prazo do investimento.',
        {
          code: EAppErrorCode.INVESTMENT_SCENARIO_INVARIANT,
          kind: 'unexpected',
          metadata: {
            businessDays: term.businessDays,
            balanceBusinessDays: balanceEvolution.businessDays,
          },
        },
      );
    }
    return new InvestmentProjection({ ...props });
  }

  get principal(): Money {
    return this.props.balanceEvolution.principal;
  }

  get term(): InvestmentTerm {
    return this.props.term;
  }

  get balanceEvolution(): BalanceEvolution {
    return this.props.balanceEvolution;
  }

  get taxes(): TaxAssessment {
    return this.props.taxes;
  }

  equals(other: InvestmentProjection): boolean {
    return (
      this.term.equals(other.term) &&
      this.balanceEvolution.equals(other.balanceEvolution) &&
      this.net.equals(other.net)
    );
  }
}
