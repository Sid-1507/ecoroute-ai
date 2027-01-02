import http from 'http';
import { app } from './app';
import { attachLiveWebSocket } from './ws/liveSocket';
import { simulationService } from './services/simulationService';

const port = Number(process.env.PORT ?? 5000);
const server = http.createServer(app);
const wss = attachLiveWebSocket(server);

server.listen(port, () => {
  console.log(`MileWise API listening on http://localhost:${port}`);
});

let shuttingDown = false;
function shutdown(signal: 'SIGINT' | 'SIGTERM'): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down`);
  simulationService.shutdown();
  wss.clients.forEach((socket) => socket.close(1001, 'Server shutdown'));
  wss.close();
  server.close(() => {
    process.exit(0);
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));