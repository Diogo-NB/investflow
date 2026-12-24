import type { INestApplicationContext } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Clock } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { PrismaService } from '../prisma/prisma.service';
import { UnitOfWork } from '../unit-of-work';

export interface PostMigrationScript {
  // Its file name: the day it was written and what it does.
  readonly id: string;
  // What it returns is stored as its output.
  run(
    app: INestApplicationContext,
  ): Promise<Result<Prisma.InputJsonObject | undefined, AppError>>;
}

export class PostMigrationScriptRunner {
  constructor(private readonly app: INestApplicationContext) {}

  // False when the script is already recorded, so it did not run. The record,
  // the script's changes, and its events commit together or not at all.
  async runOnce(script: PostMigrationScript): Promise<boolean> {
    const unitOfWork = this.app.get(UnitOfWork);
    const prisma = this.app.get(PrismaService);
    const clock = this.app.get(Clock);
    const { id } = script;
    try {
      return await unitOfWork.run(async () => {
        // Recording it before it runs makes an overlapping deploy wait for
        // this transaction, and skip the script once it commits.
        const { count } = await prisma.client.postMigrationScriptRun.createMany(
          {
            data: [{ id, startedAt: clock.now().date }],
            skipDuplicates: true,
          },
        );
        if (count === 0) return false;

        const result = await script.run(this.app);
        if (result.isErr()) throw result.error;
        await prisma.client.postMigrationScriptRun.update({
          where: { id },
          data: {
            finishedAt: clock.now().date,
            output: result.value,
          },
        });
        return true;
      });
    } catch (error) {
      throw new Error(`Post-migration script ${id} failed`, { cause: error });
    }
  }
}
