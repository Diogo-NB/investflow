import {
  amount,
  calendarDate,
  pageOf,
  roundedAmount,
  roundedFraction,
} from '@investflow/shared-mcp';
import { z } from 'zod';

const planOverview = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  simulationCount: z.int(),
  availableSimulationSlots: z.int(),
  status: z.object({
    calculatingCount: z.int(),
    pendingIssueCount: z.int(),
    outdatedResultCount: z.int(),
    isSettled: z.boolean(),
  }),
});

export const investmentPlanPage = pageOf(planOverview);

export const investmentPlan = planOverview.extend({
  revision: z.int(),
  totals: z
    .object({
      excludedSimulationCount: z.int(),
      principal: amount,
      iof: roundedAmount,
      incomeTax: roundedAmount,
      custodyFee: roundedAmount,
      netFinalBalance: roundedAmount,
      netEarnings: roundedAmount,
      period: z.object({ start: calendarDate, end: calendarDate }),
      maturityMonths: z.array(
        z.object({
          month: z.string().describe('YYYY-MM'),
          simulationCount: z.int(),
          maturedSimulationCount: z.int(),
          netFinalBalance: roundedAmount,
          accumulatedNetFinalBalance: roundedAmount,
        }),
      ),
      liquidity: z.object({
        dailyPrincipal: amount,
        atMaturityPrincipal: amount,
        dailyShare: roundedFraction,
        atMaturityShare: roundedFraction,
      }),
    })
    .nullable(),
});

export type InvestmentPlan = z.output<typeof investmentPlan>;
