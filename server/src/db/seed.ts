import bcrypt from 'bcryptjs';
import { pool } from './pool';

const PAYLOAD_PER_STOP = 350;

const HUBS = [
  {
    id: 'chennai-vit',
    name: 'Chennai (VIT Zone)',
    zone_label: 'Chennai',
    depot_name: 'VIT Chennai Base',
    depot_lat: 12.8406,
    depot_lng: 80.1534,
    map_asset: 'tn-map',
  },
  {
    id: 'surat-diamond',
    name: 'Surat (Diamond Bourse)',
    zone_label: 'Surat',
    depot_name: 'Surat Central Depot',
    depot_lat: 21.1702,
    depot_lng: 72.8311,
    map_asset: 'gj-map',
  },
];

const STOPS = [
  // Chennai (VIT Zone)
  { id: 'c1', hub_id: 'chennai-vit', name: 'Vandalur Zoo', lat: 12.8792, lng: 80.0811 },
  { id: 'c2', hub_id: 'chennai-vit', name: 'Tambaram Station', lat: 12.9249, lng: 80.11 },
  { id: 'c3', hub_id: 'chennai-vit', name: 'Chromepet', lat: 12.9516, lng: 80.1408 },
  { id: 'c4', hub_id: 'chennai-vit', name: 'Pallavaram', lat: 12.9675, lng: 80.1491 },
  { id: 'c5', hub_id: 'chennai-vit', name: 'Kelambakkam', lat: 12.7901, lng: 80.2185 },
  { id: 'c6', hub_id: 'chennai-vit', name: 'Siruseri IT Park', lat: 12.829, lng: 80.218 },
  { id: 'c7', hub_id: 'chennai-vit', name: 'Sholinganallur', lat: 12.901, lng: 80.2279 },
  { id: 'c8', hub_id: 'chennai-vit', name: 'Medavakkam', lat: 12.9171, lng: 80.1923 },
  { id: 'c9', hub_id: 'chennai-vit', name: 'Velachery', lat: 12.9806, lng: 80.2231 },
  { id: 'c10', hub_id: 'chennai-vit', name: 'Guindy Hub', lat: 13.0067, lng: 80.2206 },
  { id: 'c11', hub_id: 'chennai-vit', name: 'OMR Food Street', lat: 12.9344, lng: 80.2307 },
  { id: 'c12', hub_id: 'chennai-vit', name: 'Perumbakkam', lat: 12.9048, lng: 80.1983 },
  { id: 'c13', hub_id: 'chennai-vit', name: 'Guduvanchery', lat: 12.8449, lng: 80.0494 },
  { id: 'c14', hub_id: 'chennai-vit', name: 'Maraimalai Nagar', lat: 12.7885, lng: 80.0223 },
  { id: 'c15', hub_id: 'chennai-vit', name: 'Navalur', lat: 12.8459, lng: 80.2265 },
  // Surat (Diamond Bourse)
  { id: 's1', hub_id: 'surat-diamond', name: 'Adajan', lat: 21.1959, lng: 72.7933 },
  { id: 's2', hub_id: 'surat-diamond', name: 'Vesu', lat: 21.1418, lng: 72.7709 },
  { id: 's3', hub_id: 'surat-diamond', name: 'Piplod', lat: 21.1592, lng: 72.7684 },
  { id: 's4', hub_id: 'surat-diamond', name: 'Udhna', lat: 21.1636, lng: 72.8402 },
  { id: 's5', hub_id: 'surat-diamond', name: 'Varachha', lat: 21.2035, lng: 72.867 },
  { id: 's6', hub_id: 'surat-diamond', name: 'Katargam', lat: 21.2266, lng: 72.8153 },
  { id: 's7', hub_id: 'surat-diamond', name: 'Bhatar', lat: 21.1691, lng: 72.8055 },
  { id: 's8', hub_id: 'surat-diamond', name: 'Althan', lat: 21.1511, lng: 72.803 },
  { id: 's9', hub_id: 'surat-diamond', name: 'Sachin GIDC', lat: 21.0965, lng: 72.8524 },
  { id: 's10', hub_id: 'surat-diamond', name: 'Pandesara', lat: 21.1447, lng: 72.8277 },
  { id: 's11', hub_id: 'surat-diamond', name: 'Amroli', lat: 21.2384, lng: 72.8368 },
  { id: 's12', hub_id: 'surat-diamond', name: 'Dindoli', lat: 21.1652, lng: 72.8732 },
  { id: 's13', hub_id: 'surat-diamond', name: 'Puna Kumbharia', lat: 21.1963, lng: 72.8856 },
  { id: 's14', hub_id: 'surat-diamond', name: 'Pal', lat: 21.1895, lng: 72.7744 },
  { id: 's15', hub_id: 'surat-diamond', name: 'Athwa Gate', lat: 21.1828, lng: 72.8078 },
];

