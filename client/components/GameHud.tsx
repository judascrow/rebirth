import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Castle,
  Check,
  CheckCircle2,
  Copy,
  History,
  Landmark,
  Layers,
  LogOut,
  ScrollText,
  Sparkles,
  Sprout,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getMissionProgress, previewMove } from '../../shared/engine';
import { TileKindIcon, terrainIconColors } from './BoardTiles';
import { getBoardMap } from '../../shared/maps';
import { CLAN_META, getTileLabelsTh } from '../../shared/types';
import type { MapId, MissionCondition, MovePreview, SanitizedGameState, Tile } from '../../shared/types';
import {
  isMuted as getInitialMuted,
  playCastleCapture,
  playFarmScore,
  playGameOver,
  playPlaceTile,
  playSettlementComplete,
  setMuted as persistMuted,
} from '../audio/sfx';
import { HexBoard } from './HexBoard';

interface GameHudProps {
  gameState: SanitizedGameState;
  playerId: string | null;
  roomCode: string;
  onPlaceTile: (spaceId: string) => void;
  onOpenRules: () => void;
  onOpenGameOver: () => void;
  onLeaveRoom: () => void;
}

function describeTileTh(tile: Tile, mapId: MapId): { title: string; subtitle: string; bg: string } {
  if (mapId === 'dubai') {
    const label = getTileLabelsTh(mapId)[tile.kind];
    return {
      title: tile.kind === 'settlement' ? `${label} (อิทธิพล ${tile.value})` : label,
      subtitle: tile.kind === 'settlement' ? 'วางในเขตก่อสร้าง' : `วางบนพื้นที่${label}หรือช่องทะเลทรายว่าง`,
      bg: { food: '#647a3c', energy: '#305761', settlement: '#995722' }[tile.kind],
    };
  }
  if (tile.kind === 'food') {
    return {
      title: 'ฟาร์มอาหาร',
      subtitle: 'วางบนช่องฟาร์มอาหาร หรือทุ่งหญ้าว่าง',
      bg: 'linear-gradient(135deg, #5ea844, #347a27)',
    };
  }
  if (tile.kind === 'energy') {
    return {
      title: 'ฟาร์มพลังงานสะอาด',
      subtitle: 'วางบนช่องพลังงาน หรือทุ่งหญ้าว่าง',
      bg: 'linear-gradient(135deg, #2d958e, #1b6b66)',
    };
  }
  return {
    title: `นิคมเมือง (อิทธิพล ${tile.value})`,
    subtitle: 'วางบนช่องนิคมเมืองที่ยังว่าง',
    bg: 'linear-gradient(135deg, #d28a2d, #9f5f12)',
  };
}

const missionAreas = {
  food: { label: 'ฟาร์มอาหาร', color: terrainIconColors.food },
  energy: { label: 'ฟาร์มพลังงาน', color: terrainIconColors.energy },
  settlement: { label: 'ชุมชน', color: terrainIconColors.settlement },
  castle: { label: 'รอบปราสาท', color: '#c4bcae' },
  cathedral: { label: 'รอบอาสนวิหาร', color: '#d9c8e6' },
  port: { label: 'ท่าเรือ', color: '#abd4e5' },
  geothermal: { label: 'สถานีความร้อนใต้พิภพ', color: terrainIconColors.energy },
  network: { label: 'หลายประเภทพื้นที่', color: '#dce9d5' },
};

function getMissionAreas(condition: MissionCondition): (keyof typeof missionAreas)[] {
  switch (condition.type) {
    case 'farm_cluster_size':
    case 'farm_cluster_count':
      return condition.kind === 'any' ? ['food', 'energy'] : [condition.kind];
    case 'total_tiles_kind':
      return [condition.kind];
    case 'balanced_farms':
      return ['food', 'energy'];
    case 'settlement_sole_control':
    case 'settlement_participated':
    case 'settlement_large_participated':
      return ['settlement'];
    case 'control_castles':
    case 'control_specific_castles':
    case 'adjacent_castles':
    case 'connect_castles':
      return ['castle'];
    case 'adjacent_cathedrals':
      return ['cathedral'];
    case 'port_or_offshore_tiles':
      return ['port'];
    case 'geothermal_tiles':
      return ['geothermal'];
    default:
      return ['network'];
  }
}

