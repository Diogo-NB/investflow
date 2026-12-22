import { backendTestConfig } from '../../../vitest.backend.mts';

export default backendTestConfig(
  'market-data-infrastructure',
  import.meta.dirname,
);
