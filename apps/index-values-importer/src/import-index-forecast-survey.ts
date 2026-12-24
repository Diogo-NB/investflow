import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import {
  FORECAST_INDEXES,
  ForecastIndex,
} from '@investflow/market-data-domain';
import { IndexForecastSurveyImportJob } from '@investflow/market-data-infrastructure';
import { ImporterModule } from './app/importer.module';

const INDEX_OPTION = '--index=';
const USAGE = `Usage: node import-index-forecast-survey.js --index=${FORECAST_INDEXES.join('|')}

Imports the latest Focus survey of what the market expects of one index. A
survey already stored writes nothing.`;

function parseIndex(args: readonly string[]): ForecastIndex {
  const index = FORECAST_INDEXES.find(
    (known) => args.length === 1 && args[0] === `${INDEX_OPTION}${known}`,
  );
  if (!index) throw new Error(`Invalid or missing --index\n\n${USAGE}`);
  return index;
}

async function main(): Promise<void> {
  const index = parseIndex(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(ImporterModule, {
    logger: ['error', 'warn'],
  });
  try {
    const surveyDate = await app
      .get(IndexForecastSurveyImportJob)
      .importLatest(index);
    console.log(
      surveyDate
        ? `${index}: imported the survey of ${surveyDate.toIsoString()}`
        : `${index}: the latest survey is already stored`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error('Importing the index forecast survey failed:', error);
  process.exitCode = 1;
});
