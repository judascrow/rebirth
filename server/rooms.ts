import {
  applyMove,
  createInitialGameState,
  sanitizeStateForPlayer,
} from '../shared/engine';
import { BOARD_MAPS } from '../shared/maps';
import type {
  ClanColor,
  GameState,
  MapId,
  PublicRoomSummary,
  RoomLobbyState,
  RoomPlayer,
  RoomVisibility,
  SanitizedGameState,
} from '../shared/types';

export const VALID_CLANS: readonly ClanColor[] = ['red', 'blue', 'yellow', 'purple'];
export const VALID_MAPS: readonly MapId[] = Object.keys(BOARD_MAPS) as MapId[];

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;
const MAX_PLAYER_NAME_LENGTH = 24;
const DEFAULT_INACTIVITY_TTL_MS = 30 * 60 * 1000;
const DEFAULT_DISCONNECTED_TTL_MS = 5 * 60 * 1000;

export class RoomError extends Error {
  readonly code: string;
  readonly messageTh: string;

  constructor(code: string, messageTh: string) {
    super(messageTh);
    this.name = 'RoomError';
    this.code = code;
    this.messageTh = messageTh;
  }
}

interface InternalPlayer {
  id: string;
  name: string;
  clan: ClanColor;
  sessionToken: string;
  isConnected: boolean;
}

interface InternalRoom {
  visibility: RoomVisibility;
  roomCode: string;
  hostId: string;
  mapId: MapId;
  status: 'lobby' | 'playing' | 'finished';
  players: InternalPlayer[];
  gameState: GameState | null;
  createdAt: number;
  lastActivityAt: number;
  allDisconnectedAt: number | null;
}

export interface RoomManagerOptions {
  inactivityTtlMs?: number;
  disconnectedTtlMs?: number;
}

export interface CreateRoomResult {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  lobby: RoomLobbyState;
}

export interface ReconnectResult {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  lobby: RoomLobbyState;
  gameState: SanitizedGameState | null;
}

export interface GameActionResult {
  lobby: RoomLobbyState;
  gameState: GameState;
}

export interface LeaveRoomResult {
  closed: boolean;
  lobby: RoomLobbyState | null;
  gameState: GameState | null;
}

function isValidClan(clan: unknown): clan is ClanColor {
  return typeof clan === 'string' && VALID_CLANS.includes(clan as ClanColor);
}

function isValidMap(mapId: unknown): mapId is MapId {
  return typeof mapId === 'string' && VALID_MAPS.includes(mapId as MapId);
}

function normalizeName(name: string): string {
  return name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
}