const DEMO_VEHICLES = [
  { name: 'Light EV Van', plate_number: 'TN-01-EV-1001', powertrain: 'electric', capacity_kg: 1500, cost_per_km: 12, co2_per_km: 0.05, image_key: 'van' },
  { name: 'Heavy Duty EV', plate_number: 'TN-01-EV-2002', powertrain: 'electric', capacity_kg: 4500, cost_per_km: 28, co2_per_km: 0.12, image_key: 'heavy' },
  { name: 'Refrigerated EV', plate_number: 'GJ-05-EV-3003', powertrain: 'electric', capacity_kg: 2500, cost_per_km: 35, co2_per_km: 0.18, image_key: 'reefer' },
  { name: 'Legacy Diesel', plate_number: 'GJ-05-DS-4004', powertrain: 'diesel', capacity_kg: 3500, cost_per_km: 18, co2_per_km: 0.55, image_key: 'diesel' },
];

const DEMO_USERS = [
  { name: 'Demo Admin', email: 'admin@ecoroute.demo', role: 'admin' },
  { name: 'Demo Dispatcher', email: 'dispatcher@ecoroute.demo', role: 'dispatcher' },
  { name: 'Demo Driver', email: 'driver@ecoroute.demo', role: 'driver' },
];

async function seed() {
  const passwordHash = await bcrypt.hash('Demo@1234', 10);

  for (const user of DEMO_USERS) {
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role, is_demo)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      [user.name, user.email, passwordHash, user.role]
    );
  }

  for (const hub of HUBS) {
    await pool.query(
      `INSERT INTO hubs (id, name, zone_label, depot_name, depot_lat, depot_lng, map_asset)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [hub.id, hub.name, hub.zone_label, hub.depot_name, hub.depot_lat, hub.depot_lng, hub.map_asset]
    );
  }

  for (const stop of STOPS) {
    await pool.query(
      `INSERT INTO stops (id, hub_id, name, lat, lng, default_payload_kg)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [stop.id, stop.hub_id, stop.name, stop.lat, stop.lng, PAYLOAD_PER_STOP]
    );
  }

  for (const v of DEMO_VEHICLES) {
    await pool.query(
      `INSERT INTO vehicles (name, plate_number, powertrain, capacity_kg, cost_per_km, co2_per_km, image_key, is_demo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       ON CONFLICT (plate_number) DO NOTHING`,
      [v.name, v.plate_number, v.powertrain, v.capacity_kg, v.cost_per_km, v.co2_per_km, v.image_key]
    );
  }

  const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS count FROM routes');
  if (countRows[0].count === 0) {
    const { rows: vehicles } = await pool.query('SELECT id, capacity_kg, cost_per_km, co2_per_km FROM vehicles');
    const { rows: userRows } = await pool.query('SELECT id, role FROM users');
    const dispatcher = userRows.find((u) => u.role === 'dispatcher') ?? userRows[0];
    const driver = userRows.find((u) => u.role === 'driver') ?? userRows[0];

    for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
      const tripsToday = daysAgo % 3 === 0 ? 2 : 1;
      for (let t = 0; t < tripsToday; t++) {
        const hub = HUBS[(daysAgo + t) % HUBS.length];
        const vehicle = vehicles[(daysAgo + t) % vehicles.length];
        const hubStops = STOPS.filter((s) => s.hub_id === hub.id);

        const maxFit = Math.max(2, Math.floor(vehicle.capacity_kg / PAYLOAD_PER_STOP));
        const stopCount = Math.min(maxFit, 3 + ((daysAgo + t) % 4));
        const selected = hubStops.slice(0, stopCount);

        const optDist = Number((18 + stopCount * 5.2 + ((daysAgo * 7 + t * 3) % 9)).toFixed(2));
        const naiveDist = Number((optDist * (1.16 + ((daysAgo % 5) * 0.03))).toFixed(2));

        const costPerKm = Number(vehicle.cost_per_km);
        const co2PerKm = Number(vehicle.co2_per_km);

        const createdAt = new Date();
        createdAt.setDate(createdAt.getDate() - daysAgo);
        createdAt.setHours(9 + t * 5, 30, 0, 0);

        const routeRes = await pool.query(
          `INSERT INTO routes (
            hub_id, vehicle_id, driver_id, created_by, trip_number, status,
            naive_distance_km, optimized_distance_km,
            naive_cost_inr, optimized_cost_inr,
            naive_co2_kg, optimized_co2_kg,
            duration_min, stop_count, polyline_json, created_at
          ) VALUES (
            $1,$2,$3,$4,$5,'completed',
            $6,$7,$8,$9,$10,$11,$12,$13,$14,$15
          ) RETURNING id`,
          [
            hub.id,
            vehicle.id,
            driver.id,
            dispatcher.id,
            1,
            naiveDist,
            optDist,
            (naiveDist * costPerKm).toFixed(2),
            (optDist * costPerKm).toFixed(2),
            (naiveDist * co2PerKm).toFixed(2),
            (optDist * co2PerKm).toFixed(2),
            Math.round(optDist * 2.1),
            stopCount,
            JSON.stringify(selected.map((s) => ({ lat: s.lat, lng: s.lng }))),
            createdAt.toISOString(),
          ]
        );

        const routeId = routeRes.rows[0].id;
        for (let i = 0; i < selected.length; i++) {
          await pool.query(
            `INSERT INTO route_stops (route_id, stop_id, sequence_order, payload_kg, delivered_at)
             VALUES ($1, $2, $3, $4, $5)`,
            [routeId, selected[i].id, i + 1, PAYLOAD_PER_STOP, createdAt.toISOString()]
          );
        }
      }
    }
  }

  console.log('Seed completed (demo users, hubs, 30 stops, 4 vehicles, 30d history).');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });