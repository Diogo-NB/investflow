module.exports = {
  displayName: 'mcp',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    // jose ships only ES modules, which Jest cannot load untransformed.
    'node_modules/.+\\.js$': [
      'ts-jest',
      {
        diagnostics: false,
        tsconfig: {
          allowJs: true,
          isolatedModules: true,
          module: 'commonjs',
          moduleResolution: 'node10',
          target: 'ES2022',
        },
      },
    ],
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  transformIgnorePatterns: ['/node_modules/(?!(\\.pnpm/)?jose[@/])'],
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/mcp',
};
