export interface RoutesApiLatLng {
  lat: number
  lng: number
}

export interface RoutesApiLeg {
  distanceMeters: number
  durationSeconds: number
}

export interface RoutesApiResult {
  distanceMeters: number
  durationSeconds: number
  distanceKm: number
  timeMin: number
  path: RoutesApiLatLng[]
  legs: RoutesApiLeg[]
  optimizedIntermediateWaypointIndex: number[]
}

export interface ComputeRoutesOptions {
  apiKey: string
  origin: RoutesApiLatLng
  destination: RoutesApiLatLng
  waypoints: RoutesApiLatLng[]
  optimizeWaypoints: boolean
  signal?: AbortSignal
}

interface RoutesApiLegResponse {
  distanceMeters?: number
  duration?: string
}

interface RoutesApiRouteResponse {
  distanceMeters?: number
  duration?: string
  polyline?: {
    encodedPolyline?: string
  }
  legs?: RoutesApiLegResponse[]
  optimizedIntermediateWaypointIndex?: number[]
}

interface RoutesApiResponse {
  routes?: RoutesApiRouteResponse[]
  error?: {
    status?: string
    message?: string
  }
}

function parseDurationSeconds(duration: string | undefined): number {
  if (!duration) return 0
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration.trim())
  if (!match) return 0
  return Number.parseFloat(match[1])
}

export function decodeEncodedPolyline(encodedPolyline: string): RoutesApiLatLng[] {
  const path: RoutesApiLatLng[] = []
  let index = 0
  let latitude = 0
  let longitude = 0

  while (index < encodedPolyline.length) {
    let result = 0
    let shift = 0
    let byte: number

    do {
      byte = encodedPolyline.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    const latitudeDelta = result & 1 ? ~(result >> 1) : result >> 1
    latitude += latitudeDelta

    result = 0
    shift = 0
    do {
      byte = encodedPolyline.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    const longitudeDelta = result & 1 ? ~(result >> 1) : result >> 1
    longitude += longitudeDelta

    const point = { lat: latitude / 1e5, lng: longitude / 1e5 }
    if (
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng) &&
      point.lat >= -90 &&
      point.lat <= 90 &&
      point.lng >= -180 &&
      point.lng <= 180
    ) {
      const previous = path[path.length - 1]
      if (!previous || previous.lat !== point.lat || previous.lng !== point.lng) {
        path.push(point)
      }
    }
  }

  return path
}

export class RoutesApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'RoutesApiError'
    this.status = status
  }
}

export async function computeRoutes({
  apiKey,
  origin,
  destination,
  waypoints,
  optimizeWaypoints,
  signal,
}: ComputeRoutesOptions): Promise<RoutesApiResult> {
  if (!apiKey) {
    throw new Error('Google Routes API key is missing. Set VITE_GOOGLE_MAPS_API_KEY.')
  }

  const latLng = (point: RoutesApiLatLng) => ({
    location: {
      latLng: {
        latitude: point.lat,
        longitude: point.lng,
      },
    },
  })

  const body: Record<string, unknown> = {
    origin: latLng(origin),
    destination: latLng(destination),
    intermediates: waypoints.map(latLng),
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_AWARE',
  }

  if (optimizeWaypoints) {
    body.optimizeWaypointOrder = true
  }

  const response = await fetch(
    'https://routes.googleapis.com/directions/v2:computeRoutes',
    {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration,routes.optimizedIntermediateWaypointIndex',
      },
      body: JSON.stringify(body),
    },
  )

  const data = (await response.json().catch(() => ({}))) as RoutesApiResponse
  if (!response.ok) {
    const status = data.error?.status ?? String(response.status)
    const message = data.error?.message ?? response.statusText ?? 'Routes API request failed'
    throw new RoutesApiError(response.status, `Routes API error (${status}): ${message}`)
  }

  const route = data.routes?.[0]
  if (!route) {
    const status = data.error?.status ?? 'NO_ROUTES'
    const message = data.error?.message ?? 'The Routes API returned no routes'
    throw new Error(`Routes API error (${status}): ${message}`)
  }

  const encodedPolyline = route.polyline?.encodedPolyline
  if (!encodedPolyline) {
    throw new Error('Routes API returned an empty route polyline')
  }

  const distanceMeters =
    typeof route.distanceMeters === 'number'
      ? route.distanceMeters
      : (route.legs ?? []).reduce(
          (total, leg) => total + (typeof leg.distanceMeters === 'number' ? leg.distanceMeters : 0),
          0,
        )
  const durationSeconds =
    typeof route.duration === 'string'
      ? parseDurationSeconds(route.duration)
      : (route.legs ?? []).reduce(
          (total, leg) => total + parseDurationSeconds(leg.duration),
          0,
        )

  const legs = (route.legs ?? []).map((leg) => ({
    distanceMeters:
      typeof leg.distanceMeters === 'number' ? leg.distanceMeters : 0,
    durationSeconds: parseDurationSeconds(leg.duration),
  }))

  return {
    distanceMeters,
    durationSeconds,
    distanceKm: distanceMeters / 1000,
    timeMin: Math.floor(durationSeconds / 60),
    path: decodeEncodedPolyline(encodedPolyline),
    legs,
    optimizedIntermediateWaypointIndex: route.optimizedIntermediateWaypointIndex ?? [],
  }
}
