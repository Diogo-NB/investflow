import {
  CalendarDateRange,
  DomainError,
  EAppErrorCode,
} from '@investflow/shared-domain';

function coverageMessage(missing: readonly CalendarDateRange[]): string {
  const [first, ...others] = missing;
  const gap = first.start.equals(first.end)
    ? `Não há valor do índice em ${first.start.toPtBrString()}`
    : `Não há valores do índice entre ${first.start.toPtBrString()} e ${first.end.toPtBrString()}`;
  const more = others.length
    ? ` e em mais ${others.length} ${others.length === 1 ? 'período' : 'períodos'}`
    : '';
  return `${gap}${more}.`;
}

export class IndexValueCoverageError extends DomainError {
  constructor(missing: readonly CalendarDateRange[]) {
    super(coverageMessage(missing), {
      code: EAppErrorCode.INDEX_VALUE_COVERAGE_MISSING,
      metadata: {
        missingRanges: missing.map(({ start, end }) => ({
          start: start.toIsoString(),
          end: end.toIsoString(),
        })),
      },
    });
  }
}
