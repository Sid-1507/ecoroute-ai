CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'driver' CHECK (role IN ('admin', 'dispatcher', 'driver')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  zone_label TEXT NOT NULL,
  depot_name TEXT NOT NULL,
  depot_lat DOUBLE PRECISION NOT NULL,
  depot_lng DOUBLE PRECISION NOT NULL,
  map_asset TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stops (
  id TEXT PRIMARY KEY,
  hub_id TEXT NOT NULL REFERENCES hubs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  default_payload_kg INTEGER NOT NULL DEFAULT 350 CHECK (default_payload_kg > 0)
);

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  plate_number TEXT UNIQUE NOT NULL,
  powertrain TEXT NOT NULL CHECK (powertrain IN ('electric', 'diesel')),
  capacity_kg INTEGER NOT NULL CHECK (capacity_kg > 0),
  cost_per_km NUMERIC(10, 2) NOT NULL CHECK (cost_per_km >= 0),
  co2_per_km NUMERIC(10, 3) NOT NULL CHECK (co2_per_km >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'retired')),
  image_key TEXT NOT NULL DEFAULT 'van',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_id TEXT NOT NULL REFERENCES hubs(id),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id),
  driver_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  trip_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_transit', 'completed')),
  naive_distance_km NUMERIC(10, 2) NOT NULL,
  optimized_distance_km NUMERIC(10, 2) NOT NULL,
  naive_cost_inr NUMERIC(12, 2) NOT NULL,
  optimized_cost_inr NUMERIC(12, 2) NOT NULL,
  naive_co2_kg NUMERIC(10, 2) NOT NULL,
  optimized_co2_kg NUMERIC(10, 2) NOT NULL,
  duration_min INTEGER NOT NULL,
  stop_count INTEGER NOT NULL CHECK (stop_count > 0),
  polyline_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS route_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  stop_id TEXT NOT NULL REFERENCES stops(id),
  sequence_order INTEGER NOT NULL,
  payload_kg INTEGER NOT NULL CHECK (payload_kg > 0),
  delivered_at TIMESTAMPTZ,
  UNIQUE (route_id, sequence_order)
);

CREATE TABLE IF NOT EXISTS telemetry_logs (
  id BIGSERIAL PRIMARY KEY,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  speed_kmh NUMERIC(6, 2) NOT NULL DEFAULT 0,
  progress_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stops_hub_id ON stops(hub_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);
CREATE INDEX IF NOT EXISTS idx_routes_created_at ON routes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_routes_status ON routes(status);
CREATE INDEX IF NOT EXISTS idx_route_stops_route_id ON route_stops(route_id);
CREATE INDEX IF NOT EXISTS idx_telemetry_route_time ON telemetry_logs(route_id, recorded_at DESC);