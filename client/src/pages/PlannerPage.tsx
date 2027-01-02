import { useEffect, useMemo, useRef, useState } from 'react'
import { APIProvider, Map, useMap } from '@vis.gl/react-google-maps'
import {
  Activity,
  AlertTriangle,
  BatteryMedium,
  Leaf,
  Loader2,
  Route as RouteIcon,
  Truck,
  Zap,
} from 'lucide-react'
import { PAYLOAD_PER_STOP } from '../data/fleetAndHubs'
import vanImg from '../assets/van.png'
import heavyImg from '../assets/heavy.png'
import reeferImg from '../assets/reefer.png'
import dieselImg from '../assets/diesel.png'
import tnMap from '../assets/tn-map.png'
import gjMap from '../assets/gj-map.png'
import type {
  HubData,
  RawRouteStats,
  RouteError,
  RouteResult,
  Stop,
  VehicleMetrics,
} from '../types'
import { computeRoutes, RoutesApiError, type RoutesApiResult } from '../lib/routesApi'
import {
  ApiError,
  fetchHubs,
  fetchHubStops,
  fetchVehicles,
  type HubDto,
  type StopDto,
  type VehicleDto,
  type VehicleImageKey,
} from '../lib/api'

function renderVehicleIcon(imageKey: VehicleImageKey) {
  switch (imageKey) {
    case 'van':
      return <BatteryMedium className="w-5 h-5 text-slate-400" />
    case 'heavy':
      return <Truck className="w-5 h-5 text-slate-400" />
    case 'reefer':
      return <Leaf className="w-5 h-5 text-slate-400" />
    case 'diesel':
      return <AlertTriangle className="w-5 h-5 text-slate-400" />
  }
}

function formatMetrics(raw: RawRouteStats, vehicle: { costPerKm: number; co2PerKm: number }): VehicleMetrics {
  return {
    dist: raw.distanceKm.toFixed(1),
    time: raw.timeMin,
    cost: Math.floor(raw.distanceKm * vehicle.costPerKm),
    co2: (raw.distanceKm * vehicle.co2PerKm).toFixed(1),
  }
}

function extractRouteStats(route: { distanceKm: number; timeMin: number }): RawRouteStats {
  return {
    distanceKm: route.distanceKm,
    timeMin: route.timeMin,
  }
}

interface MapControllerProps {
  activeCityData: HubData | null
  activeHubId: string | null
}

function MapController({ activeCityData, activeHubId }: MapControllerProps) {
  const map = useMap()
  const lastHubId = useRef<string | null>(null)

  useEffect(() => {
    if (!map) return

    if (!activeCityData || !activeHubId) {
      if (lastHubId.current !== null) {
        lastHubId.current = null
      }
      map.setCenter({ lat: 21.1458, lng: 79.0882 })
      map.setZoom(5)
      return
    }

    if (lastHubId.current !== activeHubId) {
      lastHubId.current = activeHubId
      map.setCenter(activeCityData.depot)
      map.setZoom(12)
    }
  }, [map, activeCityData, activeHubId])

  return null
}

interface DualRoutingEngineProps {
  activeCityData: HubData | null
  selectedStopIds: string[]
  requestKey: string | null
  routePair: [RoutesApiResult, RoutesApiResult] | null
}

