import { relative } from 'node:path';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { defineConfig } from 'vitest/config';

// Integration specs need PostgreSQL and Floci, so only the `integration`
// target, which sets this mode, runs them.
export function backendTestConfig(name: string, root: string) {
  return defineConfig(({ mode }) => ({
    root,
    cacheDir: `${import.meta.dirname}/node_modules/.vite/${relative(import.meta.dirname, root)}`,
    plugins: [nxViteTsPaths()],
    test: {
      name,
      watch: false,
      globals: true,
      environment: 'node',
      passWithNoTests: true,
      include:
        mode === 'integration'
          ? ['src/**/*.integration.spec.ts']
          : ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
      exclude: mode === 'integration' ? [] : ['src/**/*.integration.spec.ts'],
      reporters: ['default'],
    },
  }));
}
