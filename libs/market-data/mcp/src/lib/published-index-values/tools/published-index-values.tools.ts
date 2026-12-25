import { InvestFlowTool } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  indexValuesPage,
  latestIndexValues,
  PublishedIndexValuesApi,
} from '../api/published-index-values-api';
import { ListIndexValuesRequest } from './requests/list-index-values.request';

@Injectable()
export class PublishedIndexValuesTools {
  constructor(private readonly indexValues: PublishedIndexValuesApi) {}

  @InvestFlowTool({
    name: 'get_latest_index_values',
    title: 'CDI, Selic, IPCA e dólar atuais',
    description:
      'Reads the latest CDI, Selic, IPCA, and US dollar values InvestFlow has from the Banco ' +
      'Central do Brasil. Use it when the user asks for the current CDI, Selic, inflation, or ' +
      'dollar, and list_index_values for a past date or a period. ' +
      'CDI and Selic are rates per year as decimal fractions ("0.1365" is 13.65%). ' +
      'IPCA is the inflation of one month, not of a year or 12 months: "0.0036" is 0.36% in ' +
      'the month its referenceDate starts, and a negative value is deflation. It is published ' +
      'around the 10th of the following month. ' +
      'USD_PTAX_SELL is the price of one US dollar in reais ("5.6568" is R$ 5.6568): the ' +
      'official closing PTAX sell rate of its referenceDate, not a live quote nor what a ' +
      'bank or card charges. changeFromPrevious compares each value with the one published ' +
      'before it, as a fraction: "0.0025" is a rise of 0.25 percentage points for a ' +
      'rate or the IPCA, and of 0.25% for the dollar. SELIC_TARGET is the target the Copom sets (Selic Meta), ' +
      'which people usually mean by "the Selic", and SELIC the effective rate (Selic Over). ' +
      'Always tell the referenceDate, which may be some days old, and say so ' +
      'when an index the user asked for is absent. A simulation also assumes values for the ' +
      'dates ahead: its notes say which.',
    effect: 'read',
    output: latestIndexValues,
  })
  getLatest() {
    return this.indexValues.getLatest();
  }

  @InvestFlowTool({
    name: 'list_index_values',
    title: 'Histórico de CDI, Selic, IPCA e dólar',
    description:
      'Lists the values of the CDI, the Selic, the IPCA, or the US dollar published by the Banco ' +
      'Central do Brasil on a past date or over a period, oldest first. Use it when the user ' +
      'asks what an index was on a day or how it moved; use get_latest_index_values for the ' +
      'current one. The unit says how to read the values: FRACTION_PER_YEAR is a rate per ' +
      'year ("0.1365" is 13.65%), FRACTION_PER_MONTH the change over one month ("0.0036" is ' +
      '0.36%, negative is deflation), and BRL_PER_USD the price of one US dollar in reais, at the ' +
      'closing PTAX sell rate. A day without a published value, such as a weekend, keeps the ' +
      'last one before it, so the first item may be dated before startDate: tell the user ' +
      'its referenceDate. An IPCA value is dated the first day of the month it measures; when ' +
      'that month is before the one asked, the one asked is not published yet, so say so ' +
      'instead of giving the value as its inflation. Months compound, they do not add up: for the IPCA of ' +
      'a year, multiply (1 + value) of its 12 months and subtract 1. SELIC_TARGET is what ' +
      'people usually mean by "the Selic". ' +
      'InvestFlow stores only what it imported; never fill in earlier dates from memory. For ' +
      'CDI and SELIC values before the first one stored, read the SYSTEM curve of that name ' +
      '(list_curves, get_curve).',
    effect: 'read',
    output: indexValuesPage.extend({ warning: z.string().nullable() }),
  })
  async list(request: ListIndexValuesRequest) {
    const values = await this.indexValues.list(request);
    return {
      ...values,
      warning: missingValuesWarning(request, values.firstReferenceDate),
    };
  }
}

const NO_VALUE_FROM_MEMORY =
  'Tell the user so, and do not give a value you remember, not even an approximate one.';

function missingValuesWarning(
  { index, startDate }: ListIndexValuesRequest,
  firstReferenceDate: string | null,
): string | null {
  if (!firstReferenceDate) {
    return `InvestFlow has no values of this index yet. ${NO_VALUE_FROM_MEMORY}`;
  }
  if (startDate >= firstReferenceDate) return null;
  return index === 'CDI' || index === 'SELIC'
    ? `This list starts on ${firstReferenceDate}. The SYSTEM curve ${index} (list_curves, ` +
        `get_curve) may have earlier values. If it does not: ${NO_VALUE_FROM_MEMORY}`
    : `InvestFlow has no values of this index before ${firstReferenceDate}. ${NO_VALUE_FROM_MEMORY}`;
}