function DualRoutingEngine({
  activeCityData,
  selectedStopIds,
  requestKey,
  routePair,
}: DualRoutingEngineProps) {
  const map = useMap()
  const lastFittedRouteKey = useRef<string | null>(null)

  useEffect(() => {
    if (!map || !activeCityData || !requestKey || !routePair || selectedStopIds.length < 2) {
      return
    }

    let isCancelled = false
    let rafId: number | null = null
    const markers: google.maps.Marker[] = []
    const polylines: google.maps.Polyline[] = []
    let animatedLine: google.maps.Polyline | null = null

    const infoWindow = new google.maps.InfoWindow()
    const selectedStops: Stop[] = selectedStopIds
      .map((id) => activeCityData.stops.find((s) => s.id === id))
      .filter((s): s is Stop => Boolean(s))

    const origin = { lat: activeCityData.depot.lat, lng: activeCityData.depot.lng }
    const [naiveRes, optRes] = routePair

    const naiveLine = new google.maps.Polyline({
          map,
          path: naiveRes.path,
          strokeColor: '#94a3b8',
          strokeWeight: 3,
          strokeOpacity: 0,
          zIndex: 10,
          icons: [
            {
              icon: {
                path: 'M 0,-1 0,1',
                strokeOpacity: 1,
                strokeColor: '#94a3b8',
                strokeWeight: 3,
                scale: 1,
              },
              offset: '0',
              repeat: '15px',
            },
          ],
        })
    polylines.push(naiveLine)

    const order = optRes.optimizedIntermediateWaypointIndex
    const depotMarker = new google.maps.Marker({
          position: origin,
          map,
          label: {
            text: '1',
            color: 'white',
            fontSize: '14px',
            fontWeight: '700',
            fontFamily: 'Outfit',
          },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: '#0f172a',
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: '#ffffff',
            scale: 14,
          },
          zIndex: 100,
        })

        depotMarker.addListener('click', () => {
          infoWindow.setContent(
            `<div style="padding:6px; font-family:'Outfit', sans-serif; color:#0f172a; font-weight:700; font-size:14px;">${activeCityData.depot.name}<br/><span style="font-size:12px; color:#64748b; font-weight:normal;">Base Station</span></div>`,
          )
          infoWindow.open(map, depotMarker)
        })
    markers.push(depotMarker)

    for (let i = 0; i < selectedStops.length; i += 1) {
          const stopIndex = order[i] ?? i
          const stopData = selectedStops[stopIndex]
          if (!stopData) continue

          const marker = new google.maps.Marker({
            position: { lat: stopData.lat, lng: stopData.lng },
            map,
            label: {
              text: String(i + 2),
              color: 'white',
              fontSize: '12px',
              fontWeight: '600',
              fontFamily: 'Outfit',
            },
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              fillColor: '#3b82f6',
              fillOpacity: 1,
              strokeWeight: 2,
              strokeColor: '#ffffff',
              scale: 12,
            },
            zIndex: 90 - i,
          })

          marker.addListener('click', () => {
            infoWindow.setContent(
              `<div style="padding:8px; font-family:'Outfit', sans-serif; min-width: 140px;">
                  <div style="font-weight:700; font-size:15px; color:#0f172a; margin-bottom:4px;">${stopData.name}</div>
                  <div style="font-size:12px; color:#64748b; display: flex; justify-content: space-between;">
                    <span>Sequence: #${i + 2}</span>
                    <span style="font-weight:700; color:#0f172a;">${PAYLOAD_PER_STOP} kg</span>
                  </div>
                </div>`,
            )
            infoWindow.open(map, marker)
          })
      markers.push(marker)
    }

    animatedLine = new google.maps.Polyline({
          map,
          strokeColor: '#0f172a',
          strokeWeight: 5,
          strokeOpacity: 0.85,
          zIndex: 50,
          path: [],
        })
    polylines.push(animatedLine)

    const fullPath = optRes.path
    let currentStep = 0
    const animationSpeed = Math.max(2, Math.floor(fullPath.length / 45))

    const drawFrame = () => {
      if (isCancelled || !animatedLine) return
      currentStep += animationSpeed
      if (currentStep < fullPath.length) {
        animatedLine.setPath(fullPath.slice(0, currentStep))
        rafId = window.requestAnimationFrame(drawFrame)
      } else {
        animatedLine.setPath(fullPath)
      }
    }
    rafId = window.requestAnimationFrame(drawFrame)

    const distinctPoints = [...naiveRes.path, ...optRes.path].filter(
          (point, index, points) =>
            Number.isFinite(point.lat) &&
            Number.isFinite(point.lng) &&
            points.findIndex((candidate) =>
              candidate.lat === point.lat && candidate.lng === point.lng,
            ) === index,
        )

    if (lastFittedRouteKey.current !== requestKey && distinctPoints.length > 0) {
          lastFittedRouteKey.current = requestKey
          if (distinctPoints.length === 1) {
            map.setCenter(distinctPoints[0])
            map.setZoom(14)
          } else {
            const latitudes = distinctPoints.map((point) => point.lat)
            const longitudes = distinctPoints.map((point) => point.lng)
            const latSpan = Math.max(...latitudes) - Math.min(...latitudes)
            const lngSpan = Math.max(...longitudes) - Math.min(...longitudes)
            if (latSpan < 0.001 && lngSpan < 0.001) {
              map.setCenter(distinctPoints[0])
              map.setZoom(14)
            } else {
              const bounds = new google.maps.LatLngBounds()
              distinctPoints.forEach((point) => bounds.extend(point))
              map.fitBounds(bounds, 48)
              google.maps.event.addListenerOnce(map, 'idle', () => {
                const zoom = map.getZoom()
                if (zoom !== undefined && zoom > 16) map.setZoom(16)
              })
            }
          }
    }

    return () => {
      isCancelled = true
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      infoWindow.close()
      markers.forEach((m) => m.setMap(null))
      polylines.forEach((polyline) => polyline.setMap(null))
    }
  }, [map, activeCityData, selectedStopIds, requestKey, routePair])

  return null
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

