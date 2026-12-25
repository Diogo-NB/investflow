import {
  amount,
  calendarDate,
  fraction,
  pageOf,
  roundedAmount,
  roundedFraction,
} from '@investflow/shared-mcp';
import { z } from 'zod';
import { economicIndex } from '../../curves/api/curve.schema';
import {
  offer,
  redemptionKind,
  remunerationKind,
  remunerationTerms,
  titleType,
} from '../../offers/api/offer.schema';

export const calculationStatus = z
  .enum(['PENDING', 'CALCULATED', 'INVALID', 'FAILED'])
  .describe(
    'INVALID: the terms cannot be calculated; FAILED: technical failure',
  );

const isSettled = z
  .boolean()
  .describe('False when the result is outdated or missing');

const forecastOrigin = z
  .enum(['SYSTEM', 'OWN'])
  .describe("SYSTEM: what the market expects; OWN: the user's");

export const simulationListItem = z.object({
  id: z.string(),
  offerName: z.string().nullable(),
  offerScope: z.enum(['CATALOG', 'SIMULATION']),
  principal: amount,
  investmentDate: calendarDate,
  maturityDate: calendarDate,
  titleType,
  issuerName: z.string().nullable(),
  remunerationTerms,
  curve: z
    .object({ name: z.string(), deleted: z.boolean() })
    .nullable()
    .describe('The curve it uses instead of a forecast'),
  forecast: z
    .object({ name: z.string(), origin: forecastOrigin, deleted: z.boolean() })
    .nullable()
    .describe('What it expects after the published values'),
  calculationStatus,
  isSettled,
  result: z
    .object({
      calculatedAt: z.string(),
      netBalance: roundedAmount,
      netAnnualReturn: roundedFraction,
    })
    .nullable(),
});

export const simulationPage = pageOf(simulationListItem);

const maturityOutcome = z.object({
  finalBalance: roundedAmount,
  earnings: roundedAmount,
  rateOfReturn: z.object({
    forPeriod: roundedFraction,
    annual: roundedFraction,
    monthly: roundedFraction,
  }),
});

const tax = z.object({
  base: roundedAmount,
  rate: fraction.nullable().describe('Null when exempt'),
  amount: roundedAmount,
  formula: z.string(),
});

const custodyFeeRule = z.object({
  annualRate: fraction,
  exemptBalance: amount,
});

export const simulation = z.object({
  simulation: z.object({
    id: z.string(),
    revision: z.int(),
    investment: z.object({
      principal: amount,
      investmentDate: calendarDate,
      curveId: z.string().nullable(),
      forecastId: z.string().nullable(),
    }),
  }),
  offer: offer.extend({
    deleted: z.boolean(),
    scope: z
      .enum(['CATALOG', 'SIMULATION'])
      .describe("SIMULATION: the simulation's own terms, not in the catalog"),
    basedOn: offer
      .extend({ deleted: z.boolean() })
      .nullable()
      .describe('The offer its own terms came from'),
  }),
  curve: z
    .object({
      id: z.string(),
      name: z.string(),
      deleted: z.boolean(),
      lastIntervalEnd: calendarDate,
      heldFrom: calendarDate
        .nullable()
        .describe('First date that uses the last value of the curve'),
    })
    .nullable()
    .describe('The curve it uses instead of a forecast'),
  forecast: z
    .object({
      id: z.string(),
      name: z.string(),
      origin: forecastOrigin,
      deleted: z.boolean(),
      surveyDate: calendarDate
        .nullable()
        .describe("Of the market's survey; null on the user's"),
      usedFrom: calendarDate
        .nullable()
        .describe(
          'First date that uses an expected value; null when none does',
        ),
      heldFrom: calendarDate
        .nullable()
        .describe('First date that uses the last value, held onwards'),
    })
    .nullable()
    .describe('What it expects after the published values'),
  priceIndexUpdate: z
    .object({
      index: economicIndex,
      dayOfMonth: z.int(),
      indexLagMonths: z.int(),
    })
    .nullable(),
  custodyFeeRule: custodyFeeRule.nullable(),
  calculation: z.object({
    status: calculationStatus,
    changedAt: z.string(),
    reason: z
      .object({
        code: z.string(),
        metadata: z.record(z.string(), z.unknown()),
      })
      .nullable(),
  }),
  isSettled,
  remainingTerm: z
    .object({
      phase: z.enum(['NOT_STARTED', 'RUNNING', 'MATURED']),
      calendarDays: z.int(),
      years: z.int(),
      months: z.int(),
      days: z.int(),
    })
    .nullable(),
  result: z
    .object({
      calculatedAt: z.string(),
      principal: amount,
      term: z.object({
        investmentDate: calendarDate,
        maturityDate: calendarDate,
        paymentDate: calendarDate,
        businessDays: z.int(),
        calendarDays: z.int(),
      }),
      gross: maturityOutcome,
      net: maturityOutcome,
      taxes: z.object({ iof: tax, incomeTax: tax, total: roundedAmount }),
      custodyFee: roundedAmount,
    })
    .nullable(),
});

export type Simulation = z.output<typeof simulation>;

export const monthlyBalance = z.object({
  month: z.string().describe('YYYY-MM'),
  businessDays: z.int(),
  monthGrossEarnings: roundedAmount,
  accumulatedGrossEarnings: roundedAmount,
  closingGrossBalance: roundedAmount,
});

export const simulationRules = z.object({
  titleTypes: z.array(
    z.object({
      titleType,
      incomeTax: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('REGRESSIVE') }),
        z.object({
          kind: z.literal('FLAT_FROM_INVESTMENT_DATE'),
          rate: fraction,
          taxedFromInvestmentDate: z.string(),
        }),
      ]),
      minimumTermMonths: z.int().nullable(),
      minimumTermMonthsWithPriceIndex: z.int().nullable(),
      remunerations: z.array(
        z.object({
          kind: remunerationKind,
          maturityDay: z.int().nullable(),
          custodyFee: custodyFeeRule.nullable(),
        }),
      ),
      redemptionKinds: z.array(redemptionKind),
      canMatureOnNonBusinessDay: z.boolean(),
      fixedIssuerName: z.string().nullable(),
    }),
  ),
  remunerations: z.array(
    z.object({
      kind: remunerationKind,
      index: economicIndex.nullable(),
    }),
  ),
  taxRules: z.object({
    iof: z.object({
      exemptFromCalendarDays: z.int(),
      dailyRates: z.array(z.object({ calendarDay: z.int(), rate: fraction })),
    }),
    incomeTax: z.object({
      brackets: z.array(
        z.object({
          fromCalendarDays: z.int(),
          upToCalendarDays: z.int().nullable(),
          rate: fraction,
        }),
      ),
    }),
  }),
});
