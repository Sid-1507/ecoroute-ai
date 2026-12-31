import { pool } from '../db/pool';

export type VehicleStatus = 'en_route' | 'delivering' | 'idle';

export interface HubOverlay {
  id: string;
  name: string;
  depotName: string;
  depotLat: number;
  depotLng: number;
  stops: Array<{ id: string; name: string; lat: number; lng: number }>;
}

export interface VehicleTelemetry {
  vehicleId: string;
  name: string;
  plateNumber: string;
  powertrain: 'electric' | 'diesel';
  hubId: string;
  hubLabel: string;
  lat: number;
  lng: number;
  headingDeg: number;
  speedKmh: number;
  status: VehicleStatus;
  currentStopIndex: number;
  currentStopName: string;
  nextStopName: string;
  progressPct: number;
  distanceKm: number;
  co2Kg: number;
  updatedAt: string;
}

interface VehicleRow {
  id: string;
  name: string;
  plate_number: string;
  powertrain: 'electric' | 'diesel';
  co2_per_km: string;
  status: 'active' | 'maintenance' | 'retired';
}

interface HubRow {
  id: string;
  name: string;
  depot_name: string;
  depot_lat: number;
  depot_lng: number;
}

interface StopRow {
  id: string;
  hub_id: string;
  name: string;
  lat: number;
  lng: number;
}

