import {
  EEconomicIndex,
  EIndexedRemunerationForm,
  FixedRateRemuneration,
  IndexedRemuneration,
  RemunerationTerms,
} from '@investflow/investment-simulator-domain';
import { Rate } from '@investflow/shared-domain';
import { RemunerationCodec } from './remuneration-codec';

const rate = Rate.of('0.015000000000000000000000000001');

// Everything a title can pay, from the enums, so a new index or form is here.
const contractable: readonly RemunerationTerms[] = [
  FixedRateRemuneration.create(rate),
  ...Object.values(EEconomicIndex).flatMap((index) =>
    Object.values(EIndexedRemunerationForm)
      .filter((form) => IndexedRemuneration.isContractable(index, form))
      .map((form) => IndexedRemuneration.create({ index, form, rate })),
  ),
];

describe('RemunerationCodec', () => {
  it.each(RemunerationCodec.KINDS)('reads %s and writes it back', (kind) => {
    const encoded = { kind, rate: '1.100000000000000000000000000001' };

    expect(RemunerationCodec.encode(RemunerationCodec.decode(encoded))).toEqual(
      encoded,
    );
  });

  it('writes every remuneration that can be contracted and reads it back', () => {
    for (const terms of contractable) {
      const decoded = RemunerationCodec.decode(RemunerationCodec.encode(terms));
      expect(decoded.equals(terms)).toBe(true);
    }
    expect(contractable).toHaveLength(RemunerationCodec.KINDS.length);
  });

  it('knows the index of each kind', () => {
    expect(
      RemunerationCodec.KINDS.map((kind) => [
        kind,
        RemunerationCodec.indexOf(kind),
      ]),
    ).toEqual([
      ['PREFIXED', null],
      ['CDI_PERCENTAGE', 'CDI'],
      ['SELIC_PERCENTAGE', 'SELIC'],
      ['CDI_PLUS', 'CDI'],
      ['SELIC_PLUS', 'SELIC'],
      ['IPCA_PLUS', 'IPCA'],
    ]);
  });
});
