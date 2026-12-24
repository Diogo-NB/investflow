# Market Data Domain

Published index values and market forecasts, framework-free: `PublishedIndexSeries`, one aggregate per index and year so a load stays bounded, `IndexForecastSurvey`, one immutable aggregate per index and survey date, and the events they raise.

Consumers import its public API through `@investflow/market-data-domain`.
