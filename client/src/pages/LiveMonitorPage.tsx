import { useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, Map, useMap } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Gauge,
  Leaf,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Route as RouteIcon,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLiveFleet, type LiveHub, type LiveVehicle } from '../hooks/useLiveFleet';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

function statusColor(status: LiveVehicle['status']) {
  if (status === 'delivering') return 'bg-amber-100 text-amber-700 border-amber-200';
  if (status === 'idle') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-emerald-100 text-emerald-700 border-emerald-200';
}

function projectHub(hub: LiveHub, width = 520, height = 440) {
  const points = [
    { lat: hub.depotLat, lng: hub.depotLng },
    ...hub.stops,
  ];
  const lats = points.map((point) => point.lat);
  const lngs = points.map((point) => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const padX = 52;
  const padY = 48;
  const latSpan = Math.max(maxLat - minLat, 0.0001);
  const lngSpan = Math.max(maxLng - minLng, 0.0001);
  return (point: { lat: number; lng: number }) => ({
    x: padX + ((point.lng - minLng) / lngSpan) * (width - padX * 2),
    y: padY + ((maxLat - point.lat) / latSpan) * (height - padY * 2),
  });
}

interface RadarProps {
  hub: LiveHub;
  vehicles: LiveVehicle[];
  selectedVehicleId: string | null;
  onSelect: (vehicleId: string) => void;
  compact?: boolean;
}

function RadarHub({ hub, vehicles, selectedVehicleId, onSelect, compact = false }: RadarProps) {
  const width = compact ? 520 : 760;
  const height = compact ? 440 : 620;
  const project = projectHub(hub, width, height);
  const depot = project({ lat: hub.depotLat, lng: hub.depotLng });
  const stopPoints = hub.stops.map((stop) => ({ ...stop, ...project(stop) }));
  const routePoints = [depot, ...stopPoints, depot];
  const hubVehicles = vehicles.filter((vehicle) => vehicle.hubId === hub.id);

  return (
    <div className="h-full min-h-[360px] flex flex-col">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-slate-900">{hub.name}</p>
          <p className="text-[10px] uppercase tracking-widest text-slate-500">{hub.depotName}</p>
        </div>
        <span className="text-xs font-bold text-emerald-600" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
          {hubVehicles.length} VEHICLES
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full flex-1 min-h-0 bg-[radial-gradient(circle_at_center,_#f8fafc_0,_#f8fafc_42%,_#eef2f7_100%)]"
        role="img"
        aria-label={`${hub.name} radar dispatch view`}
      >
        <defs>
          <pattern id={`grid-${hub.id}`} width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#cbd5e1" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill={`url(#grid-${hub.id})`} />
        <polyline
          points={routePoints.map((point) => `${point.x},${point.y}`).join(' ')}
          fill="none"
          stroke="#94a3b8"
          strokeWidth="3"
          strokeDasharray="8 8"
        />

        {stopPoints.map((stop, index) => (
          <g key={stop.id}>
            <circle cx={stop.x} cy={stop.y} r={compact ? 9 : 11} fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
            <text x={stop.x} y={stop.y + 4} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0f172a">
              {index + 1}
            </text>
          </g>
        ))}

        <circle cx={depot.x} cy={depot.y} r={compact ? 14 : 18} fill="#10b981" stroke="#ffffff" strokeWidth="4" />
        <text x={depot.x} y={depot.y + 38} textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155">
          DEPOT
        </text>

        {hubVehicles.map((vehicle) => {
          const point = project(vehicle);
          const selected = vehicle.vehicleId === selectedVehicleId;
          return (
            <g
              key={vehicle.vehicleId}
              transform={`translate(${point.x} ${point.y}) rotate(${vehicle.headingDeg})`}
              onClick={() => onSelect(vehicle.vehicleId)}
              className="cursor-pointer"
              role="button"
              aria-label={`Select ${vehicle.name}`}
            >
              {selected && <circle r="20" fill="#10b981" fillOpacity="0.18" stroke="#10b981" strokeWidth="2" />}
              <path
                d="M 0 -13 L 10 9 L 0 5 L -10 9 Z"
                fill={vehicle.powertrain === 'electric' ? '#10b981' : '#f43f5e'}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <circle r="3" fill="#0f172a" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function MapLiveView({
  hub,
  vehicles,
  selectedVehicleId,
  onSelect,
}: {
  hub: LiveHub;
  vehicles: LiveVehicle[];
  selectedVehicleId: string | null;
  onSelect: (id: string) => void;
}) {
  const map = useMap();
  const vehicleMarkers = useRef<Map<string, google.maps.Marker>>(new globalThis.Map());
  const loopRef = useRef<google.maps.Polyline | null>(null);
  const lastFittedHubId = useRef<string | null>(null);

  useEffect(() => {
    if (!map) return;
    if (lastFittedHubId.current !== hub.id) {
      lastFittedHubId.current = hub.id;
      const points = [
        { lat: hub.depotLat, lng: hub.depotLng },
        ...hub.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
      ];
      const uniquePoints = points.filter((point, index, all) =>
        all.findIndex((candidate) =>
          candidate.lat === point.lat && candidate.lng === point.lng,
        ) === index,
      );

      if (uniquePoints.length === 1) {
        map.setCenter(uniquePoints[0]);
        map.setZoom(14);
      } else {
        const latitudes = uniquePoints.map((point) => point.lat);
        const longitudes = uniquePoints.map((point) => point.lng);
        const latSpan = Math.max(...latitudes) - Math.min(...latitudes);
        const lngSpan = Math.max(...longitudes) - Math.min(...longitudes);
        if (latSpan < 0.001 && lngSpan < 0.001) {
          map.setCenter(uniquePoints[0]);
          map.setZoom(14);
        } else {
          const bounds = new google.maps.LatLngBounds();
          uniquePoints.forEach((point) => bounds.extend(point));
          map.fitBounds(bounds, 48);
          google.maps.event.addListenerOnce(map, 'idle', () => {
            const zoom = map.getZoom();
            if (zoom !== undefined && zoom > 16) map.setZoom(16);
          });
        }
      }
    }

    if (loopRef.current) loopRef.current.setMap(null);
    loopRef.current = new google.maps.Polyline({
      map,
      path: [
        { lat: hub.depotLat, lng: hub.depotLng },
        ...hub.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
        { lat: hub.depotLat, lng: hub.depotLng },
      ],
      geodesic: true,
      strokeColor: '#94a3b8',
      strokeOpacity: 0.9,
      strokeWeight: 3,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeWeight: 2 }, offset: '0%', repeat: '14px' }],
    });

    for (const stop of hub.stops) {
      new google.maps.Marker({
        map,
        position: { lat: stop.lat, lng: stop.lng },
        label: { text: String(hub.stops.indexOf(stop) + 1), color: '#0f172a', fontWeight: '800' },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: '#ffffff',
          fillOpacity: 1,
          strokeColor: '#0f172a',
          strokeWeight: 2,
        },
      });
    }
    new google.maps.Marker({
      map,
      position: { lat: hub.depotLat, lng: hub.depotLng },
      title: hub.depotName,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 13,
        fillColor: '#10b981',
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 4,
      },
    });
  }, [map, hub]);

  useEffect(() => {
    if (!map) return;
    const activeIds = new Set(vehicles.filter((vehicle) => vehicle.hubId === hub.id).map((vehicle) => vehicle.vehicleId));
    vehicleMarkers.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.setMap(null);
        vehicleMarkers.current.delete(id);
      }
    });
    for (const vehicle of vehicles.filter((item) => item.hubId === hub.id)) {
      let marker = vehicleMarkers.current.get(vehicle.vehicleId);
      if (!marker) {
        marker = new google.maps.Marker({
          map,
          position: { lat: vehicle.lat, lng: vehicle.lng },
          title: vehicle.name,
          icon: {
            path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
            scale: 5,
            fillColor: selectedVehicleId === vehicle.vehicleId ? '#10b981' : vehicle.powertrain === 'electric' ? '#10b981' : '#f43f5e',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2,
            rotation: vehicle.headingDeg,
          },
        });
        marker.addListener('click', () => onSelect(vehicle.vehicleId));
        vehicleMarkers.current.set(vehicle.vehicleId, marker);
      } else {
        marker.setPosition({ lat: vehicle.lat, lng: vehicle.lng });
        marker.setIcon({
          path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 5,
          fillColor: selectedVehicleId === vehicle.vehicleId ? '#10b981' : vehicle.powertrain === 'electric' ? '#10b981' : '#f43f5e',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
          rotation: vehicle.headingDeg,
        });
      }
    }
  }, [map, vehicles, hub.id, selectedVehicleId, onSelect]);

  return null;
}

export default function LiveMonitorPage() {
  const { user } = useAuth();
  const live = useLiveFleet();
  const [hubFilter, setHubFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'radar' | 'map'>('radar');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  const filteredHubs = hubFilter === 'all'
    ? live.hubs
    : live.hubs.filter((hub) => hub.id === hubFilter);

  const filteredVehicles = hubFilter === 'all'
    ? live.vehicles
    : live.vehicles.filter((vehicle) => vehicle.hubId === hubFilter);

  const selectedVehicle = live.vehicles.find((vehicle) => vehicle.vehicleId === selectedVehicleId) ?? null;
  const metrics = useMemo(() => {
    const moving = live.vehicles.filter((vehicle) => vehicle.status !== 'idle').length;
    const avgSpeed = live.vehicles.length
      ? live.vehicles.reduce((sum, vehicle) => sum + vehicle.speedKmh, 0) / live.vehicles.length
      : 0;
    return {
      moving,
      avgSpeed,
      distance: live.vehicles.reduce((sum, vehicle) => sum + vehicle.distanceKm, 0),
      co2: live.vehicles.reduce((sum, vehicle) => sum + vehicle.co2Kg, 0),
    };
  }, [live.vehicles]);

  const canControl = user?.role === 'admin' || user?.role === 'dispatcher';
  const statusBadge = live.status === 'connected'
    ? 'Live'
    : live.status === 'reconnecting'
      ? 'Reconnecting'
      : live.status === 'unauthorized'
        ? 'Unauthorized'
        : 'Disconnected';

  return (
    <div className="h-full w-full bg-slate-50 flex flex-col" style={{ fontFamily: "'Outfit', sans-serif" }}>
      {live.lastError && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 max-w-xl w-[calc(100%-2rem)] flex items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 shadow-lg">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="text-sm font-bold flex-1">{live.lastError}</span>
          <button type="button" onClick={live.clearError} className="cursor-pointer" aria-label="Dismiss error">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="h-16 shrink-0 px-4 lg:px-6 bg-white border-b border-slate-200 flex items-center gap-3 overflow-x-auto">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold uppercase tracking-widest ${
            live.status === 'connected'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : live.status === 'reconnecting'
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${
            live.status === 'connected'
              ? 'bg-emerald-500 animate-pulse'
              : live.status === 'reconnecting'
                ? 'bg-amber-500'
                : 'bg-rose-500'
          }`} />
          {statusBadge}
        </div>
        <span className="text-xs font-bold text-slate-500" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
          {live.connectedClients} CLIENT{live.connectedClients === 1 ? '' : 'S'}
        </span>

        <div className="h-7 w-px bg-slate-200" />
        <button type="button" onClick={() => setHubFilter('all')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${hubFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
          All Hubs
        </button>
        {live.hubs.map((hub) => (
          <button key={hub.id} type="button" onClick={() => setHubFilter(hub.id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${hubFilter === hub.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {hub.name}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2 shrink-0">
          <div className="flex rounded-lg border border-slate-200 p-1 bg-slate-50">
            <button type="button" onClick={() => setViewMode('radar')} className={`px-3 py-1.5 rounded-md text-xs font-bold ${viewMode === 'radar' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
              Radar View
            </button>
            <button type="button" onClick={() => setViewMode('map')} className={`px-3 py-1.5 rounded-md text-xs font-bold ${viewMode === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
              Map View
            </button>
          </div>
          {canControl ? (
            <>
              <button type="button" onClick={() => live.sendControl(live.isRunning ? 'pause' : 'start')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold">
                {live.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {live.isRunning ? 'Pause' : 'Start'}
              </button>
              <button type="button" onClick={() => live.sendControl('reset')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold">
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              <div className="flex rounded-lg border border-slate-200 p-1 bg-slate-50">
                {([1, 2, 4] as const).map((speed) => (
                  <button key={speed} type="button" onClick={() => live.sendSpeed(speed)} className={`px-2 py-1.5 rounded-md text-xs font-bold ${live.speedMultiplier === speed ? 'bg-emerald-500 text-white' : 'text-slate-500'}`}>
                    {speed}x
                  </button>
                ))}
              </div>
            </>
          ) : (
            <span className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-xs font-bold text-slate-600 uppercase tracking-widest">
              Read-only
            </span>
          )}
        </div>
      </div>

      {live.vehicles.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
            <Truck className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-slate-900">No active vehicles</h2>
            <p className="text-sm text-slate-500 mt-1">Add an active vehicle or reset the simulation.</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex">
          <main className="flex-1 min-w-0 m-3 mr-0 rounded-xl border border-slate-200 bg-white overflow-hidden">
            {viewMode === 'radar' ? (
              <div className={`h-full ${hubFilter === 'all' ? 'grid grid-cols-2' : 'grid grid-cols-1'}`}>
                {filteredHubs.map((hub) => (
                  <div key={hub.id} className="min-h-0 border-r last:border-r-0 border-slate-200">
                    <RadarHub hub={hub} vehicles={filteredVehicles} selectedVehicleId={selectedVehicleId} onSelect={setSelectedVehicleId} />
                  </div>
                ))}
              </div>
            ) : (
              filteredHubs.length > 0 ? (
                MAPS_API_KEY ? (
                  <APIProvider apiKey={MAPS_API_KEY}>
                    <Map
                      defaultCenter={{ lat: filteredHubs[0].depotLat, lng: filteredHubs[0].depotLng }}
                      defaultZoom={11}
                      gestureHandling="greedy"
                      disableDefaultUI={false}
                      mapId="ecoroute-live"
                    >
                      {filteredHubs.map((hub) => (
                        <MapLiveView
                          key={hub.id}
                          hub={hub}
                          vehicles={filteredVehicles}
                          selectedVehicleId={selectedVehicleId}
                          onSelect={setSelectedVehicleId}
                        />
                      ))}
                    </Map>
                  </APIProvider>
                ) : (
                  <div className="h-full flex items-center justify-center p-8 text-center">
                    <div className="max-w-md">
                      <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                      <p className="font-bold text-slate-900">Google Maps key not configured</p>
                      <p className="text-sm text-slate-500 mt-1">Radar View uses zero Maps tile quota.</p>
                    </div>
                  </div>
                )
              ) : null
            )}
          </main>

          <aside className="w-[340px] shrink-0 m-3 ml-3 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-slate-500"><Radio className="w-3.5 h-3.5" /><span className="text-[10px] uppercase tracking-widest font-bold">Moving</span></div>
                <p className="mt-1 text-xl font-bold text-slate-900" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.moving}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-slate-500"><Gauge className="w-3.5 h-3.5" /><span className="text-[10px] uppercase tracking-widest font-bold">Avg km/h</span></div>
                <p className="mt-1 text-xl font-bold text-slate-900" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.avgSpeed.toFixed(1)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-slate-500"><RouteIcon className="w-3.5 h-3.5" /><span className="text-[10px] uppercase tracking-widest font-bold">Sim km</span></div>
                <p className="mt-1 text-xl font-bold text-slate-900" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.distance.toFixed(1)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-slate-500"><Leaf className="w-3.5 h-3.5" /><span className="text-[10px] uppercase tracking-widest font-bold">CO2 kg</span></div>
                <p className="mt-1 text-xl font-bold text-slate-900" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.co2.toFixed(2)}</p>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {filteredVehicles.map((vehicle) => (
                <button
                  key={vehicle.vehicleId}
                  type="button"
                  onClick={() => setSelectedVehicleId(vehicle.vehicleId)}
                  className={`w-full text-left p-3 border-b border-slate-100 transition-colors ${selectedVehicle?.vehicleId === vehicle.vehicleId ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{vehicle.name}</p>
                      <p className="text-[11px] text-slate-500" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{vehicle.plateNumber}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[9px] uppercase font-bold ${statusColor(vehicle.status)}`}>{vehicle.status.replace('_', ' ')}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className={`px-2 py-0.5 rounded border ${vehicle.powertrain === 'electric' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'} font-bold`}>{vehicle.powertrain}</span>
                    <span className="font-bold text-slate-700" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{vehicle.speedKmh.toFixed(0)} km/h</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 truncate"><span className="font-bold">{vehicle.currentStopName}</span> → {vehicle.nextStopName}</p>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${vehicle.progressPct}%` }} />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[10px] text-slate-500" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                    <span>{vehicle.distanceKm.toFixed(1)} km</span>
                    <span>{vehicle.co2Kg.toFixed(2)} kg CO2</span>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
