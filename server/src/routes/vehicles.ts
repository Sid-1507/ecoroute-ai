import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';

export const vehiclesRouter = Router();

interface VehicleRow {
  id: string;
  name: string;
  plate_number: string;
  powertrain: 'electric' | 'diesel';
  capacity_kg: number;
  cost_per_km: string;
  co2_per_km: string;
  status: 'active' | 'maintenance' | 'retired';
  image_key: string;
  is_demo: boolean;
  created_at: Date;
  updated_at: Date;
}

const uuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'Invalid vehicle ID format',
  );

const vehicleFields = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  plateNumber: z
    .string()
    .trim()
    .min(4, 'Plate number must be at least 4 characters')
    .max(20)
    .transform((val) => val.toUpperCase()),
  powertrain: z.enum(['electric', 'diesel']),
  capacityKg: z.coerce.number().int().min(100).max(50000),
  costPerKm: z.coerce.number().min(0).max(10000),
  co2PerKm: z.coerce.number().min(0).max(100),
  status: z.enum(['active', 'maintenance', 'retired']),
  imageKey: z.enum(['van', 'heavy', 'reefer', 'diesel']),
};

const createVehicleSchema = z.object({
  ...vehicleFields,
  status: vehicleFields.status.default('active'),
  imageKey: vehicleFields.imageKey.default('van'),
});

const updateVehicleSchema = z
  .object(vehicleFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

const SELECT_VEHICLE_COLS = `
  id, name, plate_number, powertrain, capacity_kg,
  cost_per_km, co2_per_km, status, image_key, is_demo,
  created_at, updated_at
`;

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? (value[0] ?? '') : value;
}

function getPgCode(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
    ? err.code
    : undefined;
}

function formatVehicle(row: VehicleRow) {
  return {
    id: row.id,
    name: row.name,
    plateNumber: row.plate_number,
    powertrain: row.powertrain,
    capacityKg: row.capacity_kg,
    costPerKm: Number(row.cost_per_km),
    co2PerKm: Number(row.co2_per_km),
    status: row.status,
    imageKey: row.image_key,
    isDemo: row.is_demo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

vehiclesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status : undefined;

    if (
      statusFilter &&
      !['active', 'maintenance', 'retired'].includes(statusFilter)
    ) {
      res.status(400).json({ error: 'Invalid status filter' });
      return;
    }

    const { rows } = statusFilter
      ? await pool.query<VehicleRow>(
          `SELECT ${SELECT_VEHICLE_COLS} FROM vehicles WHERE status = $1 ORDER BY created_at ASC`,
          [statusFilter],
        )
      : await pool.query<VehicleRow>(
          `SELECT ${SELECT_VEHICLE_COLS} FROM vehicles ORDER BY created_at ASC`,
        );

    res.json({ vehicles: rows.map(formatVehicle) });
  } catch (err) {
    next(err);
  }
});

vehiclesRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const parsedId = uuidSchema.safeParse(getParam(req.params.id));
    if (!parsedId.success) {
      res.status(400).json({ error: parsedId.error.issues[0].message });
      return;
    }

    const { rows } = await pool.query<VehicleRow>(
      `SELECT ${SELECT_VEHICLE_COLS} FROM vehicles WHERE id = $1`,
      [parsedId.data],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Vehicle not found' });
      return;
    }

    res.json({ vehicle: formatVehicle(rows[0]) });
  } catch (err) {
    next(err);
  }
});

vehiclesRouter.post(
  '/',
  requireAuth,
  requireRole('admin', 'dispatcher'),
  async (req, res, next) => {
    try {
      const parsed = createVehicleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        });
        return;
      }

      const v = parsed.data;
      const { rows } = await pool.query<VehicleRow>(
        `INSERT INTO vehicles (
          name, plate_number, powertrain, capacity_kg,
          cost_per_km, co2_per_km, status, image_key
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING ${SELECT_VEHICLE_COLS}`,
        [
          v.name,
          v.plateNumber,
          v.powertrain,
          v.capacityKg,
          v.costPerKm,
          v.co2PerKm,
          v.status,
          v.imageKey,
        ],
      );

      res.status(201).json({ vehicle: formatVehicle(rows[0]) });
    } catch (err) {
      if (getPgCode(err) === '23505') {
        res.status(409).json({ error: 'A vehicle with that plate number already exists' });
        return;
      }
      next(err);
    }
  },
);

vehiclesRouter.patch(
  '/:id',
  requireAuth,
  requireRole('admin', 'dispatcher'),
  async (req, res, next) => {
    try {
      const parsedId = uuidSchema.safeParse(getParam(req.params.id));
      if (!parsedId.success) {
        res.status(400).json({ error: parsedId.error.issues[0].message });
        return;
      }

      const parsedBody = updateVehicleSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parsedBody.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        });
        return;
      }

      const data = parsedBody.data;
      const columnMap: Record<keyof typeof data, string> = {
        name: 'name',
        plateNumber: 'plate_number',
        powertrain: 'powertrain',
        capacityKg: 'capacity_kg',
        costPerKm: 'cost_per_km',
        co2PerKm: 'co2_per_km',
        status: 'status',
        imageKey: 'image_key',
      };

      const sets: string[] = [];
      const values: unknown[] = [];

      for (const key of Object.keys(data) as Array<keyof typeof data>) {
        if (data[key] !== undefined) {
          values.push(data[key]);
          sets.push(`${columnMap[key]} = $${values.length}`);
        }
      }

      sets.push('updated_at = NOW()');
      values.push(parsedId.data);

      const { rows } = await pool.query<VehicleRow>(
        `UPDATE vehicles
         SET ${sets.join(', ')}
         WHERE id = $${values.length}
         RETURNING ${SELECT_VEHICLE_COLS}`,
        values,
      );

      if (rows.length === 0) {
        res.status(404).json({ error: 'Vehicle not found' });
        return;
      }

      res.json({ vehicle: formatVehicle(rows[0]) });
    } catch (err) {
      if (getPgCode(err) === '23505') {
        res.status(409).json({ error: 'A vehicle with that plate number already exists' });
        return;
      }
      next(err);
    }
  },
);

vehiclesRouter.delete(
  '/:id',
  requireAuth,
  requireRole('admin'),
  async (req, res, next) => {
    try {
      const parsedId = uuidSchema.safeParse(getParam(req.params.id));
      if (!parsedId.success) {
        res.status(400).json({ error: parsedId.error.issues[0].message });
        return;
      }

      const { rows } = await pool.query<{ id: string; plate_number: string }>(
        `DELETE FROM vehicles WHERE id = $1 RETURNING id, plate_number`,
        [parsedId.data],
      );

      if (rows.length === 0) {
        res.status(404).json({ error: 'Vehicle not found' });
        return;
      }

      res.json({ deleted: true, id: rows[0].id, plateNumber: rows[0].plate_number });
    } catch (err) {
      if (getPgCode(err) === '23503') {
        res.status(409).json({
          error: 'Vehicle is linked to historical routes. Set status to retired instead.',
        });
        return;
      }
      next(err);
    }
  },
);