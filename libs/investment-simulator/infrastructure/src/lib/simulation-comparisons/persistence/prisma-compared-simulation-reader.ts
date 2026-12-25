import { Injectable } from '@nestjs/common';
import { ComparedSimulationReader } from '@investflow/investment-simulator-application';
import {
  ComparedSimulation,
  ESimulationCalculationStatus,
  InvestmentTerm,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  InputFingerprint,
  Money,
  Result,
} from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import {
  inputFingerprintSelect,
  SimulationInputFingerprintMapper,
} from '../../simulations/persistence/simulation-input-fingerprint.mapper';
import { SimulationComparisonQueryError } from '../queries/simulation-comparison-query.error';

const comparedSimulationSelect = {
  id: true,
  ...inputFingerprintSelect,
  calculation: { select: { status: true } },
  result: {
    select: {
      inputFingerprint: true,
      principal: true,
      investmentDate: true,
      maturityDate: true,
      businessDays: true,
      netBalance: true,
      netAnnualReturn: true,
    },
  },
} satisfies Prisma.SimulationSelect;

type ComparedSimulationRecord = Prisma.SimulationGetPayload<{
  select: typeof comparedSimulationSelect;
}>;

// Reads at most the ids asked for, which a comparison caps at
// SimulationComparison.MAX_SIMULATIONS.
@Injectable()
export class PrismaComparedSimulationReader
  implements ComparedSimulationReader
{
  constructor(private readonly prisma: PrismaService) {}

  findOwned(
    ownerId: string,
    simulationIds: readonly string[],
  ): Promise<
    Result<
      ReadonlyMap<string, ComparedSimulation>,
      SimulationComparisonQueryError
    >
  > {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.simulation.findMany({
          where: { id: { in: [...simulationIds] }, ownerId, deletedAt: null },
          select: comparedSimulationSelect,
        });
        return new Map(
          records.map((record) => [record.id, this.toDomain(record)]),
        );
      },
      (cause) => new SimulationComparisonQueryError(cause),
    );
  }

  private toDomain(record: ComparedSimulationRecord): ComparedSimulation {
    const { id, calculation, result } = record;
    if (!calculation) {
      throw new Error(`Simulation ${id} without a calculation row`);
    }
    return ComparedSimulation.create({
      id,
      calculationStatus: calculation.status as ESimulationCalculationStatus,
      currentInputFingerprint:
        SimulationInputFingerprintMapper.toDomain(record),
      lastResult: result && {
        inputFingerprint: InputFingerprint.restore(result.inputFingerprint),
        principal: Money.of(result.principal.toFixed()),
        term: InvestmentTerm.of({
          investmentDate: CalendarDate.fromUtcDate(result.investmentDate).value,
          maturityDate: CalendarDate.fromUtcDate(result.maturityDate).value,
          businessDays: result.businessDays,
        }),
        netFinalBalance: Money.of(result.netBalance.toFixed()),
        netAnnualReturn: new Decimal(result.netAnnualReturn.toFixed()),
      },
    });
  }
}
