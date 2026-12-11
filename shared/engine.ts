import {
  IRELAND_PUBLIC_MISSIONS,
  IRELAND_ROUND_TOWER_TOKENS,
  getSecretMissionDeck,
} from './cards';
import {
  getAllConnectedComponents,
  getConnectedComponent,
  getNeighborSpaceIds,
  getPlayerLargestNetworkSize,
  maxTargetsConnectedByPlayer,
} from './hex';
import { getBoardMap } from './maps';
import { getExpansionBonuses } from './expansionBonuses';
import type {
  ActionLogEntry,
  BoardMap,
  CastleChangePreview,
  CastleState,
  CathedralState,
  ClanColor,
  FinalPlayerScore,
  InGameScoreAward,
  GameOverSummary,
  GameState,
  HexSpace,
  MapId,
  MissionCondition,
  MissionProgress,
  MovePreview,
  PlacedTile,
  PlayerState,
  PublicMissionCard,
  RoundTowerState,
  RoundTowerToken,
  SanitizedGameState,
  SanitizedPlayerState,
  SecretMissionCard,
  SettlementAwardPreview,
  SettlementGroup,
  Tile,
} from './types';
import { CLAN_META, getTileLabelsTh } from './types';

export interface CreateGameOptions {
  roomCode: string;
  mapId: MapId;
  players: Array<{ id: string; name: string; clan: ClanColor }>;
  seed?: number;
  rng?: () => number;
  randomizePlayerOrder?: boolean;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getSpaceMap(boardMap: BoardMap): Map<string, HexSpace> {
  const map = new Map<string, HexSpace>();
  for (const sp of boardMap.spaces) {
    map.set(sp.id, sp);
  }
  return map;
}

function buildStandard36Tiles(playerId: string): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 1; i <= 12; i++) {
    tiles.push({ id: `${playerId}_food_${i}`, kind: 'food', value: 1 });
  }
  for (let i = 1; i <= 12; i++) {
    tiles.push({ id: `${playerId}_energy_${i}`, kind: 'energy', value: 1 });
  }
  for (const val of [1, 2, 3, 4]) {
    for (let copy = 1; copy <= 3; copy++) {
      tiles.push({
        id: `${playerId}_settlement_${val}_${copy}`,
        kind: 'settlement',
        value: val,
      });
    }
  }
  return tiles;
}

function preparePlayerTiles(
  playerId: string,
  playerCount: number,
  rng: () => number
): { handTile: Tile | null; tileBag: Tile[]; removedTilesCount: number } {
  const allTiles = buildStandard36Tiles(playerId);

  let remaining: Tile[];
  let removedTilesCount: number;

  if (playerCount === 2) {
    const shuffled = shuffle(allTiles, rng);
    remaining = shuffled.slice(2);
    removedTilesCount = 2;
  } else {
    // 3P or 4P: remove 3 food, 3 energy, and 1 each of settlement 2, 3, 4 => 27 tiles
    let foodToRemove = 3;
    let energyToRemove = 3;
    const settlementToRemove = new Set<number>([2, 3, 4]);

    remaining = [];
    for (const tile of allTiles) {
      if (tile.kind === 'food' && foodToRemove > 0) {
        foodToRemove--;
        continue;
      }
      if (tile.kind === 'energy' && energyToRemove > 0) {
        energyToRemove--;
        continue;
      }
      if (tile.kind === 'settlement' && settlementToRemove.has(tile.value)) {
        settlementToRemove.delete(tile.value);
        continue;
      }
      remaining.push(tile);
    }
    remaining = shuffle(remaining, rng);
    removedTilesCount = 9;
  }

  const handTile = remaining.shift() ?? null;
  return {
    handTile,
    tileBag: remaining,
    removedTilesCount,
  };
}

export function createInitialGameState(options: CreateGameOptions): GameState {
  const { roomCode, mapId, players: inputPlayers } = options;
  if (inputPlayers.length < 2 || inputPlayers.length > 4) {
    throw new Error('จำนวนผู้เล่นต้องอยู่ระหว่าง 2 ถึง 4 คน');
  }

  const rng =
    options.rng ?? (options.seed !== undefined ? createSeededRng(options.seed) : Math.random);
  const boardMap = getBoardMap(mapId);

  const blockedSpaceIds =
    inputPlayers.length < 4
      ? boardMap.spaces.filter((s) => s.blockedIn23P).map((s) => s.id)
      : [];

  const castles: Record<string, CastleState> = {};
  for (const sp of boardMap.spaces) {
    if (sp.terrain === 'castle' && sp.castleId) {
      castles[sp.castleId] = {
        id: sp.castleId,
        spaceId: sp.id,
        nameTh: sp.nameTh ?? sp.castleId,
        controllerId: null,
        controllerClan: null,
        points: 5,
      };
    }
  }

  const cathedrals: Record<string, CathedralState> = {};
  if (mapId !== 'ireland') {
    for (const sp of boardMap.spaces) {
      if (sp.terrain === 'cathedral' && sp.cathedralId) {
        cathedrals[sp.cathedralId] = {
          id: sp.cathedralId,
          spaceId: sp.id,
          nameTh: sp.nameTh ?? sp.cathedralId,
          claimedByPlayerId: null,
          claimedByClan: null,
        };
      }
    }
  }

  const secretMissionDeck = shuffle(getSecretMissionDeck(mapId), rng);

  const roundTowers: Record<string, RoundTowerState> = {};
  let publicMissions: PublicMissionCard[] = [];
  if (mapId === 'ireland') {
    const drawnTokens = shuffle(IRELAND_ROUND_TOWER_TOKENS, rng).slice(0, 8);
    let tokenIdx = 0;
    for (const sp of boardMap.spaces) {
      if (sp.terrain === 'round_tower' && sp.roundTowerId) {
        const token = drawnTokens[tokenIdx++];
        roundTowers[sp.roundTowerId] = {
          id: sp.roundTowerId,
          spaceId: sp.id,
          nameTh: sp.nameTh ?? sp.roundTowerId,
          token,
          claimedByPlayerId: null,
          claimedByClan: null,
        };
      }
    }

    publicMissions = shuffle(IRELAND_PUBLIC_MISSIONS, rng)
      .slice(0, 8)
      .map((m) => ({
        ...m,
        claimedFirstByPlayerId: null,
        claimedSecondByPlayerIds: [],
      }));
  }

  const players: Record<string, PlayerState> = {};
  const playerOrder: string[] = [];
  const orderedPlayers = options.randomizePlayerOrder ? shuffle(inputPlayers, rng) : inputPlayers;

  orderedPlayers.forEach((p, idx) => {
    const { handTile, tileBag, removedTilesCount } = preparePlayerTiles(
      p.id,
      inputPlayers.length,
      rng
    );
    const initialMissions: SecretMissionCard[] = [];
    if (secretMissionDeck.length > 0) {
      initialMissions.push(secretMissionDeck.shift()!);
    }

    players[p.id] = {
      id: p.id,
      name: p.name,
      clan: p.clan,
      seatIndex: idx,
      score: 0,
      handTile,
      tileBag,
      remainingTilesCount: tileBag.length + (handTile ? 1 : 0),
      removedTilesCount,
      secretMissions: initialMissions,
      roundTowerTokens: [],
      isConnected: true,
    };
    playerOrder.push(p.id);
  });

  return {
    roomCode,
    mapId,
    phase: 'playing',
    turnNumber: 1,
    activePlayerIndex: 0,
    playerOrder,
    players,
    boardPlacements: {},
    castles,
    cathedrals,
    roundTowers,
    publicMissions,
    secretMissionDeck,
    blockedSpaceIds,
    actionLog: [],
  };
}

