import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { postMigrationScripts } from './post-migration-scripts';

const WORKSPACE = join(__dirname, '../../../..');

describe('Post-migration scripts', () => {
  it('lists every script file, with the id its file is named after, oldest first', () => {
    const files = readdirSync(__dirname)
      .filter((file) => /^\d{14}-.+\.ts$/.test(file))
      .map((file) => file.replace(/\.ts$/, ''))
      .sort();

    expect(postMigrationScripts.map((script) => script.id)).toEqual(files);
  });

  // The deploy skips the scripts when the image lacks this folder, so a wrong
  // name would skip them in every deploy without failing.
  it('run in the deploy because of the migration that creates their table', () => {
    const compose = readFileSync(
      join(WORKSPACE, 'infra/dokploy/compose.yaml'),
      'utf8',
    );
    const migration = /-d prisma\/migrations\/(\w+)/.exec(compose)?.[1];
    const runner = /exec node ([\w-]+)\.js/.exec(compose)?.[1];

    expect(
      readFileSync(
        join(
          WORKSPACE,
          `libs/shared/infrastructure/prisma/migrations/${migration}/migration.sql`,
        ),
        'utf8',
      ),
    ).toContain('CREATE TABLE "post_migration_script_runs"');
    expect(existsSync(join(__dirname, `../${runner}.ts`))).toBe(true);
  });
});
