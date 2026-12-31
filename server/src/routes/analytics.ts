import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';

export const analyticsRouter = Router();

const analyticsQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((value) => [7, 14, 30].includes(value), 'days must be 7, 14, or 30')
    .default(30),
  hubId: z.string().trim().min(1).optional(),
});

interface TotalsRow {
  total_runs: string | number;
  total_naive_distance_km: string | number | null;
  total_optimized_distance_km: string | number | null;
  total_naive_cost: string | number | null;
  total_optimized_cost: string | number | null;
  total_naive_co2_kg: string | number | null;
  total_optimized_co2_kg: string | number | null;
}

interface DailyRow {
  date: string;
  runs: string | number;
  naive_distance_km: string | number | null;
  optimized_distance_km: string | number | null;
  naive_cost: string | number | null;
  optimized_cost: string | number | null;
  naive_co2_kg: string | number | null;
  optimized_co2_kg: string | number | null;
}

interface HubRow {
  hub_id: string;
  hub_name: string;
  runs: string | number;
  naive_distance_km: string | number | null;
  optimized_distance_km: string | number | null;
  naive_cost: string | number | null;
  optimized_cost: string | number | null;
  naive_co2_kg: string | number | null;
  optimized_co2_kg: string | number | null;
}

interface AnchorRow {
  anchor_date: string;
  start_date: string;
}

