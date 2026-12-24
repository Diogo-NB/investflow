export abstract class ValueObject<T extends ValueObject<T>> {
  abstract equals(other: T): boolean;

  // For optional parts: absent on both sides counts as equal.
  protected static areEqual<P extends { equals(other: P): boolean }>(
    one: P | null | undefined,
    other: P | null | undefined,
  ): boolean {
    return one && other ? one.equals(other) : !one && !other;
  }
}
