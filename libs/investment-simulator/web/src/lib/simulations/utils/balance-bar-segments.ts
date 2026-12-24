/**
 * The heights of a month's stacked balance bar, for plotting only. Their sum
 * is always the gross balance: a loss has no segment of its own and only
 * shortens the invested one.
 */
export function balanceBarSegments(
  grossBalance: string,
  accumulatedEarnings: string,
): { readonly invested: number; readonly earnings: number } {
  const earnings = Math.max(0, Number(accumulatedEarnings));
  return { invested: Number(grossBalance) - earnings, earnings };
}
