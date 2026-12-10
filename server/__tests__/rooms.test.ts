import { describe, expect, it } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerWebSocket } from 'bun';
import { getLegalSpaces } from '../../shared/engine';
import { getNeighborSpaceIds } from '../../shared/hex';
import { IRELAND_MAP } from '../../shared/maps';
import type { HexSpace, ServerToClientMessage } from '../../shared/types';
import { createServerRuntime, type WsClientData } from '../index';
import { RoomError, RoomManager } from '../rooms';

function expectRoomError(fn: () => unknown, expectedCode: string): RoomError {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(RoomError);
    const roomErr = err as RoomError;
    expect(roomErr.code).toBe(expectedCode);
    return roomErr;
  }
  throw new Error(`Expected RoomError(${expectedCode}) but nothing was thrown`);
}

function createMockSocket() {
  const sent: ServerToClientMessage[] = [];
  const data: WsClientData = {
    connectionId: crypto.randomUUID(),
    roomCode: null,
    playerId: null,
  };
  let readyState = 1;
  const ws = {
    data,
    get readyState() {
      return readyState;
    },
    send(payload: string) {
      sent.push(JSON.parse(payload) as ServerToClientMessage);
    },
    close() {
      readyState = 3;
    },
  } as unknown as ServerWebSocket<WsClientData>;

  return {
    ws,
    sent,
    drain: () => sent.splice(0, sent.length),
  };
}

