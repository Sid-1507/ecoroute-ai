import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { pool } from '../db/pool';
import { signAuthToken } from '../middleware/auth';

const queryMock = vi.mocked(pool.query);

const vehicleRow = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Test Van',
  plate_number: 'TEST-123',
  powertrain: 'electric',
  capacity_kg: 1200,
  cost_per_km: '8.5',
  co2_per_km: '0',
  status: 'active',
  image_key: 'van',
  is_demo: false,
  created_at: new Date('2026-01-01T00:00:00Z'),
  updated_at: new Date('2026-01-01T00:00:00Z'),
};

function authCookie(role: 'admin' | 'dispatcher' | 'driver'): string {
  const token = signAuthToken({
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Test User',
    email: `${role}@example.com`,
    role,
  });
  return `ecoroute_token=${token}`;
}

beforeEach(() => {
  queryMock.mockReset();
  queryMock.mockResolvedValue({ rows: [], rowCount: 0 } as never);
});

describe('health', () => {
  it('returns 200 when the database probe succeeds', async () => {
    queryMock.mockResolvedValue({ rows: [{ '?column?': 1 }], rowCount: 1 } as never);
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'connected' });
  });
});

describe('auth', () => {
  it('rejects invalid register and login payloads with field details', async () => {
    const register = await request(app).post('/api/auth/register').send({
      name: '',
      email: 'bad',
      password: 'short',
    });
    const login = await request(app).post('/api/auth/login').send({
      email: 'bad',
      password: '',
    });

    expect(register.status).toBe(400);
    expect(register.body).toMatchObject({ error: 'Validation failed' });
    expect(register.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: expect.any(String), message: expect.any(String) }),
    ]));
    expect(login.status).toBe(400);
    expect(login.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: expect.any(String), message: expect.any(String) }),
    ]));
  });

  it('requires a cookie for /me and accepts a valid signed JWT cookie', async () => {
    const unauthenticated = await request(app).get('/api/auth/me');
    expect(unauthenticated.status).toBe(401);

    const authenticated = await request(app)
      .get('/api/auth/me')
      .set('Cookie', authCookie('dispatcher'));
    expect(authenticated.status).toBe(200);
    expect(authenticated.body.user).toMatchObject({ role: 'dispatcher' });
  });

  it('clears the auth cookie on logout', async () => {
    const response = await request(app).post('/api/auth/logout');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(response.headers['set-cookie'][0]).toContain('ecoroute_token=;');
  });
});

describe('vehicles RBAC and validation', () => {
  const validVehicle = {
    name: 'Test Van',
    plateNumber: 'TEST-123',
    powertrain: 'electric',
    capacityKg: 1200,
    costPerKm: 8.5,
    co2PerKm: 0,
  };

  it('blocks unauthenticated vehicle creation', async () => {
    const response = await request(app).post('/api/vehicles').send(validVehicle);
    expect(response.status).toBe(401);
  });

  it('blocks a driver from create, update, and delete', async () => {
    const id = vehicleRow.id;
    const create = await request(app).post('/api/vehicles').set('Cookie', authCookie('driver')).send(validVehicle);
    const update = await request(app).patch(`/api/vehicles/${id}`).set('Cookie', authCookie('driver')).send({ name: 'Updated' });
    const remove = await request(app).delete(`/api/vehicles/${id}`).set('Cookie', authCookie('driver'));

    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
    expect(remove.status).toBe(403);
  });

  it('allows dispatcher create and update but blocks delete', async () => {
    queryMock.mockResolvedValue({ rows: [vehicleRow], rowCount: 1 } as never);
    const cookie = authCookie('dispatcher');
    const id = vehicleRow.id;
    const create = await request(app).post('/api/vehicles').set('Cookie', cookie).send(validVehicle);
    const update = await request(app).patch(`/api/vehicles/${id}`).set('Cookie', cookie).send({ name: 'Updated Van' });
    const remove = await request(app).delete(`/api/vehicles/${id}`).set('Cookie', cookie);

    expect(create.status).toBe(201);
    expect(update.status).toBe(200);
    expect(remove.status).toBe(403);
  });

  it('allows admin delete', async () => {
    queryMock.mockResolvedValue({
      rows: [{ id: vehicleRow.id, plate_number: vehicleRow.plate_number }],
      rowCount: 1,
    } as never);
    const response = await request(app)
      .delete(`/api/vehicles/${vehicleRow.id}`)
      .set('Cookie', authCookie('admin'));

    expect([200, 204]).toContain(response.status);
  });

  it('returns field details for invalid create and update payloads', async () => {
    const cookie = authCookie('admin');
    const create = await request(app).post('/api/vehicles').set('Cookie', cookie).send({
      name: '',
      plateNumber: '',
      powertrain: 'steam',
      capacityKg: -1,
      costPerKm: -1,
      co2PerKm: 101,
      status: 'unknown',
      imageKey: 'unknown',
    });
    const update = await request(app)
      .patch(`/api/vehicles/${vehicleRow.id}`)
      .set('Cookie', cookie)
      .send({});

    expect(create.status).toBe(400);
    expect(create.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: expect.any(String), message: expect.any(String) }),
    ]));
    expect(update.status).toBe(400);
    expect(update.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: expect.any(String), message: expect.any(String) }),
    ]));
  });
});

describe('analytics summary', () => {
  it('requires authentication', async () => {
    const response = await request(app).get('/api/analytics/summary?days=7');
    expect(response.status).toBe(401);
  });

  it('rejects invalid days values', async () => {
    const response = await request(app)
      .get('/api/analytics/summary?days=5')
      .set('Cookie', authCookie('dispatcher'));
    expect(response.status).toBe(400);
    expect(response.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'days' }),
    ]));
  });

  it('returns a safe empty response shape and 0 percentages', async () => {
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 } as never);
    const response = await request(app)
      .get('/api/analytics/summary?days=30')
      .set('Cookie', authCookie('admin'));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      window: { days: 30, anchorDate: null, startDate: null, hubId: null },
      totals: {
        totalRuns: 0,
        distanceSavedPct: 0,
        costSavedPct: 0,
        co2SavedPct: 0,
      },
      dailySeries: [],
      hubBreakdown: [],
    });
  });

  it('returns the valid summary response shape', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [{ anchor_date: '2026-01-30', start_date: '2026-01-01' }], rowCount: 1 } as never)
      .mockResolvedValueOnce({ rows: [{
        total_runs: 1,
        total_naive_distance_km: 20,
        total_optimized_distance_km: 15,
        total_naive_cost: 100,
        total_optimized_cost: 75,
        total_naive_co2_kg: 10,
        total_optimized_co2_kg: 7,
      }], rowCount: 1 } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);

    const response = await request(app)
      .get('/api/analytics/summary?days=30')
      .set('Cookie', authCookie('dispatcher'));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      window: { days: 30, anchorDate: '2026-01-30', startDate: '2026-01-01' },
      totals: {
        totalRuns: 1,
        distanceSavedKm: 5,
        distanceSavedPct: 25,
        costSavedPct: 25,
        co2SavedPct: 30,
      },
      dailySeries: [],
      hubBreakdown: [],
    });
  });
});
