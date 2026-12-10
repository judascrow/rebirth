import { existsSync, statSync } from 'node:fs';
import { join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ClientToServerMessage,
  ServerToClientMessage,
} from '../shared/types';
import { RoomError, RoomManager } from './rooms';

export interface WsClientData {
  connectionId: string;
  roomCode: string | null;
  playerId: string | null;
}

export interface GameSocket {
  data: WsClientData;
  readonly readyState: number;
  send(data: string): void;
  close(code: number, reason: string): void;
}

const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url));
export const CLEANUP_INTERVAL_MS = 60_000;

export function createServerRuntime(options?: {
  roomManager?: RoomManager;
  distDir?: string;
}) {
  const roomManager = options?.roomManager ?? new RoomManager();
  const distDir = options?.distDir ?? DIST_DIR;

  // Map<roomCode, Map<playerId, GameSocket>>
  const roomSockets = new Map<string, Map<string, GameSocket>>();

  function send(ws: GameSocket, msg: ServerToClientMessage): void {
    try {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify(msg));
      }
    } catch {
      // Ignore send errors on closing sockets
    }
  }

  function sendError(ws: GameSocket, code: string, messageTh: string): void {
    send(ws, { type: 'error', code, messageTh });
  }

  function detachSocket(ws: GameSocket): {
    roomCode: string | null;
    playerId: string | null;
  } {
    const prevRoom = ws.data.roomCode;
    const prevPlayer = ws.data.playerId;
    if (prevRoom && prevPlayer) {
      const map = roomSockets.get(prevRoom);
      if (map && map.get(prevPlayer) === ws) {
        map.delete(prevPlayer);
        if (map.size === 0) {
          roomSockets.delete(prevRoom);
        }
      }
    }
    ws.data.roomCode = null;
    ws.data.playerId = null;
    return { roomCode: prevRoom, playerId: prevPlayer };
  }

  function attachSocket(
    ws: GameSocket,
    roomCode: string,
    playerId: string
  ): void {
    if (ws.data.roomCode && (ws.data.roomCode !== roomCode || ws.data.playerId !== playerId)) {
      detachSocket(ws);
    }

    let map = roomSockets.get(roomCode);
    if (!map) {
      map = new Map();
      roomSockets.set(roomCode, map);
    }

    const existingWs = map.get(playerId);
    if (existingWs && existingWs !== ws) {
      existingWs.data.roomCode = null;
      existingWs.data.playerId = null;
      try {
        existingWs.close(4001, 'Replaced by newer connection');
      } catch {
        // ignore
      }
    }

    ws.data.roomCode = roomCode;
    ws.data.playerId = playerId;
    map.set(playerId, ws);
  }

  function broadcastLobby(roomCode: string): void {
    const lobby = roomManager.getLobbyState(roomCode);
    const map = roomSockets.get(roomCode);
    if (!lobby || !map) return;

    const msg: ServerToClientMessage = { type: 'lobby_state', lobby };
    for (const sock of map.values()) {
      send(sock, msg);
    }
  }

  function broadcastGameState(roomCode: string): void {
    const lobby = roomManager.getLobbyState(roomCode);
    const map = roomSockets.get(roomCode);
    if (!lobby || !map) return;

    for (const [pid, sock] of map.entries()) {
      const sanitized = roomManager.getSanitizedStateForPlayer(roomCode, pid);
      if (sanitized) {
        send(sock, {
          type: 'game_state',
          state: sanitized,
          lobby,
        });
      }
    }
  }

  function broadcastRoomClosed(roomCode: string, messageTh: string): void {
    const map = roomSockets.get(roomCode);
    if (!map) return;
    for (const sock of map.values()) {
      sock.data.roomCode = null;
      sock.data.playerId = null;
      send(sock, { type: 'room_closed', messageTh });
    }
    roomSockets.delete(roomCode);
  }

  function handleClientMessage(ws: GameSocket, raw: string): void {
    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(raw) as ClientToServerMessage;
    } catch {
      sendError(ws, 'INVALID_JSON', 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง');
      return;
    }

    if (!msg || typeof msg.type !== 'string') {
      sendError(ws, 'INVALID_MESSAGE', 'คำสั่งไม่ถูกต้อง');
      return;
    }

    try {
      switch (msg.type) {
        case 'ping': {
          send(ws, { type: 'pong' });
          break;
        }

        case 'list_rooms': {
          send(ws, { type: 'public_rooms', rooms: roomManager.listPublicRooms() });
          break;
        }

        case 'create_room': {
          const prev = detachSocket(ws);
          if (prev.roomCode && prev.playerId) {
            const left = roomManager.leaveRoom(prev.roomCode, prev.playerId);
            if (!left.closed && left.lobby) {
              if (left.lobby.status === 'lobby') broadcastLobby(prev.roomCode);
              else broadcastGameState(prev.roomCode);
            }
          }

          const res = roomManager.createRoom({
            playerName: msg.playerName,
            clan: msg.clan,
            mapId: msg.mapId,
            visibility: msg.visibility,
          });
          attachSocket(ws, res.roomCode, res.playerId);
          send(ws, {
            type: 'room_joined',
            roomCode: res.roomCode,
            playerId: res.playerId,
            sessionToken: res.sessionToken,
            lobby: res.lobby,
          });
          break;
        }

        case 'join_room': {
          const prev = detachSocket(ws);
          if (prev.roomCode && prev.playerId) {
            const left = roomManager.leaveRoom(prev.roomCode, prev.playerId);
            if (!left.closed && left.lobby) {
              if (left.lobby.status === 'lobby') broadcastLobby(prev.roomCode);
              else broadcastGameState(prev.roomCode);
            }
          }

          const res = roomManager.joinRoom({
            roomCode: msg.roomCode,
            playerName: msg.playerName,
            clan: msg.clan,
          });
          attachSocket(ws, res.roomCode, res.playerId);
          send(ws, {
            type: 'room_joined',
            roomCode: res.roomCode,
            playerId: res.playerId,
            sessionToken: res.sessionToken,
            lobby: res.lobby,
          });
          broadcastLobby(res.roomCode);
          break;
        }

        case 'reconnect': {
          const res = roomManager.reconnect({
            roomCode: msg.roomCode,
            sessionToken: msg.sessionToken,
          });
          attachSocket(ws, res.roomCode, res.playerId);
          send(ws, {
            type: 'room_joined',
            roomCode: res.roomCode,
            playerId: res.playerId,
            sessionToken: res.sessionToken,
            lobby: res.lobby,
          });
          if (res.gameState) {
            broadcastGameState(res.roomCode);
          } else {
            broadcastLobby(res.roomCode);
          }
          break;
        }

        case 'select_clan': {
          const { roomCode, playerId } = ws.data;
          if (!roomCode || !playerId) {
            sendError(ws, 'NOT_IN_ROOM', 'กรุณาเข้าร่วมห้องก่อนดำเนินการ');
            return;
          }
          roomManager.selectClan(roomCode, playerId, msg.clan);
          broadcastLobby(roomCode);
          break;
        }

        case 'select_map': {
          const { roomCode, playerId } = ws.data;
          if (!roomCode || !playerId) {
            sendError(ws, 'NOT_IN_ROOM', 'กรุณาเข้าร่วมห้องก่อนดำเนินการ');
            return;
          }
          roomManager.selectMap(roomCode, playerId, msg.mapId);
          broadcastLobby(roomCode);
          break;
        }

        case 'start_game': {
          const { roomCode, playerId } = ws.data;
          if (!roomCode || !playerId) {
            sendError(ws, 'NOT_IN_ROOM', 'กรุณาเข้าร่วมห้องก่อนดำเนินการ');
            return;
          }
          roomManager.startGame(roomCode, playerId);
          broadcastGameState(roomCode);
          break;
        }

        case 'place_tile': {
          const { roomCode, playerId } = ws.data;
          if (!roomCode || !playerId) {
            sendError(ws, 'NOT_IN_ROOM', 'กรุณาเข้าร่วมห้องก่อนดำเนินการ');
            return;
          }
          roomManager.placeTile(roomCode, playerId, msg.spaceId);
          broadcastGameState(roomCode);
          break;
        }

        case 'rematch': {
          const { roomCode, playerId } = ws.data;
          if (!roomCode || !playerId) {
            sendError(ws, 'NOT_IN_ROOM', 'กรุณาเข้าร่วมห้องก่อนดำเนินการ');
            return;
          }
          roomManager.rematch(roomCode, playerId);
          broadcastGameState(roomCode);
          break;
        }

        case 'return_to_lobby': {
          const { roomCode, playerId } = ws.data;
          if (!roomCode || !playerId) {
            sendError(ws, 'NOT_IN_ROOM', 'กรุณาเข้าร่วมห้องก่อนดำเนินการ');
            return;
          }
          roomManager.returnToLobby(roomCode, playerId);
          broadcastLobby(roomCode);
          break;
        }

        case 'leave_room': {
          const { roomCode, playerId } = detachSocket(ws);
          if (!roomCode || !playerId) {
            return;
          }
          const result = roomManager.leaveRoom(roomCode, playerId);
          send(ws, { type: 'room_closed', messageTh: 'คุณออกจากห้องเรียบร้อยแล้ว' });
          if (result.closed) {
            broadcastRoomClosed(roomCode, 'ห้องถูกปิดเนื่องจากไม่มีผู้เล่นเหลืออยู่');
          } else if (result.lobby) {
            if (result.lobby.status === 'lobby') {
              broadcastLobby(roomCode);
            } else {
              broadcastGameState(roomCode);
            }
          }
          break;
        }

        default: {
          sendError(ws, 'UNKNOWN_COMMAND', 'ไม่รู้จักคำสั่งที่ส่งมา');
        }
      }
    } catch (err) {
      if (err instanceof RoomError) {
        sendError(ws, err.code, err.messageTh);
      } else {
        const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์';
        sendError(ws, 'INTERNAL_ERROR', message);
      }
    }
  }

  function serveStatic(pathname: string): Response {
    if (!existsSync(distDir)) {
      return new Response(
        JSON.stringify({
          ok: true,
          message: 'Rebirth WebSocket Server กำลังทำงาน (โหมดพัฒนา: กรุณารัน bun run dev หรือ bun run build)',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }

    const decodedPath = (() => {
      try {
        return decodeURIComponent(pathname);
      } catch {
        return pathname;
      }
    })();

    const cleanRelative = normalize(decodedPath)
      .replace(/^(\.\.(\/|\\|$))+/, '')
      .replace(/^[/\\]+/, '');
    const candidatePath = resolve(distDir, cleanRelative || 'index.html');

    if (
      (candidatePath === distDir || candidatePath.startsWith(distDir + sep)) &&
      existsSync(candidatePath)
    ) {
      try {
        const st = statSync(candidatePath);
        if (st.isFile()) {
          const isImmutableAsset =
            cleanRelative.startsWith('assets/') || cleanRelative.startsWith('assets\\');
          return new Response(Bun.file(candidatePath), {
            headers: isImmutableAsset
              ? { 'Cache-Control': 'public, max-age=31536000, immutable' }
              : { 'Cache-Control': 'no-cache' },
          });
        }
      } catch {
        // Fall through to SPA fallback
      }
    }

    const indexPath = join(distDir, 'index.html');
    if (existsSync(indexPath)) {
      return new Response(Bun.file(indexPath), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        },
      });
    }

    return new Response('Not Found', { status: 404 });
  }

  function handleHttpRequest(req: Request): Response {
    const url = new URL(req.url);

    if (url.pathname === '/api/health' && req.method === 'GET') {
      return Response.json({ ok: true });
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(url.pathname);
    }

    return new Response('Method Not Allowed', { status: 405 });
  }

  const websocket = {
    open(_ws: GameSocket) {
      // Client waits to send create_room / join_room / reconnect
    },
    message(ws: GameSocket, message: string | Buffer) {
      const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
      handleClientMessage(ws, raw);
    },
    close(ws: GameSocket) {
      const { roomCode, playerId } = detachSocket(ws);
      if (roomCode && playerId) {
        const lobby = roomManager.setPlayerConnected(roomCode, playerId, false);
        if (lobby) {
          if (lobby.status === 'lobby') {
            broadcastLobby(roomCode);
          } else {
            broadcastGameState(roomCode);
          }
        }
      }
    },
  };

  function runCleanup(): string[] {
    const removedCodes = roomManager.cleanupInactiveRooms();
    for (const code of removedCodes) {
      broadcastRoomClosed(code, 'ห้องถูกปิดอัตโนมัติเนื่องจากไม่มีการใช้งานเป็นเวลานาน');
    }
    return removedCodes;
  }

  return {
    roomManager,
    handleHttpRequest,
    websocket,
    runCleanup,
  };
}

