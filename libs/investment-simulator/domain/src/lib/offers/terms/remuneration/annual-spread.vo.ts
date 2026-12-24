import {
  DomainError,
  EAppErrorCode,
  Result,
  ValueObject,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';

export class InvalidAnnualSpreadError extends DomainError {
  constructor(message: string, input: Decimal.Value) {
    super(message, {
      code: EAppErrorCode.INVALID_RATE,
      metadata: { input: String(input) },
    });
  }
}

// The yearly rate a title pays over its index. Zero and negative ones are
// contracted: Tesouro Selic and Tesouro IPCA+ have been sold below their index.
export class AnnualSpread extends ValueObject<AnnualSpread> {
  private constructor(readonly value: Decimal) {
    super();
  }

  static create(
    value: Decimal.Value,
  ): Result<AnnualSpread, InvalidAnnualSpreadError> {
    let decimal: Decimal;
    try {
      decimal = new Decimal(value);
    } catch {
      return Result.err(
        new InvalidAnnualSpreadError('Informe um número válido.', value),
      );
    }
    if (!decimal.isFinite()) {
      return Result.err(
        new InvalidAnnualSpreadError('Informe um número finito.', value),
      );
    }
    // At -100% nothing would be left of the investment.
    if (decimal.lessThanOrEqualTo(-1)) {
      return Result.err(
        new InvalidAnnualSpreadError(
          'A taxa somada ao índice deve ser maior que -100%.',
          value,
        ),
      );
    }
    return Result.ok(new AnnualSpread(decimal));
  }

  static of(value: Decimal.Value): AnnualSpread {
    const result = AnnualSpread.create(value);
    if (result.isErr()) throw result.error;
    return result.value;
  }

  equals(other: AnnualSpread): boolean {
    return this.value.equals(other.value);
  }
}
