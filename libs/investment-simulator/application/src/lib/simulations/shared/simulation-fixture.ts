// Domain builders shared by the application use-case specs.
import {
  EEconomicIndex,
  ETitleType,
  CurveInterval,
  Curve,
  IndexValue,
  Offer,
  RedemptionTerms,
  InvestmentInputs,
  Simulation,
  SimulationCalculation,
  ESimulationCalculationCauseKind,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  CalendarDateRange,
  Money,
  UtcInstant,
} from '@investflow/shared-domain';
import { InvestmentCommandInput } from './simulation-command-input.type';
import { RemunerationCodec } from '../../offers/shared/remuneration-codec';

export const OWNER_ID = 'owner-id';

export function catalogOffer(ownerId: string | null = null) {
  return Offer.create(
    {
      ownerId,
      titleType: ETitleType.CDB,
      name: 'CDB prefixado',
      issuerName: 'Banco Local',
      maturityDate: CalendarDate.of('2030-01-02'),
      redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
      remunerationTerms: RemunerationCodec.decode({
        kind: 'PREFIXED',
        rate: '0.12',
      }),
    },
    UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  ).value;
}

// A simulation's own terms, based on a catalog offer.
export function simulationScopedOffer() {
  return Offer.createSimulationScoped(
    {
      ownerId: OWNER_ID,
      basedOnOfferId: 'base-offer',
      titleType: ETitleType.CDB,
      maturityDate: CalendarDate.of('2030-01-02'),
      redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
      remunerationTerms: RemunerationCodec.decode({
        kind: 'PREFIXED',
        rate: '0.13',
      }),
    },
    UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  ).value;
}

export function cdiOffer() {
  return Offer.create(
    {
      ownerId: null,
      titleType: ETitleType.CDB,
      name: 'CDB CDI',
      issuerName: 'Banco Local',
      maturityDate: CalendarDate.of('2031-01-02'),
      redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
      remunerationTerms: RemunerationCodec.decode({
        kind: 'CDI_PERCENTAGE',
        rate: '1',
      }),
    },
    UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  ).value;
}

// A later start leaves the fixture simulation's investment date uncovered.
export function cdiCurve({
  ownerId = null,
  startDate = '2026-01-01',
  index = EEconomicIndex.CDI,
}: {
  readonly ownerId?: string | null;
  readonly startDate?: string;
  readonly index?: EEconomicIndex;
} = {}) {
  return Curve.create(
    {
      ownerId,
      name: index,
      index,
      intervals: [
        CurveInterval.create(
          CalendarDateRange.of(
            CalendarDate.of(startDate),
            CalendarDate.of('2030-01-01'),
          ),
          IndexValue.of('0.12'),
        ),
      ],
    },
    UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  ).value;
}

// Reconstituted, as repositories return it, at revision 1 waiting for its
// first calculation.
export function ownedSimulation({
  offerId = 'offer-id',
  curveId = null,
  forecastId = null,
}: {
  readonly offerId?: string;
  readonly curveId?: string | null;
  readonly forecastId?: string | null;
} = {}) {
  return Simulation.reconstitute({
    id: 'simulation-id',
    ownerId: OWNER_ID,
    offerId,
    investment: InvestmentInputs.create({
      principal: Money.of('1000'),
      investmentDate: CalendarDate.of('2026-01-02'),
      curveId,
      forecastId,
    }),
    revision: 1,
    calculation: SimulationCalculation.pending(
      {
        kind: ESimulationCalculationCauseKind.CREATED,
        actorId: OWNER_ID,
      },
      1,
      UtcInstant.ofIso('2026-01-01T00:00:00Z'),
    ),
    result: null,
    deletedAt: null,
  });
}

export function investmentRequest(
  overrides: Partial<InvestmentCommandInput> = {},
): InvestmentCommandInput {
  return { principal: '1000', investmentDate: '2026-01-02', ...overrides };
}
