import {
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveInterval } from '../curve-interval.vo';
import { CreateCurveProps, Curve } from '../curve.aggregate';
import { InvalidCurveError } from '../curve.error';
import {
  CurveCreated,
  CurveDeleted,
  CurveDetailsChanged,
  CurveForecastSurveyApplied,
  CurveValuesChanged,
} from '../curve.events';
import { EEconomicIndex } from '../economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../index-value-convention.domain-service';
import { IndexValue } from '../index-value.vo';

const AT = UtcInstant.ofIso('2026-10-04T12:00:00Z');
const LATER = UtcInstant.ofIso('2026-10-05T12:00:00Z');

function interval(start: string, end: string, value = '0.12') {
  return CurveInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );
}

function props(overrides: Partial<CreateCurveProps> = {}): CreateCurveProps {
  return {
    ownerId: 'user-1',
    name: ' CDI base ',
    description: ' Cenário base ',
    index: EEconomicIndex.CDI,
    intervals: [interval('2026-10-01', '2026-10-31')],
    ...overrides,
  };
}

function create(overrides: Partial<CreateCurveProps> = {}) {
  return Curve.create(props(overrides), AT);
}

function restore(curve: Curve): Curve {
  return Curve.reconstitute({
    id: curve.id,
    index: curve.index,
    ownerId: curve.ownerId,
    name: curve.name,
    description: curve.description,
    intervals: curve.intervals,
    revision: curve.revision,
    valuesRevision: curve.valuesRevision,
    forecast: curve.forecast,
    deletedAt: curve.deletedAt,
  });
}

const dayOf = (iso: string) =>
  CalendarDateRange.of(CalendarDate.of(iso), CalendarDate.of(iso));

