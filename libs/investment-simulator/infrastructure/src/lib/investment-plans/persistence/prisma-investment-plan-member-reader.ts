import { Injectable } from '@nestjs/common';
import { InvestmentPlanMemberReader } from '@investflow/investment-simulator-application';
import {
  ESimulationCalculationStatus,
  InvestmentPlanMember,
  RedemptionTerms,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  InputFingerprint,
  Money,
  Result,
} from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import {
  inputFingerprintSelect,
  PrismaSimulationInputFingerprintReader,
} from '../../simulations/persistence/prisma-simulation-input-fingerprint-reader';
import { InvestmentPlanQueryError } from '../queries/investment-plan-query.error';

const memberSelect = {
  simulation: {
    select: {
      ...inputFingerprintSelect,
      offer: {
        select: {
          ...inputFingerprintSelect.offer.select,
          redemptionType: true,
        },
      },
      calculation: { select: { status: true } },
      result: {
        select: {
          inputFingerprint: true,
          principal: true,
          iof: true,
          incomeTax: true,
          custodyFee: true,
          netBalance: true,
          investmentDate: true,
          maturityDate: true,
        },
      },
    },
  },
} satisfies Prisma.InvestmentPlanSimulationSelect;

type MemberRecord = Prisma.InvestmentPlanSimulationGetPayload<{
  select: typeof memberSelect;
}>;

// Reads at most the plans asked for × InvestmentPlan.SIMULATION_LIMIT rows.
@Injectable()
export class PrismaInvestmentPlanMemberReader
  implements InvestmentPlanMemberReader
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly fingerprints: PrismaSimulationInputFingerprintReader,
  ) {}

  findByPlans(
    ownerId: string,
    investmentPlanIds: readonly string[],
  ): Promise<
    Result<
      ReadonlyMap<string, readonly InvestmentPlanMember[]>,
      InvestmentPlanQueryError
    >
  > {
    return Result.fromPromise(
      async () => {
        const plans = await this.prisma.client.investmentPlan.findMany({
          where: {
            id: { in: [...investmentPlanIds] },
            ownerId,
            deletedAt: null,
          },
          select: {
            id: true,
            simulations: {
              where: { simulation: { deletedAt: null } },
              select: memberSelect,
            },
          },
        });
        const current = await this.fingerprints.readFor(
          plans.flatMap(({ simulations }) =>
            simulations.map(({ simulation }) => simulation),
          ),
        );
        return new Map(
          plans.map(({ id, simulations }) => [
            id,
            simulations.map(({ simulation }) =>
              this.toDomain(
                simulation,
                current.get(simulation.id) as InputFingerprint,
              ),
            ),
          ]),
        );
      },
      (cause) => new InvestmentPlanQueryError(cause),
    );
  }

  private toDomain(
    { offer, calculation, result }: MemberRecord['simulation'],
    currentInputFingerprint: InputFingerprint,
  ): InvestmentPlanMember {
    if (!calculation) {
      throw new Error('A plan member without a calculation row');
    }
    return InvestmentPlanMember.create({
      calculationStatus: calculation.status as ESimulationCalculationStatus,
      currentInputFingerprint,
      redemptionTerms: RedemptionTerms.create(offer.redemptionType),
      lastResult: result && {
        inputFingerprint: InputFingerprint.restore(result.inputFingerprint),
        principal: Money.of(result.principal.toFixed()),
        iof: Money.of(result.iof.toFixed()),
        incomeTax: Money.of(result.incomeTax.toFixed()),
        custodyFee: Money.of(result.custodyFee.toFixed()),
        netFinalBalance: Money.of(result.netBalance.toFixed()),
        investmentDate: CalendarDate.fromUtcDate(result.investmentDate).value,
        maturityDate: CalendarDate.fromUtcDate(result.maturityDate).value,
      },
    });
  }
}
