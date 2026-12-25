import 'reflect-metadata';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  ApplyPublishedIndexValuesCommand,
  ApplyPublishedIndexValuesUseCase,
  CreateOfferCommand,
  CreateOfferUseCase,
} from '@investflow/investment-simulator-application';
import { ETitleType } from '@investflow/investment-simulator-domain';
import {
  IndexHistoriesModule,
  OffersModule,
} from '@investflow/investment-simulator-infrastructure';
import { AppError, Result } from '@investflow/shared-domain';
import {
  ClockModule,
  PrismaModule,
  PrismaService,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import { offers, publishedAnnualRates } from './investment-simulator/fixtures';

// Provides what the host normally makes global, without authentication,
// HTTP, or the outbox poller.
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ClockModule,
    PrismaModule,
  ],
  exports: [ClockModule],
})
class SeedInfrastructureModule {}

@Module({
  imports: [SeedInfrastructureModule, IndexHistoriesModule, OffersModule],
})
class SeedModule {}

// Goes through the use cases, so everything obeys the domain rules and raises its
// events. Existing system offers, matched by the terms that identify them, and
// dates that already have a published value are left untouched.
async function seedSystemContent(): Promise<{ offersCreated: number }> {
  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn'],
  });
  try {
    const prisma = app.get(PrismaService);
    const createOffer = app.get(CreateOfferUseCase);
    const applyPublishedValues = app.get(ApplyPublishedIndexValuesUseCase);
    const unitOfWork = app.get(UnitOfWork);
    const run = (execute: () => Promise<Result<unknown, AppError>>) =>
      unitOfWork.run(async () => {
        const result = await execute();
        if (result.isErr()) throw result.error;
      });

    let offersCreated = 0;
    for (const offer of offers) {
      const existing = await prisma.client.offer.findFirst({
        where: {
          ownerId: null,
          deletedAt: null,
          terms: {
            is: {
              titleType: offer.titleType,
              issuerName: offer.issuerName,
              maturityDate: new Date(offer.maturityDate),
              remunerationType: offer.remunerationTerms.kind,
              rateValue: offer.remunerationTerms.rate,
            },
          },
        },
      });
      if (existing) continue;

      const command = CreateOfferCommand.fromRequest(null, {
        ...offer,
        titleType: offer.titleType as ETitleType,
      });
      await run(() => createOffer.execute(command));
      offersCreated++;
    }

    for (const index of ['CDI', 'SELIC'] as const) {
      const command = ApplyPublishedIndexValuesCommand.fromRequest({
        index,
        values: publishedAnnualRates,
      });
      await run(() => applyPublishedValues.execute(command));
    }
    return { offersCreated };
  } finally {
    await app.close();
  }
}

async function main(): Promise<void> {
  const { offersCreated } = await seedSystemContent();
  console.log(
    `Seeded ${offersCreated} of ${offers.length} system offers, and the CDI and SELIC published until ${publishedAnnualRates.at(-1)?.referenceDate}.`,
  );
}

main().catch((error: unknown) => {
  console.error('Database seed failed:', error);
  process.exitCode = 1;
});
