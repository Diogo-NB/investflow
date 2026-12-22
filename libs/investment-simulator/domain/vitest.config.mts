import { backendTestConfig } from '../../../vitest.backend.mts';

export default backendTestConfig(
  'investment-simulator-domain',
  import.meta.dirname,
);
