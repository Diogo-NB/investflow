import { CalendarDate, Money, ValueObject } from '@investflow/shared-domain';

// Where the values of the index come from: one of them, or neither for a fixed
// rate.
export interface IndexValuesSource {
  // The market's forecast or one of the owner's, read after the published
  // values.
  readonly forecastId: string | null;
  // A curve whose own values are read instead of the published ones.
  readonly curveId: string | null;
}

export interface InvestmentInputsProps extends IndexValuesSource {
  readonly principal: Money;
  readonly investmentDate: CalendarDate;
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

  get forecastId(): string | null {
    return this.props.forecastId;
  }

  withIndexValuesFrom({
    forecastId,
    curveId,
  }: IndexValuesSource): InvestmentInputs {
    return new InvestmentInputs({ ...this.props, forecastId, curveId });
  }

  equals(other: InvestmentInputs): boolean {
    return (
      this.principal.equals(other.principal) &&
      this.investmentDate.equals(other.investmentDate) &&
      this.curveId === other.curveId &&
      this.forecastId === other.forecastId
    );
  }
}
