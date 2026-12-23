# Market Data Infrastructure

Adapters for published index values and forecast surveys:

- `PublishedIndexValuesImportModule`: the Banco Central reader, the Prisma repository, and the import job. It needs Clock, PrismaService, UnitOfWork, and DomainEventRecorder from the host.
- `IndexForecastSurveyImportModule`: the same for the Focus survey, with the same needs.
- `PublishedIndexValuesHttpModule`: the endpoints with the latest value of each index and one index's values between two dates. It needs PrismaService from the host.

Consumers import its public API through `@investflow/market-data-infrastructure`.