function numberValue(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function percentage(saved: number, naive: number): number {
  return naive === 0 ? 0 : (saved / naive) * 100;
}

analyticsRouter.get('/summary', requireAuth, async (req, res, next) => {
  try {
    const parsed = analyticsQuerySchema.safeParse(req.query);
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

    const { days, hubId } = parsed.data;

    if (hubId) {
      const { rows: hubRows } = await pool.query<{ id: string }>(
        'SELECT id FROM hubs WHERE id = $1',
        [hubId],
      );
      if (hubRows.length === 0) {
        res.status(404).json({ error: 'Hub not found' });
        return;
      }
    }

    const params = [days, hubId ?? null];

    const { rows: anchorRows } = await pool.query<AnchorRow>(
      `WITH anchor AS (
         SELECT (MAX(created_at AT TIME ZONE 'UTC'))::date AS anchor_date
         FROM routes
       )
       SELECT
         to_char(anchor_date, 'YYYY-MM-DD') AS anchor_date,
         to_char(anchor_date - ($1::int - 1), 'YYYY-MM-DD') AS start_date
       FROM anchor`,
      [days],
    );

    const anchorDate = anchorRows[0]?.anchor_date;
    const startDate = anchorRows[0]?.start_date;

    if (!anchorDate || !startDate) {
      res.json({
        window: { days, anchorDate: null, startDate: null, hubId: hubId ?? null },
        totals: {
          totalRuns: 0,
          totalNaiveDistanceKm: 0,
          totalOptimizedDistanceKm: 0,
          distanceSavedKm: 0,
          distanceSavedPct: 0,
          totalNaiveCost: 0,
          totalOptimizedCost: 0,
          costSaved: 0,
          costSavedPct: 0,
          totalNaiveCo2Kg: 0,
          totalOptimizedCo2Kg: 0,
          co2SavedKg: 0,
          co2SavedPct: 0,
        },
        dailySeries: [],
        hubBreakdown: [],
      });
      return;
    }

    const { rows: totalsRows } = await pool.query<TotalsRow>(
      `WITH anchor AS (
         SELECT (MAX(created_at AT TIME ZONE 'UTC'))::date AS anchor_date
         FROM routes
       )
       SELECT
         COUNT(*)::int AS total_runs,
         SUM(r.naive_distance_km) AS total_naive_distance_km,
         SUM(r.optimized_distance_km) AS total_optimized_distance_km,
         SUM(r.naive_cost_inr) AS total_naive_cost,
         SUM(r.optimized_cost_inr) AS total_optimized_cost,
         SUM(r.naive_co2_kg) AS total_naive_co2_kg,
         SUM(r.optimized_co2_kg) AS total_optimized_co2_kg
       FROM routes r
       CROSS JOIN anchor a
       WHERE r.status = 'completed'
         AND (r.created_at AT TIME ZONE 'UTC')::date >= a.anchor_date - ($1::int - 1)
         AND (r.created_at AT TIME ZONE 'UTC')::date <= a.anchor_date
         AND ($2::text IS NULL OR r.hub_id = $2::text)`,
      params,
    );

    const totalsRow = totalsRows[0];
    const naiveDistance = numberValue(totalsRow?.total_naive_distance_km);
    const optimizedDistance = numberValue(totalsRow?.total_optimized_distance_km);
    const naiveCost = numberValue(totalsRow?.total_naive_cost);
    const optimizedCost = numberValue(totalsRow?.total_optimized_cost);
    const naiveCo2 = numberValue(totalsRow?.total_naive_co2_kg);
    const optimizedCo2 = numberValue(totalsRow?.total_optimized_co2_kg);
    const distanceSaved = naiveDistance - optimizedDistance;
    const costSaved = naiveCost - optimizedCost;
    const co2Saved = naiveCo2 - optimizedCo2;

    const { rows: dailyRows } = await pool.query<DailyRow>(
      `WITH anchor AS (
         SELECT (MAX(created_at AT TIME ZONE 'UTC'))::date AS anchor_date
         FROM routes
       ),
       dates AS (
         SELECT generate_series(
           a.anchor_date - ($1::int - 1),
           a.anchor_date,
           '1 day'
         )::date AS date
         FROM anchor a
       ),
       filtered AS (
         SELECT r.*
         FROM routes r
         CROSS JOIN anchor a
         WHERE r.status = 'completed'
           AND (r.created_at AT TIME ZONE 'UTC')::date >= a.anchor_date - ($1::int - 1)
           AND (r.created_at AT TIME ZONE 'UTC')::date <= a.anchor_date
           AND ($2::text IS NULL OR r.hub_id = $2::text)
       )
       SELECT
         to_char(d.date, 'YYYY-MM-DD') AS date,
         COUNT(f.id)::int AS runs,
         SUM(f.naive_distance_km) AS naive_distance_km,
         SUM(f.optimized_distance_km) AS optimized_distance_km,
         SUM(f.naive_cost_inr) AS naive_cost,
         SUM(f.optimized_cost_inr) AS optimized_cost,
         SUM(f.naive_co2_kg) AS naive_co2_kg,
         SUM(f.optimized_co2_kg) AS optimized_co2_kg
       FROM dates d
       LEFT JOIN filtered f ON (f.created_at AT TIME ZONE 'UTC')::date = d.date
       GROUP BY d.date
       ORDER BY d.date ASC`,
      params,
    );

    const { rows: hubRows } = await pool.query<HubRow>(
      `WITH anchor AS (
         SELECT (MAX(created_at AT TIME ZONE 'UTC'))::date AS anchor_date
         FROM routes
       )
       SELECT
         r.hub_id,
         h.name AS hub_name,
         COUNT(*)::int AS runs,
         SUM(r.naive_distance_km) AS naive_distance_km,
         SUM(r.optimized_distance_km) AS optimized_distance_km,
         SUM(r.naive_cost_inr) AS naive_cost,
         SUM(r.optimized_cost_inr) AS optimized_cost,
         SUM(r.naive_co2_kg) AS naive_co2_kg,
         SUM(r.optimized_co2_kg) AS optimized_co2_kg
       FROM routes r
       JOIN hubs h ON h.id = r.hub_id
       CROSS JOIN anchor a
       WHERE r.status = 'completed'
         AND (r.created_at AT TIME ZONE 'UTC')::date >= a.anchor_date - ($1::int - 1)
         AND (r.created_at AT TIME ZONE 'UTC')::date <= a.anchor_date
         AND ($2::text IS NULL OR r.hub_id = $2::text)
       GROUP BY r.hub_id, h.name
       ORDER BY h.name ASC`,
      params,
    );

    res.json({
      window: { days, anchorDate, startDate, hubId: hubId ?? null },
      totals: {
        totalRuns: numberValue(totalsRow?.total_runs),
        totalNaiveDistanceKm: naiveDistance,
        totalOptimizedDistanceKm: optimizedDistance,
        distanceSavedKm: distanceSaved,
        distanceSavedPct: percentage(distanceSaved, naiveDistance),
        totalNaiveCost: naiveCost,
        totalOptimizedCost: optimizedCost,
        costSaved: costSaved,
        costSavedPct: percentage(costSaved, naiveCost),
        totalNaiveCo2Kg: naiveCo2,
        totalOptimizedCo2Kg: optimizedCo2,
        co2SavedKg: co2Saved,
        co2SavedPct: percentage(co2Saved, naiveCo2),
      },
      dailySeries: dailyRows.map((row) => ({
        date: row.date,
        runs: numberValue(row.runs),
        naiveDistanceKm: numberValue(row.naive_distance_km),
        optimizedDistanceKm: numberValue(row.optimized_distance_km),
        naiveCost: numberValue(row.naive_cost),
        optimizedCost: numberValue(row.optimized_cost),
        naiveCo2Kg: numberValue(row.naive_co2_kg),
        optimizedCo2Kg: numberValue(row.optimized_co2_kg),
      })),
      hubBreakdown: hubRows.map((row) => {
        const naiveDistanceKm = numberValue(row.naive_distance_km);
        const optimizedDistanceKm = numberValue(row.optimized_distance_km);
        const naiveCost = numberValue(row.naive_cost);
        const optimizedCost = numberValue(row.optimized_cost);
        const naiveCo2Kg = numberValue(row.naive_co2_kg);
        const optimizedCo2Kg = numberValue(row.optimized_co2_kg);
        const distanceSavedKm = naiveDistanceKm - optimizedDistanceKm;
        const costSaved = naiveCost - optimizedCost;
        const co2SavedKg = naiveCo2Kg - optimizedCo2Kg;

        return {
          hubId: row.hub_id,
          hubName: row.hub_name,
          runs: numberValue(row.runs),
          totals: {
            naiveDistanceKm,
            optimizedDistanceKm,
            naiveCost,
            optimizedCost,
            naiveCo2Kg,
            optimizedCo2Kg,
          },
          savings: {
            distanceSavedKm,
            distanceSavedPct: percentage(distanceSavedKm, naiveDistanceKm),
            costSaved,
            costSavedPct: percentage(costSaved, naiveCost),
            co2SavedKg,
            co2SavedPct: percentage(co2SavedKg, naiveCo2Kg),
          },
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});
