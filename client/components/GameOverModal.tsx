import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { CLAN_META, getTileLabelsTh } from '../../shared/types';
import type { GameOverSummary, InGameScoreCategory, MapId, SanitizedGameState } from '../../shared/types';

interface GameOverModalProps {
  isOpen: boolean;
  gameState: SanitizedGameState;
  summary: GameOverSummary;
  isHost: boolean;
  onRematch: () => void;
  onReturnToLobby: () => void;
  onClose?: () => void;
}

const MAP_TITLE_TH: Record<MapId, string> = {
  scotland: 'สกอตแลนด์',
  ireland: 'ไอร์แลนด์',
  thailand: 'ไทย · ลุ่มน้ำเจ้าพระยา',
  iceland: 'ไอซ์แลนด์ · วงแหวนภูเขาไฟ',
  dubai: 'ดูไบ · มหานครกลางทะเลทราย',
};

export const GameOverModal: React.FC<GameOverModalProps> = ({
  isOpen,
  gameState,
  summary,
  isHost,
  onRematch,
  onReturnToLobby,
  onClose,
}) => {
  if (!isOpen) return null;

  const pointsByPlayer = new Map<string, Partial<Record<InGameScoreCategory, number>>>();
  for (const entry of gameState.actionLog) {
    for (const { playerId, category, points } of entry.scoreAwards ?? []) {
      const totals = pointsByPlayer.get(playerId) ?? {};
      totals[category] = (totals[category] ?? 0) + points;
      pointsByPlayer.set(playerId, totals);
    }
  }
  const usesSecretMissions = gameState.mapId !== 'ireland';
  const tileLabels = getTileLabelsTh(gameState.mapId);
  const unfinishedAreaLabel = gameState.mapId === 'dubai' ? 'เขตก่อสร้างที่ยังไม่เต็ม' : 'ชุมชนที่ยังไม่เต็ม';
  const inGameCategories: Array<[InGameScoreCategory, string]> = [
    ['food', tileLabels.food],
    ['energy', tileLabels.energy],
    ['settlement', gameState.mapId === 'dubai' ? 'เขตก่อสร้างที่วางครบ' : 'ชุมชนที่วางครบ'],
    ['coastal', usesSecretMissions ? 'โบนัสท่าเรือ' : 'โบนัสนอกชายฝั่ง'],
  ];
  if (!usesSecretMissions) {
    inGameCategories.push(
      ['publicMission', 'ภารกิจสาธารณะ'],
      ['roundTower', 'โบนัสหอคอยกลมที่รับทันที'],
    );
  }

  if (gameState.mapId === 'thailand' || gameState.mapId === 'iceland' || gameState.mapId === 'dubai') {
    inGameCategories.push(['mapBonus', 'โบนัสการวางเฉพาะแผนที่']);
  }

  const winners = summary.standings.filter((s) => summary.winnerIds.includes(s.playerId));
  const winnerText =
    winners.length > 0
      ? winners.map((w) => w.playerName).join(' และ ')
      : summary.standings[0]?.playerName ?? '';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="สรุปผลคะแนนจบเกม">
      <div className="modal-dialog" style={{ width: 'min(980px, 100%)' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={24} color="var(--amber)" />
            <div>
              <h2 style={{ fontSize: '1.22rem', fontWeight: 700 }}>
                จบเกมแล้ว! — แผนที่{MAP_TITLE_TH[gameState.mapId]}
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                สรุปคะแนนทั้งหมดจากระหว่างเกม ปราสาท ภารกิจ และโบนัสจบเกม
              </p>
            </div>
          </div>
          {onClose && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              ดูกระดานต่อ
            </button>
          )}
        </div>

        <div className="modal-body">
          {/* Winner Banner */}
          <div className="winner-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #e3a233, #c78620)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Crown size={26} />
              </div>
              <div>
                <div style={{ fontSize: '0.84rem', color: '#7c4d04', fontWeight: 700 }}>
                  {summary.isSharedVictory ? 'ผู้ชนะร่วมกัน' : 'ผู้ชนะเลิศแห่งการฟื้นฟูแผ่นดิน'}
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700, fontFamily: 'var(--font-display)' }}>
                  {winnerText}
                </div>
              </div>
            </div>

            {summary.tieBreakerUsedTh && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(255, 255, 255, 0.85)',
                  border: '1px solid #d5b46e',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  color: '#6e4504',
                }}
              >
                <strong>เกณฑ์ตัดสินเสมอ:</strong> {summary.tieBreakerUsedTh}
              </div>
            )}
          </div>

          {/* Score Breakdown Table */}
          <div className="card score-table-wrap">
            <table className="score-table">
              <thead>
                <tr>
                  <th>อันดับ</th>
                  <th>ผู้เล่น / ตระกูล</th>
                  <th>คะแนนระหว่างเกม</th>
                  <th>{unfinishedAreaLabel}</th>
                  <th>ปราสาท</th>
                  {gameState.mapId !== 'ireland' ? <th>ภารกิจลับ</th> : <th>โบนัสหอคอยกลม</th>}
                  <th>คะแนนสุทธิ</th>
                </tr>
              </thead>
              <tbody>
                {summary.standings.map((row) => {
                  const clan = CLAN_META[row.clan];
                  const isWinner = summary.winnerIds.includes(row.playerId);
                  return (
                    <tr key={row.playerId} className={isWinner ? 'winner-row' : undefined}>
                      <td>
                        <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem' }}>
                          #{row.rank}
                        </strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="clan-swatch" style={{ backgroundColor: clan.color }} />
                          <div>
                            <div style={{ fontWeight: 700 }}>
                              {row.playerName} {isWinner && '🏆'}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                              {clan.nameTh}
                              {row.tieBreakerNoteTh ? ` • ${row.tieBreakerNoteTh}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{row.inGameScore}</td>
                      <td>{row.incompleteSettlementScore}</td>
                      <td>
                        {row.castleScore}{' '}
                        <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                          ({row.castleCount} แห่ง)
                        </span>
                      </td>
                      <td>
                        {gameState.mapId !== 'ireland'
                          ? row.secretMissionScore
                          : row.roundTowerEndgameScore}
                      </td>
                      <td>
                        <strong
                          style={{
                            fontSize: '1.12rem',
                            color: 'var(--emerald)',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          {row.totalScore}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <section aria-labelledby="final-score-details">
            <h3 id="final-score-details">คะแนนของแต่ละคนมาจากไหน</h3>
            <div className="rules-grid final-score-grid">
              {summary.standings.map((row) => {
                const totals = pointsByPlayer.get(row.playerId) ?? {};
                const categorized = Object.values(totals).reduce((sum, points) => sum + points, 0);
                return (
                  <article className="rule-box" key={row.playerId}>
                    <h4>{row.playerName}</h4>
                    <dl className="final-score-lines">
                      {inGameCategories.map(([category, label]) => (
                        <React.Fragment key={category}>
                          <dt>{label}</dt><dd>{totals[category] ?? 0}</dd>
                        </React.Fragment>
                      ))}
                      {categorized !== row.inGameScore && (
                        <><dt>คะแนนระหว่างเกมที่ไม่มีรายละเอียด</dt><dd>{row.inGameScore - categorized}</dd></>
                      )}
                      <dt className="score-subtotal">รวมระหว่างเล่น</dt>
                      <dd className="score-subtotal">{row.inGameScore}</dd>
                      <dt>{unfinishedAreaLabel}</dt><dd>+{row.incompleteSettlementScore}</dd>
                      <dt>ปราสาท ({row.castleCount} แห่ง)</dt><dd>+{row.castleScore}</dd>
                      <dt>{usesSecretMissions ? 'ภารกิจลับ' : 'โบนัสหอคอยกลมตอนจบ'}</dt>
                      <dd>+{usesSecretMissions ? row.secretMissionScore : row.roundTowerEndgameScore}</dd>
                      <dt className="score-subtotal">คะแนนสุทธิ</dt>
                      <dd className="score-subtotal">{row.totalScore}</dd>
                    </dl>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Reveal Scotland Secret Missions or Ireland Round Tower Endgame Details */}
          {gameState.mapId !== 'ireland' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--emerald)" />
                เปิดเผยภารกิจลับของทุกตระกูล
              </h3>
              <div className="rules-grid">
                {summary.standings.map((row) => {
                  const clan = CLAN_META[row.clan];
                  return (
                    <div key={row.playerId} className="rule-box">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="clan-swatch" style={{ backgroundColor: clan.color, width: 16, height: 16 }} />
                          <strong>{row.playerName}</strong>
                        </div>
                        <span className="mission-pts">+{row.secretMissionScore} แต้ม</span>
                      </div>

                      {row.secretMissionDetails.length === 0 ? (
                        <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                          ไม่มีการ์ดภารกิจลับ
                        </p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                          {row.secretMissionDetails.map((d) => (
                            <div
                              key={d.mission.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '6px 8px',
                                borderRadius: 8,
                                background: d.completed ? '#eef9f2' : '#f9f6ee',
                                border: `1px solid ${d.completed ? '#96c7a7' : 'var(--border-warm)'}`,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                                {d.completed ? (
                                  <CheckCircle2 size={15} color="#1f7a4c" style={{ marginTop: 2, flexShrink: 0 }} />
                                ) : (
                                  <XCircle size={15} color="#9aa49c" style={{ marginTop: 2, flexShrink: 0 }} />
                                )}
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{d.mission.titleTh}</div>
                                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                                    {d.mission.descriptionTh}
                                  </div>
                                </div>
                              </div>
                              <span style={{ fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                                {d.completed ? `+${d.points}` : '0'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {gameState.mapId === 'ireland' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--emerald)" />
                โบนัสโทเคนหอคอยกลมตอนจบเกม
              </h3>
              <div className="rules-grid">
                {summary.standings.map((row) => {
                  const clan = CLAN_META[row.clan];
                  return (
                    <div key={row.playerId} className="rule-box">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="clan-swatch" style={{ backgroundColor: clan.color, width: 16, height: 16 }} />
                          <strong>{row.playerName}</strong>
                        </div>
                        <span className="mission-pts">+{row.roundTowerEndgameScore} แต้ม</span>
                      </div>
                      {row.roundTowerDetails.length === 0 ? (
                        <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                          ไม่มีโบนัสจบเกมจากหอคอยกลม
                        </p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                          {row.roundTowerDetails.map((d) => (
                            <div
                              key={d.token.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '6px 8px',
                                borderRadius: 8,
                                background: '#fbf7ec',
                                border: '1px solid var(--border-warm)',
                                fontSize: '0.84rem',
                              }}
                            >
                              <span>{d.token.titleTh}</span>
                              <strong>+{d.points}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {isHost ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onReturnToLobby}>
                <ArrowLeft size={16} />
                กลับห้องล็อบบี้ (เปลี่ยนแผนที่ได้)
              </button>
              <button type="button" className="btn btn-primary" onClick={onRematch}>
                <RotateCcw size={16} />
                เล่นอีกรอบ
              </button>
            </>
          ) : (
            <span style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
              รอหัวหน้าห้องเลือกว่าจะเล่นอีกรอบหรือกลับล็อบบี้...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
