import nx from '@nx/eslint-plugin';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: [
      '**/dist',
      '**/out-tsc',
      '**/vite.config.*.timestamp*',
      '**/vitest.config.*.timestamp*',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
          depConstraints: [
            {
              sourceTag: 'platform:browser',
              onlyDependOnLibsWithTags: [
                'platform:browser',
                'platform:neutral',
              ],
            },
            {
              sourceTag: 'platform:server',
              onlyDependOnLibsWithTags: ['platform:server', 'platform:neutral'],
            },
            {
              sourceTag: 'type:web-app',
              onlyDependOnLibsWithTags: ['type:web-feature'],
            },
            {
              sourceTag: 'type:web-feature',
              notDependOnLibsWithTags: [
                'layer:domain',
                'layer:application',
                'layer:infrastructure',
                'layer:types',
                'platform:server',
              ],
            },
            {
              sourceTag: 'scope:investment-simulator',
              onlyDependOnLibsWithTags: [
                'scope:investment-simulator',
                'scope:market-data-contracts',
                'scope:shared',
              ],
            },
            {
              sourceTag: 'scope:market-data',
              onlyDependOnLibsWithTags: [
                'scope:market-data',
                'scope:market-data-contracts',
                'scope:shared',
              ],
            },
            {
              sourceTag: 'scope:market-data-contracts',
              onlyDependOnLibsWithTags: ['scope:market-data-contracts'],
            },
            {
              sourceTag: 'scope:index-values-importer',
              onlyDependOnLibsWithTags: ['scope:market-data', 'scope:shared'],
            },
            {
              sourceTag: 'scope:api',
              onlyDependOnLibsWithTags: [
                'layer:infrastructure',
                'layer:application',
                'layer:domain',
                'scope:shared',
              ],
            },
            {
              sourceTag: 'scope:mcp',
              onlyDependOnLibsWithTags: ['type:mcp-feature', 'type:mcp-shared'],
            },
            {
              sourceTag: 'type:mcp-feature',
              onlyDependOnLibsWithTags: ['type:mcp-shared'],
            },
            {
              sourceTag: 'type:mcp-shared',
              onlyDependOnLibsWithTags: [],
            },
            {
              sourceTag: 'scope:tools',
              onlyDependOnLibsWithTags: [
                'layer:infrastructure',
                'layer:application',
                'layer:domain',
                'scope:shared',
              ],
            },
            {
              sourceTag: 'scope:infra',
              onlyDependOnLibsWithTags: [],
            },
            {
              sourceTag: 'layer:domain',
              onlyDependOnLibsWithTags: ['layer:domain'],
            },
            {
              sourceTag: 'layer:application',
              onlyDependOnLibsWithTags: ['layer:domain', 'layer:application'],
            },
            {
              sourceTag: 'layer:infrastructure',
              onlyDependOnLibsWithTags: [
                'layer:application',
                'layer:domain',
                'layer:infrastructure',
                'layer:types',
              ],
            },
            {
              sourceTag: 'scope:shared',
              onlyDependOnLibsWithTags: ['scope:shared'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    // Override or add rules here
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
        },
      ],
    },
  },
];