describe('RoomManager', () => {
  it('creates rooms with 4-6 char uppercase codes and supports joining up to 4 players', () => {
    const rm = new RoomManager();
    const host = rm.createRoom({ playerName: '  สมชาย  ', clan: 'red', mapId: 'scotland' });

    expect(host.roomCode).toMatch(/^[A-Z0-9]{4,6}$/);
    expect(host.sessionToken.length).toBeGreaterThan(10);
    expect(host.lobby.hostId).toBe(host.playerId);
    expect(host.lobby.mapId).toBe('scotland');
    expect(host.lobby.players).toHaveLength(1);
    expect(host.lobby.players[0].name).toBe('สมชาย');

    // Join using lowercase room code & colliding default clan -> auto-assigns next free clan
    const p2 = rm.joinRoom({
      roomCode: host.roomCode.toLowerCase(),
      playerName: 'สมหญิง',
      clan: 'red',
    });
    expect(p2.lobby.players).toHaveLength(2);
    expect(p2.lobby.players[1].clan).toBe('blue');

    rm.joinRoom({ roomCode: host.roomCode, playerName: 'มานะ' });
    const p4 = rm.joinRoom({ roomCode: host.roomCode, playerName: 'ปิติ' });
    expect(p4.lobby.players).toHaveLength(4);
    expect(new Set(p4.lobby.players.map((p) => p.clan)).size).toBe(4);

    // 5th player rejected
    expectRoomError(
      () => rm.joinRoom({ roomCode: host.roomCode, playerName: 'คนที่ห้า' }),
      'ROOM_FULL'
    );

    // Unknown room & empty name rejected
    expectRoomError(
      () => rm.joinRoom({ roomCode: 'ZZZZZ', playerName: 'ใคร' }),
      'ROOM_NOT_FOUND'
    );
    expectRoomError(() => rm.createRoom({ playerName: '   ' }), 'INVALID_NAME');
  });

  it('enforces unique clan color selection and host-only map/start controls', () => {
    const rm = new RoomManager();
    const host = rm.createRoom({ playerName: 'หัวหน้า', clan: 'red' });
    const guest = rm.joinRoom({ roomCode: host.roomCode, playerName: 'เพื่อน', clan: 'yellow' });

    // Guest tries to pick host's clan
    expectRoomError(() => rm.selectClan(host.roomCode, guest.playerId, 'red'), 'CLAN_TAKEN');

    // Guest switches to free clan
    const updatedLobby = rm.selectClan(host.roomCode, guest.playerId, 'purple');
    expect(updatedLobby.players.find((p) => p.id === guest.playerId)?.clan).toBe('purple');

    // Guest cannot change map or start game
    expectRoomError(() => rm.selectMap(host.roomCode, guest.playerId, 'ireland'), 'NOT_HOST');
    expectRoomError(() => rm.startGame(host.roomCode, guest.playerId), 'NOT_HOST');

    // Solo room cannot start
    const solo = rm.createRoom({ playerName: 'เล่นคนเดียว' });
    expectRoomError(() => rm.startGame(solo.roomCode, solo.playerId), 'NOT_ENOUGH_PLAYERS');

    // Host switches map & starts game
    const mapLobby = rm.selectMap(host.roomCode, host.playerId, 'ireland');
    expect(mapLobby.mapId).toBe('ireland');

    const started = rm.startGame(host.roomCode, host.playerId, { seed: 42 });
    expect(started.lobby.status).toBe('playing');
    expect(started.gameState.mapId).toBe('ireland');

    // Cannot join after start
    expectRoomError(
      () => rm.joinRoom({ roomCode: host.roomCode, playerName: 'มาช้า' }),
      'GAME_ALREADY_STARTED'
    );
  });

  it('randomizes seat order without changing who hosts the room', () => {
    const starters = new Set<number>();
    for (let seed = 1; seed <= 16; seed++) {
      const rm = new RoomManager();
      const host = rm.createRoom({ playerName: 'Host' });
      const guest = rm.joinRoom({ roomCode: host.roomCode, playerName: 'Guest' });
      const { gameState, lobby } = rm.startGame(host.roomCode, host.playerId, { seed });
      const starter = gameState.playerOrder[gameState.activePlayerIndex];
      starters.add(starter === host.playerId ? 0 : 1);
      expect(lobby.hostId).toBe(host.playerId);
      expect(new Set(gameState.playerOrder)).toEqual(new Set([host.playerId, guest.playerId]));
      gameState.playerOrder.forEach((pid, index) => expect(gameState.players[pid].seatIndex).toBe(index));
    }
    expect(starters).toEqual(new Set([0, 1]));
  });

  it('validates turns/moves and strictly sanitizes secret hands and Scotland missions per player', () => {
    const rm = new RoomManager();
    const p1 = rm.createRoom({ playerName: 'ผู้เล่นหนึ่ง', clan: 'red', mapId: 'scotland' });
    const p2 = rm.joinRoom({ roomCode: p1.roomCode, playerName: 'ผู้เล่นสอง', clan: 'blue' });

    const { gameState } = rm.startGame(p1.roomCode, p1.playerId, { seed: 777 });
    const activeId = gameState.playerOrder[gameState.activePlayerIndex];
    const waitingId = activeId === p1.playerId ? p2.playerId : p1.playerId;

    // Sanitized views hide opponent handTile and secretMissions
    const view1 = rm.getSanitizedStateForPlayer(p1.roomCode, p1.playerId)!;
    const view2 = rm.getSanitizedStateForPlayer(p1.roomCode, p2.playerId)!;

    expect(view1.players[p1.playerId].handTile).not.toBeNull();
    expect(view1.players[p1.playerId].secretMissions.length).toBe(1);
    expect(view1.players[p2.playerId].handTile).toBeNull();
    expect(view1.players[p2.playerId].secretMissions).toEqual([]);
    expect(view1.players[p2.playerId].secretMissionCount).toBe(1);

    expect(view2.players[p2.playerId].handTile).not.toBeNull();
    expect(view2.players[p2.playerId].secretMissions.length).toBe(1);
    expect(view2.players[p1.playerId].handTile).toBeNull();
    expect(view2.players[p1.playerId].secretMissions).toEqual([]);

    const activeView = activeId === p1.playerId ? view1 : view2;
    const waitingView = waitingId === p1.playerId ? view1 : view2;
    expect(activeView.legalSpaceIds.length).toBeGreaterThan(0);
    expect(waitingView.legalSpaceIds).toEqual([]);

    // Waiting player cannot move
    expectRoomError(
      () => rm.placeTile(p1.roomCode, waitingId, activeView.legalSpaceIds[0]),
      'NOT_YOUR_TURN'
    );

    // Invalid space rejected
    expectRoomError(
      () => rm.placeTile(p1.roomCode, activeId, 'NON_EXISTENT_SPACE'),
      'INVALID_MOVE'
    );

    // Valid move advances game
    const chosenSpace = activeView.legalSpaceIds[0];
    const afterMove = rm.placeTile(p1.roomCode, activeId, chosenSpace);
    expect(afterMove.gameState.boardPlacements[chosenSpace]).toBeDefined();
    expect(afterMove.gameState.actionLog.length).toBe(1);
    expect(afterMove.gameState.turnNumber).toBe(2);
  });

  it('supports Ireland Round Tower Extra Turn inside RoomManager', () => {
    const spaceMap = new Map<string, HexSpace>();
    for (const sp of IRELAND_MAP.spaces) spaceMap.set(sp.id, sp);

    let matched: {
      rm: RoomManager;
      roomCode: string;
      activeId: string;
      adjSpaceId: string;
    } | null = null;

    for (let seed = 1; seed <= 50; seed++) {
      const rm = new RoomManager();
      const p1 = rm.createRoom({ playerName: 'ไอร์แลนด์ 1', clan: 'red', mapId: 'ireland' });
      rm.joinRoom({ roomCode: p1.roomCode, playerName: 'ไอร์แลนด์ 2', clan: 'blue' });
      const started = rm.startGame(p1.roomCode, p1.playerId, { seed });

      const activeId = started.gameState.playerOrder[started.gameState.activePlayerIndex];
      const legal = getLegalSpaces(started.gameState, activeId);
      for (const rt of Object.values(started.gameState.roundTowers)) {
        if (rt.token.effectType !== 'extra_turn') continue;
        const adj = getNeighborSpaceIds(rt.spaceId, spaceMap).find((id) => legal.includes(id));
        if (adj) {
          matched = { rm, roomCode: p1.roomCode, activeId, adjSpaceId: adj };
          break;
        }
      }
      if (matched) break;
    }

    expect(matched).not.toBeNull();
    const { rm, roomCode, activeId, adjSpaceId } = matched!;

    const afterTower = rm.placeTile(roomCode, activeId, adjSpaceId);
    // Same player keeps the active turn due to Extra Turn token
    expect(afterTower.gameState.playerOrder[afterTower.gameState.activePlayerIndex]).toBe(activeId);

    // Placing a second consecutive move succeeds
    const nextLegal = getLegalSpaces(afterTower.gameState, activeId);
    const secondMove = rm.placeTile(roomCode, activeId, nextLegal[0]);
    expect(secondMove.gameState.turnNumber).toBe(3);
  });

  it('supports reconnect with sessionToken and preserves connection status', () => {
    const rm = new RoomManager();
    const p1 = rm.createRoom({ playerName: 'อลิซ', clan: 'red', mapId: 'scotland' });
    const p2 = rm.joinRoom({ roomCode: p1.roomCode, playerName: 'บ็อบ', clan: 'blue' });
    rm.startGame(p1.roomCode, p1.playerId, { seed: 99 });

    const offlineLobby = rm.setPlayerConnected(p1.roomCode, p2.playerId, false)!;
    expect(offlineLobby.players.find((p) => p.id === p2.playerId)?.isConnected).toBe(false);

    expectRoomError(
      () => rm.reconnect({ roomCode: p1.roomCode, sessionToken: 'bad-token' }),
      'INVALID_SESSION'
    );

    const reconnected = rm.reconnect({ roomCode: p1.roomCode, sessionToken: p2.sessionToken });
    expect(reconnected.playerId).toBe(p2.playerId);
    expect(reconnected.lobby.players.find((p) => p.id === p2.playerId)?.isConnected).toBe(true);
    expect(reconnected.gameState).not.toBeNull();
    expect(reconnected.gameState!.viewerPlayerId).toBe(p2.playerId);
    expect(reconnected.gameState!.players[p2.playerId].handTile).not.toBeNull();
    expect(reconnected.gameState!.players[p1.playerId].handTile).toBeNull();
  });

  it('plays a full game to completion, reveals missions, and supports rematch & return to lobby', () => {
    const rm = new RoomManager();
    const p1 = rm.createRoom({ playerName: 'P1', clan: 'red', mapId: 'scotland' });
    const p2 = rm.joinRoom({ roomCode: p1.roomCode, playerName: 'P2', clan: 'blue' });
    let { gameState } = rm.startGame(p1.roomCode, p1.playerId, { seed: 1234 });

    expectRoomError(() => rm.rematch(p1.roomCode, p1.playerId), 'INVALID_PHASE');
    expectRoomError(() => rm.returnToLobby(p1.roomCode, p1.playerId), 'INVALID_PHASE');

    let safety = 0;
    while (gameState.phase === 'playing' && safety < 200) {
      safety++;
      const activeId = gameState.playerOrder[gameState.activePlayerIndex];
      const sanitized = rm.getSanitizedStateForPlayer(p1.roomCode, activeId)!;
      expect(sanitized.legalSpaceIds.length).toBeGreaterThan(0);
      gameState = rm.placeTile(p1.roomCode, activeId, sanitized.legalSpaceIds[0]).gameState;
    }

    expect(gameState.phase).toBe('finished');
    expect(gameState.gameOverSummary).toBeDefined();

    // Once finished, secret missions are revealed to all players
    const finalViewP1 = rm.getSanitizedStateForPlayer(p1.roomCode, p1.playerId)!;
    expect(finalViewP1.players[p2.playerId].secretMissions.length).toBe(
      gameState.players[p2.playerId].secretMissions.length
    );

    // Rematch starts fresh game with same players
    const rematchRes = rm.rematch(p1.roomCode, p1.playerId, { seed: 5678 });
    expect(rematchRes.lobby.status).toBe('playing');
    expect(rematchRes.gameState.turnNumber).toBe(1);
    expect(Object.keys(rematchRes.gameState.boardPlacements)).toHaveLength(0);
    expect(rematchRes.gameState.players[p1.playerId].score).toBe(0);

    // Finish again then return to lobby and switch map to Ireland
    gameState = rematchRes.gameState;
    safety = 0;
    while (gameState.phase === 'playing' && safety < 200) {
      safety++;
      const activeId = gameState.playerOrder[gameState.activePlayerIndex];
      const sanitized = rm.getSanitizedStateForPlayer(p1.roomCode, activeId)!;
      gameState = rm.placeTile(p1.roomCode, activeId, sanitized.legalSpaceIds[0]).gameState;
    }
    expect(gameState.phase).toBe('finished');

    const lobbyAfter = rm.returnToLobby(p1.roomCode, p1.playerId);
    expect(lobbyAfter.status).toBe('lobby');
    const switched = rm.selectMap(p1.roomCode, p1.playerId, 'ireland');
    expect(switched.mapId).toBe('ireland');
  });

  it('cleans up abandoned rooms after inactivity or full disconnect', () => {
    const rm = new RoomManager({ inactivityTtlMs: 1000, disconnectedTtlMs: 300 });
    const t0 = 1_000_000;

    const r1 = rm.createRoom({ playerName: 'A' }, t0);
    const r2 = rm.createRoom({ playerName: 'B' }, t0);
    rm.setPlayerConnected(r2.roomCode, r2.playerId, false, t0);

    expect(rm.getRoomCount()).toBe(2);

    const removed1 = rm.cleanupInactiveRooms(t0 + 350);
    expect(removed1).toEqual([r2.roomCode]);
    expect(rm.hasRoom(r1.roomCode)).toBe(true);
    expect(rm.hasRoom(r2.roomCode)).toBe(false);

    const removed2 = rm.cleanupInactiveRooms(t0 + 1000);
    expect(removed2).toEqual([r1.roomCode]);
    expect(rm.getRoomCount()).toBe(0);
  });
});

