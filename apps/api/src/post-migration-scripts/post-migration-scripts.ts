import type { PostMigrationScript } from '@investflow/shared-infrastructure';

// In the order they run. Listed by hand because the bundle has no folder to
// read; the spec fails when a script's file is missing here.
export const postMigrationScripts: readonly PostMigrationScript[] = [];
