import {
  AnnualSpread,
  EEconomicIndex,
  EIndexedRemunerationForm,
  FixedRateRemuneration,
  IndexedRemuneration,
  RemunerationTerms,
} from '@investflow/investment-simulator-domain';
import { EAppErrorCode, Rate } from '@investflow/shared-domain';
import { RemunerationCodec } from './remuneration-codec';

const RATE = '0.015000000000000000000000000001';

// Everything a title can pay, from the enums, so a new index or form is here.
const contractable: readonly RemunerationTerms[] = [
  FixedRateRemuneration.create(Rate.of(RATE)),
  ...Object.values(EEconomicIndex).flatMap((index) => [
    ...(IndexedRemuneration.isContractable(
      index,
      EIndexedRemunerationForm.INDEX_PERCENTAGE,
    )
      ? [
          IndexedRemuneration.create({
            index,
            form: EIndexedRemunerationForm.INDEX_PERCENTAGE,
            rate: Rate.of(RATE),
          }),
        ]
      : []),
    IndexedRemuneration.create({
      index,
      form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
      rate: AnnualSpread.of(RATE),
    }),
  ]),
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

  it.each(['0', '-0.0002'])(
    'reads %s over an index and writes it back',
    (rate) => {
      const encoded = { kind: 'SELIC_PLUS' as const, rate };

      expect(
        RemunerationCodec.encode(RemunerationCodec.decode(encoded)),
      ).toEqual(encoded);
    },
  );

  it.each(['PREFIXED', 'CDI_PERCENTAGE'] as const)(
    'requires a positive rate for %s',
    (kind) => {
      expect(() => RemunerationCodec.decode({ kind, rate: '0' })).toThrow(
        expect.objectContaining({ code: EAppErrorCode.INVALID_RATE }),
      );
    },
  );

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
