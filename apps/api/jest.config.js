// Jest settings for the API: ts-jest, tests under src, and the engine mapped to its source.
/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@exam-duties/engine$': '<rootDir>/../../packages/engine/src',
  },
};
