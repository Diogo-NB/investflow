import { backendTestConfig } from '../../../vitest.backend.mts';

export default backendTestConfig(
  'market-data-application',
  import.meta.dirname,
);
