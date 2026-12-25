// Domain builders shared by the application use-case specs.
import {
  EEconomicIndex,
  ETitleType,
  IndexValueInterval,
  IndexHistory,
  IndexValue,
  Offer,
  TitleTerms,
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
  return Offer.create({
    ownerId,
    name: 'CDB prefixado',
    terms: TitleTerms.create({
      titleType: ETitleType.CDB,
      issuerName: 'Banco Local',
      maturityDate: CalendarDate.of('2030-01-02'),
      redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
      remunerationTerms: RemunerationCodec.decode({
        kind: 'PREFIXED',
        rate: '0.12',
      }),
    }).value,
    occurredAt: UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  });
}

// A simulation's own terms, based on a catalog offer.
export function simulationScopedOffer() {
  return Offer.createSimulationScoped({
    ownerId: OWNER_ID,
    basedOnOfferId: 'base-offer',
    terms: TitleTerms.create({
      titleType: ETitleType.CDB,
      maturityDate: CalendarDate.of('2030-01-02'),
      redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
      remunerationTerms: RemunerationCodec.decode({
        kind: 'PREFIXED',
        rate: '0.13',
      }),
      issuerName: null,
    }).value,
    occurredAt: UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  });
}

export function cdiOffer() {
  return Offer.create({
    ownerId: null,
    name: 'CDB CDI',
    terms: TitleTerms.create({
      titleType: ETitleType.CDB,
      issuerName: 'Banco Local',
      maturityDate: CalendarDate.of('2031-01-02'),
      redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
      remunerationTerms: RemunerationCodec.decode({
        kind: 'CDI_PERCENTAGE',
        rate: '1',
      }),
    }).value,
    occurredAt: UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  });
}

// A later start leaves the fixture simulation's investment date uncovered.
export function publishedIndexHistory({
  index = EEconomicIndex.CDI,
  startDate = '2026-01-01',
}: {
  readonly index?: EEconomicIndex;
  readonly startDate?: string;
} = {}) {
  return IndexHistory.reconstitute({
    id: 'history-id',
    revision: 1,
    index,
    intervals: [
      IndexValueInterval.create(
        CalendarDateRange.of(
          CalendarDate.of(startDate),
          CalendarDate.of('2030-01-01'),
        ),
        IndexValue.of('0.12'),
      ),
    ],
  });
}

// Reconstituted, as repositories return it, at revision 1 waiting for its
// first calculation.
export function ownedSimulation({
  offerId = 'offer-id',
  forecastId = null,
}: {
  readonly offerId?: string;
  readonly forecastId?: string | null;
} = {}) {
  return Simulation.reconstitute({
    id: 'simulation-id',
    ownerId: OWNER_ID,
    offerId,
    investment: InvestmentInputs.create({
      principal: Money.of('1000'),
      investmentDate: CalendarDate.of('2026-01-02'),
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
