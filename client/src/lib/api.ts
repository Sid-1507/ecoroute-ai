export type UserRole = 'admin' | 'dispatcher' | 'driver';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type VehiclePowertrain = 'electric' | 'diesel';
export type VehicleStatus = 'active' | 'maintenance' | 'retired';
export type VehicleImageKey = 'van' | 'heavy' | 'reefer' | 'diesel';

export interface HubDto {
  id: string;
  name: string;
  zoneLabel: string;
  depotName: string;
  depotLat: number;
  depotLng: number;
  mapAsset: string;
}

export type HubSummary = HubDto;

export interface StopDto {
  id: string;
  hubId: string;
  name: string;
  lat: number;
  lng: number;
  defaultPayloadKg: number;
}

export interface VehicleDto {
  id: string;
  name: string;
  plateNumber: string;
  powertrain: VehiclePowertrain;
  capacityKg: number;
  costPerKm: number;
  co2PerKm: number;
  status: VehicleStatus;
  imageKey: VehicleImageKey;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVehicleInput {
  name: string;
  plateNumber: string;
  powertrain: VehiclePowertrain;
  capacityKg: number;
  costPerKm: number;
  co2PerKm: number;
  status?: VehicleStatus;
  imageKey?: VehicleImageKey;
}

export type UpdateVehicleInput = Partial<CreateVehicleInput>;

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  details?: ApiErrorDetail[];

  constructor(status: number, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const API_BASE = import.meta.env.VITE_API_URL ?? '';

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  let payload: unknown = null;
  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    payload = await res.json().catch(() => null);
  }

  if (!res.ok) {
    const obj =
      payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
    const message =
      obj && typeof obj.error === 'string'
        ? obj.error
        : `Request failed with status ${res.status}`;
    const details =
      obj && Array.isArray(obj.details) ? (obj.details as ApiErrorDetail[]) : undefined;
    throw new ApiError(res.status, message, details);
  }

  return payload as T;
}

export async function fetchHubs(): Promise<HubDto[]> {
  const data = await apiRequest<{ hubs: HubDto[] }>('/api/hubs');
  return data.hubs;
}

export async function fetchHubStops(hubId: string): Promise<{ hub: HubDto; stops: StopDto[] }> {
  return apiRequest<{ hub: HubDto; stops: StopDto[] }>(`/api/hubs/${encodeURIComponent(hubId)}/stops`);
}

export async function fetchVehicles(): Promise<VehicleDto[]> {
  const data = await apiRequest<{ vehicles: VehicleDto[] }>('/api/vehicles');
  return data.vehicles;
}

export async function createVehicle(input: CreateVehicleInput): Promise<VehicleDto> {
  const data = await apiRequest<{ vehicle: VehicleDto }>('/api/vehicles', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.vehicle;
}

export async function updateVehicle(id: string, input: UpdateVehicleInput): Promise<VehicleDto> {
  const data = await apiRequest<{ vehicle: VehicleDto }>(`/api/vehicles/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.vehicle;
}

export async function deleteVehicle(id: string): Promise<{ deleted: boolean; id: string; plateNumber: string }> {
  return apiRequest<{ deleted: boolean; id: string; plateNumber: string }>(
    `/api/vehicles/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

export interface AnalyticsTotals {
  totalRuns: number;
  totalNaiveDistanceKm: number;
  totalOptimizedDistanceKm: number;
  distanceSavedKm: number;
  distanceSavedPct: number;
  totalNaiveCost: number;
  totalOptimizedCost: number;
  costSaved: number;
  costSavedPct: number;
  totalNaiveCo2Kg: number;
  totalOptimizedCo2Kg: number;
  co2SavedKg: number;
  co2SavedPct: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  runs: number;
  naiveDistanceKm: number;
  optimizedDistanceKm: number;
  naiveCost: number;
  optimizedCost: number;
  naiveCo2Kg: number;
  optimizedCo2Kg: number;
}

export interface AnalyticsHubBreakdown {
  hubId: string;
  hubName: string;
  runs: number;
  totals: {
    naiveDistanceKm: number;
    optimizedDistanceKm: number;
    naiveCost: number;
    optimizedCost: number;
    naiveCo2Kg: number;
    optimizedCo2Kg: number;
  };
  savings: {
    distanceSavedKm: number;
    distanceSavedPct: number;
    costSaved: number;
    costSavedPct: number;
    co2SavedKg: number;
    co2SavedPct: number;
  };
}

export interface AnalyticsSummary {
  window: {
    days: number;
    anchorDate: string | null;
    startDate: string | null;
    hubId: string | null;
  };
  totals: AnalyticsTotals;
  dailySeries: AnalyticsDailyPoint[];
  hubBreakdown: AnalyticsHubBreakdown[];
}

export function fetchAnalyticsSummary(params: {
  days: number;
  hubId?: string;
}): Promise<AnalyticsSummary> {
  const search = new URLSearchParams({ days: String(params.days) });
  if (params.hubId) search.set('hubId', params.hubId);
  return apiRequest<AnalyticsSummary>(`/api/analytics/summary?${search.toString()}`);
}