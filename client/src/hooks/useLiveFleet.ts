import { useCallback, useEffect, useRef, useState } from 'react';

export type ConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'unauthorized';

export interface LiveHubStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface LiveHub {
  id: string;
  name: string;
  depotName: string;
  depotLat: number;
  depotLng: number;
  stops: LiveHubStop[];
}

export interface LiveVehicle {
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
  status: 'en_route' | 'delivering' | 'idle';
  currentStopIndex: number;
  currentStopName: string;
  nextStopName: string;
  progressPct: number;
  distanceKm: number;
  co2Kg: number;
  updatedAt: string;
}

export interface LiveSnapshot {
  isRunning: boolean;
  speedMultiplier: 1 | 2 | 4;
  tickIntervalMs: number;
  simTimeIso: string;
  connectedClients: number;
  vehicles: LiveVehicle[];
  hubs: LiveHub[];
}

type LiveMessage =
  | { type: 'snapshot'; payload: LiveSnapshot }
  | { type: 'telemetry'; payload: LiveVehicle[] }
  | { type: 'sim:status'; payload: LiveSnapshot }
  | { type: 'pong'; ts: string }
  | { type: 'error'; message: string };

export function useLiveFleet() {
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const intentionalUnmountRef = useRef(false);
  const connectRef = useRef<() => void>(() => {});
  const [status, setStatus] = useState<ConnectionState>('connecting');
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [vehicles, setVehicles] = useState<LiveVehicle[]>([]);
  const [hubs, setHubs] = useState<LiveHub[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (intentionalUnmountRef.current) return;
    clearReconnectTimer();
    setStatus(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

    const override = import.meta.env.VITE_WS_URL as string | undefined;
    const wsUrl = override?.trim()
      ? override
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/live`;

    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      reconnectAttemptRef.current = 0;
      setStatus('connected');
      setLastError(null);
      socket.send(JSON.stringify({ type: 'sim:ping' }));
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data as string) as LiveMessage;
        if (message.type === 'snapshot') {
          setSnapshot(message.payload);
          setVehicles(message.payload.vehicles);
          setHubs(message.payload.hubs);
          setLastUpdatedAt(message.payload.simTimeIso);
        } else if (message.type === 'telemetry') {
          setVehicles(message.payload);
          setLastUpdatedAt(new Date().toISOString());
        } else if (message.type === 'sim:status') {
          setSnapshot(message.payload);
          setVehicles(message.payload.vehicles);
          setHubs(message.payload.hubs);
          setLastUpdatedAt(message.payload.simTimeIso);
        } else if (message.type === 'error') {
          setLastError(message.message);
        }
      } catch {
        setLastError('Received an invalid WebSocket message');
      }
    };

    socket.onerror = () => {
      setLastError('Live fleet connection error');
    };

    socket.onclose = (event) => {
      socketRef.current = null;
      if (intentionalUnmountRef.current) return;
      if (event.code === 4001 || event.code === 1008 || event.code === 4401) {
        setStatus('unauthorized');
        setLastError('WebSocket authentication failed');
        return;
      }

      const attempt = reconnectAttemptRef.current;
      const delay = Math.min(1000 * 2 ** attempt, 10000);
      reconnectAttemptRef.current = Math.min(attempt + 1, 10);
      setStatus('reconnecting');
      reconnectTimerRef.current = window.setTimeout(() => connectRef.current(), delay);
    };
  }, [clearReconnectTimer]);

  useEffect(() => {
    connectRef.current = connect;
    intentionalUnmountRef.current = false;
    queueMicrotask(connect);
    return () => {
      intentionalUnmountRef.current = true;
      clearReconnectTimer();
      if (socketRef.current) {
        socketRef.current.onclose = null;
        socketRef.current.onerror = null;
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [clearReconnectTimer, connect]);

  const sendControl = useCallback((action: 'start' | 'pause' | 'reset') => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'sim:control', action }));
    }
  }, []);

  const sendSpeed = useCallback((speed: 1 | 2 | 4) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'sim:speed', speed }));
    }
  }, []);

  const clearError = useCallback(() => setLastError(null), []);

  return {
    status,
    snapshot,
    vehicles,
    hubs,
    isRunning: snapshot?.isRunning ?? false,
    speedMultiplier: snapshot?.speedMultiplier ?? 1,
    connectedClients: snapshot?.connectedClients ?? 0,
    lastError,
    lastUpdatedAt,
    sendControl,
    sendSpeed,
    clearError,
  };
}
