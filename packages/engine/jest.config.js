/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  // Only *.test.ts files are suites, so shared fixtures in __tests__ are not run on their own.
  testMatch: ['**/*.test.ts'],
};