export function isSpacePlayableForTile(
  space: HexSpace,
  tile: Tile,
  blockedSet: ReadonlySet<string>,
  placements: Record<string, PlacedTile>
): { ok: boolean; reasonTh?: string } {
  if (blockedSet.has(space.id)) {
    return { ok: false, reasonTh: 'ช่องนี้ถูกปิดกั้นในเกม 2–3 ผู้เล่น' };
  }
  if (space.isLandmark || space.terrain === 'castle' || space.terrain === 'cathedral' || space.terrain === 'round_tower') {
    return { ok: false, reasonTh: 'ไม่สามารถวางแผ่นกระเบื้องทับสถานที่สำคัญได้' };
  }
  if (placements[space.id]) {
    return { ok: false, reasonTh: 'ช่องนี้มีแผ่นกระเบื้องวางอยู่แล้ว' };
  }
  if (tile.kind === 'food') {
    if (space.terrain === 'food' || space.terrain === 'blank') {
      return { ok: true };
    }
    return { ok: false, reasonTh: 'แผ่นฟาร์มอาหารวางได้เฉพาะช่องฟาร์มอาหารหรือทุ่งโล่ง' };
  }
  if (tile.kind === 'energy') {
    if (space.terrain === 'energy' || space.terrain === 'blank') {
      return { ok: true };
    }
    return { ok: false, reasonTh: 'แผ่นฟาร์มพลังงานวางได้เฉพาะช่องพลังงานหรือทุ่งโล่ง' };
  }
  if (tile.kind === 'settlement') {
    if (space.terrain === 'settlement') {
      return { ok: true };
    }
    return { ok: false, reasonTh: 'แผ่นชุมชนวางได้เฉพาะช่องเขตชุมชนเท่านั้น' };
  }
  return { ok: false, reasonTh: 'ประเภทแผ่นกระเบื้องไม่ถูกต้อง' };
}

export function getLegalSpaces(
  state: GameState | SanitizedGameState,
  playerId: string
): string[] {
  if (state.phase !== 'playing') return [];
  const player = state.players[playerId];
  if (!player || !player.handTile) return [];

  const boardMap = getBoardMap(state.mapId);
  const blockedSet = new Set(state.blockedSpaceIds);
  const legal: string[] = [];

  for (const space of boardMap.spaces) {
    const check = isSpacePlayableForTile(space, player.handTile, blockedSet, state.boardPlacements);
    if (check.ok) {
      legal.push(space.id);
    }
  }
  return legal;
}

function evaluateSettlementCompletion(
  group: SettlementGroup,
  placements: Record<string, PlacedTile>,
  playerOrder: string[],
  completingPlayerIndex: number,
  players: Record<string, { clan: ClanColor }>
): SettlementAwardPreview | null {
  const isFull = group.spaceIds.every((id) => Boolean(placements[id]));
  if (!isFull) return null;

  const influenceByPlayer = new Map<string, number>();
  for (const sid of group.spaceIds) {
    const placed = placements[sid];
    if (!placed) return null;
    influenceByPlayer.set(
      placed.ownerId,
      (influenceByPlayer.get(placed.ownerId) ?? 0) + placed.tile.value
    );
  }

  const participants = Array.from(influenceByPlayer.keys());
  if (participants.length === 1) {
    const soloId = participants[0];
    const soloPoints =
      group.size === 1 ? (influenceByPlayer.get(soloId) ?? 0) : group.soloBonus;
    return {
      groupId: group.id,
      groupNameTh: group.nameTh,
      awards: [
        {
          playerId: soloId,
          clan: players[soloId].clan,
          points: soloPoints,
          isSolo: true,
        },
      ],
    };
  }

  const totalPlayers = playerOrder.length;
  const tieOrder = (pid: string): number => {
    const seat = playerOrder.indexOf(pid);
    const diff = (seat - completingPlayerIndex + totalPlayers) % totalPlayers;
    // Completing player has diff === 0 -> worst tie order (totalPlayers).
    // Next player clockwise has diff === 1 -> best tie order (1).
    return diff === 0 ? totalPlayers : diff;
  };

  participants.sort((a, b) => {
    const infDiff = (influenceByPlayer.get(b) ?? 0) - (influenceByPlayer.get(a) ?? 0);
    if (infDiff !== 0) return infDiff;
    return tieOrder(a) - tieOrder(b);
  });

  const awards: SettlementAwardPreview['awards'] = [];
  for (let i = 0; i < Math.min(participants.length, group.payouts.length); i++) {
    const pid = participants[i];
    const pts = group.payouts[i];
    if (pts > 0) {
      awards.push({
        playerId: pid,
        clan: players[pid].clan,
        points: pts,
        isSolo: false,
      });
    }
  }

  return {
    groupId: group.id,
    groupNameTh: group.nameTh,
    awards,
  };
}

function computeCastleController(
  castle: CastleState,
  spaceById: Map<string, HexSpace>,
  placements: Record<string, PlacedTile>,
  activePlayerId: string,
  playerOrder: string[]
): { controllerId: string | null; controllerClan: ClanColor | null } {
  const neighbors = getNeighborSpaceIds(castle.spaceId, spaceById);
  const totalByPlayer = new Map<string, number>();
  const farmsByPlayer = new Map<string, number>();
  const clanByPlayer = new Map<string, ClanColor>();

  for (const nid of neighbors) {
    const placed = placements[nid];
    if (!placed) continue;
    totalByPlayer.set(placed.ownerId, (totalByPlayer.get(placed.ownerId) ?? 0) + 1);
    if (placed.tile.kind === 'food' || placed.tile.kind === 'energy') {
      farmsByPlayer.set(placed.ownerId, (farmsByPlayer.get(placed.ownerId) ?? 0) + 1);
    }
    clanByPlayer.set(placed.ownerId, placed.clan);
  }

  const contenders = Array.from(totalByPlayer.keys());
  if (contenders.length === 0) {
    return { controllerId: null, controllerClan: null };
  }

  const activeIdx = playerOrder.indexOf(activePlayerId);
  const totalPlayers = playerOrder.length;
  const nonActiveTieOrder = (pid: string): number => {
    if (pid === activePlayerId) return totalPlayers + 1;
    if (pid === castle.controllerId) return 0; // Existing non-active controller keeps tie over challenger
    const seat = playerOrder.indexOf(pid);
    return ((seat - activeIdx + totalPlayers) % totalPlayers) || totalPlayers;
  };

  contenders.sort((a, b) => {
    const totalDiff = (totalByPlayer.get(b) ?? 0) - (totalByPlayer.get(a) ?? 0);
    if (totalDiff !== 0) return totalDiff;
    const farmDiff = (farmsByPlayer.get(b) ?? 0) - (farmsByPlayer.get(a) ?? 0);
    if (farmDiff !== 0) return farmDiff;
    return nonActiveTieOrder(a) - nonActiveTieOrder(b);
  });

  const winnerId = contenders[0];
  return {
    controllerId: winnerId,
    controllerClan: clanByPlayer.get(winnerId) ?? null,
  };
}

