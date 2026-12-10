import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClanColor,
  ClientToServerMessage,
  MapId,
  PublicRoomSummary,
  RoomLobbyState,
  RoomVisibility,
  SanitizedGameState,
  ServerToClientMessage,
} from '../../shared/types';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

interface StoredSession {
  roomCode: string;
  sessionToken: string;
  playerName: string;
}

const STORAGE_KEY = 'rebirth_session_v1';

function readStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.sessionToken === 'string' &&
      typeof parsed.playerName === 'string'
    ) {
      return {
        roomCode: parsed.roomCode,
        sessionToken: parsed.sessionToken,
        playerName: parsed.playerName,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
}

function getInviteRoomFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    return room ? room.trim().toUpperCase() : '';
  } catch {
    return '';
  }
}

export interface UseGameSocketResult {
  status: ConnectionStatus;
  inviteRoomCode: string;
  savedPlayerName: string;
  playerId: string | null;
  roomCode: string | null;
  lobby: RoomLobbyState | null;
  publicRooms: PublicRoomSummary[] | null;
  gameState: SanitizedGameState | null;
  errorMessage: string | null;
  infoMessage: string | null;
  clearError: () => void;
  clearInfo: () => void;
  createRoom: (playerName: string, clan?: ClanColor, mapId?: MapId, visibility?: RoomVisibility) => void;
  joinRoom: (roomCode: string, playerName: string, clan?: ClanColor) => void;
  selectClan: (clan: ClanColor) => void;
  selectMap: (mapId: MapId) => void;
  startGame: () => void;
  placeTile: (spaceId: string) => void;
  rematch: () => void;
  returnToLobby: () => void;
  leaveRoom: () => void;
}

