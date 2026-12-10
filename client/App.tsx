import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Info, X } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { GameOverModal } from './components/GameOverModal';
import { LobbyScreen } from './components/LobbyScreen';
import { RulesModal } from './components/RulesModal';
import { useGameSocket } from './hooks/useGameSocket';

export function App() {
  const {
    status,
    inviteRoomCode,
    savedPlayerName,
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
  } = useGameSocket();

  const [rulesOpen, setRulesOpen] = useState(false);
  const [gameOverOpen, setGameOverOpen] = useState(false);
  const prevPhaseRef = useRef<string | null>(null);

  // Auto-open GameOverModal when a game transitions into 'finished'
  useEffect(() => {
    const currentPhase = gameState?.phase ?? null;
    if (currentPhase === 'finished' && prevPhaseRef.current !== 'finished') {
      setGameOverOpen(true);
    } else if (currentPhase !== 'finished') {
      setGameOverOpen(false);
    }
    prevPhaseRef.current = currentPhase;
  }, [gameState?.phase]);

  // Auto-dismiss error & info toasts
  useEffect(() => {
    if (!errorMessage) return;
    const t = window.setTimeout(clearError, 5500);
    return () => window.clearTimeout(t);
  }, [errorMessage, clearError]);

  useEffect(() => {
    if (!infoMessage) return;
    const t = window.setTimeout(clearInfo, 5000);
    return () => window.clearTimeout(t);
  }, [infoMessage, clearInfo]);

  const isHost = Boolean(lobby && playerId && lobby.hostId === playerId);
  const activeMap = gameState?.mapId ?? lobby?.mapId ?? 'scotland';

  return (
    <>
      {/* Global Toasts */}
      {(errorMessage || infoMessage) && (
        <div className="toast-container" role="status" aria-live="polite">
          {errorMessage && (
            <div className="toast toast-error">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={clearError}
                aria-label="ปิดข้อความแจ้งเตือน"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {infoMessage && (
            <div className="toast toast-info">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Info size={18} style={{ flexShrink: 0 }} />
                <span>{infoMessage}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={clearInfo}
                aria-label="ปิดข้อความแจ้งเตือน"
              >
                <X size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main View: Game HUD or Lobby */}
      {gameState && roomCode ? (
        <GameHud
          gameState={gameState}
          playerId={playerId}
          roomCode={roomCode}
          onPlaceTile={placeTile}
          onOpenRules={() => setRulesOpen(true)}
          onOpenGameOver={() => setGameOverOpen(true)}
          onLeaveRoom={leaveRoom}
        />
      ) : (
        <LobbyScreen
          status={status}
          inviteRoomCode={inviteRoomCode}
          savedPlayerName={savedPlayerName}
          playerId={playerId}
          lobby={lobby}
          publicRooms={publicRooms}
          onCreateRoom={createRoom}
          onJoinRoom={joinRoom}
          onSelectClan={selectClan}
          onSelectMap={selectMap}
          onStartGame={startGame}
          onLeaveRoom={leaveRoom}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {/* Modals */}
      <RulesModal
        isOpen={rulesOpen}
        defaultMap={activeMap}
        onClose={() => setRulesOpen(false)}
      />

      {gameState && gameState.phase === 'finished' && gameState.gameOverSummary && (
        <GameOverModal
          isOpen={gameOverOpen}
          gameState={gameState}
          summary={gameState.gameOverSummary}
          isHost={isHost}
          onRematch={rematch}
          onReturnToLobby={returnToLobby}
          onClose={() => setGameOverOpen(false)}
        />
      )}
    </>
  );
}

export default App;
