import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { PostMigrationScriptRunner } from '@investflow/shared-infrastructure';
import { postMigrationScripts } from './post-migration-scripts/post-migration-scripts';
import { PostMigrationScriptsModule } from './post-migration-scripts/post-migration-scripts.module';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(
    PostMigrationScriptsModule,
    { logger: ['error', 'warn'] },
  );
  try {
    const runner = new PostMigrationScriptRunner(app);
    console.log(`Post-migration scripts: ${postMigrationScripts.length}`);
    for (const script of postMigrationScripts) {
      const ran = await runner.runOnce(script);
      console.log(`${script.name}: ${ran ? 'ran' : 'already ran'}`);
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error('Running the post-migration scripts failed:', error);
  process.exitCode = 1;
});
