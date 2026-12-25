export interface IndexValueInterval {
  readonly startDate: string;
  // Inclusive.
  readonly endDate: string;
  // Decimal fraction in the index's convention: 0.12 is 12% a.a. for CDI and
  // SELIC, 0.004 is 0.4% in the month for IPCA.
  readonly value: string;
}
