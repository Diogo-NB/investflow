import type { PostMigrationScript } from '@investflow/shared-infrastructure';
import { recalculateForecastSimulations } from './20261226-recalculate-forecast-simulations';

// This order is the one they run in. Listed by hand because the bundle has no folder to
// read; the spec fails when a script's file is missing here.
export const postMigrationScripts: readonly PostMigrationScript[] = [
  recalculateForecastSimulations,
];
