import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  Crown,
  Leaf,
  LogOut,
  Play,
  PlusCircle,
  Shield,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { CLAN_META } from '../../shared/types';
import type { ClanColor, MapId, PublicRoomSummary, RoomLobbyState, RoomVisibility } from '../../shared/types';
import type { ConnectionStatus } from '../hooks/useGameSocket';

const ALL_CLANS: ClanColor[] = ['red', 'blue', 'yellow', 'purple'];

interface LobbyScreenProps {
  status: ConnectionStatus;
  inviteRoomCode: string;
  savedPlayerName: string;
  playerId: string | null;
  lobby: RoomLobbyState | null;
  publicRooms: PublicRoomSummary[] | null;
  onCreateRoom: (playerName: string, clan?: ClanColor, mapId?: MapId, visibility?: RoomVisibility) => void;
  onJoinRoom: (roomCode: string, playerName: string, clan?: ClanColor) => void;
  onSelectClan: (clan: ClanColor) => void;
  onSelectMap: (mapId: MapId) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

const MAP_SUMMARIES: Record<
  MapId,
  {
    nameTh: string;
    badgeTh: string;
    taglineTh: string;
    featuresTh: string[];
  }
> = {
  scotland: {
    nameTh: 'สกอตแลนด์',
    badgeTh: 'แผนที่ต้นฉบับ • กลยุทธ์ภารกิจลับ',
    taglineTh: 'ฟื้นฟูไฮแลนด์ ปกปิดเป้าหมายจนวินาทีสุดท้าย',
    featuresTh: [
      'มหาวิหาร 8 แห่ง: วางติดมหาวิหารเพื่อจั่วการ์ดภารกิจลับ (ปิดไว้จนจบเกม)',
      'พื้นที่ท่าเรือ: วางแผ่นฟาร์มหรือเมืองที่ท่าเรือรับ +1 แต้มทันที',
      'นิคมเมืองขนาด 1–3 ช่อง: จบไว แย่งอันดับ 1–2 หรือยึดเดี่ยว',
      'ตัดสินเสมอ: ปราสาทเอดินบะระ → ปราสาทสเตอร์ลิง → จำนวนปราสาททั้งหมด',
    ],
  },
  ireland: {
    nameTh: 'ไอร์แลนด์',
    badgeTh: 'แผนที่แข่งขัน • ภารกิจสาธารณะ & เทิร์นพิเศษ',
    taglineTh: 'ชิงอันดับภารกิจกลางและพลังหอคอยกลมแห่งเกาะมรกต',
    featuresTh: [
      'ภารกิจสาธารณะ 8 ใบ: แข่งกันทำสำเร็จก่อนเพื่อรับแต้มอันดับ 1 (6–8) และอันดับ 2 (3–4)',
      'หอคอยกลม 8 แห่ง: วางติดหอคอยรับโทเคนแต้มทันที เทิร์นพิเศษ หรือโบนัสจบเกม',
      'ฟาร์มนอกชายฝั่ง & เมือง 4 ช่อง: เมืองขนาดใหญ่จ่ายสูงสุดถึง 25 แต้มหากยึดเดี่ยว',
      'ตัดสินเสมอ: ปราสาทบลาร์นีย์ → แผ่นติดเนินเขาทารามากสุด → จำนวนปราสาททั้งหมด',
    ],
  },
  thailand: {
    nameTh: 'ไทย',
    badgeTh: 'ลุ่มน้ำเจ้าพระยา',
    taglineTh: 'ฟื้นฟูฟาร์มริมน้ำและชิงจุดข้ามแม่น้ำสามแห่ง',
    featuresTh: ['ปิดเส้นทางข้ามแม่น้ำด้วยไทล์ของคุณทั้งสามช่อง รับ +4', 'ท่าเรือชายฝั่ง 8 แห่ง: วางไทล์รับ +1 และทำภารกิจท่าเรือ 3 / 5 แห่ง'],
  },
  iceland: {
    nameTh: 'ไอซ์แลนด์',
    badgeTh: 'วงแหวนภูเขาไฟ',
    taglineTh: 'เชื่อมสถานีเป็นคู่และชิงท่าเรือตามชายฝั่ง',
    featuresTh: ['พื้นที่กลางเกาะวางไทล์ไม่ได้', 'ต่อสายพลังงานระหว่างสถานีความร้อน รับ +4 ต่อการเชื่อมใหม่', 'ท่าเรือชายฝั่ง 8 แห่ง: วางไทล์รับ +1 พร้อมภารกิจท่าเรือและสถานี'],
  },
  dubai: {
    nameTh: 'ดูไบ',
    badgeTh: 'มหานครกลางทะเลทราย',
    taglineTh: 'ขยายเหมืองแร่กับบ่อน้ำมัน แล้วชิงที่สร้างตึกริมอ่าว',
    featuresTh: ['วางอาคารติดแหล่งทรัพยากรของคุณ รับ +1 หรือติดครบสองชนิดรับ +3', 'เขตก่อสร้าง 4 ช่องให้สูงสุด 25 คะแนนเมื่อครองเดี่ยว', 'ท่าเรือริมขอบ 8 แห่ง: วางไทล์รับ +1 และทำภารกิจส่งออก'],
  },
};

const MAP_CHOICES = Object.keys(MAP_SUMMARIES) as MapId[];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  status,
  inviteRoomCode,
  savedPlayerName,
  playerId,
  lobby,
  publicRooms,
  onCreateRoom,
  onJoinRoom,
  onSelectClan,
  onSelectMap,
  onStartGame,
  onLeaveRoom,
  onOpenRules,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>(inviteRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState<string>(savedPlayerName);
  const [roomCodeInput, setRoomCodeInput] = useState<string>(inviteRoomCode);
  const [selectedClan, setSelectedClan] = useState<ClanColor>('red');
  const [selectedMap, setSelectedMap] = useState<MapId>('scotland');
  const [visibility, setVisibility] = useState<RoomVisibility>('private');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const inviteUrl = lobby ? new URL(`?room=${lobby.roomCode}`, window.location.href).href : '';
  const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  const connectionLabel =
    status === 'online'
      ? 'เชื่อมต่อเซิร์ฟเวอร์แล้ว'
      : status === 'connecting'
        ? 'กำลังเชื่อมต่อ...'
        : 'ขาดการเชื่อมต่อ (กำลังลองใหม่)';

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;
    onCreateRoom(playerName.trim(), selectedClan, selectedMap, visibility);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim() || !roomCodeInput.trim()) return;
    onJoinRoom(roomCodeInput.trim().toUpperCase(), playerName.trim(), selectedClan);
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      window.prompt('คัดลอกลิงก์เชิญเพื่อนด้านล่าง:', inviteUrl);
    }
  };

  const isHost = Boolean(lobby && playerId && lobby.hostId === playerId);
  const meInLobby = lobby?.players.find((p) => p.id === playerId) ?? null;

  return (
    <div className="lobby-page">
      <div className="lobby-shell">
        {/* Hero Header */}
        <header className="lobby-hero">
          <div className="lobby-brand">
            <div className="lobby-logo" aria-hidden="true">
              <Leaf size={28} />
            </div>
            <div>
              <h1 className="lobby-title">Rebirth — ฟื้นฟูแผ่นดิน</h1>
              <p className="lobby-subtitle">
                เกมกระดานวางกลยุทธ์ฟาร์มพลังงานสะอาด นิคมเมือง และปราสาทแห่งไฮแลนด์ (2–4 ผู้เล่น)
              </p>
            </div>
          </div>

          <div className="lobby-hero-actions">
            <div className="conn-pill">
              <span className={`conn-dot ${status}`} />
              {status === 'online' ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>{connectionLabel}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenRules}>
              <BookOpen size={16} />
              คู่มือและกติกา
            </button>
          </div>
        </header>

        {/* Inside an Active Lobby Room */}
        {lobby ? (
          <>
            <section className="card room-header-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
                    {lobby.visibility === 'public' ? 'ห้องสาธารณะ' : 'ห้องส่วนตัว'} · รหัสห้องสำหรับชวนเพื่อน
                  </div>
                  <div className="room-code-box" style={{ marginTop: 4 }}>
                    <span className="room-code-text">{lobby.roomCode}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyInvite}
                    >
                      {copiedInvite ? <Check size={15} /> : <Copy size={15} />}
                      {copiedInvite ? 'คัดลอกลิงก์เชิญแล้ว!' : 'คัดลอกลิงก์เชิญ'}
                    </button>
                  </div>
                  <input
                    className="input-field lobby-invite-link"
                    aria-label="ลิงก์เชิญเข้าห้อง"
                    value={inviteUrl}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  {isLocalhost && (
                    <p className="lobby-invite-help">
                      เล่นผ่าน Wi-Fi เดียวกัน ให้เปิดเกมผ่าน IP ของเครื่องเซิร์ฟเวอร์ก่อนคัดลอกลิงก์
                    </p>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-danger btn-sm" onClick={onLeaveRoom}>
                  <LogOut size={16} />
                  ออกจากห้อง
                </button>
                {isHost ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={lobby.players.length < 2 || lobby.players.length > 4}
                    onClick={onStartGame}
                  >
                    <Play size={18} />
                    เริ่มเกม ({lobby.players.length}/4 คน)
                  </button>
                ) : (
                    <span className="tag-pill tag-host" style={{ padding: '8px 14px', fontSize: '0.9rem' }}>
                    <Sparkles size={15} />
                    รอหัวหน้าห้องเริ่มเกม...
                  </span>
                )}
              </div>
            </section>

            <div className="lobby-room-grid">
              {/* Left: Players & Clan Selection */}
              <section className="card lobby-panel">
                <div className="panel-heading">
                  <Users size={20} color="var(--emerald)" />
                  <span>ผู้เล่นในห้อง ({lobby.players.length}/4)</span>
                </div>
                <p className="lobby-invite-help">ระบบสุ่มลำดับผู้เล่นทุกครั้งที่เริ่มรอบใหม่</p>

                <div className="player-lobby-list">
                  {lobby.players.map((p) => {
                    const clan = CLAN_META[p.clan];
                    const isMe = p.id === playerId;
                    return (
                      <div key={p.id} className="player-lobby-item">
                        <div className="player-lobby-left">
                          <span
                            className="clan-swatch"
                            style={{ backgroundColor: clan.color }}
                            title={clan.nameTh}
                          />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{p.name}</div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                              {clan.nameTh}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {p.isHost && (
                            <span className="tag-pill tag-host">
                              <Crown size={12} /> หัวหน้าห้อง
                            </span>
                          )}
                          {isMe && <span className="tag-pill tag-me">คุณ</span>}
                          {!p.isConnected && <span className="tag-pill tag-offline">หลุดชั่วคราว</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {lobby.players.length < 2 && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-amber-soft)',
                      color: '#7c4d04',
                      fontSize: '0.88rem',
                      fontWeight: 600,
                    }}
                  >
                    ต้องการผู้เล่นอย่างน้อย 2 คนจึงจะเริ่มเกมได้ ส่งลิงก์เชิญให้เพื่อนเลย!
                  </div>
                )}

                <div className="form-group">
                  <span className="form-label">เลือกสีตระกูลของคุณ</span>
                  <div className="clan-grid">
                    {ALL_CLANS.map((clanKey) => {
                      const meta = CLAN_META[clanKey];
                      const owner = lobby.players.find((p) => p.clan === clanKey);
                      const isMine = meInLobby?.clan === clanKey;
                      const isTakenByOther = Boolean(owner && owner.id !== playerId);

                      return (
                        <button
                          key={clanKey}
                          type="button"
                          disabled={isTakenByOther}
                          onClick={() => onSelectClan(clanKey)}
                          className={`clan-btn ${isMine ? 'selected' : ''}`}
                          style={{
                            borderColor: isMine ? meta.color : undefined,
                            backgroundColor: isMine ? meta.lightColor : undefined,
                          }}
                        >
                          <span className="clan-swatch" style={{ backgroundColor: meta.color }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{meta.nameTh}</div>
                            <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                              {isMine
                                ? 'สีของคุณ'
                                : isTakenByOther
                                  ? `เลือกโดย ${owner?.name}`
                                  : 'ว่างอยู่'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Right: Map Selector */}
              <section className="card lobby-panel">
                <div className="panel-heading">
                  <Compass size={20} color="var(--emerald)" />
                  <span>
                    เลือกแผนที่ {isHost ? '(หัวหน้าห้องเลือกได้)' : '(หัวหน้าห้องเป็นผู้เลือก)'}
                  </span>
                </div>

                <div className="map-cards">
                  {MAP_CHOICES.map((mapKey) => {
                    const info = MAP_SUMMARIES[mapKey];
                    const isSelected = lobby.mapId === mapKey;
                    return (
                      <button
                        key={mapKey}
                        type="button"
                        disabled={!isHost}
                        onClick={() => isHost && onSelectMap(mapKey)}
                        className={`map-card ${isSelected ? 'selected' : ''} ${!isHost ? 'readonly' : ''}`}
                      >
                        <img className="lobby-map-art" src={`/art/${mapKey}.jpg`} alt="" loading="lazy" />
                        <span className={`map-card-badge ${mapKey}`}>{info.badgeTh}</span>
                        <h3 style={{ fontSize: '1.08rem', fontWeight: 700 }}>{info.nameTh}</h3>
                        <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                          {info.taglineTh}
                        </p>
                        <ul className="map-feature-list">
                          {info.featuresTh.map((feat, idx) => (
                            <li key={idx}>{feat}</li>
                          ))}
                        </ul>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        ) : (
          /* Entry Screen: Create or Join Room */
          <div className="lobby-entry-grid">
            <section className="card lobby-panel">
              <div className="mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'create'}
                  className={`mode-tab ${mode === 'create' ? 'active' : ''}`}
                  onClick={() => setMode('create')}
                >
                  สร้างห้องใหม่
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'join'}
                  className={`mode-tab ${mode === 'join' ? 'active' : ''}`}
                  onClick={() => setMode('join')}
                >
                  เข้าร่วมห้องด้วยรหัส
                </button>
              </div>

              <form
                onSubmit={mode === 'create' ? handleCreateSubmit : handleJoinSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                <div className="form-group">
                  <label htmlFor="player-name-input" className="form-label">
                    ชื่อผู้เล่น
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    className="input-field"
                    maxLength={24}
                    placeholder="เช่น ต้นกล้า, อิงฟ้า, กัปตัน"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    required
                  />
                </div>

                {mode === 'join' && (
                  <div className="form-group">
                    <label htmlFor="room-code-input" className="form-label">
                      รหัสห้อง
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      className="input-field"
                      maxLength={5}
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder="เช่น AB234"
                      style={{ textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700 }}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <span className="form-label">เลือกตระกูลเริ่มต้น</span>
                  <div className="clan-grid">
                    {ALL_CLANS.map((clanKey) => {
                      const meta = CLAN_META[clanKey];
                      const active = selectedClan === clanKey;
                      return (
                        <button
                          key={clanKey}
                          type="button"
                          onClick={() => setSelectedClan(clanKey)}
                          className={`clan-btn ${active ? 'selected' : ''}`}
                          style={{
                            borderColor: active ? meta.color : undefined,
                            backgroundColor: active ? meta.lightColor : undefined,
                          }}
                        >
                          <span className="clan-swatch" style={{ backgroundColor: meta.color }} />
                          <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{meta.nameTh}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {mode === 'create' && (
                  <div className="form-group">
                    <label htmlFor="room-visibility" className="form-label">การเข้าห้อง</label>
                    <select
                      id="room-visibility"
                      className="input-field"
                      value={visibility}
                      onChange={(event) => setVisibility(event.target.value === 'public' ? 'public' : 'private')}
                    >
                      <option value="private">ส่วนตัว · เข้าด้วยรหัสหรือลิงก์</option>
                      <option value="public">สาธารณะ · แสดงในรายการห้อง</option>
                    </select>
                  </div>
                )}

                {mode === 'create' && (
                  <div className="form-group">
                    <span className="form-label">เลือกแผนที่เริ่มต้น (เปลี่ยนได้ในห้อง)</span>
                    <div className="map-cards">
                      {MAP_CHOICES.map((mapKey) => {
                        const info = MAP_SUMMARIES[mapKey];
                        const active = selectedMap === mapKey;
                        return (
                          <button
                            key={mapKey}
                            type="button"
                            onClick={() => setSelectedMap(mapKey)}
                            className={`map-card ${active ? 'selected' : ''}`}
                          >
                            <span className={`map-card-badge ${mapKey}`}>{info.badgeTh}</span>
                            <strong style={{ fontSize: '1rem' }}>{info.nameTh}</strong>
                            <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                              {info.taglineTh}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={
                    status !== 'online' ||
                    !playerName.trim() ||
                    (mode === 'join' && !roomCodeInput.trim())
                  }
                  style={{ marginTop: 4 }}
                >
                  <PlusCircle size={18} />
                  {mode === 'create' ? 'สร้างห้องเล่นเกม' : 'เข้าร่วมห้อง'}
                </button>
              </form>
            </section>

            {/* Right Info Panel: Comparing Scotland & Ireland */}
            <aside className="card lobby-panel">
              <section aria-labelledby="public-rooms-heading" className="public-room-list">
                <h2 id="public-rooms-heading" className="panel-heading">ห้องสาธารณะ</h2>
                {publicRooms === null ? (
                  <p>{status === 'online' ? 'กำลังโหลดรายการห้อง…' : 'รอเชื่อมต่อเซิร์ฟเวอร์เพื่อดูห้อง'}</p>
                ) : publicRooms.length === 0 ? (
                  <p>ยังไม่มีห้องสาธารณะที่เปิดรับผู้เล่น</p>
                ) : (
                  publicRooms.map((room) => (
                    <div key={room.roomCode} className="public-room-row">
                      <div>
                        <strong>ห้องของ {room.hostName}</strong>
                        <div>{MAP_SUMMARIES[room.mapId].nameTh} · {room.playerCount}/4 คน</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        aria-label={`เข้าร่วมห้องของ ${room.hostName}`}
                        onClick={() => {
                          if (!playerName.trim()) {
                            setMode('join');
                            setRoomCodeInput(room.roomCode);
                            document.getElementById('player-name-input')?.focus();
                            return;
                          }
                          onJoinRoom(room.roomCode, playerName.trim(), selectedClan);
                        }}
                      >
                        เข้าร่วม
                      </button>
                    </div>
                  ))
                )}
              </section>
              <div className="panel-heading">
                <Shield size={20} color="var(--emerald)" />
                <span>แผนที่และจุดเด่น</span>
              </div>

              {MAP_CHOICES.map((mapKey) => {
                const info = MAP_SUMMARIES[mapKey];
                return (
                  <div
                    key={mapKey}
                    style={{
                      padding: 14,
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-warm)',
                      background: '#fffdf8',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <img className="lobby-map-art" src={`/art/${mapKey}.jpg`} alt="" loading="lazy" />
                    <span className={`map-card-badge ${mapKey}`}>{info.badgeTh}</span>
                    <h3 style={{ fontSize: '1.04rem', fontWeight: 700 }}>{info.nameTh}</h3>
                    <ul className="map-feature-list">
                      {info.featuresTh.map((feat, idx) => (
                        <li key={idx}>{feat}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
