import { vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'ecoroute-test-jwt-secret';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:5432/ecoroute_test';
process.env.DATABASE_SSL = 'false';

const queryMock = vi.hoisted(() => vi.fn());

vi.mock('../db/pool', () => ({
  pool: {
    query: queryMock,
    end: vi.fn(),
  },
}));
