import { applyMove, createInitialGameState, createSeededRng, evaluateMissionCondition, getLegalSpaces } from '../engine';
import { getNeighborSpaceIds } from '../hex';
import { BOARD_MAPS } from '../maps';
import type { GameState, MapId, MissionCondition, PublicMissionCard, SecretMissionCard, TileKind } from '../types';

type Step = { spaceId: string; kind: TileKind };
type Mission = SecretMissionCard | Omit<PublicMissionCard, 'claimedFirstByPlayerId' | 'claimedSecondByPlayerIds'>;

// A witness proves existence under a possible draw order, not success against an opponent.
// Tile objects, values and quantities come from the real initial bag; only its order changes.
export function proveMission(mapId: MapId, players: 2 | 3 | 4, mission: Mission): GameState {
  const map = BOARD_MAPS[mapId];
  const spaces = map.spaces.filter((space) => (players === 4 || !space.blockedIn23P) &&
    ['food', 'energy', 'blank', 'settlement'].includes(space.terrain));
  const byId = new Map(map.spaces.map((space) => [space.id, space]));
  const playable = new Set(spaces.map((space) => space.id));
  const initial = () => createInitialGameState({
    roomCode: 'PROOF', mapId, seed: 42,
    players: Array.from({ length: players }, (_, index) => ({
      id: `p${index}`, name: `Witness ${index}`,
      clan: (['red', 'blue', 'yellow', 'purple'] as const)[index],
    })),
  });
  const base = initial();
  const rng = createSeededRng(503);
  const shuffled = <T,>(items: T[]) => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const neighbors = (id: string) => getNeighborSpaceIds(id, byId).filter((id) => playable.has(id));
  const allowed = (id: string): TileKind[] => byId.get(id)!.terrain === 'blank'
    ? ['food', 'energy'] : [byId.get(id)!.terrain as TileKind];
  const planCondition: MissionCondition = mission.condition.type === 'control_castles'
    ? { type: 'adjacent_castles', count: mission.condition.count }
    : mission.condition.type === 'round_towers_claimed'
      ? { type: 'adjacent_round_towers', count: mission.condition.count } : mission.condition;

  function buildPlan(): Step[] | null {
    const plan: Step[] = [];
    const used = new Set<string>();
    const counts = { food: 0, energy: 0, settlement: 0 };
    function add(id: string, preferred?: TileKind) {
      if (used.has(id)) return true;
      // Nine of each kind is the tighter 3P/4P budget, also safe for every 2P bag.
      const kind = shuffled(allowed(id)).filter((kind) => !preferred || kind === preferred)
        .sort((a, b) => counts[a] - counts[b]).find((kind) => counts[kind] < 9);
      if (!kind) return false;
      used.add(id); counts[kind]++; plan.push({ spaceId: id, kind });
      return true;
    }
    function complete() {
      if (planCondition.type === 'control_specific_castles') {
        return planCondition.castleIds.every((id) => neighbors(base.castles[id].spaceId).some((id) => used.has(id)));
      }
      const state = { ...base, boardPlacements: Object.fromEntries(plan.map(({ spaceId, kind }) => [spaceId, {
        tile: { id: spaceId, kind, value: 1 }, ownerId: 'p0', clan: 'red' as const, placedTurn: 1,
      }])) };
      return evaluateMissionCondition(planCondition, state, 'p0').completed;
    }
    const c = mission.condition;
    if (c.type === 'farm_cluster_size' || c.type === 'farm_cluster_count') {
      const kind = c.kind === 'any' ? 'food' : c.kind;
      const count = c.type === 'farm_cluster_count' ? c.count : 1;
      const size = c.minSize;
      for (let group = 0; group < count; group++) {
        const excluded = new Set([...used, ...[...used].flatMap(neighbors)]);
        let found = false;
        for (const start of shuffled(spaces.map((space) => space.id))) {
          if (excluded.has(start) || !allowed(start).includes(kind)) continue;
          const queue = [start]; const seen = new Set(queue);
          for (const id of queue) {
            if (queue.length >= size) break;
            for (const next of shuffled(neighbors(id))) {
              if (!seen.has(next) && !excluded.has(next) && allowed(next).includes(kind)) {
                seen.add(next); queue.push(next);
                if (queue.length === size) break;
              }
            }
          }
          if (queue.length < size) continue;
          if (!queue.slice(0, size).every((id) => add(id, kind))) return null;
          found = true; break;
        }
        if (!found) return null;
      }
    } else if (c.type === 'settlement_sole_control' || c.type === 'settlement_participated' || c.type === 'settlement_large_participated') {
      const groups = shuffled(map.settlementGroups.filter((group) =>
        group.spaceIds.every((id) => playable.has(id)) &&
        (c.type !== 'settlement_large_participated' || group.size >= c.minGroupSize)
      )).sort((a, b) => a.size - b.size).slice(0, c.count);
      if (groups.length !== c.count || !groups.flatMap((group) => group.spaceIds).every((id) => add(id))) return null;
    } else if (c.type === 'total_tiles_kind' || c.type === 'balanced_farms' || c.type === 'port_or_offshore_tiles' || c.type === 'geothermal_tiles') {
      if (c.type === 'port_or_offshore_tiles' || c.type === 'geothermal_tiles') {
        if (!shuffled(spaces.filter((space) => c.type === 'geothermal_tiles' ? space.isGeothermal : space.isPort || space.isOffshore))
          .slice(0, c.count).every((space) => add(space.id))) return null;
      } else {
        for (const kind of c.type === 'balanced_farms' ? ['food', 'energy'] as const : [c.kind]) {
          const count = c.type === 'balanced_farms' ? c.eachCount : c.count;
          const ids = shuffled(spaces.filter((space) => !used.has(space.id) && allowed(space.id).includes(kind)));
          if (!ids.slice(0, count).every((space) => add(space.id, kind))) return null;
        }
      }
    } else if (c.type === 'control_castles' || c.type === 'control_specific_castles' ||
      c.type === 'adjacent_castles' || c.type === 'adjacent_cathedrals' || c.type === 'adjacent_round_towers' ||
      c.type === 'round_towers_claimed' || c.type === 'adjacent_to_space') {
      const targets = c.type === 'adjacent_to_space' ? [c.spaceId] :
        c.type === 'control_specific_castles' ? c.castleIds.map((id) => base.castles[id].spaceId) :
          shuffled(Object.values(c.type === 'adjacent_cathedrals' ? base.cathedrals :
            c.type === 'round_towers_claimed' || c.type === 'adjacent_round_towers' ? base.roundTowers : base.castles).map((target) => target.spaceId));
      for (const target of targets) {
        for (const id of shuffled(neighbors(target))) {
          if (!add(id)) continue;
          if (complete()) return plan;
          if (c.type !== 'adjacent_to_space') break;
        }
      }
    } else if (c.type === 'connect_spaces') {
      // Randomized BFS finds a short legal route; repeated attempts vary tied routes and blank allocation.
      if (c.spaceIds.length !== 2) throw new Error('Add a planner for multi-target routes');
      const [start, end] = c.spaceIds;
      const queue = [[start]]; const seen = new Set([start]);
      for (const path of queue) {
        const id = path[path.length - 1];
        if (id === end) {
          if (!path.every((id) => add(id))) return null;
          break;
        }
        for (const next of shuffled(neighbors(id))) {
          if (!seen.has(next)) { seen.add(next); queue.push([...path, next]); }
        }
      }
    } else if (c.type === 'connected_network_size' || c.type === 'connect_castles') {
      if (!add(shuffled(spaces)[0].id)) return null;
      while (!complete()) {
        const frontier = shuffled([...new Set([...used].flatMap(neighbors))].filter((id) => !used.has(id)));
        if (!frontier.some((id) => add(id))) return null;
      }
    } else {
      const unsupported: never = c;
      throw new Error(`Missing planner: ${JSON.stringify(unsupported)}`);
    }
    return complete() ? plan : null;
  }

  function replay(plan: Step[]): GameState | null {
    let state = initial();
    if ('points' in mission) {
      // Swap this card into the initial hand without inventing or duplicating cards.
      const old = state.players.p0.secretMissions[0];
      for (const player of Object.values(state.players)) {
        player.secretMissions = player.secretMissions.map((card) => card.id === mission.id ? old : card);
      }
      state.secretMissionDeck = state.secretMissionDeck.map((card) => card.id === mission.id ? old : card);
      state.players.p0.secretMissions = [mission];
    } else if (!state.publicMissions.some((card) => card.id === mission.id)) {
      state.publicMissions[0] = { ...mission, claimedFirstByPlayerId: null, claimedSecondByPlayerIds: [] };
    }
    const player = state.players.p0;
    const available = [player.handTile!, ...player.tileBag];
    const ordered = [];
    for (const step of plan) {
      const index = available.findIndex((tile) => tile.kind === step.kind);
      if (index < 0) return null;
      ordered.push(available.splice(index, 1)[0]);
    }
    ordered.push(...available);
    player.handTile = ordered.shift()!;
    player.tileBag = ordered;
    const reserved = new Set(plan.map((step) => step.spaceId));
    const sensitive = new Set(plan.flatMap((step) => getNeighborSpaceIds(step.spaceId, byId)));
    let placed = 0;
    let achieved = false;
    for (let turn = 0; state.phase === 'playing' && turn < 150; turn++) {
      const active = state.playerOrder[state.activePlayerIndex];
      const ownPlan = active === 'p0' && placed < plan.length;
      const candidates = ownPlan ? [plan[placed].spaceId] : shuffled(getLegalSpaces(state, active))
        .filter((id) => !reserved.has(id)).sort((a, b) => Number(sensitive.has(a)) - Number(sensitive.has(b)));
      let nextState: GameState | null = null;
      for (const id of candidates) {
        if (!getLegalSpaces(state, active).includes(id)) continue;
        const next = applyMove(state, active, id);
        if (achieved && !evaluateMissionCondition(mission.condition, next, 'p0').completed) continue;
        nextState = next; break;
      }
      if (!nextState) return null;
      state = nextState;
      if (ownPlan) { reserved.delete(plan[placed].spaceId); placed++; }
      if (placed === plan.length) {
        achieved = evaluateMissionCondition(mission.condition, state, 'p0').completed;
        if (!achieved) return null;
      }
    }
    if (state.phase !== 'finished' || !achieved) return null;
    if ('points' in mission) {
      const award = state.gameOverSummary!.standings.find((row) => row.playerId === 'p0')!
        .secretMissionDetails.find((entry) => entry.mission.id === mission.id);
      if (!award?.completed || award.points !== mission.points) return null;
    } else {
      const claimed = state.publicMissions.find((card) => card.id === mission.id);
      if (claimed?.claimedFirstByPlayerId !== 'p0' && !claimed?.claimedSecondByPlayerIds.includes('p0')) return null;
      if (!state.actionLog.some((entry) => entry.playerId === 'p0' && entry.breakdownTh.some((text) =>
        text.includes(mission.titleTh)
      ) && entry.scoreAwards?.some((award) => award.playerId === 'p0' && award.category === 'publicMission'))) return null;
    }
    return state;
  }

  for (let attempt = 0; attempt < 500; attempt++) {
    const plan = buildPlan();
    if (!plan) continue;
    const proof = replay(plan);
    if (proof) return proof;
  }
  throw new Error(`No constructive witness found: ${mapId}/${players}P/${mission.id}. This alone does not prove impossibility.`);
}
