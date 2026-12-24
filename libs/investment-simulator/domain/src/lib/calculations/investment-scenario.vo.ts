import {
  BusinessDayCalendar,
  CalendarDate,
  EAppErrorCode,
  Money,
  Result,
  ValueObject,
} from '@investflow/shared-domain';
import { Curve } from '../curves/curve.aggregate';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import type { Indexation } from '../offers/terms/indexation/indexation.vo';
import {
  FixedRateRemuneration,
  IndexedRemuneration,
  RemunerationTerms,
} from '../offers/terms/remuneration/remuneration-terms.vo';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import { ETitleType } from '../offers/title-type.enum';
import { InvestmentCalculationError } from './investment-calculation.error';

export interface InvestmentScenarioProps {
  readonly principal: Money;
  readonly investmentDate: CalendarDate;
  readonly maturityDate: CalendarDate;
  readonly titleType: ETitleType;
  readonly remuneration: RemunerationTerms;
  readonly curve: Curve | null;
}

// What the investment earns, with the curve that says how its index evolves.
export type InvestmentAccrual =
  | {
      readonly kind: 'FIXED_RATE';
      readonly remuneration: FixedRateRemuneration;
    }
  | {
      readonly kind: 'INDEXED';
      readonly remuneration: IndexedRemuneration;
      readonly indexation: Indexation;
      // Of the index of the remuneration, and not deleted.
      readonly curve: Curve;
    };

interface InvestmentScenarioState
  extends Pick<
    InvestmentScenarioProps,
    'principal' | 'investmentDate' | 'maturityDate' | 'titleType'
  > {
  readonly accrual: InvestmentAccrual;
}

// Everything one calculation depends on, independent of how it is persisted.
// It meets every rule that can be checked without the values of the curve.
export class InvestmentScenario extends ValueObject<InvestmentScenario> {
  private constructor(private readonly props: InvestmentScenarioState) {
    super();
  }

  static create(
    props: InvestmentScenarioProps,
  ): Result<InvestmentScenario, InvestmentCalculationError> {
    if (!props.principal.isPositive) {
      return Result.err(
        new InvestmentCalculationError(
          EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID,
          'O valor aplicado deve ser maior que zero.',
        ),
      );
    }
    if (props.principal.currency !== 'BRL') {
      return Result.err(
        new InvestmentCalculationError(
          EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID,
          'O valor aplicado deve estar em reais (BRL).',
          { currency: props.principal.currency },
        ),
      );
    }
    if (!props.investmentDate.isBefore(props.maturityDate)) {
      return Result.err(
        new InvestmentCalculationError(
          EAppErrorCode.INVESTMENT_PERIOD_INVALID,
          'O vencimento deve ser depois da data da aplicação.',
          {
            investmentDate: props.investmentDate.toIsoString(),
            maturityDate: props.maturityDate.toIsoString(),
          },
        ),
      );
    }
    const termError = InvestmentScenario.checkMinimumTerm(props);
    if (termError) return Result.err(termError);
    const accrual = InvestmentScenario.accrualOf(props);
    if (accrual.isErr()) return accrual;
    const dateError = InvestmentScenario.checkBusinessDays(props);
    if (dateError) return Result.err(dateError);
    const { principal, investmentDate, maturityDate, titleType } = props;
    return Result.ok(
      new InvestmentScenario({
        principal,
        investmentDate,
        maturityDate,
        titleType,
        accrual: accrual.value,
      }),
    );
  }

  get principal(): Money {
    return this.props.principal;
  }

  get investmentDate(): CalendarDate {
    return this.props.investmentDate;
  }

  get maturityDate(): CalendarDate {
    return this.props.maturityDate;
  }

  get titleType(): ETitleType {
    return this.props.titleType;
  }

  get accrual(): InvestmentAccrual {
    return this.props.accrual;
  }

  equals(other: InvestmentScenario): boolean {
    return (
      this.principal.equals(other.principal) &&
      this.investmentDate.equals(other.investmentDate) &&
      this.maturityDate.equals(other.maturityDate) &&
      this.titleType === other.titleType &&
      this.accrual.remuneration.equals(other.accrual.remuneration) &&
      this.curveId === other.curveId
    );
  }

  private get curveId(): string | null {
    return this.accrual.kind === 'INDEXED' ? this.accrual.curve.id : null;
  }

  private static checkMinimumTerm({
    titleType,
    remuneration,
    investmentDate,
    maturityDate,
  }: InvestmentScenarioProps): InvestmentCalculationError | null {
    const { months, correctedBy } = TITLE_TYPE_RULES[
      titleType
    ].minimumTerm.requirementFor(remuneration.indexationUntil(maturityDate));
    if (months === null) return null;
    const minimumMaturityDate = investmentDate.addMonths(months);
    if (!maturityDate.isBefore(minimumMaturityDate)) return null;
    return new InvestmentCalculationError(
      EAppErrorCode.INVESTMENT_TERM_TOO_SHORT,
      `${titleType}${correctedBy ? ` com ${correctedBy}` : ''} exige vencimento de ao menos ${months} meses após a aplicação (a partir de ${minimumMaturityDate.toPtBrString()}).`,
      { titleType, minimumMaturityDate: minimumMaturityDate.toIsoString() },
    );
  }

  private static checkBusinessDays({
    titleType,
    investmentDate,
    maturityDate,
  }: InvestmentScenarioProps): InvestmentCalculationError | null {
    if (!BusinessDayCalendar.isBusinessDay(investmentDate)) {
      return InvestmentCalculationError.notBusinessDay(
        'investmentDate',
        investmentDate,
      );
    }
    if (
      !TITLE_TYPE_RULES[titleType].canMatureOnNonBusinessDay &&
      !BusinessDayCalendar.isBusinessDay(maturityDate)
    ) {
      return InvestmentCalculationError.notBusinessDay(
        'maturityDate',
        maturityDate,
      );
    }
    return null;
  }

  private static accrualOf({
    remuneration,
    maturityDate,
    curve,
  }: InvestmentScenarioProps): Result<
    InvestmentAccrual,
    InvestmentCalculationError
  > {
    if (remuneration instanceof FixedRateRemuneration) {
      return curve
        ? Result.err(InvestmentScenario.incompatibleCurve(curve, null))
        : Result.ok({ kind: 'FIXED_RATE', remuneration });
    }
    const { index } = remuneration;
    if (!curve) {
      return Result.err(
        new InvestmentCalculationError(
          EAppErrorCode.INVESTMENT_CURVE_REQUIRED,
          'Escolha a curva do índice.',
          { index },
        ),
      );
    }
    if (curve.index !== index) {
      return Result.err(InvestmentScenario.incompatibleCurve(curve, index));
    }
    if (curve.deletedAt) {
      return Result.err(
        new InvestmentCalculationError(
          EAppErrorCode.INVESTMENT_CURVE_UNAVAILABLE,
          'Sem curva, escolha outra.',
          { curveId: curve.id },
        ),
      );
    }
    return Result.ok({
      kind: 'INDEXED',
      remuneration,
      indexation: remuneration.indexationUntil(maturityDate),
      curve,
    });
  }

  private static incompatibleCurve(
    curve: Curve,
    expectedIndex: EEconomicIndex | null,
  ): InvestmentCalculationError {
    return new InvestmentCalculationError(
      EAppErrorCode.INVESTMENT_CURVE_INCOMPATIBLE,
      'A curva escolhida não é do índice desta remuneração.',
      { curveId: curve.id, expectedIndex, actualIndex: curve.index },
    );
  }
}
