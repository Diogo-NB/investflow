import type { INestApplicationContext } from '@nestjs/common';
import { AppError, Result } from '@investflow/shared-domain';
import { PrismaService } from '../prisma/prisma.service';
import { UnitOfWork } from '../unit-of-work';

export interface PostMigrationScript {
  // The name of its file, without the extension.
  readonly name: string;
  run(app: INestApplicationContext): Promise<Result<unknown, AppError>>;
}

export class PostMigrationScriptRunner {
  constructor(private readonly app: INestApplicationContext) {}

  // False when the script is already recorded, so it did not run. The record,
  // the script's changes, and its events commit together or not at all.
  async runOnce(script: PostMigrationScript): Promise<boolean> {
    const unitOfWork = this.app.get(UnitOfWork);
    const prisma = this.app.get(PrismaService);
    try {
      return await unitOfWork.run(async () => {
        // Recording it before it runs makes an overlapping deploy wait for
        // this transaction, and skip the script once it commits.
        const { count } = await prisma.client.postMigrationScriptRun.createMany(
          { data: [{ scriptName: script.name }], skipDuplicates: true },
        );
        if (count === 0) return false;

        const result = await script.run(this.app);
        if (result.isErr()) throw result.error;
        return true;
      });
    } catch (error) {
      throw new Error(`Post-migration script ${script.name} failed`, {
        cause: error,
      });
    }
  }
}
