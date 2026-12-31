import http from 'http';
import { app } from './app';

const port = Number(process.env.PORT ?? 5000);
const server = http.createServer(app);

server.listen(port, () => {
  console.log(`EcoRoute API listening on http://localhost:${port}`);
});