export interface LatLng {
  lat: number
  lng: number
}

export interface Depot extends LatLng {
  name: string
}

export interface Stop extends LatLng {
  id: string
  name: string
}

export interface HubData {
  mapImage: string
  depot: Depot
  stops: Stop[]
}

export type VehicleKey = 'ev-light' | 'ev-heavy' | 'ev-reefer' | 'diesel-legacy'

export interface Vehicle {
  id: VehicleKey
  name: string
  type: 'Electric' | 'Combustion'
  capacity: number
  costPerKm: number
  co2PerKm: number
  image: string
}

export interface RawRouteStats {
  distanceKm: number
  timeMin: number
}

export interface RouteResult {
  key: string
  naive: RawRouteStats
  optimized: RawRouteStats
}

export interface VehicleMetrics {
  dist: string
  time: number
  cost: number
  co2: string
}

export interface RouteError {
  key: string
  message: string
}