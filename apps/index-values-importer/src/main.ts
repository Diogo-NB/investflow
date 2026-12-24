import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { PublishedIndexValuesImportJob } from '@investflow/market-data-infrastructure';
import { parseImporterOptions } from './app/importer-options';
import { ImporterModule } from './app/importer.module';

async function main(): Promise<void> {
  const options = parseImporterOptions(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(ImporterModule, {
    logger: ['error', 'warn'],
  });
  try {
    await app.get(PublishedIndexValuesImportJob).importIndex(options);
    console.log(`${options.index}: imported`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error('Importing the index values failed:', error);
  process.exitCode = 1;
});
