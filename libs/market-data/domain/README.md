# Market Data Domain

Published index values and market forecasts, framework-free: `PublishedIndexSeries`, one aggregate per index and year so a load stays bounded, `IndexForecastSurvey`, one immutable aggregate per index and survey date, and the events they raise.

`FORECAST_MEDIAN_CONVENTIONS` is the single place that says what a survey's median means for each index and which periods it accepts, keyed exhaustively by `ForecastIndex`, so a new one does not compile without its entry. `CopomCalendar` says when the rate decided at each `CopomMeeting` is in force, and estimates the dates not announced yet.

Consumers import its public API through `@investflow/market-data-domain`.
