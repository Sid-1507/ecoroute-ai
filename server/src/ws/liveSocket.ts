import type { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { COOKIE_NAME, getJwtSecret } from '../middleware/auth';
import type { AuthUser, UserRole } from '../types/auth';
import { simulationService } from '../services/simulationService';

interface LiveSocket extends WebSocket {
  isAlive?: boolean;
  user?: AuthUser;
}

const controlSchema = z.object({
  type: z.literal('sim:control'),
  action: z.enum(['start', 'pause', 'reset']),
});

const speedSchema = z.object({
  type: z.literal('sim:speed'),
  speed: z.union([z.literal(1), z.literal(2), z.literal(4)]),
});

const pingSchema = z.object({ type: z.literal('sim:ping') });
const clientMessageSchema = z.union([controlSchema, speedSchema, pingSchema]);

function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    cookies[decodeURIComponent(part.slice(0, separator).trim())] =
      decodeURIComponent(part.slice(separator + 1).trim());
  }
  return cookies;
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
      (url.protocol === 'http:' || url.protocol === 'https:')
    );
  } catch {
    return false;
  }
}

function send(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

export function attachLiveWebSocket(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      const socket = client as LiveSocket;
      if (socket.isAlive === false) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, 30000);

  simulationService.setHandlers(
    (vehicles) => {
      for (const client of wss.clients) {
        send(client, { type: 'telemetry', payload: vehicles });
      }
    },
    (snapshot) => {
      for (const client of wss.clients) {
        send(client, { type: 'sim:status', payload: snapshot });
      }
    },
  );

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws/live') {
      socket.destroy();
      return;
    }

    if (!isAllowedOrigin(request.headers.origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const token = parseCookies(request.headers.cookie)[COOKIE_NAME];
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    let user: AuthUser;
    try {
      const decoded = jwt.verify(token, getJwtSecret()) as AuthUser & {
        iat?: number;
        exp?: number;
      };
      if (
        !decoded.id ||
        !decoded.name ||
        !decoded.email ||
        !['admin', 'dispatcher', 'driver'].includes(decoded.role)
      ) {
        throw new Error('Invalid token payload');
      }
      user = { id: decoded.id, name: decoded.name, email: decoded.email, role: decoded.role };
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (webSocket) => {
      const liveSocket = webSocket as LiveSocket;
      liveSocket.user = user;
      liveSocket.isAlive = true;
      wss.emit('connection', liveSocket, request);
    });
  });

  wss.on('connection', (webSocket) => {
    const socket = webSocket as LiveSocket;
    simulationService.incrementClients();
    send(socket, { type: 'snapshot', payload: simulationService.getSnapshot() });

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('message', (raw: RawData) => {
      let parsed: z.infer<typeof clientMessageSchema>;
      try {
        parsed = clientMessageSchema.parse(JSON.parse(raw.toString()));
      } catch {
        send(socket, { type: 'error', message: 'Invalid WebSocket message' });
        return;
      }

      if (parsed.type === 'sim:ping') {
        send(socket, { type: 'pong', ts: new Date().toISOString() });
        return;
      }

      const role: UserRole | undefined = socket.user?.role;
      if (role !== 'admin' && role !== 'dispatcher') {
        send(socket, {
          type: 'error',
          message: 'Insufficient permissions to control simulation',
        });
        return;
      }

      if (parsed.type === 'sim:speed') {
        simulationService.setSpeed(parsed.speed);
      } else if (parsed.action === 'start') {
        simulationService.start();
      } else if (parsed.action === 'pause') {
        simulationService.pause();
      } else if (parsed.action === 'reset') {
        void simulationService.reset();
      }
    });

    socket.on('close', () => {
      simulationService.decrementClients();
    });

    socket.on('error', () => {
      socket.close();
    });
  });

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  return wss;
}
