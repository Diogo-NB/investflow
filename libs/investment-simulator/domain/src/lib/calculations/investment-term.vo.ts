import {
  BusinessDayCalendar,
  CalendarDate,
  DomainError,
  EAppErrorCode,
  ValueObject,
} from '@investflow/shared-domain';

export interface InvestmentTermProps {
  readonly investmentDate: CalendarDate;
  readonly maturityDate: CalendarDate;
  // Business days from the investment date (excluded) to payment (included),
  // one per accrual period.
  readonly businessDays: number;
}

// The period an investment is held, in the two counts the rules use: business
// days for interest and returns, calendar days for taxes.
export class InvestmentTerm extends ValueObject<InvestmentTerm> {
  // When the money arrives: maturity, or the next business day when maturity is
  // not one. The balance earns nothing in between.
  readonly paymentDate: CalendarDate;

  private constructor(private readonly props: InvestmentTermProps) {
    super();
    this.paymentDate = BusinessDayCalendar.businessDayOnOrAfter(
      props.maturityDate,
    );
  }

  static of(props: InvestmentTermProps): InvestmentTerm {
    const { investmentDate, maturityDate, businessDays } = props;
    if (
      !investmentDate.isBefore(maturityDate) ||
      !Number.isInteger(businessDays) ||
      businessDays < 1 ||
      businessDays > investmentDate.daysUntil(maturityDate)
    ) {
      throw new DomainError('O prazo do investimento é inconsistente.', {
        code: EAppErrorCode.INVESTMENT_SCENARIO_INVARIANT,
        kind: 'unexpected',
        metadata: {
          investmentDate: investmentDate.toIsoString(),
          maturityDate: maturityDate.toIsoString(),
          businessDays,
        },
      });
    }
    return new InvestmentTerm({ ...props });
  }

  get investmentDate(): CalendarDate {
    return this.props.investmentDate;
  }

  get maturityDate(): CalendarDate {
    return this.props.maturityDate;
  }

  get businessDays(): number {
    return this.props.businessDays;
  }

  // The holding period for IOF and income tax: the investment date is not
  // counted and the payment date is.
  get calendarDays(): number {
    return this.investmentDate.daysUntil(this.paymentDate);
  }

  equals(other: InvestmentTerm): boolean {
    return (
      this.investmentDate.equals(other.investmentDate) &&
      this.maturityDate.equals(other.maturityDate) &&
      this.businessDays === other.businessDays
    );
  }
}
