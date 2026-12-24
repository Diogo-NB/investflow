import { formatIsoDate, previousDay } from '../../dates/calendar-date';
import type { RemunerationKind } from '../../offers/models/offer-terms';
import { isPositiveDecimal } from '../../decimals/decimal-string';
import { formatMoney, formatPercentOf } from '../../decimals/format-decimal';
import type {
  CustodyFeeRule,
  PriceIndexUpdate,
  SimulationWorkspace,
} from '../models/simulation.types';

type WorkspaceCurve = NonNullable<SimulationWorkspace['curve']>;

const percentageNote = (index: string) =>
  `Num pós-fixado, ela acompanha os valores do ${index}, multiplicados pelo percentual contratado.`;
const plusRateNote = (index: string) =>
  `Num pós-fixado, ela acompanha os valores do ${index}, somados à taxa contratada.`;

const ANNUAL_RETURN_NOTES: Record<RemunerationKind, string> = {
  PREFIXED:
    'Por isso, num prefixado, a rentabilidade bruta ao ano é a própria taxa da oferta.',
  CDI_PERCENTAGE: percentageNote('CDI'),
  SELIC_PERCENTAGE: percentageNote('SELIC'),
  CDI_PLUS: plusRateNote('CDI'),
  SELIC_PLUS: plusRateNote('SELIC'),
  IPCA_PLUS:
    'Com o IPCA, ela junta a inflação do período e a taxa contratada. O ganho acima da inflação é menor.',
};

// A workspace describes its current terms, and a result that is not current may
// come from others, such as another index, so nothing here applies to it.
export function describeResultBasis({
  isSettled,
  offer,
  curve,
  userForecast,
  priceIndexUpdate,
  custodyFeeRule,
}: Pick<
  SimulationWorkspace,
  | 'isSettled'
  | 'offer'
  | 'curve'
  | 'userForecast'
  | 'priceIndexUpdate'
  | 'custodyFeeRule'
>): {
  readonly notes: readonly string[];
  readonly annualReturnNote: string | null;
} {
  if (!isSettled) return { notes: [], annualReturnNote: null };
  return {
    notes: [
      custodyFeeRule && describeCustodyFee(custodyFeeRule),
      priceIndexUpdate &&
        // Each bank writes its own contract; every bond follows this one.
        (offer.titleType === 'TREASURY_BOND'
          ? `${describePriceIndexUpdate(priceIndexUpdate)}.`
          : `${describePriceIndexUpdate(priceIndexUpdate)}, a regra padrão da B3. Confira a do seu título.`),
      curve && describeAssumedValues(curve),
      userForecast && describeUserForecast(userForecast),
    ].filter((note) => note !== null),
    annualReturnNote: ANNUAL_RETURN_NOTES[offer.remunerationTerms.kind],
  };
}

export function describeCustodyFee({
  annualRate,
  exemptBalance,
}: CustodyFeeRule): string {
  const fee = `A B3 cobra ${formatPercentOf(annualRate)}% ao ano de custódia`;
  return isPositiveDecimal(exemptBalance)
    ? `${fee} só sobre o que passa de ${formatMoney(exemptBalance)}. O limite vale para a soma dos seus títulos deste tipo; aqui, esta simulação conta como a única.`
    : `${fee} sobre o saldo de cada dia, descontados no vencimento.`;
}

// What the current result assumes after the values published or declared; null
// when it assumes nothing, or is not current.
export function indexValuesAssumption({
  isSettled,
  curve,
  userForecast,
}: Pick<SimulationWorkspace, 'isSettled' | 'curve' | 'userForecast'>):
  | 'MARKET_FORECAST'
  | 'USER_FORECAST'
  | 'HELD_VALUE'
  | null {
  if (!isSettled) return null;
  if (userForecast?.usedFrom) return 'USER_FORECAST';
  if (!curve) return null;
  const { forecast, heldFrom } = curve.assumedValues;
  if (forecast) return 'MARKET_FORECAST';
  return heldFrom ? 'HELD_VALUE' : null;
}

/** Where the values after the curve's declared ones come from; null when none is read. */
export function describeAssumedValues({
  followsMarket,
  lastIntervalEnd,
  assumedValues: { forecast, heldFrom },
}: Pick<
  WorkspaceCurve,
  'followsMarket' | 'lastIntervalEnd' | 'assumedValues'
>): string | null {
  const declared = `${followsMarket ? 'Valores publicados' : 'A curva tem valores'} até ${formatIsoDate(lastIntervalEnd)}`;
  if (forecast) {
    const held = heldFrom
      ? ` A partir de ${formatIsoDate(heldFrom)}, o último valor é mantido.`
      : '';
    return `${declared}; depois, o resultado usa a previsão do mercado de ${formatIsoDate(forecast.surveyDate)}, que pode não se confirmar.${held}`;
  }
  return heldFrom ? `${declared}; depois, o último valor é mantido.` : null;
}

/** What a result on the user's forecast assumes; null when it read none of it. */
export function describeUserForecast({
  name,
  usedFrom,
}: NonNullable<SimulationWorkspace['userForecast']>): string | null {
  return (
    usedFrom &&
    `Valores publicados até ${formatIsoDate(previousDay(usedFrom))}; depois, o resultado usa a sua previsão “${name}”.`
  );
}

export function describePriceIndexUpdate({
  index,
  dayOfMonth,
  indexLagMonths,
}: PriceIndexUpdate): string {
  const day =
    dayOfMonth > 28
      ? `Corrigido todo dia ${dayOfMonth}, ou no último dia do mês mais curto,`
      : `Corrigido todo dia ${dayOfMonth}`;
  const month =
    indexLagMonths === 1 ? 'do mês anterior' : 'de dois meses antes';
  return `${day} pelo ${index} ${month}`;
}