interface SimVehicle {
  vehicleId: string;
  name: string;
  plateNumber: string;
  powertrain: 'electric' | 'diesel';
  co2PerKm: number;
  hubId: string;
  hubLabel: string;
  loopDistanceKm: number;
  segmentIndex: number;
  segmentProgressKm: number;
  distanceKm: number;
  co2Kg: number;
  headingDeg: number;
  speedKmh: number;
  lat: number;
  lng: number;
  status: VehicleStatus;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function bearingDeg(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

export class SimulationService {
  private isRunning = false;
  private speedMultiplier: 1 | 2 | 4 = 1;
  private tickIntervalMs = 1500;
  private timer: NodeJS.Timeout | null = null;
  private connectedClients = 0;
  private hubs: HubOverlay[] = [];
  private vehicles: SimVehicle[] = [];
  private simTimeIso = new Date().toISOString();
  private onTelemetry: (payload: VehicleTelemetry[]) => void = () => {};
  private onStatus: (payload: ReturnType<SimulationService['getSnapshot']>) => void = () => {};

  constructor() {
    void this.initialize();
  }

  setHandlers(
    onTelemetry: (payload: VehicleTelemetry[]) => void,
    onStatus: (payload: ReturnType<SimulationService['getSnapshot']>) => void,
  ): void {
    this.onTelemetry = onTelemetry;
    this.onStatus = onStatus;
  }

  async initialize(): Promise<void> {
    await this.loadFleet();
  }

  private async loadFleet(): Promise<void> {
    const [{ rows: hubRows }, { rows: stopRows }, { rows: vehicleRows }] = await Promise.all([
      pool.query<HubRow>(
        `SELECT id, name, depot_name, depot_lat, depot_lng FROM hubs ORDER BY name ASC`,
      ),
      pool.query<StopRow>(
        `SELECT id, hub_id, name, lat, lng FROM stops ORDER BY hub_id ASC, LENGTH(id) ASC, id ASC`,
      ),
      pool.query<VehicleRow>(
        `SELECT id, name, plate_number, powertrain, co2_per_km, status
         FROM vehicles WHERE status = 'active' ORDER BY created_at ASC`,
      ),
    ]);

    this.hubs = hubRows.map((hub) => ({
      id: hub.id,
      name: hub.name,
      depotName: hub.depot_name,
      depotLat: Number(hub.depot_lat),
      depotLng: Number(hub.depot_lng),
      stops: stopRows
        .filter((stop) => stop.hub_id === hub.id)
        .map((stop) => ({ id: stop.id, name: stop.name, lat: Number(stop.lat), lng: Number(stop.lng) })),
    }));

    const activeHubs = this.hubs.filter((hub) => hub.stops.length > 0);
    this.vehicles = vehicleRows.map((vehicle, index) => {
      const hub = activeHubs.length > 0 ? activeHubs[index % activeHubs.length] : undefined;
      if (!hub) {
        return null;
      }
      const points = [
        { lat: hub.depotLat, lng: hub.depotLng },
        ...hub.stops,
        { lat: hub.depotLat, lng: hub.depotLng },
      ];
      const loopDistanceKm = points.slice(1).reduce(
        (sum, point, pointIndex) => sum + haversineKm(points[pointIndex], point),
        0,
      );
      const hubVehicles = vehicleRows
        .map((_, vehicleIndex) => vehicleIndex)
        .filter((vehicleIndex) => activeHubs[vehicleIndex % activeHubs.length]?.id === hub.id);
      const hubPosition = hubVehicles.indexOf(index);
      const initialProgressKm = loopDistanceKm * (hubPosition / Math.max(1, hubVehicles.length));
      const pos = this.interpolateLoop(hub, initialProgressKm);
      return {
        vehicleId: vehicle.id,
        name: vehicle.name,
        plateNumber: vehicle.plate_number,
        powertrain: vehicle.powertrain,
        co2PerKm: Number(vehicle.co2_per_km),
        hubId: hub.id,
        hubLabel: hub.name,
        loopDistanceKm,
        segmentIndex: pos.segmentIndex,
        segmentProgressKm: pos.segmentProgressKm,
        distanceKm: initialProgressKm,
        co2Kg: initialProgressKm * Number(vehicle.co2_per_km),
        headingDeg: pos.headingDeg,
        speedKmh: 30 + (index % 5) * 6,
        status: 'en_route' as VehicleStatus,
        lat: pos.lat,
        lng: pos.lng,
      };
    }).filter((vehicle): vehicle is SimVehicle => vehicle !== null);
  }

  private interpolateLoop(hub: HubOverlay, targetKm: number): {
    lat: number;
    lng: number;
    segmentIndex: number;
    segmentProgressKm: number;
    headingDeg: number;
  } {
    const points = [
      { lat: hub.depotLat, lng: hub.depotLng },
      ...hub.stops,
      { lat: hub.depotLat, lng: hub.depotLng },
    ];
    let remaining = targetKm % this.loopDistance(hub);
    if (remaining < 0) remaining = 0;
    for (let index = 0; index < points.length - 1; index += 1) {
      const segmentDistance = haversineKm(points[index], points[index + 1]);
      if (remaining <= segmentDistance) {
        const fraction = segmentDistance > 0 ? remaining / segmentDistance : 0;
        const lat = points[index].lat + (points[index + 1].lat - points[index].lat) * fraction;
        const lng = points[index].lng + (points[index + 1].lng - points[index].lng) * fraction;
        return {
          lat,
          lng,
          segmentIndex: index,
          segmentProgressKm: remaining,
          headingDeg: bearingDeg(points[index], points[index + 1]),
        };
      }
      remaining -= segmentDistance;
    }
    const last = points.length - 1;
    return {
      lat: points[last].lat,
      lng: points[last].lng,
      segmentIndex: last - 1,
      segmentProgressKm: 0,
      headingDeg: bearingDeg(points[last - 1], points[last]),
    };
  }

  private loopDistance(hub: HubOverlay): number {
    const points = [
      { lat: hub.depotLat, lng: hub.depotLng },
      ...hub.stops,
      { lat: hub.depotLat, lng: hub.depotLng },
    ];
    return points.slice(1).reduce(
      (sum, point, index) => sum + haversineKm(points[index], point),
      0,
    );
  }

  setConnectedClients(count: number): void {
    this.connectedClients = Math.max(0, count);
  }

  incrementClients(): number {
    this.connectedClients += 1;
    this.emitStatus();
    return this.connectedClients;
  }

  decrementClients(): number {
    this.connectedClients = Math.max(0, this.connectedClients - 1);
    this.emitStatus();
    if (this.connectedClients === 0) this.stopTimerWhenIdle();
    return this.connectedClients;
  }

  start(): void {
    if (this.isRunning) return;
    if (this.connectedClients === 0) {
      this.isRunning = false;
      this.emitStatus();
      return;
    }
    this.isRunning = true;
    this.scheduleTimer();
    this.emitStatus();
  }

  pause(): void {
    if (!this.isRunning) {
      this.emitStatus();
      return;
    }
    this.isRunning = false;
    this.clearTimer();
    this.emitStatus();
  }

  async reset(): Promise<void> {
    this.clearTimer();
    await this.loadFleet();
    this.isRunning = false;
    this.speedMultiplier = 1;
    this.emitStatus();
  }

  setSpeed(speed: 1 | 2 | 4): void {
    this.speedMultiplier = speed;
    this.tickIntervalMs = 1500 / speed;
    if (this.isRunning) this.scheduleTimer();
    this.emitStatus();
  }

  stopTimerWhenIdle(): void {
    if (this.connectedClients === 0) {
      this.clearTimer();
      this.isRunning = false;
    }
  }

  private clearTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private scheduleTimer(): void {
    this.clearTimer();
    if (!this.isRunning || this.connectedClients === 0) return;
    this.timer = setInterval(() => this.tick(), this.tickIntervalMs);
  }

  private tick(): void {
    if (!this.isRunning || this.connectedClients === 0) {
      this.stopTimerWhenIdle();
      return;
    }

    for (const vehicle of this.vehicles) {
      const hub = this.hubs.find((candidate) => candidate.id === vehicle.hubId);
      if (!hub) continue;
      const baseSpeed = vehicle.speedKmh;
      vehicle.speedKmh = baseSpeed;
      const advanceKm = (baseSpeed / 3600) * 1.5 * this.speedMultiplier;
      vehicle.distanceKm = (vehicle.distanceKm + advanceKm) % vehicle.loopDistanceKm;
      const pos = this.interpolateLoop(hub, vehicle.distanceKm);
      vehicle.lat = pos.lat;
      vehicle.lng = pos.lng;
      vehicle.segmentIndex = pos.segmentIndex;
      vehicle.segmentProgressKm = pos.segmentProgressKm;
      vehicle.headingDeg = pos.headingDeg;
      vehicle.co2Kg += advanceKm * vehicle.co2PerKm;
    }

    this.simTimeIso = new Date().toISOString();
    this.onTelemetry(this.getTelemetry());
  }

  private emitStatus(): void {
    this.onStatus(this.getSnapshot());
  }

  private getTelemetry(): VehicleTelemetry[] {
    return this.vehicles.map((vehicle) => {
      const hub = this.hubs.find((candidate) => candidate.id === vehicle.hubId);
      const stopCount = hub?.stops.length ?? 0;
      const progressPct = vehicle.loopDistanceKm > 0
        ? (vehicle.distanceKm / vehicle.loopDistanceKm) * 100
        : 0;
      const stopIndex = stopCount > 0
        ? Math.floor((progressPct / 100) * stopCount) % stopCount
        : -1;
      const currentStopName = stopIndex >= 0 ? hub?.stops[stopIndex]?.name ?? 'Depot' : 'Depot';
      const nextStopName = stopCount > 0
        ? hub?.stops[(stopIndex + 1) % stopCount]?.name ?? 'Depot'
        : 'Depot';
      const status: VehicleStatus =
        !this.isRunning ? 'idle' : progressPct % 18 < 3 ? 'delivering' : 'en_route';

      return {
        vehicleId: vehicle.vehicleId,
        name: vehicle.name,
        plateNumber: vehicle.plateNumber,
        powertrain: vehicle.powertrain,
        hubId: vehicle.hubId,
        hubLabel: vehicle.hubLabel,
        lat: vehicle.lat,
        lng: vehicle.lng,
        headingDeg: vehicle.headingDeg,
        speedKmh: this.isRunning ? vehicle.speedKmh * this.speedMultiplier : 0,
        status,
        currentStopIndex: stopIndex,
        currentStopName,
        nextStopName,
        progressPct: Number(progressPct.toFixed(2)),
        distanceKm: Number(vehicle.distanceKm.toFixed(3)),
        co2Kg: Number(vehicle.co2Kg.toFixed(3)),
        updatedAt: this.simTimeIso,
      };
    });
  }

  getSnapshot(): {
    isRunning: boolean;
    speedMultiplier: 1 | 2 | 4;
    tickIntervalMs: number;
    simTimeIso: string;
    connectedClients: number;
    vehicles: VehicleTelemetry[];
    hubs: HubOverlay[];
  } {
    return {
      isRunning: this.isRunning,
      speedMultiplier: this.speedMultiplier,
      tickIntervalMs: this.tickIntervalMs,
      simTimeIso: this.simTimeIso,
      connectedClients: this.connectedClients,
      vehicles: this.getTelemetry(),
      hubs: this.hubs,
    };
  }

  shutdown(): void {
    this.clearTimer();
  }
}

export const simulationService = new SimulationService();
