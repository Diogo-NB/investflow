import { calendarDate, fraction } from '@investflow/shared-mcp';
import { z } from 'zod';

export const titleType = z
  .enum(['CDB', 'LCI', 'LCA', 'TREASURY_BOND'])
  .describe(
    'TREASURY_BOND is a bond of the Tesouro Direto without semiannual interest, and its ' +
      'remuneration says which: PREFIXED is the Tesouro Prefixado and SELIC_PLUS the ' +
      'Tesouro Selic, which mature on day 1 of a month; IPCA_PLUS is the Tesouro IPCA+, which ' +
      'matures on day 15. No other remuneration is accepted, and its redemption is DAILY',
  );

export const remunerationKind = z
  .enum([
    'PREFIXED',
    'CDI_PERCENTAGE',
    'SELIC_PERCENTAGE',
    'CDI_PLUS',
    'SELIC_PLUS',
    'IPCA_PLUS',
  ])
  .describe(
    'PREFIXED is a fixed annual rate; CDI_PERCENTAGE and SELIC_PERCENTAGE pay a ' +
      'percentage of the index (110% do CDI); CDI_PLUS and SELIC_PLUS pay the index plus a ' +
      'fixed annual rate (CDI + 1,5%); IPCA_PLUS pays inflation (the IPCA) plus a fixed ' +
      'annual rate (IPCA + 6%), and its result is not net of inflation',
  );

export const remunerationTerms = z.object({
  kind: remunerationKind,
  rate: fraction.describe(
    'Decimal fraction, never a percentage: "0.12" is 12% a year, "1.1" is 110% of the ' +
      'index, "0.015" is CDI or Selic + 1.5% a year, "0.06" is IPCA + 6% a year. Over an ' +
      'index it can be zero or negative ("-0.001" is the index less 0.1% a year); otherwise ' +
      'it is above zero',
  ),
});

export const redemptionKind = z
  .enum(['AT_MATURITY', 'DAILY'])
  .describe(
    'DAILY can be redeemed any day (liquidez diária); AT_MATURITY only at the end',
  );

export const redemptionTerms = z.object({ kind: redemptionKind });

export const titleTerms = z.object({
  titleType,
  issuerName: z.string().nullable(),
  maturityDate: calendarDate,
  redemptionTerms,
  remunerationTerms,
});

export const offerReference = z.object({
  id: z.string(),
  name: z.string().nullable(),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .describe('SYSTEM offers are visible to everybody and read-only'),
  revision: z.int(),
});

export const offer = offerReference.extend(titleTerms.shape);