function getHubMapImage(mapAsset: string) {
  if (mapAsset.includes('gj')) return gjMap
  return tnMap
}

function getVehicleImage(imageKey: VehicleImageKey) {
  if (imageKey === 'heavy') return heavyImg
  if (imageKey === 'reefer') return reeferImg
  if (imageKey === 'diesel') return dieselImg
  return vanImg
}

export default function App() {
  const [hubs, setHubs] = useState<HubDto[]>([])
  const [vehicles, setVehicles] = useState<VehicleDto[]>([])
  const [activeStops, setActiveStops] = useState<StopDto[]>([])
  const [activeCity, setActiveCity] = useState<string | null>(null)
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null)
  const [selectedStops, setSelectedStops] = useState<string[]>([])
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null)
  const [routeError, setRouteError] = useState<RouteError | null>(null)
  const [routePair, setRoutePair] = useState<[RoutesApiResult, RoutesApiResult] | null>(null)
  const [calculationRequestKey, setCalculationRequestKey] = useState<string | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const inFlightRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const memoryRouteCacheRef = useRef<globalThis.Map<string, [RoutesApiResult, RoutesApiResult]>>(new globalThis.Map())
  const [hubsLoading, setHubsLoading] = useState(true)
  const [vehiclesLoading, setVehiclesLoading] = useState(true)
  const [stopsLoading, setStopsLoading] = useState(false)
  const [hubsError, setHubsError] = useState<string | null>(null)
  const [vehiclesError, setVehiclesError] = useState<string | null>(null)
  const [stopsError, setStopsError] = useState<string | null>(null)

  const loadHubs = async () => {
    setHubsLoading(true)
    setHubsError(null)
    try {
      const nextHubs = await fetchHubs()
      setHubs(nextHubs)
      setActiveCity((current) => current && nextHubs.some((hub) => hub.id === current)
        ? current
        : (nextHubs[0]?.id ?? null))
    } catch (err) {
      setHubsError(err instanceof ApiError ? err.message : 'Could not load logistics hubs.')
    } finally {
      setHubsLoading(false)
    }
  }

  const loadVehicles = async () => {
    setVehiclesLoading(true)
    setVehiclesError(null)
    try {
      const nextVehicles = await fetchVehicles()
      setVehicles(nextVehicles)
      setSelectedVehicle((current) =>
        current && nextVehicles.some((vehicle) => vehicle.id === current && vehicle.status === 'active')
          ? current
          : null,
      )
    } catch (err) {
      setVehiclesError(err instanceof ApiError ? err.message : 'Could not load vehicles.')
    } finally {
      setVehiclesLoading(false)
    }
  }

  useEffect(() => {
    void loadHubs()
    void loadVehicles()
  }, [])

  useEffect(() => () => {
    abortRef.current?.abort()
  }, [])

  useEffect(() => {
    if (!activeCity) {
      setActiveStops([])
      return
    }
    setStopsLoading(true)
    setStopsError(null)
    setSelectedStops([])
    setCalculationRequestKey(null)
    setIsCalculating(false)
    setRoutePair(null)
    setRouteResult(null)
    setRouteError(null)
    void fetchHubStops(activeCity)
      .then((data) => setActiveStops(data.stops))
      .catch((err) => setStopsError(err instanceof ApiError ? err.message : 'Could not load hub stops.'))
      .finally(() => setStopsLoading(false))
  }, [activeCity])

  const activeHub = hubs.find((hub) => hub.id === activeCity) ?? null
  const activeFleet = vehicles.find((vehicle) => vehicle.id === selectedVehicle && vehicle.status === 'active') ?? null
  const currentData: HubData | null = activeHub
    ? {
        mapImage: getHubMapImage(activeHub.mapAsset),
        depot: {
          lat: activeHub.depotLat,
          lng: activeHub.depotLng,
          name: activeHub.depotName,
        },
        stops: activeStops.map((stop) => ({ id: stop.id, name: stop.name, lat: stop.lat, lng: stop.lng })),
      }
    : null

  const routeConfigurationKey = useMemo(() => {
    if (!activeCity || !selectedVehicle || selectedStops.length < 2) return null
    const orderedCoordinates = selectedStops
      .map((id) => activeStops.find((stop) => stop.id === id))
      .filter((stop): stop is StopDto => Boolean(stop))
      .map((stop) => `${stop.id}:${stop.lat.toFixed(6)},${stop.lng.toFixed(6)}`)
      .join('|')
    return `${activeCity}|vehicle:${selectedVehicle}|stops:${orderedCoordinates}|mode:naive-and-optimized`
  }, [activeCity, activeStops, selectedStops, selectedVehicle])

  const activeResult =
    routeResult && routeResult.key === routeConfigurationKey ? routeResult : null
  const activeError =
    routeError && routeError.key === routeConfigurationKey ? routeError.message : null

  const currentPayload = selectedStops.length * PAYLOAD_PER_STOP
  const payloadExceeded = activeFleet ? currentPayload > activeFleet.capacityKg : false

  const metrics = useMemo(() => {
    if (!activeResult || !activeFleet) return null
    const naive = formatMetrics(activeResult.naive, activeFleet)
    const optimized = formatMetrics(activeResult.optimized, activeFleet)
    const pctSaved =
      activeResult.naive.distanceKm > 0
        ? Math.round(
            ((activeResult.naive.distanceKm - activeResult.optimized.distanceKm) /
              activeResult.naive.distanceKm) *
              100,
          )
        : 0
    return { naive, optimized, pctSaved }
  }, [activeResult, activeFleet])

  const handleCityChange = (city: string) => {
    abortRef.current?.abort()
    inFlightRef.current = false
    setActiveCity(city)
    setSelectedStops([])
    setCalculationRequestKey(null)
    setIsCalculating(false)
    setRoutePair(null)
    setRouteResult(null)
    setRouteError(null)
  }

  const toggleStop = (id: string) => {
    abortRef.current?.abort()
    inFlightRef.current = false
    setSelectedStops((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    )
    setCalculationRequestKey(null)
    setIsCalculating(false)
    setRoutePair(null)
    setRouteResult(null)
    setRouteError(null)
  }

  const handleVehicleChange = (vehicleId: string) => {
    abortRef.current?.abort()
    inFlightRef.current = false
    setSelectedVehicle(vehicleId)
    setCalculationRequestKey(null)
    setIsCalculating(false)
    setRoutePair(null)
    setRouteResult(null)
    setRouteError(null)
  }

  const handleCalculateRoute = () => {
    if (!routeConfigurationKey || !MAPS_API_KEY || inFlightRef.current) return

    const cacheKey = `ecoroute:routes:v1:${routeConfigurationKey}`
    const cached =
      memoryRouteCacheRef.current.get(routeConfigurationKey) ??
      (() => {
        try {
          const raw = window.sessionStorage.getItem(cacheKey)
          return raw ? JSON.parse(raw) as [RoutesApiResult, RoutesApiResult] : null
        } catch {
          return null
        }
      })()

    setRouteResult(null)
    setRouteError(null)

    if (cached) {
      memoryRouteCacheRef.current.set(routeConfigurationKey, cached)
      setRoutePair(cached)
      setRouteResult({
        key: routeConfigurationKey,
        naive: extractRouteStats(cached[0]),
        optimized: extractRouteStats(cached[1]),
      })
      setCalculationRequestKey(routeConfigurationKey)
      setIsCalculating(false)
      return
    }

    if (!activeHub) return

    const orderedStops = selectedStops
      .map((id) => activeStops.find((stop) => stop.id === id))
      .filter((stop): stop is StopDto => Boolean(stop))
    const origin = { lat: activeHub.depotLat, lng: activeHub.depotLng }
    const waypoints = orderedStops.map((stop) => ({ lat: stop.lat, lng: stop.lng }))
    const controller = new AbortController()
    abortRef.current = controller
    inFlightRef.current = true
    setIsCalculating(true)
    setCalculationRequestKey(routeConfigurationKey)

    const timeoutId = window.setTimeout(() => {
      controller.abort()
      console.warn('Google Routes API request timed out after 20 seconds.')
    }, 20000)

    void Promise.all([
      computeRoutes({
        apiKey: MAPS_API_KEY,
        origin,
        destination: origin,
        waypoints,
        optimizeWaypoints: false,
        signal: controller.signal,
      }),
      computeRoutes({
        apiKey: MAPS_API_KEY,
        origin,
        destination: origin,
        waypoints,
        optimizeWaypoints: true,
        signal: controller.signal,
      }),
    ])
      .then(([naive, optimized]) => {
        if (controller.signal.aborted) return
        memoryRouteCacheRef.current.set(routeConfigurationKey, [naive, optimized])
        try {
          window.sessionStorage.setItem(cacheKey, JSON.stringify([naive, optimized]))
        } catch {
          // The in-memory cache remains usable if session storage is unavailable.
        }
        setRoutePair([naive, optimized])
        setRouteResult({
          key: routeConfigurationKey,
          naive: extractRouteStats(naive),
          optimized: extractRouteStats(optimized),
        })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        let message: string
        if (err instanceof RoutesApiError && err.status === 403) {
          console.warn('Google Routes API request blocked with HTTP 403.')
          message = 'Google Routes API access is forbidden (403). Check API key restrictions and billing.'
        } else if (err instanceof RoutesApiError && err.status === 429) {
          console.warn('Google Routes API request blocked with HTTP 429.')
          message = 'Google Routes API quota or rate limit reached (429). No automatic retry was attempted.'
        } else {
          message =
            err instanceof Error
              ? err.message
              : 'Routing request failed. Check your Maps API key and Routes API quota.'
        }
        setRouteError({ key: routeConfigurationKey, message })
      })
      .finally(() => {
        window.clearTimeout(timeoutId)
        if (abortRef.current === controller) {
          inFlightRef.current = false
          abortRef.current = null
          setIsCalculating(false)
        }
      })
  }

  return (
    <div
      className="h-full w-full bg-slate-50 flex flex-col lg:flex-row overflow-hidden text-slate-900 selection:bg-slate-200"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {/* LEFT SIDEBAR */}
      <aside className="w-full lg:w-[440px] max-h-[55vh] lg:max-h-none bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col z-20 shadow-[4px_0_30px_-10px_rgba(0,0,0,0.1)] relative shrink-0">
        <div className="px-6 lg:px-8 py-5 lg:py-6 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-slate-900 rounded-lg text-white">
              <RouteIcon className="w-6 h-6" strokeWidth={2.5} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">MileWise</h1>
          </div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-600 rounded text-xs font-semibold tracking-widest uppercase">
            <span
              className={`w-2 h-2 rounded-full ${
                activeCity && selectedVehicle
                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]'
                  : 'bg-slate-400'
              }`}
            />
            {activeCity && selectedVehicle ? 'Active Fleet Telemetry' : 'Awaiting Configuration'}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-8 custom-scrollbar">
          {(hubsError || vehiclesError || stopsError) && (
            <div className="space-y-2">
              {hubsError && (
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {hubsError}</span>
                  <button type="button" onClick={() => void loadHubs()} className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white font-bold">Retry</button>
                </div>
              )}
              {vehiclesError && (
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {vehiclesError}</span>
                  <button type="button" onClick={() => void loadVehicles()} className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white font-bold">Retry</button>
                </div>
              )}
              {stopsError && (
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {stopsError}</span>
                  <button type="button" onClick={() => {
                    if (activeCity) {
                      setStopsLoading(true)
                      setStopsError(null)
                      void fetchHubStops(activeCity)
                        .then((data) => setActiveStops(data.stops))
                        .catch((err) => setStopsError(err instanceof ApiError ? err.message : 'Could not load hub stops.'))
                        .finally(() => setStopsLoading(false))
                    }
                  }} className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white font-bold">Retry</button>
                </div>
              )}
            </div>
          )}
          {/* Hub Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
              Logistics Hub
            </label>
            <div className="grid grid-cols-2 gap-4">
              {hubsLoading ? (
                <div className="col-span-2 h-24 flex items-center justify-center text-sm text-slate-500 gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading hubs…</div>
              ) : hubs.map((hub) => {
                const isSelected = activeCity === hub.id
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => handleCityChange(hub.id)}
                    className={`group flex items-center justify-between h-24 rounded-xl border overflow-hidden text-left transition-all duration-200 ease-in-out ${
                      isSelected
                        ? 'border-slate-900 ring-2 ring-slate-900 shadow-md bg-slate-50'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="relative z-10 p-4 h-full flex flex-col justify-center flex-1">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-widest leading-none mb-1.5">
                        Zone
                      </span>
                      <span
                        className={`text-base font-bold tracking-tight ${
                          isSelected ? 'text-slate-900' : 'text-slate-700'
                        }`}
                      >
                        {hub.name.split(' ')[0]}
                      </span>
                    </div>
                    <div
                      className={`h-full w-24 p-1 flex items-center justify-center border-l transition-colors duration-200 ${
                        isSelected
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-100 bg-slate-50 group-hover:bg-white'
                      }`}
                    >
                      <img
                        src={getHubMapImage(hub.mapAsset)}
                        alt={`${hub.name} map`}
                        className={`w-full h-full object-contain opacity-90 transition-transform duration-300 ease-out ${
                          isSelected
                            ? 'scale-[1.3] opacity-100'
                            : 'scale-110 group-hover:scale-125 group-hover:opacity-100'
                        }`}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Fleet Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
              Assign Vehicle
            </label>
            <div className="grid grid-cols-2 gap-4">
              {vehiclesLoading ? (
                <div className="col-span-2 h-24 flex items-center justify-center text-sm text-slate-500 gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading fleet…</div>
              ) : vehicles.filter((vehicle) => vehicle.status === 'active').map((vehicle) => {
                const isSelected = selectedVehicle === vehicle.id
                return (
                  <button
                    key={vehicle.id}
                    type="button"
                    onClick={() => handleVehicleChange(vehicle.id)}
                    className={`group flex flex-col rounded-xl border overflow-hidden text-left transition-all duration-200 ease-in-out ${
                      isSelected
                        ? 'border-slate-900 ring-2 ring-slate-900 shadow-md'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="h-20 w-full overflow-hidden bg-slate-100 relative border-b border-slate-100">
                      <img
                        src={getVehicleImage(vehicle.imageKey)}
                        alt={vehicle.name}
                        className={`w-full h-full object-cover transition-transform duration-500 ease-out ${
                          isSelected ? 'scale-105' : 'scale-100 group-hover:scale-105'
                        }`}
                      />
                      <div className="absolute inset-0 bg-slate-900/5 mix-blend-multiply" />
                    </div>
                    <div
                      className={`p-3.5 transition-colors duration-200 ${
                        isSelected ? 'bg-slate-50' : 'bg-white'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1.5">
                        <span
                          className={`text-sm font-bold tracking-tight ${
                            isSelected ? 'text-slate-900' : 'text-slate-700'
                          }`}
                        >
                          {vehicle.name}
                        </span>
                        {renderVehicleIcon(vehicle.imageKey)}
                      </div>
                      <div
                        className="text-[11px] font-semibold text-slate-500 flex justify-between uppercase tracking-widest"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        <span className={payloadExceeded && isSelected ? 'text-rose-600 font-bold' : ''}>
                          {vehicle.capacityKg}kg
                        </span>
                        <span>₹{vehicle.costPerKm}/km</span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Payload Monitor */}
          <div
            className={`transition-opacity duration-300 ${
              activeFleet ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="flex justify-between items-center mb-3">
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest">
                Manifest Payload
              </label>
              <span
                className={`text-xs font-bold px-3 py-1 rounded-md border ${
                  payloadExceeded
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-slate-100 border-slate-200 text-slate-800'
                }`}
                style={{ fontFamily: "'JetBrains Mono', monospace" }}
              >
                {currentPayload} / {activeFleet?.capacityKg ?? 0} kg
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden shadow-inner">
              <div
                className={`h-2 rounded-full transition-all duration-500 ease-out ${
                  payloadExceeded ? 'bg-rose-500' : 'bg-slate-800'
                }`}
                style={{
                  width: `${Math.min((currentPayload / (activeFleet?.capacityKg ?? 1)) * 100, 100)}%`,
                }}
              />
            </div>
            {payloadExceeded && (
              <p className="text-xs text-rose-600 font-semibold mt-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Capacity exceeded. Multi-trip split comes in Phase 4.
              </p>
            )}
          </div>

          {/* Stop Checklist */}
          <div
            className={`transition-opacity duration-300 ${
              currentData ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="flex justify-between items-end mb-3">
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest">
                Active Nodes
              </label>
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-widest bg-slate-100 px-2.5 py-1 rounded-md">
                {selectedStops.length} Selected
              </span>
            </div>
            <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto bg-white p-2 space-y-1 shadow-inner custom-scrollbar">
              {stopsLoading ? (
                <div className="h-20 flex items-center justify-center text-sm text-slate-500 gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading stops…</div>
              ) : (currentData?.stops ?? []).map((stop) => (
                <label
                  key={stop.id}
                  className={`group flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors duration-150 ${
                    selectedStops.includes(stop.id) ? 'bg-slate-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <input
                      type="checkbox"
                      checked={selectedStops.includes(stop.id)}
                      onChange={() => toggleStop(stop.id)}
                      className="w-5 h-5 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                    />
                    <span
                      className={`text-[15px] tracking-tight ${
                        selectedStops.includes(stop.id)
                          ? 'text-slate-900 font-bold'
                          : 'text-slate-600 font-medium group-hover:text-slate-900'
                      }`}
                    >
                      {stop.name}
                    </span>
                  </div>
                  <span
                    className="text-xs text-slate-400"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {PAYLOAD_PER_STOP}kg
                  </span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCalculateRoute}
            disabled={!routeConfigurationKey || !MAPS_API_KEY || isCalculating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 text-white text-xs font-bold uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isCalculating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RouteIcon className="w-4 h-4" />
            )}
            {isCalculating ? 'Calculating Route' : 'Calculate Route'}
          </button>

          {activeError && (
            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{activeError}</span>
            </div>
          )}

          {/* Comparison Cards */}
          {metrics && !isCalculating && (
            <div className="space-y-4 pt-6 border-t border-slate-200">
              <div className="p-5 rounded-xl border border-slate-200 bg-white relative shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                    Naive Route
                  </span>
                  <span
                    className="text-[11px] font-bold text-slate-500 uppercase tracking-widest bg-slate-100 px-3 py-1 rounded-full border border-slate-200"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {metrics.naive.time} min · Dotted
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 text-center divide-x divide-slate-100">
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Dist</p>
                    <p className="font-bold text-slate-700 text-lg" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      {metrics.naive.dist} <span className="text-xs font-normal text-slate-400">km</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Cost</p>
                    <p className="font-bold text-slate-700 text-lg" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      ₹{metrics.naive.cost}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">CO₂</p>
                    <p className="font-bold text-slate-700 text-lg" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      {metrics.naive.co2} <span className="text-xs font-normal text-slate-400">kg</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-xl border border-slate-900 bg-slate-900 text-white relative shadow-xl">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-xs font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" /> Optimized
                    {metrics.pctSaved > 0 && (
                      <span className="text-[10px] text-emerald-300 bg-emerald-950 border border-emerald-800 px-2 py-0.5 rounded-full">
                        -{metrics.pctSaved}%
                      </span>
                    )}
                  </span>
                  <span
                    className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-900/30 px-3 py-1 rounded-full border border-emerald-800/50"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {metrics.optimized.time} min · Solid
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 text-center divide-x divide-slate-700">
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Dist</p>
                    <p className="font-bold text-white text-xl leading-none" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      {metrics.optimized.dist} <span className="text-xs font-normal text-slate-400">km</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Cost</p>
                    <p className="font-bold text-white text-xl leading-none" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      ₹{metrics.optimized.cost}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">CO₂</p>
                    <p className="font-bold text-emerald-400 text-xl leading-none" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      {metrics.optimized.co2}{' '}
                      <span className="text-xs font-normal text-emerald-600/70">kg</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 lg:px-8 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            {isCalculating ? (
              <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
            ) : (
              <Activity
                className={`w-5 h-5 ${
                  activeCity && selectedVehicle ? 'text-emerald-500' : 'text-slate-400'
                }`}
              />
            )}
            <span
              className={`text-xs font-bold uppercase tracking-widest ${
                isCalculating
                  ? 'text-slate-500'
                  : activeCity && selectedVehicle
                    ? 'text-slate-900'
                    : 'text-slate-400'
              }`}
            >
              {isCalculating
                ? 'Fetching Routes...'
                : activeCity && selectedVehicle
                  ? 'System Ready'
                  : 'System Standby'}
            </span>
          </div>
        </div>
      </aside>

      {/* RIGHT SIDE: Map View */}
      <main className="flex-1 relative bg-slate-100 min-h-[45vh]">
        {isCalculating && (
          <div className="absolute inset-0 z-30 bg-slate-100/50 backdrop-blur-sm flex items-center justify-center">
            <div className="flex flex-col items-center gap-4 bg-white px-8 py-6 rounded-2xl shadow-xl border border-slate-200">
              <Loader2 className="w-8 h-8 text-slate-900 animate-spin" />
              <span className="font-bold text-slate-600 tracking-widest uppercase text-xs">
                Loading Route Comparison
              </span>
            </div>
          </div>
        )}

        {MAPS_API_KEY ? (
          <APIProvider apiKey={MAPS_API_KEY}>
            <Map
              defaultCenter={{ lat: 21.1458, lng: 79.0882 }}
              defaultZoom={5}
              gestureHandling="greedy"
              disableDefaultUI={false}
            >
              <MapController activeCityData={currentData} activeHubId={activeCity} />
              <DualRoutingEngine
                activeCityData={currentData}
                selectedStopIds={selectedStops}
                requestKey={calculationRequestKey}
                routePair={routePair}
              />
            </Map>
          </APIProvider>
        ) : (
          <div className="h-full w-full flex items-center justify-center p-8 text-center">
            <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-slate-900 mb-1">Missing Google Maps Key</h2>
              <p className="text-sm text-slate-600">
                Copy <code className="bg-slate-100 px-1.5 py-0.5 rounded">.env.example</code> to{' '}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded">.env</code> at the repo root
                and add <code className="bg-slate-100 px-1.5 py-0.5 rounded">VITE_GOOGLE_MAPS_API_KEY</code>.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}