function normalizeRoomCode(roomCode: string): string {
  return roomCode.trim().toUpperCase();
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly inactivityTtlMs: number;
  private readonly disconnectedTtlMs: number;

  constructor(options: RoomManagerOptions = {}) {
    this.inactivityTtlMs = options.inactivityTtlMs ?? DEFAULT_INACTIVITY_TTL_MS;
    this.disconnectedTtlMs = options.disconnectedTtlMs ?? DEFAULT_DISCONNECTED_TTL_MS;
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    // Fallback to 6 characters if 5-char space is crowded
    let fallback = '';
    for (let i = 0; i < 6; i++) {
      fallback += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    return fallback;
  }

  private getRoomOrThrow(roomCode: string): InternalRoom {
    const code = normalizeRoomCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new RoomError('ROOM_NOT_FOUND', 'ไม่พบห้องรหัสนี้ กรุณาตรวจสอบรหัสห้องอีกครั้ง');
    }
    return room;
  }

  private getPlayerOrThrow(room: InternalRoom, playerId: string): InternalPlayer {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) {
      throw new RoomError('PLAYER_NOT_FOUND', 'ไม่พบข้อมูลผู้เล่นในห้องนี้');
    }
    return player;
  }

  private toLobbyState(room: InternalRoom): RoomLobbyState {
    const players: RoomPlayer[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      clan: p.clan,
      isHost: p.id === room.hostId,
      isConnected: p.isConnected,
    }));
    return {
      roomCode: room.roomCode,
      hostId: room.hostId,
      mapId: room.mapId,
      visibility: room.visibility,
      players,
      status: room.status,
    };
  }

  private syncConnectionIntoGameState(room: InternalRoom): void {
    if (!room.gameState) return;
    for (const p of room.players) {
      const gp = room.gameState.players[p.id];
      if (gp) {
        gp.isConnected = p.isConnected;
      }
    }
  }

  private touchActivity(room: InternalRoom, now: number): void {
    room.lastActivityAt = now;
    const anyConnected = room.players.some((p) => p.isConnected);
    room.allDisconnectedAt = anyConnected ? null : (room.allDisconnectedAt ?? now);
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  hasRoom(roomCode: string): boolean {
    return this.rooms.has(normalizeRoomCode(roomCode));
  }

  getLobbyState(roomCode: string): RoomLobbyState | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    return room ? this.toLobbyState(room) : null;
  }

  getRoomPlayerIds(roomCode: string): string[] {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    return room ? room.players.map((p) => p.id) : [];
  }

  getSanitizedStateForPlayer(roomCode: string, playerId: string | null): SanitizedGameState | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.gameState) return null;
    return sanitizeStateForPlayer(room.gameState, playerId);
  }

  getRawGameState(roomCode: string): GameState | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    return room?.gameState ?? null;
  }

  listPublicRooms(): PublicRoomSummary[] {
    return Array.from(this.rooms.values())
      .filter((room) => room.visibility === 'public' && room.status === 'lobby' &&
        room.players.length < 4 && room.players.some((player) => player.id === room.hostId && player.isConnected))
      .map((room) => ({
        roomCode: room.roomCode,
        mapId: room.mapId,
        hostName: this.getPlayerOrThrow(room, room.hostId).name,
        playerCount: room.players.length,
      }));
  }

  createRoom(
    params: { playerName: string; clan?: ClanColor; mapId?: MapId; visibility?: RoomVisibility },
    now = Date.now()
  ): CreateRoomResult {
    const name = normalizeName(params.playerName ?? '');
    if (!name) {
      throw new RoomError('INVALID_NAME', 'กรุณากรอกชื่อเล่นก่อนสร้างห้อง');
    }

    const mapId: MapId = params.mapId ?? 'scotland';
    if (!isValidMap(mapId)) {
      throw new RoomError('INVALID_MAP', 'ไม่พบแผนที่ที่เลือก');
    }

    const clan: ClanColor = params.clan ?? 'red';
    if (!isValidClan(clan)) {
      throw new RoomError('INVALID_CLAN', 'ไม่พบสีตระกูลที่เลือก');
    }

    const roomCode = this.generateUniqueRoomCode();
    const playerId = `p_${crypto.randomUUID().slice(0, 8)}`;
    const sessionToken = crypto.randomUUID();

    const visibility = params.visibility ?? 'private';
    if (visibility !== 'public' && visibility !== 'private') {
      throw new RoomError('INVALID_VISIBILITY', 'กรุณาเลือกห้องสาธารณะหรือห้องส่วนตัว');
    }

    const room: InternalRoom = {
      visibility,
      roomCode,
      hostId: playerId,
      mapId,
      status: 'lobby',
      players: [
        {
          id: playerId,
          name,
          clan,
          sessionToken,
          isConnected: true,
        },
      ],
      gameState: null,
      createdAt: now,
      lastActivityAt: now,
      allDisconnectedAt: null,
    };

    this.rooms.set(roomCode, room);

    return {
      roomCode,
      playerId,
      sessionToken,
      lobby: this.toLobbyState(room),
    };
  }

  joinRoom(
    params: { roomCode: string; playerName: string; clan?: ClanColor },
    now = Date.now()
  ): CreateRoomResult {
    const room = this.getRoomOrThrow(params.roomCode ?? '');

    if (room.status !== 'lobby') {
      throw new RoomError('GAME_ALREADY_STARTED', 'เกมในห้องนี้เริ่มเล่นไปแล้ว ไม่สามารถเข้าร่วมได้');
    }
    if (room.players.length >= 4) {
      throw new RoomError('ROOM_FULL', 'ห้องนี้มีผู้เล่นครบ 4 คนแล้ว');
    }

    const name = normalizeName(params.playerName ?? '');
    if (!name) {
      throw new RoomError('INVALID_NAME', 'กรุณากรอกชื่อเล่นก่อนเข้าห้อง');
    }

    const takenClans = new Set(room.players.map((p) => p.clan));
    let assignedClan: ClanColor | undefined;

    if (params.clan !== undefined) {
      if (!isValidClan(params.clan)) {
        throw new RoomError('INVALID_CLAN', 'ไม่พบสีตระกูลที่เลือก');
      }
      if (!takenClans.has(params.clan)) {
        assignedClan = params.clan;
      }
    }

    if (!assignedClan) {
      assignedClan = VALID_CLANS.find((c) => !takenClans.has(c));
    }
    if (!assignedClan) {
      throw new RoomError('NO_CLAN_AVAILABLE', 'ไม่มีสีตระกูลว่างในห้องนี้');
    }

    const playerId = `p_${crypto.randomUUID().slice(0, 8)}`;
    const sessionToken = crypto.randomUUID();

    room.players.push({
      id: playerId,
      name,
      clan: assignedClan,
      sessionToken,
      isConnected: true,
    });

    this.touchActivity(room, now);

    return {
      roomCode: room.roomCode,
      playerId,
      sessionToken,
      lobby: this.toLobbyState(room),
    };
  }

  reconnect(
    params: { roomCode: string; sessionToken: string },
    now = Date.now()
  ): ReconnectResult {
    const room = this.getRoomOrThrow(params.roomCode ?? '');
    const player = room.players.find((p) => p.sessionToken === params.sessionToken);
    if (!player) {
      throw new RoomError(
        'INVALID_SESSION',
        'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าร่วมห้องใหม่อีกครั้ง'
      );
    }

    player.isConnected = true;
    this.syncConnectionIntoGameState(room);
    this.touchActivity(room, now);

    return {
      roomCode: room.roomCode,
      playerId: player.id,
      sessionToken: player.sessionToken,
      lobby: this.toLobbyState(room),
      gameState: room.gameState ? sanitizeStateForPlayer(room.gameState, player.id) : null,
    };
  }

  setPlayerConnected(
    roomCode: string,
    playerId: string,
    isConnected: boolean,
    now = Date.now()
  ): RoomLobbyState | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    player.isConnected = isConnected;
    this.syncConnectionIntoGameState(room);

    if (isConnected) {
      room.allDisconnectedAt = null;
      room.lastActivityAt = now;
    } else if (room.players.every((p) => !p.isConnected)) {
      room.allDisconnectedAt = room.allDisconnectedAt ?? now;
    }

    return this.toLobbyState(room);
  }

  selectClan(
    roomCode: string,
    playerId: string,
    clan: ClanColor,
    now = Date.now()
  ): RoomLobbyState {
    const room = this.getRoomOrThrow(roomCode);
    if (room.status !== 'lobby') {
      throw new RoomError('INVALID_PHASE', 'ไม่สามารถเปลี่ยนสีตระกูลระหว่างเกมได้');
    }
    if (!isValidClan(clan)) {
      throw new RoomError('INVALID_CLAN', 'ไม่พบสีตระกูลที่เลือก');
    }
    const player = this.getPlayerOrThrow(room, playerId);

    const conflict = room.players.find((p) => p.id !== playerId && p.clan === clan);
    if (conflict) {
      throw new RoomError('CLAN_TAKEN', 'สีตระกูลนี้ถูกผู้เล่นอื่นเลือกแล้ว กรุณาเลือกสีอื่น');
    }

    player.clan = clan;
    this.touchActivity(room, now);
    return this.toLobbyState(room);
  }

  selectMap(
    roomCode: string,
    playerId: string,
    mapId: MapId,
    now = Date.now()
  ): RoomLobbyState {
    const room = this.getRoomOrThrow(roomCode);
    if (room.hostId !== playerId) {
      throw new RoomError('NOT_HOST', 'เฉพาะหัวหน้าห้องเท่านั้นที่เปลี่ยนแผนที่ได้');
    }
    if (room.status !== 'lobby') {
      throw new RoomError('INVALID_PHASE', 'ไม่สามารถเปลี่ยนแผนที่ระหว่างเกมได้');
    }
    if (!isValidMap(mapId)) {
      throw new RoomError('INVALID_MAP', 'ไม่พบแผนที่ที่เลือก');
    }

    room.mapId = mapId;
    this.touchActivity(room, now);
    return this.toLobbyState(room);
  }

  startGame(
    roomCode: string,
    playerId: string,
    options?: { seed?: number },
    now = Date.now()
  ): GameActionResult {
    const room = this.getRoomOrThrow(roomCode);
    if (room.hostId !== playerId) {
      throw new RoomError('NOT_HOST', 'เฉพาะหัวหน้าห้องเท่านั้นที่เริ่มเกมได้');
    }
    if (room.status !== 'lobby') {
      throw new RoomError('INVALID_PHASE', 'เกมได้เริ่มไปแล้ว');
    }
    if (room.players.length < 2 || room.players.length > 4) {
      throw new RoomError('NOT_ENOUGH_PLAYERS', 'ต้องมีผู้เล่น 2–4 คนจึงจะเริ่มเกมได้');
    }

    const seenClans = new Set<ClanColor>();
    for (const p of room.players) {
      if (seenClans.has(p.clan)) {
        throw new RoomError('CLAN_TAKEN', 'พบผู้เล่นเลือกสีตระกูลซ้ำกัน กรุณาเลือกสีใหม่');
      }
      seenClans.add(p.clan);
    }

    const gameState = createInitialGameState({
      roomCode: room.roomCode,
      mapId: room.mapId,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        clan: p.clan,
      })),
      seed: options?.seed,
      randomizePlayerOrder: true,
    });

    room.status = 'playing';
    room.gameState = gameState;
    this.syncConnectionIntoGameState(room);
    this.touchActivity(room, now);

    return {
      lobby: this.toLobbyState(room),
      gameState,
    };
  }

  placeTile(
    roomCode: string,
    playerId: string,
    spaceId: string,
    now = Date.now()
  ): GameActionResult {
    const room = this.getRoomOrThrow(roomCode);
    if (room.status !== 'playing' || !room.gameState) {
      throw new RoomError('GAME_NOT_ACTIVE', 'ขณะนี้ไม่ได้อยู่ในระหว่างการเล่น');
    }

    this.getPlayerOrThrow(room, playerId);

    const activePlayerId = room.gameState.playerOrder[room.gameState.activePlayerIndex];
    if (activePlayerId !== playerId) {
      throw new RoomError('NOT_YOUR_TURN', 'ยังไม่ถึงตาของคุณ');
    }

    let nextState: GameState;
    try {
      nextState = applyMove(room.gameState, playerId, spaceId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถวางกระเบื้องในช่องนี้ได้';
      throw new RoomError('INVALID_MOVE', msg);
    }

    room.gameState = nextState;
    if (nextState.phase === 'finished') {
      room.status = 'finished';
    }
    this.syncConnectionIntoGameState(room);
    this.touchActivity(room, now);

    return {
      lobby: this.toLobbyState(room),
      gameState: nextState,
    };
  }

  rematch(
    roomCode: string,
    playerId: string,
    options?: { seed?: number },
    now = Date.now()
  ): GameActionResult {
    const room = this.getRoomOrThrow(roomCode);
    if (room.hostId !== playerId) {
      throw new RoomError('NOT_HOST', 'เฉพาะหัวหน้าห้องเท่านั้นที่เริ่มเกมใหม่ได้');
    }
    if (room.status !== 'finished') {
      throw new RoomError('INVALID_PHASE', 'สามารถเริ่มเกมใหม่ได้เมื่อเกมจบแล้วเท่านั้น');
    }
    if (room.players.length < 2 || room.players.length > 4) {
      throw new RoomError('NOT_ENOUGH_PLAYERS', 'ต้องมีผู้เล่น 2–4 คนจึงจะเริ่มเกมใหม่ได้');
    }

    const gameState = createInitialGameState({
      roomCode: room.roomCode,
      mapId: room.mapId,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        clan: p.clan,
      })),
      seed: options?.seed,
      randomizePlayerOrder: true,
    });

    room.status = 'playing';
    room.gameState = gameState;
    this.syncConnectionIntoGameState(room);
    this.touchActivity(room, now);

    return {
      lobby: this.toLobbyState(room),
      gameState,
    };
  }

  returnToLobby(roomCode: string, playerId: string, now = Date.now()): RoomLobbyState {
    const room = this.getRoomOrThrow(roomCode);
    if (room.hostId !== playerId) {
      throw new RoomError('NOT_HOST', 'เฉพาะหัวหน้าห้องเท่านั้นที่พากลับห้องรอได้');
    }
    if (room.status !== 'finished') {
      throw new RoomError('INVALID_PHASE', 'สามารถกลับห้องรอได้เมื่อเกมจบแล้วเท่านั้น');
    }

    room.status = 'lobby';
    room.gameState = null;
    this.touchActivity(room, now);

    return this.toLobbyState(room);
  }

  leaveRoom(roomCode: string, playerId: string, now = Date.now()): LeaveRoomResult {
    const code = normalizeRoomCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { closed: true, lobby: null, gameState: null };
    }

    const exists = room.players.some((p) => p.id === playerId);
    if (!exists) {
      return {
        closed: false,
        lobby: this.toLobbyState(room),
        gameState: room.gameState,
      };
    }

    if (room.status === 'playing') {
      // Keep player in active gameState so turn order & board remain intact,
      // mark disconnected, and close room only if every player is disconnected & explicitly left.
      const player = room.players.find((p) => p.id === playerId)!;
      player.isConnected = false;
      this.syncConnectionIntoGameState(room);
      if (room.players.every((p) => !p.isConnected)) {
        this.rooms.delete(code);
        return { closed: true, lobby: null, gameState: null };
      }
      this.touchActivity(room, now);
      return {
        closed: false,
        lobby: this.toLobbyState(room),
        gameState: room.gameState,
      };
    }

    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) {
      this.rooms.delete(code);
      return { closed: true, lobby: null, gameState: null };
    }

    if (room.hostId === playerId) {
      room.hostId = room.players[0].id;
    }

    this.touchActivity(room, now);
    return {
      closed: false,
      lobby: this.toLobbyState(room),
      gameState: room.gameState,
    };
  }

  cleanupInactiveRooms(now = Date.now()): string[] {
    const removed: string[] = [];
    for (const [code, room] of this.rooms.entries()) {
      const inactiveTooLong = now - room.lastActivityAt >= this.inactivityTtlMs;
      const allDisconnectedTooLong =
        room.allDisconnectedAt !== null &&
        now - room.allDisconnectedAt >= this.disconnectedTtlMs;

      if (inactiveTooLong || allDisconnectedTooLong) {
        this.rooms.delete(code);
        removed.push(code);
      }
    }
    return removed;
  }
}
