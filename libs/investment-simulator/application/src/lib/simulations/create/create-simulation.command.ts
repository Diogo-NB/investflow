import {
  InvestmentInputs,
  RedemptionTerms,
  type TitleTermsProps,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Money } from '@investflow/shared-domain';
import { RemunerationCodec } from '../../offers/shared/remuneration-codec';
import {
  CreateSimulationCommandInput,
  InvestmentCommandInput,
} from '../shared/simulation-command-input.type';

type SimulationTermsInput =
  | {
      readonly offerId: string;
      readonly ownTerms: null;
      readonly basedOnOfferId: null;
    }
  | {
      readonly offerId: null;
      readonly ownTerms: TitleTermsProps;
      readonly basedOnOfferId: string | null;
    };

export class CreateSimulationCommand {
  private constructor(
    private readonly props: {
      readonly ownerId: string;
      readonly termsSource: SimulationTermsInput;
      readonly investment: InvestmentInputs;
    },
  ) {}

  get ownerId() {
    return this.props.ownerId;
  }
  get termsSource() {
    return this.props.termsSource;
  }
  get investment() {
    return this.props.investment;
  }

  static fromRequest(
    ownerId: string,
    request: CreateSimulationCommandInput,
  ): CreateSimulationCommand {
    return new CreateSimulationCommand({
      ownerId,
      termsSource: CreateSimulationCommand.toTermsSource(request),
      investment: CreateSimulationCommand.toInvestment(request.investment),
    });
  }

  private static toTermsSource({
    offerId,
    ownTerms,
    basedOnOfferId,
  }: CreateSimulationCommandInput): SimulationTermsInput {
    if (offerId !== undefined) {
      return { offerId, ownTerms: null, basedOnOfferId: null };
    }
    if (!ownTerms)
      throw new Error(
        'A validated simulation request must specify a terms source',
      );
    return {
      offerId: null,
      basedOnOfferId: basedOnOfferId ?? null,
      ownTerms: {
        titleType: ownTerms.titleType,
        issuerName: ownTerms.issuerName ?? null,
        maturityDate: CalendarDate.of(ownTerms.maturityDate),
        redemptionTerms: RedemptionTerms.create(ownTerms.redemptionTerms.kind),
        remunerationTerms: RemunerationCodec.decode(ownTerms.remunerationTerms),
      },
    };
  }

  private static toInvestment(
    investment: InvestmentCommandInput,
  ): InvestmentInputs {
    return InvestmentInputs.create({
      principal: Money.of(investment.principal),
      investmentDate: CalendarDate.of(investment.investmentDate),
      forecastId: investment.forecastId ?? null,
    });
  }
}