describe('Curve', () => {
  it('creates distinct identities at revision 1, normalizes metadata and raises a creation event', () => {
    const first = create().value;
    const second = create({ description: '  ' }).value;
    expect(first.id).not.toBe(second.id);
    expect(first.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.name).toBe('CDI base');
    expect(first.description).toBe('Cenário base');
    expect(second.description).toBeNull();
    expect(first.revision).toBe(1);
    expect(first.valuesRevision).toBe(1);
    expect(first.deletedAt).toBeNull();
    const [event] = first.getDomainEvents();
    expect(event).toBeInstanceOf(CurveCreated);
    // Events are notifications: identifiers only, never the curve's content.
    expect({ ...event }).toEqual({
      eventId: expect.any(String),
      eventType: 'CurveCreated',
      aggregateType: 'Curve',
      aggregateId: first.id,
      context: 'investment-simulator',
      version: 1,
      occurredAt: AT,
    });
  });

  it('reconstitutes persisted state without raising events', () => {
    const original = create().value;
    const curve = restore(original);
    expect(curve.id).toBe(original.id);
    expect(curve.revision).toBe(1);
    expect(curve.intervals).toEqual(original.intervals);
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it('decides visibility and ownership, with null as the system', () => {
    const own = create().value;
    const system = create({ ownerId: null }).value;
    expect(own.isVisibleTo('user-1')).toBe(true);
    expect(own.isVisibleTo('user-2')).toBe(false);
    expect(own.isVisibleTo(null)).toBe(false);
    expect(own.canBeChangedBy('user-1')).toBe(true);
    expect(system.isVisibleTo('user-2')).toBe(true);
    expect(system.canBeChangedBy('user-2')).toBe(false);
    expect(system.canBeChangedBy(null)).toBe(true);
  });

  it("duplicates into the actor's private copy with the same content", () => {
    const source = create({ ownerId: null }).value;
    const copy = source.duplicateFor('user-2', LATER).value;
    expect(copy.id).not.toBe(source.id);
    expect(copy.ownerId).toBe('user-2');
    expect(copy.index).toBe(source.index);
    expect(copy.name).toBe('CDI base (cópia)');
    expect(copy.description).toBe(source.description);
    expect(copy.intervals).toEqual(source.intervals);
    expect(copy.revision).toBe(1);
    expect(copy.getDomainEvents()).toEqual([expect.any(CurveCreated)]);
  });

  it('accepts the current revision and reports a conflict otherwise', () => {
    const curve = create().value;
    expect(curve.assertRevision(1).isOk()).toBe(true);
    const conflict = curve.assertRevision(2).error;
    expect(conflict.code).toBe(EAppErrorCode.CURVE_REVISION_CONFLICT);
    expect(conflict.kind).toBe('conflict');
  });

  it('edits supplied fields, increments both revisions once and raises both change events', () => {
    const curve = restore(
      create({
        intervals: [
          interval('2026-10-01', '2026-10-15'),
          interval('2026-10-16', '2026-10-31'),
        ],
      }).value,
    );

    const result = curve.edit(
      {
        name: 'Otimista',
        description: null,
        intervals: [
          interval('2026-10-01', '2026-10-15'),
          interval('2026-10-16', '2026-10-31', '0.110'),
          interval('2026-11-01', '2026-11-30', '0.11'),
        ],
      },
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(curve.revision).toBe(2);
    expect(curve.valuesRevision).toBe(2);
    expect(curve.name).toBe('Otimista');
    expect(curve.description).toBeNull();
    expect(curve.intervals).toHaveLength(3);
    const events = curve.getDomainEvents();
    expect(events).toEqual([
      expect.any(CurveValuesChanged),
      expect.any(CurveDetailsChanged),
    ]);
    for (const event of events) {
      expect(event).toMatchObject({ aggregateId: curve.id, occurredAt: LATER });
    }
  });

  it.each([{ name: 'Otimista' }, { description: null }])(
    'keeps the values revision and raises a details event for %o',
    (edit) => {
      const curve = restore(create().value);
      expect(curve.edit(edit, LATER).isOk()).toBe(true);
      expect(curve.revision).toBe(2);
      expect(curve.valuesRevision).toBe(1);
      expect(curve.getDomainEvents()).toEqual([
        expect.any(CurveDetailsChanged),
      ]);
    },
  );

  it.each([
    { intervals: [interval('2026-10-01', '2026-10-31', '0.11')] },
    {
      intervals: [
        interval('2026-10-01', '2026-10-15'),
        interval('2026-10-16', '2026-10-31'),
      ],
    },
  ])(
    'raises the values revision and a values event for new intervals %#',
    (edit) => {
      const curve = restore(create().value);
      expect(curve.edit(edit, LATER).isOk()).toBe(true);
      expect(curve.revision).toBe(2);
      expect(curve.valuesRevision).toBe(2);
      expect(curve.getDomainEvents()).toEqual([expect.any(CurveValuesChanged)]);
    },
  );

  it.each([
    {},
    {
      name: ' CDI base ',
      description: 'Cenário base',
      intervals: [interval('2026-10-01', '2026-10-31', '0.120')],
    },
  ])(
    'keeps the revision and raises nothing for an empty or identical edit',
    (edit) => {
      const curve = restore(create().value);
      expect(curve.edit(edit, LATER).isOk()).toBe(true);
      expect(curve.revision).toBe(1);
      expect(curve.getDomainEvents()).toEqual([]);
    },
  );

  it('rejects an invalid edit without changing anything', () => {
    const curve = restore(create().value);
    const result = curve.edit({ intervals: [] }, LATER);
    expect(result.error).toBeInstanceOf(InvalidCurveError);
    expect(curve.intervals).toHaveLength(1);
    expect(curve.revision).toBe(1);
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it('gives all changes before a save one revision, and a new one after it', () => {
    const fresh = create().value;
    fresh.edit({ name: 'Renomeada' }, AT);
    expect(fresh.revision).toBe(1);

    const curve = restore(fresh);
    curve.edit({ name: 'CDI otimista' }, AT);
    curve.delete(LATER);
    expect(curve.revision).toBe(2);

    curve.markPersisted().edit({ name: 'CDI base' }, LATER);
    expect(curve.revision).toBe(3);
  });

  it('gives all values changes before a save one values revision, and a new one after it', () => {
    const curve = restore(create().value);
    curve.edit(
      { intervals: [interval('2026-10-01', '2026-10-31', '0.11')] },
      AT,
    );
    curve.edit(
      { intervals: [interval('2026-10-01', '2026-10-31', '0.10')] },
      AT,
    );
    expect(curve.valuesRevision).toBe(2);

    curve
      .markPersisted()
      .edit(
        { intervals: [interval('2026-10-01', '2026-10-31', '0.09')] },
        LATER,
      );
    expect(curve.valuesRevision).toBe(3);
  });

  it('deletes once, incrementing the revision and preserving its content', () => {
    const curve = restore(create().value);
    expect(curve.delete(AT)).toBe(curve);
    curve.delete(LATER);
    expect(curve.deletedAt).toBe(AT);
    expect(curve.revision).toBe(2);
    expect(curve.valuesRevision).toBe(1);
    expect(curve.intervals).toHaveLength(1);
    const events = curve.getDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(CurveDeleted);
    expect(events[0]).toMatchObject({ aggregateId: curve.id, occurredAt: AT });
  });

  it('copies and orders input intervals and returns defensive collections', () => {
    const later = interval('2026-10-08', '2026-10-31', '0.11');
    const earlier = interval('2026-10-01', '2026-10-07');
    const input = [later, earlier];
    const curve = create({ intervals: input }).value;
    expect(input).toEqual([later, earlier]);
    input.pop();
    expect(curve.intervals).toEqual([earlier, later]);
    expect(curve.intervals).not.toBe(curve.intervals);
    expect(curve.valueOver(dayOf('2026-10-08')).value.value.toString()).toBe(
      '0.11',
    );
  });

  it.each(['2026-10-01', '2026-10-15', '2026-10-31'])(
    'resolves covered reference %s, including both boundaries',
    (reference) => {
      const curve = create().value;
      expect(
        curve.valueOver(dayOf(reference)).value.equals(IndexValue.of('0.12')),
      ).toBe(true);
    },
  );

  it('reports absence before the first start', () => {
    const curve = create().value;
    const result = curve.valueOver(dayOf('2026-09-30'));
    expect(result.error.code).toBe(EAppErrorCode.CURVE_COVERAGE_MISSING);
    expect(result.error.metadata).toEqual({
      curveId: curve.id,
      missingRanges: [{ start: '2026-09-30', end: '2026-09-30' }],
    });
  });

  it.each(['2026-11-01', '2126-12-31'])(
    "holds the last interval's value after its end, at %s",
    (reference) => {
      const curve = create({
        intervals: [
          interval('2026-10-01', '2026-10-15'),
          interval('2026-10-16', '2026-10-31', '0.11'),
        ],
      }).value;
      expect(curve.valueOver(dayOf(reference)).value.value.toString()).toBe(
        '0.11',
      );
    },
  );

  it('exposes its first and last intervals', () => {
    const curve = create({
      intervals: [
        interval('2026-10-16', '2026-10-31', '0.11'),
        interval('2026-10-01', '2026-10-15'),
      ],
    }).value;
    expect(curve.firstInterval).toEqual(interval('2026-10-01', '2026-10-15'));
    expect(curve.lastInterval).toEqual(
      interval('2026-10-16', '2026-10-31', '0.11'),
    );
  });

  it('accepts a point interval with explicit zero for CDI and SELIC', () => {
    for (const index of [EEconomicIndex.CDI, EEconomicIndex.SELIC]) {
      const curve = create({
        index,
        intervals: [interval('2026-10-05', '2026-10-05', '0')],
      }).value;
      expect(curve.valueOver(dayOf('2026-10-05')).value.value.isZero()).toBe(
        true,
      );
    }
  });

  it.each<Partial<CreateCurveProps>>([
    { name: '   ' },
    { intervals: [] },
    { intervals: [interval('2026-10-01', '2026-10-31', '-0.01')] },
    {
      index: EEconomicIndex.SELIC,
      intervals: [interval('2026-10-01', '2026-10-31', '-0.01')],
    },
    {
      intervals: [
        interval('2026-10-01', '2026-10-10'),
        interval('2026-10-10', '2026-10-31'),
      ],
    },
    {
      intervals: [
        interval('2026-10-01', '2026-10-31'),
        interval('2026-10-05', '2026-10-05'),
      ],
    },
    {
      intervals: [
        interval('2026-10-01', '2026-10-31'),
        interval('2026-10-01', '2026-10-31'),
      ],
    },
  ])('rejects invalid curve content %#', (overrides) => {
    const result = create(overrides);
    expect(result.error).toBeInstanceOf(InvalidCurveError);
    expect(result.error.code).toBe(EAppErrorCode.INVALID_CURVE);
  });

  it.each([
    [
      'a business day',
      [
        interval('2026-10-01', '2026-10-06'),
        interval('2026-10-08', '2026-10-31'),
      ],
      { start: '2026-10-07', end: '2026-10-07' },
    ],
    [
      'business days around a weekend, reported from the first to the last',
      [
        interval('2026-10-01', '2026-10-02'),
        interval('2026-10-08', '2026-10-31'),
      ],
      { start: '2026-10-05', end: '2026-10-07' },
    ],
  ])('rejects a curve missing %s', (_, intervals, missing) => {
    const result = create({ intervals });
    expect(result.error.code).toBe(EAppErrorCode.CURVE_INTERVAL_GAP);
    expect(result.error.metadata).toEqual(missing);
  });

  it('accepts uncovered weekends and holidays between intervals', () => {
    // 10-10 and 10-11 are a weekend; 10-12 is a national holiday.
    const result = create({
      intervals: [
        interval('2026-10-01', '2026-10-09'),
        interval('2026-10-13', '2026-10-31', '0.11'),
      ],
    });
    expect(result.isOk()).toBe(true);
  });

  it('rejects a monthly curve missing a month', () => {
    const result = create({
      index: EEconomicIndex.IPCA,
      intervals: [
        interval('2027-01-01', '2027-01-31', '0.004'),
        interval('2027-03-01', '2027-03-31', '0.003'),
      ],
    });
    expect(result.error.code).toBe(EAppErrorCode.CURVE_INTERVAL_GAP);
    expect(result.error.metadata).toEqual({
      start: '2027-02-01',
      end: '2027-02-28',
    });
  });

  it('rejects an edit that leaves a gap without changing anything', () => {
    const curve = create().value.markPersisted();
    const result = curve.edit(
      {
        intervals: [
          interval('2026-10-01', '2026-10-06'),
          interval('2026-10-08', '2026-10-31'),
        ],
      },
      LATER,
    );
    expect(result.error.code).toBe(EAppErrorCode.CURVE_INTERVAL_GAP);
    expect(curve.revision).toBe(1);
    expect(curve.intervals).toEqual([interval('2026-10-01', '2026-10-31')]);
  });

  it('resolves monthly inflation, deflation and repeated monthly values', () => {
    const curve = create({
      index: EEconomicIndex.IPCA,
      intervals: [
        interval('2024-02-01', '2024-02-29', '-0.004'),
        interval('2024-03-01', '2024-04-30', '0.003'),
      ],
    }).value;
    for (const reference of ['2024-02-01', '2024-02-15', '2024-02-29']) {
      expect(curve.valueOver(dayOf(reference)).value.value.toString()).toBe(
        '-0.004',
      );
    }
    expect(curve.valueOver(dayOf('2024-04-30')).value.value.toString()).toBe(
      '0.003',
    );
    expect(curve.valueOver(dayOf('2024-01-01')).isErr()).toBe(true);
  });

  it.each([
    ['2024-02-02', '2024-02-29'],
    ['2024-02-01', '2024-02-28'],
    ['2024-02-01', '2024-02-01'],
  ])('rejects incomplete monthly range %s to %s', (start, end) => {
    expect(
      create({
        index: EEconomicIndex.IPCA,
        intervals: [interval(start, end)],
      }).isErr(),
    ).toBe(true);
  });

  describe('checkCoverage', () => {
    it('accepts periods with a value, declared or held', () => {
      const curve = create({
        intervals: [interval('2026-10-01', '2026-10-02', '0.10')],
      }).value;

      const covered = curve.checkCoverage(
        ['2026-10-02', '2026-10-05'].map(dayOf),
      );
      expect(covered.isOk()).toBe(true);
    });

    it('reports periods in a row without a value as one gap', () => {
      const curve = create({
        intervals: [
          interval('2026-10-05', '2026-10-06', '0.10'),
          interval('2026-10-07', '2026-10-30', '0.10'),
        ],
      }).value;

      const { error } = curve.checkCoverage(
        ['2026-10-01', '2026-10-02', '2026-10-05', '2026-09-30'].map(dayOf),
      );
      expect(error.code).toBe(EAppErrorCode.CURVE_COVERAGE_MISSING);
      expect(error.metadata).toEqual({
        curveId: curve.id,
        missingRanges: [
          { start: '2026-10-01', end: '2026-10-02' },
          { start: '2026-09-30', end: '2026-09-30' },
        ],
      });
    });

    it('reports whole months without a variation', () => {
      const curve = create({
        index: EEconomicIndex.IPCA,
        intervals: [interval('2026-09-01', '2026-10-31', '0.004')],
      }).value;

      const { error } = curve.checkCoverage(
        ['2026-07-01', '2026-08-01', '2026-09-01'].map(
          (month) => CalendarMonth.containing(CalendarDate.of(month)).days,
        ),
      );
      expect(error.metadata?.['missingRanges']).toEqual([
        { start: '2026-07-01', end: '2026-08-31' },
      ]);
    });
  });
});

describe('Curve.applyPublishedValues', () => {
  const published = (date: string, value = '0.12') => ({
    referenceDate: CalendarDate.of(date),
    value: IndexValue.of(value),
  });

  function systemCurve() {
    return Curve.reconstitute({
      id: 'curve-1',
      index: EEconomicIndex.CDI,
      ownerId: null,
      name: 'CDI',
      description: null,
      revision: 1,
      valuesRevision: 1,
      forecast: null,
      deletedAt: null,
      intervals: [interval('2026-09-17', '2026-10-30')],
    });
  }

  function rangesOf(curve: Curve) {
    return curve.intervals.map(({ range, value }) => [
      range.start.toIsoString(),
      range.end.toIsoString(),
      value.value.toFixed(),
    ]);
  }

  it('moves the last end for an unchanged value', () => {
    const curve = systemCurve();

    const result = curve.applyPublishedValues([published('2026-11-03')], LATER);

    expect(result.isOk()).toBe(true);
    expect(rangesOf(curve)).toEqual([['2026-09-17', '2026-11-03', '0.12']]);
  });

  it('closes the last interval the day before a new value and opens one', () => {
    const curve = systemCurve();

    curve.applyPublishedValues([published('2026-11-03', '0.13')], LATER);

    expect(rangesOf(curve)).toEqual([
      ['2026-09-17', '2026-11-02', '0.12'],
      ['2026-11-03', '2026-11-03', '0.13'],
    ]);
  });

  it('merges consecutive equal values within one call', () => {
    const curve = systemCurve();

    curve.applyPublishedValues(
      [
        published('2026-11-03', '0.13'),
        published('2026-11-04', '0.13'),
        published('2026-11-05', '0.12'),
      ],
      LATER,
    );

    expect(rangesOf(curve)).toEqual([
      ['2026-09-17', '2026-11-02', '0.12'],
      ['2026-11-03', '2026-11-04', '0.13'],
      ['2026-11-05', '2026-11-05', '0.12'],
    ]);
  });

  it('repeats the previous value over business days with nothing published', () => {
    const curve = systemCurve();

    const result = curve.applyPublishedValues(
      [published('2026-11-10', '0.13')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(curve)[0]).toEqual(['2026-09-17', '2026-11-09', '0.12']);
  });

  it('ignores dates up to the end, so a repeated event changes nothing', () => {
    const curve = systemCurve();

    const result = curve.applyPublishedValues(
      [published('2026-10-29', '0.5'), published('2026-10-30', '0.5')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(curve)).toEqual([['2026-09-17', '2026-10-30', '0.12']]);
    expect(curve.revision).toBe(1);
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it('applies only the dates after the end', () => {
    const curve = systemCurve();

    curve.applyPublishedValues(
      [published('2026-10-30', '0.5'), published('2026-11-03', '0.13')],
      LATER,
    );

    expect(rangesOf(curve)[1]).toEqual(['2026-11-03', '2026-11-03', '0.13']);
  });

  it('raises only the revision when unchanged values just move the end', () => {
    const curve = systemCurve();

    curve.applyPublishedValues(
      [published('2026-11-03'), published('2026-11-04')],
      LATER,
    );

    expect(curve.revision).toBe(2);
    expect(curve.valuesRevision).toBe(1);
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it('raises values changed once when a call opens an interval', () => {
    const curve = systemCurve();

    curve.applyPublishedValues(
      [published('2026-11-03'), published('2026-11-04', '0.13')],
      LATER,
    );

    expect(curve.revision).toBe(2);
    expect(curve.valuesRevision).toBe(2);
    expect(curve.getDomainEvents()).toEqual([expect.any(CurveValuesChanged)]);
  });

  describe('of a monthly curve', () => {
    function ipcaCurve() {
      return Curve.reconstitute({
        id: 'curve-1',
        index: EEconomicIndex.IPCA,
        ownerId: null,
        name: 'IPCA',
        description: null,
        revision: 1,
        valuesRevision: 1,
        forecast: null,
        deletedAt: null,
        intervals: [interval('2026-07-01', '2026-07-31', '0.0007')],
      });
    }

    it('covers the whole month of each value, including deflation', () => {
      const curve = ipcaCurve();

      const result = curve.applyPublishedValues(
        [published('2026-08-01', '-0.0032'), published('2026-09-01', '0.0082')],
        LATER,
      );

      expect(result.isOk()).toBe(true);
      expect(rangesOf(curve)).toEqual([
        ['2026-07-01', '2026-07-31', '0.0007'],
        ['2026-08-01', '2026-08-31', '-0.0032'],
        ['2026-09-01', '2026-09-30', '0.0082'],
      ]);
      expect(curve.getDomainEvents()).toEqual([expect.any(CurveValuesChanged)]);
    });

    it('moves the end a whole month for an unchanged value, leaving results current', () => {
      const curve = ipcaCurve();

      curve.applyPublishedValues([published('2026-08-01', '0.0007')], LATER);

      expect(rangesOf(curve)).toEqual([['2026-07-01', '2026-08-31', '0.0007']]);
      expect(curve.valuesRevision).toBe(1);
      expect(curve.getDomainEvents()).toEqual([]);
    });

    it('takes any day of a month as that month', () => {
      const curve = ipcaCurve();

      curve.applyPublishedValues([published('2026-08-15', '-0.0032')], LATER);

      expect(rangesOf(curve)[1]).toEqual([
        '2026-08-01',
        '2026-08-31',
        '-0.0032',
      ]);
    });

    it('ignores the last month applied again', () => {
      const curve = ipcaCurve();

      curve.applyPublishedValues([published('2026-07-01', '0.5')], LATER);

      expect(curve.revision).toBe(1);
    });

    it.each(['0.0082', '0.0007'])(
      'rejects %s after a month with no value, changing nothing',
      (value) => {
        const curve = ipcaCurve();

        const result = curve.applyPublishedValues(
          [published('2026-09-01', value)],
          LATER,
        );

        expect(result.error.code).toBe(EAppErrorCode.CURVE_INTERVAL_GAP);
        expect(result.error.metadata).toMatchObject({
          start: '2026-08-01',
          end: '2026-08-31',
        });
        expect(rangesOf(curve)).toEqual([
          ['2026-07-01', '2026-07-31', '0.0007'],
        ]);
      },
    );
  });
});

describe('Curve.applyForecastSurvey', () => {
  const day = (iso: string) => CalendarDate.of(iso);
  const median = (start: string, end: string, value: string) => ({
    period: CalendarDateRange.of(day(start), day(end)),
    value: IndexValue.of(value),
  });
  const published = (date: string, value: string) => ({
    referenceDate: day(date),
    value: IndexValue.of(value),
  });
  const SURVEY = [
    median('2026-01-01', '2026-12-31', '0.052028'),
    median('2027-01-01', '2027-12-31', '0.053765'),
    median('2026-12-01', '2026-12-31', '0.0041'),
    median('2027-01-01', '2027-01-31', '0.005'),
  ];

  function ipcaCurve() {
    return Curve.reconstitute({
      id: 'curve-1',
      index: EEconomicIndex.IPCA,
      ownerId: null,
      name: 'IPCA',
      description: null,
      revision: 1,
      valuesRevision: 1,
      forecast: null,
      deletedAt: null,
      intervals: [interval('2026-11-01', '2026-11-30', '0.0036')],
    });
  }

  function surveyedCurve() {
    const curve = ipcaCurve();
    curve.applyForecastSurvey(day('2026-12-18'), SURVEY, AT);
    return curve.markPersisted();
  }

  const valueOn = (curve: Curve, date: string) =>
    curve.valueOver(dayOf(date)).value.value.toFixed();

  it('follows the surveyed months, then spreads each year over its other months', () => {
    const curve = surveyedCurve();

    expect(valueOn(curve, '2026-11-30')).toBe('0.0036');
    expect(valueOn(curve, '2026-12-01')).toBe('0.0041');
    expect(valueOn(curve, '2027-01-31')).toBe('0.005');
    // 1.053765 ^ (1/12) - 1 = 0.00437366, to four places of a percentage.
    expect(valueOn(curve, '2027-02-01')).toBe('0.004374');
  });

  it('holds the last forecast value onwards', () => {
    const curve = surveyedCurve();

    expect(valueOn(curve, '2045-06-10')).toBe(curve.heldValue.value.toFixed());
    expect(curve.heldValue.equals(curve.lastInterval.value)).toBe(false);
  });

  it('raises values changed, so simulations are recalculated', () => {
    const curve = ipcaCurve();

    curve.applyForecastSurvey(day('2026-12-18'), SURVEY, LATER);

    expect(curve.forecast?.surveyDate.toIsoString()).toBe('2026-12-18');
    expect(curve.valuesRevision).toBe(2);
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurveValuesChanged),
      expect.any(CurveForecastSurveyApplied),
    ]);
  });

  it('raises the survey it applied, with the medians as surveyed', () => {
    const curve = ipcaCurve();

    curve.applyForecastSurvey(
      day('2026-12-18'),
      [
        median('2026-12-01', '2026-12-31', '0.0041'),
        median('2027-01-01', '2027-12-31', '0.053765'),
      ],
      LATER,
    );

    expect(curve.getDomainEvents()[1]).toMatchObject({
      eventType: 'CurveForecastSurveyApplied',
      aggregateId: curve.id,
      index: 'IPCA',
      surveyDate: '2026-12-18',
      medians: [
        { startDate: '2026-12-01', endDate: '2026-12-31', value: '0.0041' },
        { startDate: '2027-01-01', endDate: '2027-12-31', value: '0.053765' },
      ],
    });
  });

  it("refuses a survey on a user's curve, changing nothing", () => {
    const curve = create().value.markPersisted();

    const result = curve.applyForecastSurvey(
      day('2026-12-18'),
      [median('2026-12-10', '2027-01-27', '0.1375')],
      LATER,
    );

    expect(result.error.code).toBe(EAppErrorCode.INVALID_CURVE);
    expect(curve.revision).toBe(1);
    expect(curve.forecast).toBeNull();
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it.each(['2026-12-18', '2026-12-17'])(
    'ignores the survey of %s once it has a later or equal one',
    (surveyDate) => {
      const curve = surveyedCurve();

      const result = curve.applyForecastSurvey(
        day(surveyDate),
        [median('2026-12-01', '2026-12-31', '0.09')],
        LATER,
      );

      expect(result.isOk()).toBe(true);
      expect(curve.revision).toBe(2);
      expect(valueOn(curve, '2026-12-01')).toBe('0.0041');
      expect(curve.getDomainEvents()).toEqual([]);
    },
  );

  it('keeps results current when a newer survey expects the same', () => {
    const curve = surveyedCurve();

    curve.applyForecastSurvey(day('2026-12-21'), SURVEY, LATER);

    expect(curve.forecast?.surveyDate.toIsoString()).toBe('2026-12-21');
    expect(curve.revision).toBe(3);
    expect(curve.valuesRevision).toBe(2);
    // A curve that follows this one still has to take the newer survey.
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurveForecastSurveyApplied),
    ]);
  });

  it('keeps the published value of a month the survey still covers', () => {
    const curve = ipcaCurve();

    curve.applyForecastSurvey(
      day('2026-12-18'),
      [median('2026-11-01', '2026-11-30', '0.09'), ...SURVEY],
      LATER,
    );

    expect(valueOn(curve, '2026-11-15')).toBe('0.0036');
    expect(curve.forecast?.firstInterval.range.start.toIsoString()).toBe(
      '2026-12-01',
    );
  });

  it('rejects a survey that skips a month not published yet, changing nothing', () => {
    const curve = ipcaCurve();

    const result = curve.applyForecastSurvey(
      day('2027-01-12'),
      [median('2027-01-01', '2027-01-31', '0.005')],
      LATER,
    );

    expect(result.error.code).toBe(EAppErrorCode.CURVE_INTERVAL_GAP);
    expect(result.error.metadata).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
    });
    expect(curve.revision).toBe(1);
    expect(curve.forecast).toBeNull();
  });

  it('rejects a survey that says nothing about the curve', () => {
    const cdi = create({ ownerId: null }).value;

    expect(
      cdi.applyForecastSurvey(day('2026-12-18'), [], LATER).error.code,
    ).toBe(EAppErrorCode.INVALID_CURVE);
    expect(
      ipcaCurve().applyForecastSurvey(day('2026-12-18'), [SURVEY[0]], LATER)
        .error.code,
    ).toBe(EAppErrorCode.INVALID_CURVE);
  });

  it('replaces a forecast month with its published value', () => {
    const curve = surveyedCurve();

    curve.applyPublishedValues([published('2026-12-01', '0.0052')], LATER);

    expect(valueOn(curve, '2026-12-15')).toBe('0.0052');
    expect(valueOn(curve, '2027-01-15')).toBe('0.005');
    expect(curve.forecast?.firstInterval.range.start.toIsoString()).toBe(
      '2027-01-01',
    );
    expect(curve.valuesRevision).toBe(3);
    expect(curve.getDomainEvents()).toEqual([expect.any(CurveValuesChanged)]);
  });

  it('recalculates for a month equal to the last one but not to its forecast', () => {
    const curve = surveyedCurve();

    curve.applyPublishedValues([published('2026-12-01', '0.0036')], LATER);

    expect(curve.intervals).toHaveLength(1);
    expect(valueOn(curve, '2026-12-15')).toBe('0.0036');
    expect(curve.valuesRevision).toBe(3);
    expect(curve.getDomainEvents()).toEqual([expect.any(CurveValuesChanged)]);
  });

  it('leaves results current when a month is published as forecast', () => {
    const curve = surveyedCurve();

    curve.applyPublishedValues([published('2026-12-01', '0.0041')], LATER);

    expect(curve.lastInterval.range.end.toIsoString()).toBe('2026-12-31');
    expect(curve.revision).toBe(3);
    expect(curve.valuesRevision).toBe(2);
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it('has no forecast left once every month of it is published', () => {
    const curve = ipcaCurve();
    curve.applyForecastSurvey(
      day('2026-12-18'),
      [median('2026-12-01', '2026-12-31', '0.0041')],
      AT,
    );

    curve.applyPublishedValues([published('2026-12-01', '0.0052')], LATER);

    expect(curve.forecast).toBeNull();
    expect(valueOn(curve, '2027-01-15')).toBe('0.0052');
  });

  it('drops the forecast of months stored as intervals', () => {
    const curve = surveyedCurve();

    const restored = Curve.reconstitute({
      id: curve.id,
      index: curve.index,
      ownerId: null,
      name: curve.name,
      description: null,
      revision: 3,
      valuesRevision: 3,
      deletedAt: null,
      forecast: curve.forecast,
      intervals: [
        ...curve.intervals,
        interval('2026-12-01', '2026-12-31', '0.0052'),
      ],
    });

    expect(restored.forecast?.firstInterval.range.start.toIsoString()).toBe(
      '2027-01-01',
    );
  });

  it('duplicates the forecast as intervals of the copy', () => {
    const curve = surveyedCurve();

    const copy = curve.duplicateFor('user-1', LATER).value;

    expect(copy.forecast).toBeNull();
    expect(copy.lastInterval.range.end.toIsoString()).toBe('2027-12-31');
    expect(valueOn(copy, '2030-01-01')).toBe(valueOn(curve, '2030-01-01'));
  });
});

describe('IndexValueConvention.annualEquivalentOf', () => {
  it('compounds a monthly variation over a year and keeps an annual rate', () => {
    const annual = (index: EEconomicIndex, value: string) =>
      INDEX_VALUE_CONVENTIONS[index]
        .annualEquivalentOf(IndexValue.of(value))
        .toDecimalPlaces(6)
        .toFixed();

    expect(annual(EEconomicIndex.IPCA, '0.0036')).toBe('0.044066');
    expect(annual(EEconomicIndex.IPCA, '-0.0032')).toBe('-0.037731');
    expect(annual(EEconomicIndex.CDI, '0.1365')).toBe('0.1365');
  });
});
