import { CalendarDate, Money, ValueObject } from '@investflow/shared-domain';

export interface InvestmentInputsProps {
  readonly principal: Money;
  readonly investmentDate: CalendarDate;
  // The market's or one of the owner's. Null for a fixed rate.
  readonly forecastId: string | null;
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

  get forecastId(): string | null {
    return this.props.forecastId;
  }

  withForecast(forecastId: string | null): InvestmentInputs {
    return new InvestmentInputs({ ...this.props, forecastId });
  }

  equals(other: InvestmentInputs): boolean {
    return (
      this.principal.equals(other.principal) &&
      this.investmentDate.equals(other.investmentDate) &&
      this.forecastId === other.forecastId
    );
  }
}