export function createAppServer(options?: {
  port?: number;
  roomManager?: RoomManager;
  distDir?: string;
}) {
  const port = options?.port ?? (Number(process.env.PORT) || 3001);
  const runtime = createServerRuntime({
    roomManager: options?.roomManager,
    distDir: options?.distDir,
  });

  const cleanupTimer = setInterval(() => {
    runtime.runCleanup();
  }, CLEANUP_INTERVAL_MS);
  if (typeof cleanupTimer === 'object' && cleanupTimer && 'unref' in cleanupTimer) {
    (cleanupTimer as { unref: () => void }).unref();
  }

  const server = Bun.serve<WsClientData>({
    port,
    fetch(req, srv) {
      const url = new URL(req.url);
      if (url.pathname === '/ws') {
        const upgraded = srv.upgrade(req, {
          data: {
            connectionId: crypto.randomUUID(),
            roomCode: null,
            playerId: null,
          },
        });
        if (upgraded) return undefined;
        return new Response('WebSocket upgrade failed', { status: 400 });
      }
      return runtime.handleHttpRequest(req);
    },
    websocket: runtime.websocket,
  });

  return {
    server,
    roomManager: runtime.roomManager,
    stop: () => {
      clearInterval(cleanupTimer);
      server.stop(true);
    },
  };
}

if (import.meta.main) {
  const { server } = createAppServer();
  console.log(`Rebirth server listening on http://localhost:${server.port}`);
}
