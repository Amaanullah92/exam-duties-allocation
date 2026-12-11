// Jest settings for the API: ts-jest, tests under src, and the engine mapped to its source.
/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  // Only *.test.ts files are suites, so shared fixtures in __tests__ are not run on their own.
  testMatch: ['**/*.test.ts'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@exam-duties/engine$': '<rootDir>/../../packages/engine/src',
  },
};
