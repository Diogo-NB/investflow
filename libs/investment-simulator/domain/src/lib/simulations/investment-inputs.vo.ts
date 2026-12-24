import { CalendarDate, Money, ValueObject } from '@investflow/shared-domain';

export interface InvestmentInputsProps {
  readonly principal: Money;
  readonly investmentDate: CalendarDate;
  // The curve with the values of the index; null for fixed rates. With a user's
  // forecast, only what it publishes is read.
  readonly curveId: string | null;
  // What the user expects after the published values; null to follow the curve.
  readonly userForecastId: string | null;
}

export class InvestmentInputs extends ValueObject<InvestmentInputs> {
  private constructor(private readonly props: InvestmentInputsProps) {
    super();
  }

  static create(props: InvestmentInputsProps): InvestmentInputs {
    return new InvestmentInputs({ ...props });
  }

  get principal(): Money {
    return this.props.principal;
  }

  get investmentDate(): CalendarDate {
    return this.props.investmentDate;
  }

  get curveId(): string | null {
    return this.props.curveId;
  }

  get userForecastId(): string | null {
    return this.props.userForecastId;
  }

  readingCurve(curveId: string | null): InvestmentInputs {
    return new InvestmentInputs({ ...this.props, curveId });
  }

  equals(other: InvestmentInputs): boolean {
    return (
      this.principal.equals(other.principal) &&
      this.investmentDate.equals(other.investmentDate) &&
      this.curveId === other.curveId &&
      this.userForecastId === other.userForecastId
    );
  }
}
