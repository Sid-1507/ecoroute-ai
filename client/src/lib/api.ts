export type UserRole = 'admin' | 'dispatcher' | 'driver';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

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

export interface HubSummary {
  id: string;
  name: string;
  zoneLabel: string;
  depotName: string;
  depotLat: number;
  depotLng: number;
  mapAsset: string;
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

export function fetchHubs(): Promise<{ hubs: HubSummary[] }> {
  return apiRequest<{ hubs: HubSummary[] }>('/api/hubs');
}

export function fetchAnalyticsSummary(params: {
  days: number;
  hubId?: string;
}): Promise<AnalyticsSummary> {
  const search = new URLSearchParams({ days: String(params.days) });
  if (params.hubId) search.set('hubId', params.hubId);
  return apiRequest<AnalyticsSummary>(`/api/analytics/summary?${search.toString()}`);
}