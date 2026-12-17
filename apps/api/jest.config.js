// Jest settings for the API: ts-jest, tests under src, and the engine mapped to its source.
/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  // Only *.test.ts files are suites, so shared fixtures in __tests__ are not run on their own.
  testMatch: ['**/*.test.ts'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.after-env.js'],
  moduleNameMapper: {
    '^@exam-duties/engine$': '<rootDir>/../../packages/engine/src',
  },
  // ts-jest compiles each file on first use, so a cold full run can pass the 5 s default.
  testTimeout: 15000,
  // GitHub Actions sets CI; its small runners time out with one worker per core.
  maxWorkers: process.env.CI ? 2 : '50%',
};
