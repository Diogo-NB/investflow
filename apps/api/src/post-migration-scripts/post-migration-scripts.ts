import type { PostMigrationScript } from '@investflow/shared-infrastructure';
import { recalculateMarketSimulations } from './20261225-recalculate-market-simulations';

// This order is the one they run in. Listed by hand because the bundle has no folder to
// read; the spec fails when a script's file is missing here.
export const postMigrationScripts: readonly PostMigrationScript[] = [
  recalculateMarketSimulations,
];