export function useGameSocket(): UseGameSocketResult {
  const initialStored = useRef<StoredSession | null>(readStoredSession());
  const inviteRoomRef = useRef<string>(getInviteRoomFromUrl());

  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [lobby, setLobby] = useState<RoomLobbyState | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[] | null>(null);
  const [gameState, setGameState] = useState<SanitizedGameState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const pendingNameRef = useRef<string>(initialStored.current?.playerName ?? '');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const isUnmountedRef = useRef<boolean>(false);

  const sendMessage = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      setErrorMessage('กำลังเชื่อมต่อกับเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้งในสักครู่');
    }
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const clearInfo = useCallback(() => setInfoMessage(null), []);

  useEffect(() => {
    isUnmountedRef.current = false;

    const connect = () => {
      if (isUnmountedRef.current) return;
      setStatus('connecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const configuredUrl = import.meta.env.VITE_WS_URL?.trim();
      let ws: WebSocket;
      try {
        const wsUrl = new URL(configuredUrl || `${protocol}//${window.location.host}/ws`);
        if (
          !['ws:', 'wss:'].includes(wsUrl.protocol) ||
          (protocol === 'wss:' && wsUrl.protocol !== 'wss:')
        ) {
          throw new Error('Invalid WebSocket protocol');
        }
        ws = new WebSocket(wsUrl);
      } catch {
        setStatus('offline');
        setErrorMessage('ตั้งค่า URL ของเซิร์ฟเวอร์เกมไม่ถูกต้อง เว็บไซต์ HTTPS ต้องใช้ปลายทาง wss://');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (isUnmountedRef.current) {
          ws.close();
          return;
        }
        setStatus('online');
        reconnectAttemptRef.current = 0;

        // Auto-reconnect if session exists in localStorage (unless invite link points to a different room)
        const stored = readStoredSession();
        const urlRoom = getInviteRoomFromUrl();
        if (stored && (!urlRoom || urlRoom === stored.roomCode)) {
          ws.send(
            JSON.stringify({
              type: 'reconnect',
              roomCode: stored.roomCode,
              sessionToken: stored.sessionToken,
            } satisfies ClientToServerMessage)
          );
        }

        if (heartbeatTimerRef.current) {
          window.clearInterval(heartbeatTimerRef.current);
        }
        heartbeatTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' } satisfies ClientToServerMessage));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        let data: ServerToClientMessage;
        try {
          data = JSON.parse(event.data) as ServerToClientMessage;
        } catch {
          return;
        }

        switch (data.type) {
          case 'room_joined': {
            const name =
              pendingNameRef.current ||
              data.lobby.players.find((p) => p.id === data.playerId)?.name ||
              readStoredSession()?.playerName ||
              'ผู้เล่น';
            writeStoredSession({
              roomCode: data.roomCode,
              sessionToken: data.sessionToken,
              playerName: name,
            });
            setPlayerId(data.playerId);
            setRoomCode(data.roomCode);
            setLobby(data.lobby);
            if (data.lobby.status === 'lobby') {
              setGameState(null);
            }
            setErrorMessage(null);
            break;
          }
          case 'lobby_state': {
            setLobby(data.lobby);
            setRoomCode(data.lobby.roomCode);
            if (data.lobby.status === 'lobby') {
              setGameState(null);
            }
            break;
          }
          case 'game_state': {
            setLobby(data.lobby);
            setRoomCode(data.lobby.roomCode);
            setGameState(data.state);
            if (data.state.viewerPlayerId) {
              setPlayerId(data.state.viewerPlayerId);
            }
            break;
          }
          case 'error': {
            const code = data.code?.toUpperCase() ?? '';
            if (
              code.includes('NOT_FOUND') ||
              code.includes('SESSION') ||
              code.includes('EXPIRED')
            ) {
              // Stale reconnect session: clear it cleanly
              const stored = readStoredSession();
              if (stored && !roomCode) {
                writeStoredSession(null);
              }
            }
            setErrorMessage(data.messageTh);
            break;
          }
          case 'room_closed': {
            writeStoredSession(null);
            setRoomCode(null);
            setPlayerId(null);
            setLobby(null);
            setGameState(null);
            setInfoMessage(data.messageTh);
            break;
          }
          case 'public_rooms':
            setPublicRooms(data.rooms);
            break;
          case 'pong':
            break;
        }
      };

      ws.onclose = () => {
        if (heartbeatTimerRef.current) {
          window.clearInterval(heartbeatTimerRef.current);
          heartbeatTimerRef.current = null;
        }
        if (isUnmountedRef.current) return;
        setStatus('offline');
        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current = Math.min(attempt + 1, 5);
        const delayMs = Math.min(1000 * Math.pow(1.6, attempt), 8000);
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    connect();

    return () => {
      isUnmountedRef.current = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (heartbeatTimerRef.current) {
        window.clearInterval(heartbeatTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  useEffect(() => {
    if (status !== 'online' || lobby) {
      setPublicRooms(null);
      return;
    }
    const refreshRooms = () => sendMessage({ type: 'list_rooms' });
    refreshRooms();
    const timer = window.setInterval(refreshRooms, 5000);
    return () => window.clearInterval(timer);
  }, [status, lobby, sendMessage]);

  const createRoom = useCallback(
    (playerName: string, clan?: ClanColor, mapId?: MapId, visibility?: RoomVisibility) => {
      const trimmed = playerName.trim();
      pendingNameRef.current = trimmed;
      sendMessage({ type: 'create_room', playerName: trimmed, clan, mapId, visibility });
    },
    [sendMessage]
  );

  const joinRoom = useCallback(
    (code: string, playerName: string, clan?: ClanColor) => {
      const trimmedName = playerName.trim();
      const normalizedCode = code.trim().toUpperCase();
      pendingNameRef.current = trimmedName;
      sendMessage({
        type: 'join_room',
        roomCode: normalizedCode,
        playerName: trimmedName,
        clan,
      });
    },
    [sendMessage]
  );

  const selectClan = useCallback(
    (clan: ClanColor) => sendMessage({ type: 'select_clan', clan }),
    [sendMessage]
  );

  const selectMap = useCallback(
    (mapId: MapId) => sendMessage({ type: 'select_map', mapId }),
    [sendMessage]
  );

  const startGame = useCallback(() => sendMessage({ type: 'start_game' }), [sendMessage]);

  const placeTile = useCallback(
    (spaceId: string) => sendMessage({ type: 'place_tile', spaceId }),
    [sendMessage]
  );

  const rematch = useCallback(() => sendMessage({ type: 'rematch' }), [sendMessage]);

  const returnToLobby = useCallback(() => sendMessage({ type: 'return_to_lobby' }), [sendMessage]);

  const leaveRoom = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'leave_room' } satisfies ClientToServerMessage));
    }
    writeStoredSession(null);
    setRoomCode(null);
    setPlayerId(null);
    setLobby(null);
    setGameState(null);
    // Remove ?room= query param cleanly
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
  }, []);

  return {
    status,
    inviteRoomCode: inviteRoomRef.current,
    savedPlayerName: initialStored.current?.playerName ?? '',
    playerId,
    roomCode,
    lobby,
    publicRooms,
    gameState,
    errorMessage,
    infoMessage,
    clearError,
    clearInfo,
    createRoom,
    joinRoom,
    selectClan,
    selectMap,
    startGame,
    placeTile,
    rematch,
    returnToLobby,
    leaveRoom,
  };
}
