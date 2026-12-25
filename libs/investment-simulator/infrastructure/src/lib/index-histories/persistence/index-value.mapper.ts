import { IndexValue } from '@investflow/investment-simulator-domain';
import { AppError, EAppErrorCode } from '@investflow/shared-domain';

export class IndexValueMapper {
  static toPersistence({ value }: IndexValue): string {
    // DECIMAL(65, 30) would round silently.
    if (value.decimalPlaces() > 30 || value.abs().gte('1e35')) {
      throw new AppError(
        'O valor do índice não pode ser armazenado sem arredondamento.',
        {
          code: EAppErrorCode.INDEX_VALUE_NOT_REPRESENTABLE,
          kind: 'validation',
          metadata: { value: value.toString() },
        },
      );
    }
    return value.toString();
  }
}
