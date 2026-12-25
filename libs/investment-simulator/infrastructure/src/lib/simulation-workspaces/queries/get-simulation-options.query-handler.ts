import { Injectable } from '@nestjs/common';
import {
  RemunerationCodec,
  RemunerationKind,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  type ETitleType,
  INCOME_TAX_BRACKETS,
  IOF_DAILY_RATES,
  IOF_EXEMPT_FROM_CALENDAR_DAYS,
  type RedemptionKind,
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
import {
  findMarketForecasts,
  type IndexForecastOrigin,
  visibleForecastWhere,
} from '../../index-forecasts/queries/index-forecast-projection';
import { SimulationWorkspaceQueryError } from './simulation-workspace-query.error';

export interface GetSimulationOptionsQuery {
  readonly viewerId: string;
}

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
    readonly titleType: `${ETitleType}`;
    readonly incomeTax: TitleTypeIncomeTax;
    // Null without a minimum.
    readonly minimumTermMonths: number | null;
    // For the remunerations a price index updates, such as IPCA_PLUS.
    readonly minimumTermMonthsWithPriceIndex: number | null;
    // Those the title is sold with.
    readonly remunerations: readonly {
      readonly kind: RemunerationKind;
      // The day of the month it always matures on; null for any day.
      readonly maturityDay: number | null;
      // A yearly share of the balance above the exempt one; null for none.
      readonly custodyFee: {
        readonly annualRate: string;
        readonly exemptBalance: string;
      } | null;
    }[];
    readonly redemptionKinds: readonly RedemptionKind[];
    // When true, a maturity that is not a business day is paid on the next one.
    readonly canMatureOnNonBusinessDay: boolean;
    // The title's only issuer; null when several issue it.
    readonly fixedIssuerName: string | null;
  }[];
  readonly remunerations: readonly {
    readonly kind: RemunerationKind;
    readonly index: EEconomicIndex | null;
    // Of this kind's index, the market's first; empty without an index.
    readonly forecasts: readonly {
      readonly id: string;
      readonly name: string;
      readonly origin: IndexForecastOrigin;
    }[];
    // Visible curves of the same index.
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
  titleType: titleType as ETitleType,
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
  remunerations: rules.remunerations.rules.map(
    ({ basis, maturityDay, custodyFee }) => ({
      kind: RemunerationCodec.kindOf(basis),
      maturityDay,
      custodyFee: custodyFee && {
        annualRate: custodyFee.annualRate.value.toFixed(),
        exemptBalance: custodyFee.exemptBalance.amount.toFixed(),
      },
    }),
  ),
  redemptionKinds: rules.redemptionKinds,
  canMatureOnNonBusinessDay: rules.canMatureOnNonBusinessDay,
  fixedIssuerName: rules.fixedIssuerName,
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
        const [curves, forecasts, marketForecasts, offers] = await Promise.all([
          this.prisma.client.curve.findMany({
            where: visibleCurveWhere(query.viewerId),
            select: curveSummarySelect,
            orderBy: curveSummaryOrder,
          }),
          this.prisma.client.indexForecast.findMany({
            where: visibleForecastWhere(query.viewerId),
            select: { id: true, index: true, name: true, ownerId: true },
            orderBy: [
              { ownerId: { sort: 'asc', nulls: 'first' } },
              { name: 'asc' },
              { id: 'asc' },
            ],
          }),
          findMarketForecasts(this.prisma),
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
                    .map((curve) => toCurveSummary(curve, marketForecasts))
                : [],
              forecasts: forecasts
                .filter((forecast) => forecast.index === index)
                .map(({ id, name, ownerId }) => ({
                  id,
                  name,
                  origin: ownerId ? ('OWN' as const) : ('SYSTEM' as const),
                })),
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