describe('Server HTTP & WebSocket Runtime', () => {
  it('serves /api/health, static dist files, and SPA fallback cleanly', async () => {
    const tempDist = mkdtempSync(join(tmpdir(), 'rebirth-dist-'));
    try {
      mkdirSync(join(tempDist, 'assets'));
      writeFileSync(join(tempDist, 'index.html'), '<html><body>Rebirth SPA</body></html>');
      writeFileSync(join(tempDist, 'assets', 'app.js'), 'console.log("rebirth");');

      const runtime = createServerRuntime({ distDir: tempDist });

      const healthRes = runtime.handleHttpRequest(new Request('http://localhost:3001/api/health'));
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ ok: true });

      const assetRes = runtime.handleHttpRequest(new Request('http://localhost:3001/assets/app.js'));
      expect(assetRes.status).toBe(200);
      expect(await assetRes.text()).toContain('rebirth');

      const spaRes = runtime.handleHttpRequest(new Request('http://localhost:3001/room/ABCDE'));
      expect(spaRes.status).toBe(200);
      expect(await spaRes.text()).toContain('Rebirth SPA');

      const postRes = runtime.handleHttpRequest(
        new Request('http://localhost:3001/api/health', { method: 'POST' })
      );
      expect(postRes.status).toBe(405);
    } finally {
      rmSync(tempDist, { recursive: true, force: true });
    }
  });

  it('handles WebSocket room lifecycle, per-player state sanitization, and reconnect', () => {
    const runtime = createServerRuntime();
    const c1 = createMockSocket();
    const c2 = createMockSocket();

    runtime.websocket.open(c1.ws);
    runtime.websocket.open(c2.ws);

    // Ping/pong
    runtime.websocket.message(c1.ws, JSON.stringify({ type: 'ping' }));
    expect(c1.drain()).toEqual([{ type: 'pong' }]);

    // Create & Join
    runtime.websocket.message(
      c1.ws,
      JSON.stringify({ type: 'create_room', playerName: 'Host', clan: 'red', mapId: 'scotland', visibility: 'public' })
    );
    const [joined1] = c1.drain();
    expect(joined1.type).toBe('room_joined');
    if (joined1.type !== 'room_joined') throw new Error('Expected room_joined');
    runtime.roomManager.createRoom({ playerName: 'Private host' });
    runtime.websocket.message(c2.ws, JSON.stringify({ type: 'list_rooms' }));
    expect(c2.drain()).toEqual([{
      type: 'public_rooms',
      rooms: [{ roomCode: joined1.roomCode, mapId: 'scotland', hostName: 'Host', playerCount: 1 }],
    }]);

    runtime.websocket.message(
      c2.ws,
      JSON.stringify({ type: 'join_room', roomCode: joined1.roomCode, playerName: 'Guest' })
    );
    const c2Msgs = c2.drain();
    const joined2 = c2Msgs[0];
    expect(joined2.type).toBe('room_joined');
    if (joined2.type !== 'room_joined') throw new Error('Expected room_joined');
    expect(c1.drain()[0].type).toBe('lobby_state');

    // Start game
    runtime.websocket.message(c1.ws, JSON.stringify({ type: 'start_game' }));
    const [gs1] = c1.drain();
    const [gs2] = c2.drain();
    expect(gs1.type).toBe('game_state');
    expect(gs2.type).toBe('game_state');
    if (gs1.type !== 'game_state' || gs2.type !== 'game_state') {
      throw new Error('Expected game_state');
    }
    expect(runtime.roomManager.listPublicRooms()).toEqual([]);

    // Verify zero hidden info leakage between sockets
    expect(gs1.state.players[joined1.playerId].handTile).not.toBeNull();
    expect(gs1.state.players[joined2.playerId].handTile).toBeNull();
    expect(gs1.state.players[joined2.playerId].secretMissions).toEqual([]);

    expect(gs2.state.players[joined2.playerId].handTile).not.toBeNull();
    expect(gs2.state.players[joined1.playerId].handTile).toBeNull();
    expect(gs2.state.players[joined1.playerId].secretMissions).toEqual([]);

    // Active player places tile
    const activeId = gs1.state.playerOrder[gs1.state.activePlayerIndex];
    const activeClient = activeId === joined1.playerId ? c1 : c2;
    const activeState = activeId === joined1.playerId ? gs1.state : gs2.state;
    const moveSpace = activeState.legalSpaceIds[0];

    runtime.websocket.message(
      activeClient.ws,
      JSON.stringify({ type: 'place_tile', spaceId: moveSpace })
    );
    const [after1] = c1.drain();
    const [after2] = c2.drain();
    expect(after1.type).toBe('game_state');
    expect(after2.type).toBe('game_state');
    if (after1.type === 'game_state') {
      expect(after1.state.boardPlacements[moveSpace]).toBeDefined();
    }

    // Disconnect & reconnect with sessionToken
    runtime.websocket.close(c2.ws);
    const [afterDisconnect] = c1.drain();
    expect(afterDisconnect.type).toBe('game_state');
    if (afterDisconnect.type === 'game_state') {
      expect(afterDisconnect.state.players[joined2.playerId].isConnected).toBe(false);
    }

    const c2Reconnect = createMockSocket();
    runtime.websocket.open(c2Reconnect.ws);
    runtime.websocket.message(
      c2Reconnect.ws,
      JSON.stringify({
        type: 'reconnect',
        roomCode: joined1.roomCode,
        sessionToken: joined2.sessionToken,
      })
    );
    const recMsgs = c2Reconnect.drain();
    expect(recMsgs[0].type).toBe('room_joined');
    expect(recMsgs[1].type).toBe('game_state');
    if (recMsgs[1].type === 'game_state') {
      expect(recMsgs[1].state.players[joined2.playerId].isConnected).toBe(true);
      expect(recMsgs[1].state.players[joined2.playerId].handTile).not.toBeNull();
      expect(recMsgs[1].state.players[joined1.playerId].handTile).toBeNull();
    }
  });
});
