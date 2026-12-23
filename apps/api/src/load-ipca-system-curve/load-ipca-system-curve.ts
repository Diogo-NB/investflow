import 'reflect-metadata';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  CreateCurveCommand,
  CreateCurveUseCase,
  CurveRepository,
} from '@investflow/investment-simulator-application';
import { CurvesModule } from '@investflow/investment-simulator-infrastructure';
import { NotFoundError } from '@investflow/shared-domain';
import {
  ClockModule,
  PrismaModule,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import { ipcaSystemCurve } from './ipca-system-curve';

const USAGE = `Usage: node load-ipca-system-curve.js [--commit]

Creates the IPCA system curve. Without --commit it applies the domain rules and
writes the curve, then rolls back before the outbox row is written.`;

// Without authentication, HTTP, consumers, or the outbox poller: the running
// API's poller publishes the event this records.
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ClockModule,
    PrismaModule,
  ],
  exports: [ClockModule],
})
class LoadInfrastructureModule {}

@Module({ imports: [LoadInfrastructureModule, CurvesModule] })
class LoadIpcaSystemCurveModule {}

class DryRunRollback extends Error {}

function parseOptions(args: readonly string[]): { isCommit: boolean } {
  const unknown = args.filter((arg) => arg !== '--commit');
  if (unknown.length > 0) throw new Error(`${unknown.join(' ')}\n\n${USAGE}`);
  return { isCommit: args.includes('--commit') };
}

async function main(): Promise<void> {
  const { isCommit } = parseOptions(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(
    LoadIpcaSystemCurveModule,
    { logger: ['error', 'warn'] },
  );
  try {
    const { index, name, intervals } = ipcaSystemCurve;
    const existing = await app
      .get(CurveRepository)
      .findSystemCurve(index, name);
    if (existing.isOk()) {
      throw new Error(`System curve ${name} already exists. Nothing written.`);
    }
    if (!(existing.error instanceof NotFoundError)) throw existing.error;

    const createCurve = app.get(CreateCurveUseCase);
    await app.get(UnitOfWork).run(async () => {
      const created = await createCurve.execute(
        CreateCurveCommand.fromRequest(null, ipcaSystemCurve),
      );
      if (created.isErr()) throw created.error;
      console.log(
        `${name}: ${intervals.length} intervals, ${intervals[0].startDate} to ${intervals[intervals.length - 1].endDate}`,
      );
      if (!isCommit) throw new DryRunRollback();
    });
    console.log('Committed.');
  } catch (error) {
    if (!(error instanceof DryRunRollback)) throw error;
    console.log('Dry run: rolled back. Pass --commit to write.');
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error('Loading the IPCA system curve failed:', error);
  process.exitCode = 1;
});
