// Test-only environment so src/core/config.ts passes validation. Tests mock the database.
process.env.JWT_SECRET = 'test-secret-for-jest-only-0123456789';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/not_used_by_tests';