export function evaluateMissionCondition(
  condition: MissionCondition,
  state: Pick<
    GameState,
    'mapId' | 'boardPlacements' | 'castles' | 'cathedrals' | 'roundTowers' | 'players'
  >,
  playerId: string
): { current: number; target: number; completed: boolean } {
  const boardMap = getBoardMap(state.mapId);
  const spaceById = getSpaceMap(boardMap);
  const placements = state.boardPlacements;

  switch (condition.type) {
    case 'control_castles': {
      const current = Object.values(state.castles).filter(
        (c) => c.controllerId === playerId
      ).length;
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'control_specific_castles': {
      const current = condition.castleIds.filter(
        (cid) => state.castles[cid]?.controllerId === playerId
      ).length;
      const target = condition.castleIds.length;
      return { current, target, completed: current >= target };
    }
    case 'adjacent_castles': {
      let current = 0;
      for (const castle of Object.values(state.castles)) {
        const adj = getNeighborSpaceIds(castle.spaceId, spaceById).some(
          (nid) => placements[nid]?.ownerId === playerId
        );
        if (adj) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'adjacent_cathedrals': {
      let current = 0;
      for (const cath of Object.values(state.cathedrals)) {
        const adj = getNeighborSpaceIds(cath.spaceId, spaceById).some(
          (nid) => placements[nid]?.ownerId === playerId
        );
        if (adj) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'adjacent_round_towers': {
      let current = 0;
      for (const rt of Object.values(state.roundTowers)) {
        const adj = getNeighborSpaceIds(rt.spaceId, spaceById).some(
          (nid) => placements[nid]?.ownerId === playerId
        );
        if (adj) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'round_towers_claimed': {
      const current = Object.values(state.roundTowers).filter(
        (rt) => rt.claimedByPlayerId === playerId
      ).length;
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'farm_cluster_size': {
      const matchingIds = Object.keys(placements).filter((sid) => {
        const p = placements[sid];
        if (!p || p.ownerId !== playerId) return false;
        if (condition.kind === 'any') {
          return p.tile.kind === 'food' || p.tile.kind === 'energy';
        }
        return p.tile.kind === condition.kind;
      });
      const comps = getAllConnectedComponents(matchingIds, spaceById, (id) => {
        const p = placements[id];
        if (!p || p.ownerId !== playerId) return false;
        if (condition.kind === 'any') {
          return p.tile.kind === 'food' || p.tile.kind === 'energy';
        }
        return p.tile.kind === condition.kind;
      });
      const current = comps.reduce((max, c) => Math.max(max, c.length), 0);
      return { current, target: condition.minSize, completed: current >= condition.minSize };
    }
    case 'farm_cluster_count': {
      const matchingIds = Object.keys(placements).filter((sid) => {
        const p = placements[sid];
        if (!p || p.ownerId !== playerId) return false;
        if (condition.kind === 'any') {
          return p.tile.kind === 'food' || p.tile.kind === 'energy';
        }
        return p.tile.kind === condition.kind;
      });
      const comps = getAllConnectedComponents(matchingIds, spaceById, (id) => {
        const p = placements[id];
        if (!p || p.ownerId !== playerId) return false;
        if (condition.kind === 'any') {
          return p.tile.kind === 'food' || p.tile.kind === 'energy';
        }
        return p.tile.kind === condition.kind;
      });
      const current = comps.filter((c) => c.length >= condition.minSize).length;
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'total_tiles_kind': {
      const current = Object.values(placements).filter(
        (p) => p.ownerId === playerId && p.tile.kind === condition.kind
      ).length;
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'balanced_farms': {
      let foodCount = 0;
      let energyCount = 0;
      for (const p of Object.values(placements)) {
        if (p.ownerId !== playerId) continue;
        if (p.tile.kind === 'food') foodCount++;
        if (p.tile.kind === 'energy') energyCount++;
      }
      const current = Math.min(foodCount, energyCount);
      return { current, target: condition.eachCount, completed: current >= condition.eachCount };
    }
    case 'geothermal_tiles':
    case 'port_or_offshore_tiles': {
      let current = 0;
      for (const [sid, p] of Object.entries(placements)) {
        if (p.ownerId !== playerId) continue;
        const sp = spaceById.get(sid);
        if (condition.type === 'geothermal_tiles' ? sp?.isGeothermal : sp?.isPort || sp?.isOffshore) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'connected_network_size': {
      const current = getPlayerLargestNetworkSize(spaceById, placements, playerId);
      return { current, target: condition.minSize, completed: current >= condition.minSize };
    }
    case 'connect_spaces': {
      const ownedSpaces = Object.keys(placements).filter((id) => placements[id].ownerId === playerId);
      const targets = new Set(condition.spaceIds);
      const networks = getAllConnectedComponents(ownedSpaces, spaceById, (id) => placements[id]?.ownerId === playerId);
      const current = networks.reduce((best, network) => Math.max(
        best, network.filter((id) => targets.has(id)).length
      ), 0);
      return { current, target: targets.size, completed: current === targets.size };
    }
    case 'settlement_sole_control': {
      let current = 0;
      for (const group of boardMap.settlementGroups) {
        const full = group.spaceIds.every((id) => Boolean(placements[id]));
        if (!full) continue;
        const allMine = group.spaceIds.every((id) => placements[id]?.ownerId === playerId);
        if (allMine) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'settlement_participated': {
      let current = 0;
      for (const group of boardMap.settlementGroups) {
        const full = group.spaceIds.every((id) => Boolean(placements[id]));
        if (!full) continue;
        const hasMine = group.spaceIds.some((id) => placements[id]?.ownerId === playerId);
        if (hasMine) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'settlement_large_participated': {
      let current = 0;
      for (const group of boardMap.settlementGroups) {
        if (group.size < condition.minGroupSize) continue;
        const full = group.spaceIds.every((id) => Boolean(placements[id]));
        if (!full) continue;
        const hasMine = group.spaceIds.some((id) => placements[id]?.ownerId === playerId);
        if (hasMine) current++;
      }
      return { current, target: condition.count, completed: current >= condition.count };
    }
    case 'adjacent_to_space': {
      const current = getNeighborSpaceIds(condition.spaceId, spaceById).filter(
        (nid) => placements[nid]?.ownerId === playerId
      ).length;
      return { current, target: condition.minTiles, completed: current >= condition.minTiles };
    }
    case 'connect_castles': {
      const castleSpaceIds = Object.values(state.castles).map((c) => c.spaceId);
      const current = maxTargetsConnectedByPlayer(
        castleSpaceIds,
        spaceById,
        placements,
        playerId
      );
      return { current, target: condition.count, completed: current >= condition.count };
    }
  }
}

export function getMissionProgress(
  mission: SecretMissionCard | PublicMissionCard,
  state: GameState | SanitizedGameState,
  playerId: string
): MissionProgress {
  const res = evaluateMissionCondition(mission.condition, state as GameState, playerId);
  const labelTh = res.completed
    ? `สำเร็จแล้ว (${res.current}/${res.target})`
    : `ความคืบหน้า ${Math.min(res.current, res.target)}/${res.target}`;
  return {
    missionId: mission.id,
    current: res.current,
    target: res.target,
    completed: res.completed,
    labelTh,
  };
}

export function previewMove(
  state: GameState | SanitizedGameState,
  playerId: string,
  spaceId: string
): MovePreview {
  const player = state.players[playerId];
  const fallbackTile: Tile = player?.handTile ?? {
    id: 'none',
    kind: 'food',
    value: 1,
  };

  if (state.phase !== 'playing') {
    return {
      spaceId,
      tile: fallbackTile,
      isLegal: false,
      reasonTh: 'เกมจบแล้ว',
      immediatePoints: 0,
      farmClusterPoints: 0,
      farmClusterSpaceIds: [],
      portOrOffshorePoints: 0,
      settlementCompletions: [],
      castleChanges: [],
      publicMissionsClaimed: [],
      totalPointsForActivePlayer: 0,
      highlightsSpaceIds: [],
    };
  }

  const activePlayerId = state.playerOrder[state.activePlayerIndex];
  if (playerId !== activePlayerId) {
    return {
      spaceId,
      tile: fallbackTile,
      isLegal: false,
      reasonTh: 'ยังไม่ถึงตาของคุณ',
      immediatePoints: 0,
      farmClusterPoints: 0,
      farmClusterSpaceIds: [],
      portOrOffshorePoints: 0,
      settlementCompletions: [],
      castleChanges: [],
      publicMissionsClaimed: [],
      totalPointsForActivePlayer: 0,
      highlightsSpaceIds: [],
    };
  }

  if (!player?.handTile) {
    return {
      spaceId,
      tile: fallbackTile,
      isLegal: false,
      reasonTh: 'ไม่มีแผ่นกระเบื้องเหลือในมือ',
      immediatePoints: 0,
      farmClusterPoints: 0,
      farmClusterSpaceIds: [],
      portOrOffshorePoints: 0,
      settlementCompletions: [],
      castleChanges: [],
      publicMissionsClaimed: [],
      totalPointsForActivePlayer: 0,
      highlightsSpaceIds: [],
    };
  }

  const tile = player.handTile;
  const boardMap = getBoardMap(state.mapId);
  const spaceById = getSpaceMap(boardMap);
  const targetSpace = spaceById.get(spaceId);
  const blockedSet = new Set(state.blockedSpaceIds);

  if (!targetSpace) {
    return {
      spaceId,
      tile,
      isLegal: false,
      reasonTh: 'ไม่พบช่องกระดานที่เลือก',
      immediatePoints: 0,
      farmClusterPoints: 0,
      farmClusterSpaceIds: [],
      portOrOffshorePoints: 0,
      settlementCompletions: [],
      castleChanges: [],
      publicMissionsClaimed: [],
      totalPointsForActivePlayer: 0,
      highlightsSpaceIds: [],
    };
  }

  const legalCheck = isSpacePlayableForTile(
    targetSpace,
    tile,
    blockedSet,
    state.boardPlacements
  );
  if (!legalCheck.ok) {
    return {
      spaceId,
      tile,
      isLegal: false,
      reasonTh: legalCheck.reasonTh,
      immediatePoints: 0,
      farmClusterPoints: 0,
      farmClusterSpaceIds: [],
      portOrOffshorePoints: 0,
      settlementCompletions: [],
      castleChanges: [],
      publicMissionsClaimed: [],
      totalPointsForActivePlayer: 0,
      highlightsSpaceIds: [],
    };
  }

  // Simulate placement on cloned boardPlacements & castles
  const simPlacements: Record<string, PlacedTile> = {
    ...state.boardPlacements,
    [spaceId]: {
      tile,
      ownerId: playerId,
      clan: player.clan,
      placedTurn: state.turnNumber,
    },
  };

  let farmClusterPoints = 0;
  let farmClusterSpaceIds: string[] = [];
  if (tile.kind === 'food' || tile.kind === 'energy') {
    farmClusterSpaceIds = getConnectedComponent(spaceId, spaceById, (sid) => {
      const p = simPlacements[sid];
      return Boolean(p && p.ownerId === playerId && p.tile.kind === tile.kind);
    });
    farmClusterPoints = farmClusterSpaceIds.length;
  }

  const portOrOffshorePoints = targetSpace.isPort || targetSpace.isOffshore ? 1 : 0;

  const settlementCompletions: SettlementAwardPreview[] = [];
  let settlementPointsForActive = 0;
  const highlights = new Set<string>(farmClusterSpaceIds);
  highlights.add(spaceId);
  const mapBonuses = getExpansionBonuses(boardMap, spaceById, simPlacements, spaceId, farmClusterSpaceIds);
  const mapBonusPoints = mapBonuses.reduce((sum, bonus) => sum + bonus.points, 0);
  for (const bonus of mapBonuses) {
    bonus.spaceIds.forEach((id) => highlights.add(id));
  }

  if (tile.kind === 'settlement' && targetSpace.settlementGroupId) {
    const group = boardMap.settlementGroups.find((g) => g.id === targetSpace.settlementGroupId);
    if (group) {
      const completion = evaluateSettlementCompletion(
        group,
        simPlacements,
        state.playerOrder,
        state.activePlayerIndex,
        state.players
      );
      if (completion) {
        settlementCompletions.push(completion);
        for (const sid of group.spaceIds) highlights.add(sid);
        for (const aw of completion.awards) {
          if (aw.playerId === playerId) settlementPointsForActive += aw.points;
        }
      }
    }
  }

  // Castle control changes (only adjacent castles can change, though checking all is cheap & exact)
  const simCastles: Record<string, CastleState> = {};
  const castleChanges: CastleChangePreview[] = [];
  const adjSpaceIds = new Set(getNeighborSpaceIds(spaceId, spaceById));

  for (const [cid, castle] of Object.entries(state.castles)) {
    const nextCtrl = computeCastleController(
      castle,
      spaceById,
      simPlacements,
      playerId,
      state.playerOrder
    );
    simCastles[cid] = {
      ...castle,
      controllerId: nextCtrl.controllerId,
      controllerClan: nextCtrl.controllerClan,
    };
    if (adjSpaceIds.has(castle.spaceId)) {
      highlights.add(castle.spaceId);
    }
    if (nextCtrl.controllerId !== castle.controllerId) {
      castleChanges.push({
        castleId: cid,
        castleNameTh: castle.nameTh,
        previousControllerId: castle.controllerId,
        newControllerId: nextCtrl.controllerId,
        previousClan: castle.controllerClan,
        newClan: nextCtrl.controllerClan,
      });
    }
  }

  // Scotland Cathedrals (first adjacent unclaimed cathedral)
  let cathedralClaimed: MovePreview['cathedralClaimed'] | undefined;
  const simCathedrals: Record<string, CathedralState> = { ...state.cathedrals };
  if (state.mapId !== 'ireland') {
    for (const [cathId, cath] of Object.entries(state.cathedrals)) {
      if (cath.claimedByPlayerId === null && adjSpaceIds.has(cath.spaceId)) {
        cathedralClaimed = { cathedralId: cathId, cathedralNameTh: cath.nameTh };
        simCathedrals[cathId] = {
          ...cath,
          claimedByPlayerId: playerId,
          claimedByClan: player.clan,
        };
        highlights.add(cath.spaceId);
        break;
      }
    }
  }

  // Ireland Round Towers
  let roundTowerClaimed: MovePreview['roundTowerClaimed'] | undefined;
  const simRoundTowers: Record<string, RoundTowerState> = { ...state.roundTowers };
  let roundTowerImmediatePts = 0;
  if (state.mapId === 'ireland') {
    for (const [rtId, rt] of Object.entries(state.roundTowers)) {
      if (rt.claimedByPlayerId === null && adjSpaceIds.has(rt.spaceId)) {
        const immediatePoints =
          rt.token.effectType === 'immediate_points' ? rt.token.value : 0;
        const grantsExtraTurn = rt.token.effectType === 'extra_turn';
        roundTowerClaimed = {
          roundTowerId: rtId,
          roundTowerNameTh: rt.nameTh,
          token: rt.token,
          immediatePoints,
          grantsExtraTurn,
        };
        roundTowerImmediatePts = immediatePoints;
        simRoundTowers[rtId] = {
          ...rt,
          claimedByPlayerId: playerId,
          claimedByClan: player.clan,
        };
        highlights.add(rt.spaceId);
        break;
      }
    }
  }

  // Ireland Public Missions
  const publicMissionsClaimed: MovePreview['publicMissionsClaimed'] = [];
  let publicMissionPts = 0;
  if (state.mapId === 'ireland') {
    const simEvalState = {
      mapId: state.mapId,
      boardPlacements: simPlacements,
      castles: simCastles,
      cathedrals: simCathedrals,
      roundTowers: simRoundTowers,
      players: state.players as Record<string, PlayerState>,
    };
    for (const pm of state.publicMissions) {
      const alreadyClaimed =
        pm.claimedFirstByPlayerId === playerId ||
        pm.claimedSecondByPlayerIds.includes(playerId);
      if (alreadyClaimed) continue;
      const res = evaluateMissionCondition(pm.condition, simEvalState, playerId);
      if (res.completed) {
        if (pm.claimedFirstByPlayerId === null) {
          publicMissionsClaimed.push({
            missionId: pm.id,
            titleTh: pm.titleTh,
            rank: 1,
            points: pm.firstPlacePoints,
          });
          publicMissionPts += pm.firstPlacePoints;
        } else {
          publicMissionsClaimed.push({
            missionId: pm.id,
            titleTh: pm.titleTh,
            rank: 2,
            points: pm.secondPlacePoints,
          });
          publicMissionPts += pm.secondPlacePoints;
        }
      }
    }
  }

  const totalPointsForActivePlayer =
    farmClusterPoints +
    portOrOffshorePoints +
    mapBonusPoints +
    settlementPointsForActive +
    roundTowerImmediatePts +
    publicMissionPts;

  return {
    spaceId,
    tile,
    isLegal: true,
    immediatePoints: farmClusterPoints + portOrOffshorePoints + mapBonusPoints,
    farmClusterPoints,
    farmClusterSpaceIds,
    portOrOffshorePoints,
    mapBonuses,
    settlementCompletions,
    castleChanges,
    cathedralClaimed,
    roundTowerClaimed,
    publicMissionsClaimed,
    totalPointsForActivePlayer,
    highlightsSpaceIds: Array.from(highlights),
  };
}

function drawNextPlayableHandTile(
  player: PlayerState,
  boardMap: BoardMap,
  blockedSet: ReadonlySet<string>,
  placements: Record<string, PlacedTile>
): { handTile: Tile | null; tileBag: Tile[] } {
  const bag = [...player.tileBag];
  while (bag.length > 0) {
    const candidate = bag.shift()!;
    const hasSpace = boardMap.spaces.some(
      (sp) => isSpacePlayableForTile(sp, candidate, blockedSet, placements).ok
    );
    if (hasSpace) {
      return { handTile: candidate, tileBag: bag };
    }
  }
  return { handTile: null, tileBag: [] };
}

export function applyMove(state: GameState, playerId: string, spaceId: string): GameState {
  const preview = previewMove(state, playerId, spaceId);
  if (!preview.isLegal) {
    throw new Error(preview.reasonTh ?? 'การเดินหมากไม่ถูกต้อง');
  }

  const boardMap = getBoardMap(state.mapId);
  const spaceById = getSpaceMap(boardMap);
  const targetSpace = spaceById.get(spaceId)!;
  const blockedSet = new Set(state.blockedSpaceIds);

  // Clone mutable structures cleanly
  const nextPlacements: Record<string, PlacedTile> = {
    ...state.boardPlacements,
    [spaceId]: {
      tile: preview.tile,
      ownerId: playerId,
      clan: state.players[playerId].clan,
      placedTurn: state.turnNumber,
    },
  };

  const nextPlayers: Record<string, PlayerState> = {};
  for (const [pid, p] of Object.entries(state.players)) {
    nextPlayers[pid] = {
      ...p,
      tileBag: [...p.tileBag],
      secretMissions: [...p.secretMissions],
      roundTowerTokens: [...p.roundTowerTokens],
    };
  }

  const activePlayer = nextPlayers[playerId];
  const tileLabels = getTileLabelsTh(state.mapId);
  const breakdownTh: string[] = [];
  const scoreAwards: InGameScoreAward[] = [];
  const awardPoints = (recipientId: string, category: InGameScoreAward['category'], points: number) => {
    nextPlayers[recipientId].score += points;
    scoreAwards.push({ playerId: recipientId, category, points });
  };

  // 1. Farm cluster & port/offshore
  if (preview.farmClusterPoints > 0) {
    awardPoints(playerId, preview.tile.kind === 'food' ? 'food' : 'energy', preview.farmClusterPoints);
    const kindTh = tileLabels[preview.tile.kind];
    breakdownTh.push(`${kindTh}เชื่อมต่อ ${preview.farmClusterPoints} ช่อง (+${preview.farmClusterPoints})`);
  }
  if (preview.portOrOffshorePoints > 0) {
    awardPoints(playerId, 'coastal', preview.portOrOffshorePoints);
    const bonusLabel = targetSpace.isPort ? 'ท่าเรือ' : 'นอกชายฝั่ง';
    breakdownTh.push(`พื้นที่${bonusLabel} (+${preview.portOrOffshorePoints})`);
  }

  for (const bonus of preview.mapBonuses ?? []) {
    awardPoints(playerId, 'mapBonus', bonus.points);
    breakdownTh.push(`${bonus.labelTh} (+${bonus.points})`);
  }

  // 2. Settlement completions (can award points to multiple players)
  for (const sc of preview.settlementCompletions) {
    const parts: string[] = [];
    for (const aw of sc.awards) {
      awardPoints(aw.playerId, 'settlement', aw.points);
      const clanLabel = CLAN_META[aw.clan].shortTh;
      parts.push(
        aw.isSolo
          ? `${nextPlayers[aw.playerId].name} ครองเดี่ยว +${aw.points}`
          : `${nextPlayers[aw.playerId].name}(${clanLabel}) +${aw.points}`
      );
    }
    breakdownTh.push(`"${sc.groupNameTh}" ครบแล้ว: ${parts.join(', ')}`);
  }

  // 3. Castles
  const nextCastles: Record<string, CastleState> = {};
  for (const [cid, castle] of Object.entries(state.castles)) {
    const nextCtrl = computeCastleController(
      castle,
      spaceById,
      nextPlacements,
      playerId,
      state.playerOrder
    );
    nextCastles[cid] = {
      ...castle,
      controllerId: nextCtrl.controllerId,
      controllerClan: nextCtrl.controllerClan,
    };
  }
  for (const ch of preview.castleChanges) {
    if (ch.newControllerId) {
      breakdownTh.push(
        `ยึดครอง${ch.castleNameTh} (${nextPlayers[ch.newControllerId].name})`
      );
    }
  }

  // 4. Scotland Cathedrals -> draw Secret Mission
  const nextCathedrals: Record<string, CathedralState> = { ...state.cathedrals };
  const nextSecretDeck = [...state.secretMissionDeck];
  if (preview.cathedralClaimed) {
    const cid = preview.cathedralClaimed.cathedralId;
    nextCathedrals[cid] = {
      ...nextCathedrals[cid],
      claimedByPlayerId: playerId,
      claimedByClan: activePlayer.clan,
      claimedFromSpaceId: spaceId,
    };
    if (nextSecretDeck.length > 0) {
      const drawnMission = nextSecretDeck.shift()!;
      activePlayer.secretMissions.push(drawnMission);
      breakdownTh.push(
        `อ้างสิทธิ์${preview.cathedralClaimed.cathedralNameTh} (จั่วการ์ดภารกิจลับ 1 ใบ)`
      );
    } else {
      breakdownTh.push(`อ้างสิทธิ์${preview.cathedralClaimed.cathedralNameTh}`);
    }
  }

  // 5. Ireland Round Towers
  const nextRoundTowers: Record<string, RoundTowerState> = { ...state.roundTowers };
  let grantsExtraTurn = false;
  if (preview.roundTowerClaimed) {
    const rtId = preview.roundTowerClaimed.roundTowerId;
    const tok = preview.roundTowerClaimed.token;
    nextRoundTowers[rtId] = {
      ...nextRoundTowers[rtId],
      claimedByPlayerId: playerId,
      claimedByClan: activePlayer.clan,
    };
    activePlayer.roundTowerTokens.push(tok);
    if (preview.roundTowerClaimed.immediatePoints > 0) {
      awardPoints(playerId, 'roundTower', preview.roundTowerClaimed.immediatePoints);
    }
    if (preview.roundTowerClaimed.grantsExtraTurn) {
      grantsExtraTurn = true;
    }
    breakdownTh.push(
      `อ้างสิทธิ์${preview.roundTowerClaimed.roundTowerNameTh}: ${tok.titleTh}`
    );
  }

  // 6. Ireland Public Missions
  const nextPublicMissions: PublicMissionCard[] = state.publicMissions.map((pm) => {
    const claimed = preview.publicMissionsClaimed.find((c) => c.missionId === pm.id);
    if (!claimed) return { ...pm, claimedSecondByPlayerIds: [...pm.claimedSecondByPlayerIds] };
    awardPoints(playerId, 'publicMission', claimed.points);
    breakdownTh.push(
      `สำเร็จภารกิจสาธารณะ "${pm.titleTh}" อันดับ ${claimed.rank} (+${claimed.points})`
    );
    if (claimed.rank === 1) {
      return {
        ...pm,
        claimedFirstByPlayerId: playerId,
        claimedSecondByPlayerIds: [...pm.claimedSecondByPlayerIds],
      };
    }
    return {
      ...pm,
      claimedSecondByPlayerIds: [...pm.claimedSecondByPlayerIds, playerId],
    };
  });

  // 7. Refill active player's hand tile
  const drawn = drawNextPlayableHandTile(activePlayer, boardMap, blockedSet, nextPlacements);
  activePlayer.handTile = drawn.handTile;
  activePlayer.tileBag = drawn.tileBag;
  activePlayer.remainingTilesCount = drawn.tileBag.length + (drawn.handTile ? 1 : 0);

  // Also ensure no other player is stuck with an unplayable handTile
  for (const pid of state.playerOrder) {
    if (pid === playerId) continue;
    const p = nextPlayers[pid];
    if (p.handTile) {
      const canPlayHand = boardMap.spaces.some(
        (sp) => isSpacePlayableForTile(sp, p.handTile!, blockedSet, nextPlacements).ok
      );
      if (!canPlayHand) {
        const refilled = drawNextPlayableHandTile(p, boardMap, blockedSet, nextPlacements);
        p.handTile = refilled.handTile;
        p.tileBag = refilled.tileBag;
        p.remainingTilesCount = refilled.tileBag.length + (refilled.handTile ? 1 : 0);
      }
    }
  }

  // 8. Build action log entry
  const spaceNameTh =
    targetSpace.nameTh ??
    (targetSpace.settlementGroupId
      ? boardMap.settlementGroups.find((g) => g.id === targetSpace.settlementGroupId)?.nameTh
      : undefined) ??
    targetSpace.regionTh ??
    spaceId;

  const tileLabelTh = tileLabels[preview.tile.kind] +
    (preview.tile.kind === 'settlement' ? ` (ค่า ${preview.tile.value})` : '');

  const timestamp = Date.now();
  const logEntry: ActionLogEntry = {
    id: `turn_${state.turnNumber}_${playerId}`,
    turn: state.turnNumber,
    playerId,
    playerName: activePlayer.name,
    clan: activePlayer.clan,
    spaceId,
    spaceNameTh,
    tile: preview.tile,
    pointsGained: preview.totalPointsForActivePlayer,
    scoreAwards,
    breakdownTh,
    summaryTh:
      `${activePlayer.name} วาง${tileLabelTh}ที่ ${spaceNameTh}` +
      (preview.totalPointsForActivePlayer > 0
        ? ` (+${preview.totalPointsForActivePlayer} คะแนน)`
        : ''),
    timestamp,
  };

  // 9. Determine next active player or finish game
  let nextActiveIndex = state.activePlayerIndex;
  let phase: 'playing' | 'finished' = 'playing';

  const hasPlayableTile = (pid: string): boolean => {
    const p = nextPlayers[pid];
    return Boolean(p && p.handTile !== null);
  };

  if (grantsExtraTurn && hasPlayableTile(playerId)) {
    nextActiveIndex = state.activePlayerIndex;
  } else {
    let found = false;
    for (let offset = 1; offset <= state.playerOrder.length; offset++) {
      const idx = (state.activePlayerIndex + offset) % state.playerOrder.length;
      if (hasPlayableTile(state.playerOrder[idx])) {
        nextActiveIndex = idx;
        found = true;
        break;
      }
    }
    if (!found) {
      phase = 'finished';
    }
  }

  const nextState: GameState = {
    ...state,
    phase,
    turnNumber: state.turnNumber + 1,
    activePlayerIndex: nextActiveIndex,
    players: nextPlayers,
    boardPlacements: nextPlacements,
    castles: nextCastles,
    cathedrals: nextCathedrals,
    roundTowers: nextRoundTowers,
    publicMissions: nextPublicMissions,
    secretMissionDeck: nextSecretDeck,
    actionLog: [logEntry, ...state.actionLog],
    lastMove: {
      spaceId,
      playerId,
      clan: activePlayer.clan,
      pointsGained: preview.totalPointsForActivePlayer,
      timestamp,
    },
  };

  if (phase === 'finished') {
    nextState.gameOverSummary = computeFinalScoring(nextState);
  }

  return nextState;
}

function evaluateRoundTowerTokenEndgame(
  token: RoundTowerToken,
  state: GameState,
  playerId: string
): number {
  const boardMap = getBoardMap(state.mapId);
  const spaceById = getSpaceMap(boardMap);
  const placements = state.boardPlacements;

  switch (token.effectType) {
    case 'immediate_points':
    case 'extra_turn':
      return 0;
    case 'endgame_flat':
      return token.value;
    case 'endgame_per_castle': {
      const count = Object.values(state.castles).filter(
        (c) => c.controllerId === playerId
      ).length;
      return token.value * count;
    }
    case 'endgame_per_settlement': {
      let count = 0;
      for (const group of boardMap.settlementGroups) {
        const full = group.spaceIds.every((id) => Boolean(placements[id]));
        if (full && group.spaceIds.every((id) => placements[id]?.ownerId === playerId)) {
          count++;
        }
      }
      return token.value * count;
    }
    case 'endgame_per_food_cluster': {
      const ids = Object.keys(placements).filter(
        (id) => placements[id]?.ownerId === playerId && placements[id]?.tile.kind === 'food'
      );
      const comps = getAllConnectedComponents(
        ids,
        spaceById,
        (id) => placements[id]?.ownerId === playerId && placements[id]?.tile.kind === 'food'
      );
      return token.value * comps.filter((c) => c.length >= 3).length;
    }
    case 'endgame_per_energy_cluster': {
      const ids = Object.keys(placements).filter(
        (id) => placements[id]?.ownerId === playerId && placements[id]?.tile.kind === 'energy'
      );
      const comps = getAllConnectedComponents(
        ids,
        spaceById,
        (id) => placements[id]?.ownerId === playerId && placements[id]?.tile.kind === 'energy'
      );
      return token.value * comps.filter((c) => c.length >= 3).length;
    }
    case 'endgame_per_offshore': {
      let count = 0;
      for (const [sid, p] of Object.entries(placements)) {
        if (p.ownerId === playerId && spaceById.get(sid)?.isOffshore) count++;
      }
      return token.value * count;
    }
  }
}

export function computeFinalScoring(state: GameState): GameOverSummary {
  const boardMap = getBoardMap(state.mapId);
  const spaceById = getSpaceMap(boardMap);
  const incompleteSettlementScores = new Map<string, number>();
  const blockedSpaces = new Set(state.blockedSpaceIds);

  for (const group of boardMap.settlementGroups) {
    const playableSpaces = group.spaceIds.filter((id) => !blockedSpaces.has(id));
    if (playableSpaces.every((id) => state.boardPlacements[id])) continue;

    for (const id of playableSpaces) {
      const placed = state.boardPlacements[id];
      if (placed?.tile.kind !== 'settlement') continue;
      const previousScore = incompleteSettlementScores.get(placed.ownerId) ?? 0;
      incompleteSettlementScores.set(placed.ownerId, previousScore + placed.tile.value);
    }
  }

  const scores: FinalPlayerScore[] = state.playerOrder.map((pid) => {
    const player = state.players[pid];
    const controlledCastles = Object.values(state.castles).filter(
      (c) => c.controllerId === pid
    );
    const castleCount = controlledCastles.length;
    const castleScore = controlledCastles.reduce((sum, c) => sum + c.points, 0);

    const secretMissionDetails = player.secretMissions.map((mission) => {
      const res = evaluateMissionCondition(mission.condition, state, pid);
      return {
        mission,
        completed: res.completed,
        points: res.completed ? mission.points : 0,
      };
    });
    const secretMissionScore = secretMissionDetails.reduce((s, d) => s + d.points, 0);

    const roundTowerDetails = player.roundTowerTokens.map((token) => ({
      token,
      points: evaluateRoundTowerTokenEndgame(token, state, pid),
    }));
    const roundTowerEndgameScore = roundTowerDetails.reduce((s, d) => s + d.points, 0);

    const incompleteSettlementScore = incompleteSettlementScores.get(pid) ?? 0;
    const totalScore =
      player.score + incompleteSettlementScore + castleScore + secretMissionScore + roundTowerEndgameScore;

    return {
      playerId: pid,
      playerName: player.name,
      clan: player.clan,
      inGameScore: player.score,
      incompleteSettlementScore,
      castleScore,
      castleCount,
      secretMissionScore,
      secretMissionDetails,
      roundTowerEndgameScore,
      roundTowerDetails,
      totalScore,
      rank: 1,
    };
  });

  // Tie-breaker metrics
  const controlsCastle = (pid: string, castleId?: string): number =>
    castleId && state.castles[castleId]?.controllerId === pid ? 1 : 0;

  const taraAdjacentCount = (pid: string): number => {
    if (!boardMap.hillOfTaraSpaceId) return 0;
    return getNeighborSpaceIds(boardMap.hillOfTaraSpaceId, spaceById).filter(
      (nid) => state.boardPlacements[nid]?.ownerId === pid
    ).length;
  };

  const compareStandings = (a: FinalPlayerScore, b: FinalPlayerScore): number => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (state.mapId === 'scotland') {
      const edDiff =
        controlsCastle(b.playerId, boardMap.edinburghCastleId) -
        controlsCastle(a.playerId, boardMap.edinburghCastleId);
      if (edDiff !== 0) return edDiff;
      const stDiff =
        controlsCastle(b.playerId, boardMap.stirlingCastleId) -
        controlsCastle(a.playerId, boardMap.stirlingCastleId);
      if (stDiff !== 0) return stDiff;
    } else if (state.mapId === 'ireland') {
      const blDiff =
        controlsCastle(b.playerId, boardMap.blarneyCastleId) -
        controlsCastle(a.playerId, boardMap.blarneyCastleId);
      if (blDiff !== 0) return blDiff;
      const taraDiff = taraAdjacentCount(b.playerId) - taraAdjacentCount(a.playerId);
      if (taraDiff !== 0) return taraDiff;
    }
    return b.castleCount - a.castleCount;
  };

  scores.sort(compareStandings);

  // Assign ranks and detect tie-breakers or shared victories
  let tieBreakerUsedTh: string | undefined;
  const top = scores[0];
  const winnerIds: string[] = [top.playerId];

  for (let i = 1; i < scores.length; i++) {
    const cur = scores[i];
    const cmp = compareStandings(top, cur);
    if (cmp === 0) {
      cur.rank = 1;
      winnerIds.push(cur.playerId);
    } else {
      cur.rank = i + 1;
      if (cur.totalScore === top.totalScore && !tieBreakerUsedTh) {
        if (state.mapId === 'scotland') {
          if (
            controlsCastle(top.playerId, boardMap.edinburghCastleId) !==
            controlsCastle(cur.playerId, boardMap.edinburghCastleId)
          ) {
            tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยผู้ครองปราสาทเอดินบะระ';
            top.tieBreakerNoteTh = 'ชนะไทเบรก: ครองปราสาทเอดินบะระ';
          } else if (
            controlsCastle(top.playerId, boardMap.stirlingCastleId) !==
            controlsCastle(cur.playerId, boardMap.stirlingCastleId)
          ) {
            tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยผู้ครองปราสาทสเตอร์ลิง';
            top.tieBreakerNoteTh = 'ชนะไทเบรก: ครองปราสาทสเตอร์ลิง';
          } else {
            tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยจำนวนปราสาทที่ควบคุมทั้งหมด';
            top.tieBreakerNoteTh = `ชนะไทเบรก: ครองปราสาทมากกว่า (${top.castleCount} แห่ง)`;
          }
        } else if (state.mapId === 'ireland') {
          if (
            controlsCastle(top.playerId, boardMap.blarneyCastleId) !==
            controlsCastle(cur.playerId, boardMap.blarneyCastleId)
          ) {
            tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยผู้ครองปราสาทบลาร์นีย์';
            top.tieBreakerNoteTh = 'ชนะไทเบรก: ครองปราสาทบลาร์นีย์';
          } else if (taraAdjacentCount(top.playerId) !== taraAdjacentCount(cur.playerId)) {
            tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยจำนวนแผ่นกระเบื้องติดเนินเขาทารา';
            top.tieBreakerNoteTh = `ชนะไทเบรก: แผ่นติดเนินเขาทารามากกว่า (${taraAdjacentCount(top.playerId)} ช่อง)`;
          } else {
            tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยจำนวนปราสาทที่ควบคุมทั้งหมด';
            top.tieBreakerNoteTh = `ชนะไทเบรก: ครองปราสาทมากกว่า (${top.castleCount} แห่ง)`;
          }
        } else {
          tieBreakerUsedTh = 'ตัดสินผู้ชนะด้วยจำนวนปราสาทที่ควบคุมทั้งหมด';
          top.tieBreakerNoteTh = `ชนะไทเบรก: ครองปราสาทมากกว่า (${top.castleCount} แห่ง)`;
        }
      }
    }
  }

  // Ensure non-winners who tie with each other share rank appropriately
  for (let i = 1; i < scores.length; i++) {
    if (scores[i].rank !== 1 && compareStandings(scores[i - 1], scores[i]) === 0) {
      scores[i].rank = scores[i - 1].rank;
    }
  }

  const isSharedVictory = winnerIds.length > 1;
  if (isSharedVictory) {
    tieBreakerUsedTh = 'คะแนนและเงื่อนไขไทเบรกเท่ากันทั้งหมด — ครองชัยชนะร่วมกัน!';
  }

  return {
    winnerIds,
    isSharedVictory,
    tieBreakerUsedTh,
    standings: scores,
  };
}

export function sanitizeStateForPlayer(
  state: GameState,
  viewerPlayerId: string | null
): SanitizedGameState {
  const isFinished = state.phase === 'finished';
  const sanitizedPlayers: Record<string, SanitizedPlayerState> = {};

  for (const [pid, p] of Object.entries(state.players)) {
    const isOwner = viewerPlayerId === pid;
    sanitizedPlayers[pid] = {
      id: p.id,
      name: p.name,
      clan: p.clan,
      seatIndex: p.seatIndex,
      score: p.score,
      handTile: isOwner || isFinished ? p.handTile : null,
      remainingTilesCount: p.remainingTilesCount,
      removedTilesCount: p.removedTilesCount,
      secretMissions: isOwner || isFinished ? [...p.secretMissions] : [],
      secretMissionCount: p.secretMissions.length,
      roundTowerTokens: [...p.roundTowerTokens],
      isConnected: p.isConnected,
    };
  }

  const activePlayerId = state.playerOrder[state.activePlayerIndex];
  const legalSpaceIds =
    !isFinished && viewerPlayerId && viewerPlayerId === activePlayerId
      ? getLegalSpaces(state, viewerPlayerId)
      : [];

  return {
    roomCode: state.roomCode,
    mapId: state.mapId,
    phase: state.phase,
    turnNumber: state.turnNumber,
    activePlayerIndex: state.activePlayerIndex,
    playerOrder: [...state.playerOrder],
    players: sanitizedPlayers,
    boardPlacements: { ...state.boardPlacements },
    castles: { ...state.castles },
    cathedrals: { ...state.cathedrals },
    roundTowers: { ...state.roundTowers },
    publicMissions: state.publicMissions.map((pm) => ({
      ...pm,
      claimedSecondByPlayerIds: [...pm.claimedSecondByPlayerIds],
    })),
    secretMissionDeckCount: state.secretMissionDeck.length,
    blockedSpaceIds: [...state.blockedSpaceIds],
    actionLog: [...state.actionLog],
    viewerPlayerId,
    legalSpaceIds,
    lastMove: state.lastMove ? { ...state.lastMove } : undefined,
    gameOverSummary: state.gameOverSummary,
  };
}