function TileBadgeIcon({ tile, mapId }: { tile: Tile; mapId: MapId }) {
  const meta = describeTileTh(tile, mapId);
  return (
    <div className="tile-badge-icon" style={{ background: meta.bg }} aria-hidden="true">
      <TileKindIcon mapId={mapId} kind={tile.kind} size={27} />
      {tile.kind === 'settlement' && <span>{tile.value}</span>}
    </div>
  );
}

export const GameHud: React.FC<GameHudProps> = ({
  gameState,
  playerId,
  roomCode,
  onPlaceTile,
  onOpenRules,
  onOpenGameOver,
  onLeaveRoom,
}) => {
  const boardMap = useMemo(() => getBoardMap(gameState.mapId), [gameState.mapId]);
  const spaceById = useMemo(
    () => new Map(boardMap.spaces.map((s) => [s.id, s])),
    [boardMap.spaces]
  );

  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [muted, setMutedState] = useState<boolean>(() => getInitialMuted());
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'left' | 'right'>('none');
  const [rightTab, setRightTab] = useState<'missions' | 'log'>('missions');

  const viewerId = playerId ?? gameState.viewerPlayerId ?? '';
  const me = viewerId ? gameState.players[viewerId] ?? null : null;
  const activePlayerId = gameState.playerOrder[gameState.activePlayerIndex];
  const activePlayer = activePlayerId ? gameState.players[activePlayerId] ?? null : null;
  const isMyTurn = Boolean(
    gameState.phase === 'playing' && viewerId && activePlayerId === viewerId
  );

  // Reset selected preview hex whenever turn or hand tile changes
  useEffect(() => {
    setSelectedSpaceId(null);
  }, [gameState.turnNumber, activePlayerId, me?.handTile?.id]);

  // Sound effects on incoming moves & game end
  const prevLogCountRef = useRef<number>(gameState.actionLog.length);
  const prevPhaseRef = useRef<SanitizedGameState['phase']>(gameState.phase);

  useEffect(() => {
    if (gameState.actionLog.length > prevLogCountRef.current) {
      const latest = gameState.actionLog[0];
      playPlaceTile();
      if (latest) {
        const textJoined = latest.breakdownTh.join(' ');
        if (textJoined.includes('ปราสาท')) {
          playCastleCapture();
        } else if (
          textJoined.includes('ชุมชน') ||
          textJoined.includes('นิคม') ||
          textJoined.includes('เมือง')
        ) {
          playSettlementComplete();
        } else if (latest.pointsGained > 0) {
          playFarmScore();
        }
      }
    }
    prevLogCountRef.current = gameState.actionLog.length;
  }, [gameState.actionLog]);

  useEffect(() => {
    if (prevPhaseRef.current !== 'finished' && gameState.phase === 'finished') {
      playGameOver();
    }
    prevPhaseRef.current = gameState.phase;
  }, [gameState.phase]);

  const movePreview: MovePreview | null = useMemo(() => {
    if (!selectedSpaceId || !isMyTurn || !viewerId) return null;
    return previewMove(gameState, viewerId, selectedSpaceId);
  }, [selectedSpaceId, isMyTurn, viewerId, gameState]);

  const castleCountsByPlayer = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const pid of gameState.playerOrder) {
      counts[pid] = 0;
    }
    for (const castle of Object.values(gameState.castles)) {
      if (castle.controllerId) {
        counts[castle.controllerId] = (counts[castle.controllerId] ?? 0) + 1;
      }
    }
    return counts;
  }, [gameState.castles, gameState.playerOrder]);

  const actionLogs = gameState.actionLog;

  const handleToggleMute = () => {
    const next = !muted;
    persistMuted(next);
    setMutedState(next);
  };

  const handleCopyInvite = async () => {
    const inviteUrl = `${window.location.origin}/?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      window.prompt('คัดลอกลิงก์เชิญเพื่อน:', inviteUrl);
    }
  };

  const handleConfirmMove = () => {
    if (!selectedSpaceId || !movePreview?.isLegal) return;
    onPlaceTile(selectedSpaceId);
    setSelectedSpaceId(null);
  };

  const selectedSpace = selectedSpaceId ? spaceById.get(selectedSpaceId) ?? null : null;

  return (
    <div className="game-shell">
      {/* Top Bar */}
      <header className="hud-topbar">
        <div className="hud-topbar-left">
          <span className="map-badge-top">
            <Landmark size={15} />
            <span>{boardMap.nameTh}</span>
          </span>

          {gameState.phase === 'finished' ? (
            <span className="turn-banner my-turn" style={{ background: 'linear-gradient(135deg, #d28a2d, #b26e15)' }}>
              <Trophy size={16} />
              <span className="turn-banner-label">เกมจบแล้ว!</span>
            </span>
          ) : isMyTurn ? (
            <span className="turn-banner my-turn">
              <Sparkles size={15} />
              <span className="turn-banner-label">ตาของคุณ!</span>
            </span>
          ) : (
            <span className="turn-banner other-turn">
              {activePlayer && (
                <span
                  className="clan-swatch"
                  style={{
                    width: 14,
                    height: 14,
                    backgroundColor: CLAN_META[activePlayer.clan].color,
                  }}
                />
              )}
              <span className="turn-banner-label">ตาของ {activePlayer?.name ?? '...'}</span>
            </span>
          )}

          <span className="hide-on-mobile" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
            เทิร์นที่ {gameState.turnNumber}
          </span>
        </div>

        <div className="hud-topbar-right">
          {gameState.phase === 'finished' && (
            <button type="button" className="btn btn-amber btn-sm" onClick={onOpenGameOver}>
              <Trophy size={15} />
              สรุปผลคะแนน
            </button>
          )}

          <button
            type="button"
            className="room-chip"
            onClick={handleCopyInvite}
            title="คลิกเพื่อคัดลอกลิงก์เชิญเพื่อน"
          >
            {copiedInvite ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedInvite ? 'คัดลอกลิงก์แล้ว' : `ห้อง ${roomCode}`}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenRules}
            title="เปิดคู่มือกติกา"
          >
            <BookOpen size={15} />
            <span className="hide-on-mobile">กติกา</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={handleToggleMute}
            title={muted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
            aria-label={muted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
          >
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => {
              if (window.confirm('ต้องการออกจากห้องเกมนี้ใช่หรือไม่?')) {
                onLeaveRoom();
              }
            }}
            title="ออกจากห้อง"
            aria-label="ออกจากห้อง"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Drawer Bar */}
      <div className="mobile-drawer-bar">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setMobileDrawer((d) => (d === 'left' ? 'none' : 'left'))}
        >
          <Users size={15} />
          <span className="mobile-drawer-label">ผู้เล่น</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setRightTab('missions');
            setMobileDrawer((d) => (d === 'right' && rightTab === 'missions' ? 'none' : 'right'));
          }}
        >
          <Award size={15} />
          <span className="mobile-drawer-label">
            {gameState.mapId !== 'ireland' ? 'ภารกิจลับ' : 'ภารกิจ'}
          </span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setRightTab('log');
            setMobileDrawer((d) => (d === 'right' && rightTab === 'log' ? 'none' : 'right'));
          }}
        >
          <History size={15} />
          <span className="mobile-drawer-label">ประวัติ ({actionLogs.length})</span>
        </button>
      </div>

      {/* Main 3-Column Tabletop Layout */}
      <div className="hud-main">
        {mobileDrawer !== 'none' && (
          <div className="drawer-backdrop open" onClick={() => setMobileDrawer('none')} />
        )}

        {/* Left Sidebar: Player Roster & Castles */}
        <aside className={`hud-sidebar left ${mobileDrawer === 'left' ? 'open' : ''}`}>
          <div className="section-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={16} color="var(--emerald)" />
              ผู้เล่นทั้งหมด ({gameState.playerOrder.length})
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-icon drawer-close-mobile"
              onClick={() => setMobileDrawer('none')}
              aria-label="ปิดแถบผู้เล่น"
            >
              <X size={16} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {gameState.playerOrder.map((pid) => {
              const p = gameState.players[pid];
              if (!p) return null;
              const clan = CLAN_META[p.clan];
              const isTurn = gameState.phase === 'playing' && activePlayerId === pid;
              const isMe = pid === viewerId;
              const castlesHeld = castleCountsByPlayer[pid] ?? 0;

              return (
                <div
                  key={pid}
                  className={`player-roster-card ${isTurn ? 'active-turn' : ''}`}
                >
                  <div className="player-roster-top">
                    <div className="player-name-wrap">
                      <span
                        className="clan-swatch"
                        style={{ width: 16, height: 16, backgroundColor: clan.color }}
                      />
                      <span className="player-name-text">
                        <span className="stat-chip" aria-label={`ลำดับเล่น ${p.seatIndex + 1}`}>#{p.seatIndex + 1}</span>{' '}
                        {p.name}
                        {isMe ? ' (คุณ)' : ''}
                      </span>
                    </div>
                    <span className="player-score-badge">{p.score} แต้ม</span>
                  </div>

                  <div className="player-stats-row">
                    <span className="stat-chip" title="สีตระกูล">
                      {clan.nameTh}
                    </span>
                    <span className="stat-chip" title="แผ่นที่เหลือ (รวมในมือ)">
                      <Layers size={12} /> เหลือ {p.remainingTilesCount} แผ่น
                    </span>
                    <span className="stat-chip" title="ปราสาทที่ยึดครอง (5 แต้ม/แห่ง)">
                      <Castle size={12} /> {castlesHeld} ปราสาท
                    </span>
                    <span
                      className="stat-chip"
                      style={{
                        color: p.isConnected ? '#1d6b43' : '#9c3629',
                        background: p.isConnected ? '#e7f5ec' : '#fbeae8',
                      }}
                    >
                      {p.isConnected ? 'ออนไลน์' : 'ออฟไลน์'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Castle Control Overview */}
          <div className="section-card">
            <div className="section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Castle size={16} color="var(--emerald)" />
                สิทธิ์ครองปราสาท (5 แต้ม/แห่ง)
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {Object.values(gameState.castles).map((castle) => {
                const holder = castle.controllerId ? gameState.players[castle.controllerId] : null;
                const clan = castle.controllerClan ? CLAN_META[castle.controllerClan] : null;
                return (
                  <div
                    key={castle.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: '0.82rem',
                      padding: '4px 6px',
                      borderRadius: 6,
                      background: clan ? clan.lightColor : '#faf6eb',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{castle.nameTh}</span>
                    {holder && clan ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontWeight: 700,
                          color: clan.darkColor,
                        }}
                      >
                        <span
                          className="clan-swatch"
                          style={{ width: 10, height: 10, backgroundColor: clan.color }}
                        />
                        {holder.name}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--ink-muted)', fontSize: '0.78rem' }}>
                        ยังไม่มีผู้ครอง
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center: Interactive Hex Board + Bottom Action Bar */}
        <main className="hud-center">
          <div className="board-stage">
            <HexBoard
              boardMap={boardMap}
              gameState={gameState}
              isMyTurn={isMyTurn}
              handTile={me?.handTile ?? null}
              viewerClan={me?.clan ?? null}
              selectedSpaceId={selectedSpaceId}
              movePreview={movePreview}
              onSelectSpace={setSelectedSpaceId}
            />
          </div>

          <section className="hud-bottom-bar" aria-label="แถบควบคุมการวางแผ่นกระเบื้อง">
            {/* Player Hand Tile */}
            <div className="hand-tile-box">
              {me?.handTile ? (
                <>
                  <TileBadgeIcon tile={me.handTile} mapId={gameState.mapId} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem', fontFamily: 'var(--font-display)' }}>
                      ในมือ: {describeTileTh(me.handTile, gameState.mapId).title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                      {describeTileTh(me.handTile, gameState.mapId).subtitle} • เหลืออีก {me.remainingTilesCount} แผ่น
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>ไม่มีแผ่นกระเบื้องในมือแล้ว</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                    วางครบทุกแผ่นแล้ว
                  </div>
                </div>
              )}
            </div>

            {/* Live Score Preview + Confirm/Cancel */}
            {gameState.phase === 'finished' ? (
              <div className="preview-panel">
                <span style={{ fontWeight: 700, color: 'var(--emerald)' }}>
                  เกมสิ้นสุดแล้ว สามารถดูผลคะแนนหรือกดเริ่มเกมใหม่ได้
                </span>
                <button type="button" className="btn btn-amber btn-sm" onClick={onOpenGameOver}>
                  <Trophy size={15} />
                  ดูสรุปผลคะแนน
                </button>
              </div>
            ) : isMyTurn ? (
              movePreview ? (
                <div className={`preview-panel ${movePreview.isLegal ? '' : 'invalid'}`}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.92rem' }}>
                        ตำแหน่งที่เลือก: {selectedSpace?.nameTh ?? selectedSpaceId}
                      </strong>
                      {movePreview.isLegal ? (
                        <span
                          className="mission-pts"
                          style={{ background: '#dff3e6', color: '#175d39', fontSize: '0.84rem' }}
                        >
                          รวม +{movePreview.totalPointsForActivePlayer} แต้มทันที
                        </span>
                      ) : (
                        <span style={{ color: 'var(--terracotta)', fontWeight: 700, fontSize: '0.86rem' }}>
                          {movePreview.reasonTh ?? 'ไม่สามารถวางช่องนี้ได้'}
                        </span>
                      )}
                    </div>

                    {movePreview.isLegal && (
                      <div className="preview-chips">
                        {movePreview.farmClusterPoints > 0 && (
                          <span className="preview-chip">
                            <Sprout size={13} color="var(--emerald)" />
                            {gameState.mapId === 'dubai'
                              ? `กลุ่ม${getTileLabelsTh(gameState.mapId)[movePreview.tile.kind]}`
                              : 'กลุ่มฟาร์ม'} +{movePreview.farmClusterPoints}
                          </span>
                        )}
                        {movePreview.portOrOffshorePoints > 0 && (
                          <span className="preview-chip">
                            {gameState.mapId !== 'ireland' ? 'ท่าเรือ' : 'นอกชายฝั่ง'} +
                            {movePreview.portOrOffshorePoints}
                          </span>
                        )}
                        {movePreview.mapBonuses?.map((bonus) => (
                          <span key={bonus.spaceIds.join('|')} className="preview-chip highlight">
                            <Sparkles size={13} />
                            {bonus.labelTh} +{bonus.points}
                          </span>
                        ))}
                        {movePreview.settlementCompletions.map((sc) => {
                          const myAward = sc.awards.find((a) => a.playerId === viewerId);
                          return (
                            <span key={sc.groupId} className="preview-chip highlight">
                              <Building2 size={13} />
                              ปิด{sc.groupNameTh}
                              {myAward
                                ? ` (คุณ +${myAward.points}${myAward.isSolo ? ' ยึดเดี่ยว' : ''})`
                                : ' (ผู้อื่นได้แต้ม)'}
                            </span>
                          );
                        })}
                        {movePreview.castleChanges.map((cc) => {
                          const gained = cc.newControllerId === viewerId;
                          const lost = cc.previousControllerId === viewerId && !gained;
                          const newHolderName = cc.newControllerId
                            ? gameState.players[cc.newControllerId]?.name
                            : null;
                          return (
                            <span key={cc.castleId} className="preview-chip highlight">
                              <Castle size={13} />
                              {gained
                                ? `ยึด ${cc.castleNameTh} (+5 จบเกม)`
                                : lost
                                  ? `เสีย ${cc.castleNameTh} ให้ ${newHolderName ?? 'คู่แข่ง'}`
                                  : `${cc.castleNameTh} → ${newHolderName ?? 'ไม่มีผู้ครอง'}`}
                            </span>
                          );
                        })}
                        {movePreview.cathedralClaimed && (
                          <span className="preview-chip highlight">
                            <Landmark size={13} />
                            {movePreview.cathedralClaimed.cathedralNameTh}: จั่วภารกิจลับ +1 ใบ
                          </span>
                        )}
                        {movePreview.roundTowerClaimed && (
                          <span className="preview-chip highlight">
                            <Sparkles size={13} />
                            {movePreview.roundTowerClaimed.roundTowerNameTh}:{' '}
                            {movePreview.roundTowerClaimed.token.titleTh}
                            {movePreview.roundTowerClaimed.grantsExtraTurn
                              ? ' (ได้เทิร์นพิเศษ!)'
                              : ''}
                          </span>
                        )}
                        {movePreview.publicMissionsClaimed.map((pm) => (
                          <span key={pm.missionId} className="preview-chip highlight">
                            <Award size={13} />
                            {pm.titleTh} อันดับ {pm.rank} (+{pm.points})
                          </span>
                        ))}
                        {movePreview.totalPointsForActivePlayer === 0 &&
                          movePreview.castleChanges.length === 0 &&
                          !movePreview.cathedralClaimed &&
                          !movePreview.roundTowerClaimed && (
                            <span className="preview-chip">วางเตรียมพื้นที่ (+0 แต้มทันที)</span>
                          )}
                      </div>
                    )}
                  </div>

                  <div className="preview-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedSpaceId(null)}
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!movePreview.isLegal}
                      onClick={handleConfirmMove}
                    >
                      <CheckCircle2 size={16} />
                      ยืนยันการวาง
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    color: 'var(--emerald)',
                  }}
                >
                  <Sparkles size={16} />
                  <span>แตะช่องที่เรืองแสงบนกระดาน เพื่อดูตัวอย่างคะแนนก่อนยืนยันการวาง</span>
                </div>
              )
            ) : (
              <div
                style={{
                  flex: 1,
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  color: 'var(--ink-secondary)',
                }}
              >
                กำลังรอ <strong>{activePlayer?.name ?? 'ผู้เล่นคนอื่น'}</strong> ตัดสินใจวางแผ่นกระเบื้อง...
              </div>
            )}
          </section>
        </main>

        {/* Right Sidebar: Missions & Action Log */}
        <aside className={`hud-sidebar right ${mobileDrawer === 'right' ? 'open' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="mode-tabs" style={{ flex: 1 }}>
              <button
                type="button"
                className={`mode-tab ${rightTab === 'missions' ? 'active' : ''}`}
                onClick={() => setRightTab('missions')}
                style={{ fontSize: '0.84rem', padding: '7px 8px' }}
              >
                {gameState.mapId !== 'ireland' ? 'ภารกิจลับ' : 'ภารกิจ & หอคอย'}
              </button>
              <button
                type="button"
                className={`mode-tab ${rightTab === 'log' ? 'active' : ''}`}
                onClick={() => setRightTab('log')}
                style={{ fontSize: '0.84rem', padding: '7px 8px' }}
              >
                ประวัติ ({actionLogs.length})
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon drawer-close-mobile"
              onClick={() => setMobileDrawer('none')}
              aria-label="ปิดแถบด้านขวา"
            >
              <X size={16} />
            </button>
          </div>

          {rightTab === 'missions' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* SCOTLAND: Secret Missions */}
              {gameState.mapId !== 'ireland' && (
                <div className="section-card">
                  <div className="section-title">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <ScrollText size={16} color="var(--emerald)" />
                      ภารกิจลับของคุณ ({me?.secretMissions.length ?? 0})
                    </span>
                    <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                      เหลือในกอง {gameState.secretMissionDeckCount} ใบ
                    </span>
                  </div>

                  {!me || me.secretMissions.length === 0 ? (
                    <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      คุณยังไม่มีการ์ดภารกิจลับ — วางแผ่นกระเบื้องติด<strong>มหาวิหาร</strong>
                      ที่ยังไม่มีใครยึด เพื่อจั่วภารกิจลับ!
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {me.secretMissions.map((mission) => {
                        const progress = viewerId
                          ? getMissionProgress(mission, gameState, viewerId)
                          : null;
                        const pct = progress
                          ? Math.min(100, Math.round((progress.current / Math.max(1, progress.target)) * 100))
                          : 0;

                        const areas = getMissionAreas(mission.condition);
                        return (
                          <div
                            key={mission.id}
                            className={`mission-card ${progress?.completed ? 'completed' : ''}`}
                            style={{ borderInlineStart: `4px solid ${missionAreas[areas[0]].color}` }}
                          >
                            <div className="mission-head">
                              <span className="mission-title">{mission.titleTh}</span>
                              <span className="mission-pts">+{mission.points} แต้ม</span>
                            </div>
                            <div className="mission-area-tags">
                              {areas.map((area) => (
                                <span key={area} style={{ backgroundColor: missionAreas[area].color }}>
                                  {(area === 'food' || area === 'energy' || area === 'settlement') && (
                                    <TileKindIcon mapId={gameState.mapId} kind={area} size={13} color="#23382a" />
                                  )}
                                  {gameState.mapId === 'dubai' && (area === 'food' || area === 'energy' || area === 'settlement')
                                    ? getTileLabelsTh(gameState.mapId)[area] : missionAreas[area].label}
                                </span>
                              ))}
                            </div>
                            <p className="mission-desc">{mission.descriptionTh}</p>
                            {progress && (
                              <>
                                <div className="progress-bar-track">
                                  <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
                                </div>
                                <div
                                  style={{
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    color: progress.completed ? '#1c6d42' : 'var(--ink-secondary)',
                                  }}
                                >
                                  {progress.labelTh}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Show secret mission counts held by other players */}
                  <div style={{ borderTop: '1px solid var(--border-warm)', paddingTop: 8 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
                      จำนวนการ์ดภารกิจลับที่ผู้เล่นถืออยู่
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {gameState.playerOrder.map((pid) => {
                        const p = gameState.players[pid];
                        if (!p) return null;
                        return (
                          <span key={pid} className="stat-chip" style={{ fontSize: '0.76rem' }}>
                            <span
                              className="clan-swatch"
                              style={{ width: 9, height: 9, backgroundColor: CLAN_META[p.clan].color }}
                            />
                            {p.name}: {p.secretMissionCount} ใบ
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* IRELAND: 8 Public Missions & Round Tower Tokens */}
              {gameState.mapId === 'ireland' && (
                <>
                  <div className="section-card">
                    <div className="section-title">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Award size={16} color="var(--emerald)" />
                        ภารกิจสาธารณะ ({gameState.publicMissions.length} ใบ)
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {gameState.publicMissions.map((mission) => {
                        const progress = viewerId
                          ? getMissionProgress(mission, gameState, viewerId)
                          : null;
                        const firstPlayer = mission.claimedFirstByPlayerId
                          ? gameState.players[mission.claimedFirstByPlayerId]
                          : null;
                        const secondPlayers = mission.claimedSecondByPlayerIds
                          .map((id) => gameState.players[id])
                          .filter(Boolean);

                        const viewerClaimed =
                          mission.claimedFirstByPlayerId === viewerId ||
                          mission.claimedSecondByPlayerIds.includes(viewerId);

                        return (
                          <div
                            key={mission.id}
                            className={`mission-card ${viewerClaimed ? 'completed' : ''}`}
                          >
                            <div className="mission-head">
                              <span className="mission-title">{mission.titleTh}</span>
                              <span className="mission-pts">
                                {mission.firstPlacePoints} / {mission.secondPlacePoints}
                              </span>
                            </div>
                            <p className="mission-desc">{mission.descriptionTh}</p>

                            {progress && !viewerClaimed && (
                              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                                {progress.labelTh}
                              </div>
                            )}

                            <div className="rank-slot-row">
                              <span
                                className={`rank-slot ${firstPlayer ? 'claimed' : ''}`}
                                style={
                                  firstPlayer
                                    ? { backgroundColor: CLAN_META[firstPlayer.clan].color }
                                    : undefined
                                }
                              >
                                อันดับ 1 ({mission.firstPlacePoints}):{' '}
                                {firstPlayer ? firstPlayer.name : 'ว่าง'}
                              </span>

                              {secondPlayers.length > 0 ? (
                                secondPlayers.map((sp) => (
                                  <span
                                    key={sp.id}
                                    className="rank-slot claimed"
                                    style={{ backgroundColor: CLAN_META[sp.clan].color }}
                                  >
                                    อันดับ 2 ({mission.secondPlacePoints}): {sp.name}
                                  </span>
                                ))
                              ) : (
                                <span className="rank-slot">
                                  อันดับ 2 ({mission.secondPlacePoints}): ว่าง
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Collected Round Tower Tokens */}
                  <div className="section-card">
                    <div className="section-title">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Landmark size={16} color="var(--emerald)" />
                        โทเคนหอคอยกลมที่เก็บได้
                      </span>
                    </div>

                    {me && me.roundTowerTokens.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {me.roundTowerTokens.map((tok) => (
                          <div
                            key={tok.id}
                            style={{
                              padding: '7px 9px',
                              borderRadius: 8,
                              background: '#fbf7eb',
                              border: '1px solid var(--border-warm)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.84rem' }}>
                              <span>{tok.titleTh}</span>
                              <span className="mission-pts">{tok.badgeTh}</span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                              {tok.descriptionTh}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                        ยังไม่มีโทเคนหอคอยกลม — วางแผ่นติดหอคอยกลมเพื่อรับโบนัส!
                      </p>
                    )}

                    {/* Other players' tokens summary */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {gameState.playerOrder
                        .filter((pid) => pid !== viewerId)
                        .map((pid) => {
                          const p = gameState.players[pid];
                          if (!p || p.roundTowerTokens.length === 0) return null;
                          return (
                            <div key={pid} style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                              <strong>{p.name}:</strong>{' '}
                              {p.roundTowerTokens.map((t) => t.titleTh).join(', ')}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* Action & Scoring Log */
            <div className="section-card">
              <div className="section-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <History size={16} color="var(--emerald)" />
                  บันทึกการเดินหมากและคะแนน
                </span>
              </div>

              {actionLogs.length === 0 ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  ยังไม่มีการวางแผ่นกระเบื้องในเกมนี้
                </p>
              ) : (
                <div className="log-list" style={{ maxHeight: 'none' }}>
                  {actionLogs.map((entry) => {
                    const clan = CLAN_META[entry.clan];
                    return (
                      <div
                        key={entry.id}
                        className="log-entry"
                        style={{ borderLeftColor: clan.color }}
                      >
                        <div className="log-entry-head">
                          <span>
                            ตา #{entry.turn} • {entry.playerName}
                          </span>
                          <span style={{ color: 'var(--emerald)' }}>
                            {entry.pointsGained > 0 ? `+${entry.pointsGained} แต้ม` : '0 แต้ม'}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--ink-primary)' }}>
                          {entry.summaryTh}
                        </div>
                        {entry.breakdownTh.length > 0 && (
                          <ul className="log-breakdown">
                            {entry.breakdownTh.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
