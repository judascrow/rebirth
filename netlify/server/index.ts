import { onShutdown, upgradeWebSocket, type Config } from '@netlify/server';
import { CLEANUP_INTERVAL_MS, createServerRuntime, type GameSocket } from '../../server/index';

export const config: Config = {
  path: ['/ws', '/api/health'],
  scale: { max: 1 },
};

const runtime = createServerRuntime();
const cleanupTimer = setInterval(runtime.runCleanup, CLEANUP_INTERVAL_MS);
cleanupTimer.unref();
onShutdown(() => clearInterval(cleanupTimer));

export default function handleRequest(request: Request): Response {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/health' && request.method === 'GET') {
    return Response.json({ ok: true });
  }
  if (pathname !== '/ws' || request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return new Response('WebSocket upgrade required', { status: 400 });
  }

  const { socket, response } = upgradeWebSocket(request);
  const client: GameSocket = {
    data: { connectionId: crypto.randomUUID(), roomCode: null, playerId: null },
    get readyState() {
      return socket.readyState;
    },
    send: (data) => socket.send(data),
    close: (code, reason) => socket.close(code, reason),
  };

  socket.addEventListener('open', () => runtime.websocket.open(client));
  socket.addEventListener('close', () => runtime.websocket.close(client));
  socket.onmessage = (event) => {
    if (typeof event.data === 'string') runtime.websocket.message(client, event.data);
  };

  return response;
}
