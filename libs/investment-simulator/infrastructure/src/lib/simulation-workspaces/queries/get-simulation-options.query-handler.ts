import { Injectable } from '@nestjs/common';
import {
  RemunerationCodec,
  RemunerationKind,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  INCOME_TAX_BRACKETS,
  IOF_DAILY_RATES,
  IOF_EXEMPT_FROM_CALENDAR_DAYS,
  TITLE_TYPE_RULES,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  CurveSummary,
  curveSummaryOrder,
  curveSummarySelect,
  toCurveSummary,
  visibleCurveWhere,
} from '../../curves/queries/curve-projection';
import {
  OfferSummary,
  offerSummaryOrder,
  offerSummarySelect,
  toOfferSummary,
  catalogOfferWhere,
} from '../../offers/queries/offer-projection';
import { SimulationWorkspaceQueryError } from './simulation-workspace-query.error';

export interface GetSimulationOptionsQuery {
  readonly viewerId: string;
}

type TitleType = 'CDB' | 'LCI' | 'LCA';

// REGRESSIVE follows taxRules.incomeTax.brackets. The flat rate applies to
// investments from the date on; earlier ones are exempt.
type TitleTypeIncomeTax =
  | { readonly kind: 'REGRESSIVE' }
  | {
      readonly kind: 'FLAT_FROM_INVESTMENT_DATE';
      readonly rate: string;
      readonly taxedFromInvestmentDate: string;
    };

export interface GetSimulationOptionsOutput {
  readonly titleTypes: readonly {
    readonly titleType: TitleType;
    readonly incomeTax: TitleTypeIncomeTax;
    // Null without a minimum.
    readonly minimumTermMonths: number | null;
    // For the remunerations a price index updates, such as IPCA_PLUS.
    readonly minimumTermMonthsWithPriceIndex: number | null;
  }[];
  readonly remunerations: readonly {
    readonly kind: RemunerationKind;
    readonly index: EEconomicIndex | null;
    // Visible curves of this kind's index.
    readonly curves: readonly CurveSummary[];
  }[];
  readonly taxRules: {
    readonly iof: {
      readonly exemptFromCalendarDays: number;
      readonly dailyRates: readonly {
        readonly calendarDay: number;
        readonly rate: string;
      }[];
    };
    readonly incomeTax: {
      readonly brackets: readonly {
        readonly fromCalendarDays: number;
        readonly upToCalendarDays: number | null;
        readonly rate: string;
      }[];
    };
  };
  // Visible offers.
  readonly offers: readonly OfferSummary[];
}

const TITLE_TYPES: GetSimulationOptionsOutput['titleTypes'] = Object.entries(
  TITLE_TYPE_RULES,
).map(([titleType, rules]) => ({
  titleType: titleType as TitleType,
  incomeTax:
    rules.incomeTax.kind === 'REGRESSIVE'
      ? { kind: rules.incomeTax.kind }
      : {
          kind: rules.incomeTax.kind,
          rate: rules.incomeTax.rate.value.toFixed(),
          taxedFromInvestmentDate:
            rules.incomeTax.taxedFromInvestmentDate.toIsoString(),
        },
  minimumTermMonths: rules.minimumTerm.standardMonths,
  minimumTermMonthsWithPriceIndex: rules.minimumTerm.monthlyIndexationMonths,
}));

const TAX_RULES: GetSimulationOptionsOutput['taxRules'] = {
  iof: {
    exemptFromCalendarDays: IOF_EXEMPT_FROM_CALENDAR_DAYS,
    dailyRates: IOF_DAILY_RATES.map(({ calendarDay, rate }) => ({
      calendarDay,
      rate: rate.value.toFixed(),
    })),
  },
  incomeTax: {
    brackets: INCOME_TAX_BRACKETS.map((bracket) => ({
      fromCalendarDays: bracket.fromCalendarDays,
      upToCalendarDays: bracket.upToCalendarDays,
      rate: bracket.rate.value.toFixed(),
    })),
  },
};

@Injectable()
export class GetSimulationOptionsQueryHandler
  implements QueryHandler<GetSimulationOptionsQuery, GetSimulationOptionsOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  execute(
    query: GetSimulationOptionsQuery,
  ): Promise<
    Result<GetSimulationOptionsOutput, SimulationWorkspaceQueryError>
  > {
    return Result.fromPromise(
      async () => {
        const [curves, offers] = await Promise.all([
          this.prisma.client.curve.findMany({
            where: visibleCurveWhere(query.viewerId),
            select: curveSummarySelect,
            orderBy: curveSummaryOrder,
          }),
          this.prisma.client.offer.findMany({
            where: catalogOfferWhere(query.viewerId),
            select: offerSummarySelect,
            orderBy: offerSummaryOrder,
          }),
        ]);
        return {
          titleTypes: TITLE_TYPES,
          remunerations: RemunerationCodec.KINDS.map((kind) => {
            const index = RemunerationCodec.indexOf(kind);
            return {
              kind,
              index,
              curves: index
                ? curves
                    .filter((curve) => curve.index === index)
                    .map((curve) => toCurveSummary(curve))
                : [],
            };
          }),
          offers: offers.map((record) => toOfferSummary(record)),
          taxRules: TAX_RULES,
        };
      },
      (cause) => new SimulationWorkspaceQueryError(cause),
    );
  }
}
