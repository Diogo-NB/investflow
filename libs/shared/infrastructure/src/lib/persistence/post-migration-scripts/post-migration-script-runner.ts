import type { INestApplicationContext } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Clock } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { PrismaService } from '../prisma/prisma.service';
import { UnitOfWork } from '../unit-of-work';

interface PostMigrationScriptDefinition {
  // When it was written, as yyyymmddhhmmss.
  readonly createdAt: string;
  readonly name: string;
  // What it returns is stored as its output.
  run(
    app: INestApplicationContext,
  ): Promise<Result<Prisma.InputJsonObject | undefined, AppError>>;
}

export class PostMigrationScript {
  // Also the name of its file, so files sort in the order they run.
  readonly id: string;
  readonly name: string;
  readonly run: PostMigrationScriptDefinition['run'];

  constructor({ createdAt, name, run }: PostMigrationScriptDefinition) {
    this.id = `${createdAt}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    this.name = name;
    this.run = run;
  }
}

export class PostMigrationScriptRunner {
  constructor(private readonly app: INestApplicationContext) {}

  // False when the script is already recorded, so it did not run. The record,
  // the script's changes, and its events commit together or not at all.
  async runOnce(script: PostMigrationScript): Promise<boolean> {
    const unitOfWork = this.app.get(UnitOfWork);
    const prisma = this.app.get(PrismaService);
    const clock = this.app.get(Clock);
    const { id, name } = script;
    try {
      return await unitOfWork.run(async () => {
        // Recording it before it runs makes an overlapping deploy wait for
        // this transaction, and skip the script once it commits.
        const { count } = await prisma.client.postMigrationScriptRun.createMany(
          {
            data: [{ id, name, startedAt: clock.now().date }],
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
