import {
  InvestmentInputs,
  RedemptionTerms,
  TitleTerms,
  type SimulationTermsSource,
  type TitleTermsNotAllowedError,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Money, Result } from '@investflow/shared-domain';
import { RemunerationCodec } from '../../offers/shared/remuneration-codec';
import {
  CreateSimulationCommandInput,
  InvestmentCommandInput,
} from '../shared/simulation-command-input.type';

export class CreateSimulationCommand {
  private constructor(
    private readonly props: {
      readonly ownerId: string;
      readonly termsSource: Result<
        SimulationTermsSource,
        TitleTermsNotAllowedError
      >;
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

  static toTermsSource({
    offerId,
    ownTerms,
    basedOnOfferId,
  }: CreateSimulationCommandInput): Result<
    SimulationTermsSource,
    TitleTermsNotAllowedError
  > {
    if (offerId !== undefined) {
      return Result.ok({ offerId, ownTerms: null, basedOnOfferId: null });
    }
    if (!ownTerms)
      throw new Error(
        'A validated simulation request must specify a terms source',
      );
    return TitleTerms.create({
      titleType: ownTerms.titleType,
      issuerName: ownTerms.issuerName ?? null,
      maturityDate: CalendarDate.of(ownTerms.maturityDate),
      redemptionTerms: RedemptionTerms.create(ownTerms.redemptionTerms.kind),
      remunerationTerms: RemunerationCodec.decode(ownTerms.remunerationTerms),
    }).map((terms) => ({
      offerId: null,
      ownTerms: terms,
      basedOnOfferId: basedOnOfferId ?? null,
    }));
  }

  static toInvestment(investment: InvestmentCommandInput): InvestmentInputs {
    return InvestmentInputs.create({
      principal: Money.of(investment.principal),
      investmentDate: CalendarDate.of(investment.investmentDate),
      forecastId: investment.forecastId ?? null,
    });
  }
}
