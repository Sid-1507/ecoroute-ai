import { Router } from 'express';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';

export const hubsRouter = Router();

interface HubRow {
  id: string;
  name: string;
  zone_label: string;
  depot_name: string;
  depot_lat: number;
  depot_lng: number;
  map_asset: string;
}

interface StopRow {
  id: string;
  hub_id: string;
  name: string;
  lat: number;
  lng: number;
  default_payload_kg: number;
}

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? (value[0] ?? '') : value;
}

function formatHub(row: HubRow) {
  return {
    id: row.id,
    name: row.name,
    zoneLabel: row.zone_label,
    depotName: row.depot_name,
    depotLat: row.depot_lat,
    depotLng: row.depot_lng,
    mapAsset: row.map_asset,
  };
}

hubsRouter.get('/', requireAuth, async (_req, res, next) => {
  try {
    const { rows } = await pool.query<HubRow>(
      `SELECT id, name, zone_label, depot_name, depot_lat, depot_lng, map_asset
       FROM hubs
       ORDER BY name ASC`,
    );
    res.json({ hubs: rows.map(formatHub) });
  } catch (err) {
    next(err);
  }
});

hubsRouter.get('/:hubId/stops', requireAuth, async (req, res, next) => {
  try {
    const hubId = getParam(req.params.hubId);

    const { rows: hubRows } = await pool.query<HubRow>(
      `SELECT id, name, zone_label, depot_name, depot_lat, depot_lng, map_asset
       FROM hubs
       WHERE id = $1`,
      [hubId],
    );
    if (hubRows.length === 0) {
      res.status(404).json({ error: 'Hub not found' });
      return;
    }

    const { rows: stopRows } = await pool.query<StopRow>(
      `SELECT id, hub_id, name, lat, lng, default_payload_kg
       FROM stops
       WHERE hub_id = $1
       ORDER BY LENGTH(id) ASC, id ASC`,
      [hubId],
    );

    res.json({
      hub: formatHub(hubRows[0]),
      stops: stopRows.map((s) => ({
        id: s.id,
        hubId: s.hub_id,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        defaultPayloadKg: s.default_payload_kg,
      })),
    });
  } catch (err) {
    next(err);
  }
});