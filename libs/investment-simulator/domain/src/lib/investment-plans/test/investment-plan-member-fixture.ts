import { CalendarDate, Money } from '@investflow/shared-domain';
import { RedemptionTerms } from '../../offers/terms/redemption/redemption-terms.vo';
import { ETitleType } from '../../offers/title-type.enum';
import { ESimulationCalculationStatus } from '../../simulations/simulation-calculation.vo';
import { SimulationResult } from '../../simulations/simulation-result.vo';
import { InvestmentPlanMember } from '../investment-plan-member.vo';

export interface MemberOptions {
  readonly calculationStatus?: ESimulationCalculationStatus;
  // 'stale' records the result from an earlier simulation revision.
  readonly result?: 'current' | 'stale' | 'none';
  readonly redemption?: 'DAILY' | 'AT_MATURITY';
  readonly principal?: string;
  readonly iof?: string;
  readonly incomeTax?: string;
  readonly custodyFee?: string;
  readonly netFinalBalance?: string;
  readonly investmentDate?: string;
  readonly maturityDate?: string;
}

const REVISION = 2;

function fingerprint(simulationRevision: number) {
  return SimulationResult.inputFingerprintFor(
    {
      revision: simulationRevision,
      investmentDate: CalendarDate.of('2026-01-02'),
      curveId: null,
      forecastId: null,
    },
    {
      offer: {
        titleType: ETitleType.CDB,
        termsRevision: 1,
        maturityDate: CalendarDate.of('2030-01-02'),
      },
      curve: null,
      forecast: null,
    },
  );
}

export function member({
  calculationStatus = ESimulationCalculationStatus.CALCULATED,
  result = 'current',
  redemption = 'AT_MATURITY',
  principal = '1000',
  iof = '0',
  incomeTax = '20',
  custodyFee = '0',
  netFinalBalance = '1080',
  investmentDate = '2026-01-02',
  maturityDate = '2027-01-04',
}: MemberOptions = {}): InvestmentPlanMember {
  return InvestmentPlanMember.create({
    calculationStatus,
    currentInputFingerprint: fingerprint(REVISION),
    redemptionTerms: RedemptionTerms.create(redemption),
    lastResult:
      result === 'none'
        ? null
        : {
            inputFingerprint: fingerprint(
              result === 'current' ? REVISION : REVISION - 1,
            ),
            principal: Money.of(principal),
            iof: Money.of(iof),
            incomeTax: Money.of(incomeTax),
            custodyFee: Money.of(custodyFee),
            netFinalBalance: Money.of(netFinalBalance),
            investmentDate: CalendarDate.of(investmentDate),
            maturityDate: CalendarDate.of(maturityDate),
          },
  });
}
