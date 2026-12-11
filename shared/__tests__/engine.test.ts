import { describe, expect, it } from 'bun:test';
import {
  applyMove,
  computeFinalScoring,
  createInitialGameState,
  evaluateMissionCondition,
  getLegalSpaces,
  getMissionProgress,
  isSpacePlayableForTile,
  previewMove,
  sanitizeStateForPlayer,
} from '../engine';
import { getAllConnectedComponents, getNeighborSpaceIds, hexKey } from '../hex';
import { analyzeResourceLayout } from '../mapAnalysis';
import { BOARD_MAPS, IRELAND_MAP, SCOTLAND_MAP } from '../maps';
import type { GameState, HexSpace } from '../types';

function makeSpaceMap(spaces: HexSpace[]) {
  const m = new Map<string, HexSpace>();
  for (const s of spaces) m.set(s.id, s);
  return m;
}

describe('Rebirth Game Engine', () => {
  it('awards coastal port points and mission progress separately from river crossings', () => {
    for (const mapId of ['thailand', 'iceland', 'dubai'] as const) {
      for (const kind of ['food', 'energy'] as const) {
        const port = BOARD_MAPS[mapId].spaces.find((space) => space.isPort && space.terrain === kind)!;
        const state = createInitialGameState({
          roomCode: 'COAST', mapId, seed: 42,
          players: [{ id: 'p1', name: 'A', clan: 'red' }, { id: 'p2', name: 'B', clan: 'blue' }],
        });
        state.players.p1.handTile = { id: 'port', kind, value: 1 };
        const preview = previewMove(state, 'p1', port.id);
        expect(preview.isLegal).toBe(true);
        expect(preview.portOrOffshorePoints).toBe(1);
        expect(preview.mapBonuses ?? []).toEqual([]);
        const next = applyMove(state, 'p1', port.id);
        expect(next.actionLog[0].scoreAwards?.filter((award) => award.category === 'coastal'))
          .toEqual([{ playerId: 'p1', category: 'coastal', points: 1 }]);
        expect(evaluateMissionCondition({ type: 'port_or_offshore_tiles', count: 1 }, next, 'p1').completed).toBe(true);
      }
    }
  });

  it('counts only the player\'s occupied geothermal stations toward Iceland station missions', () => {
    const state = createInitialGameState({
      roomCode: 'STATIONS', mapId: 'iceland', seed: 42,
      players: [{ id: 'p1', name: 'A', clan: 'red' }, { id: 'p2', name: 'B', clan: 'blue' }],
    });
    const stations = BOARD_MAPS.iceland.spaces.filter((space) => space.isGeothermal);
    const ordinary = BOARD_MAPS.iceland.spaces.find((space) => space.terrain === 'energy' && !space.isGeothermal)!;
    for (const space of [stations[0], ordinary]) {
      state.boardPlacements[space.id] = {
        tile: { id: space.id, kind: 'energy', value: 1 }, ownerId: 'p1', clan: 'red', placedTurn: 1,
      };
    }
    state.boardPlacements[stations[1].id] = {
      tile: { id: stations[1].id, kind: 'energy', value: 1 }, ownerId: 'p2', clan: 'blue', placedTurn: 2,
    };
    const condition = { type: 'geothermal_tiles', count: 2 } as const;
    expect(evaluateMissionCondition(condition, state, 'p1')).toEqual({ current: 1, target: 2, completed: false });
    state.boardPlacements[stations[1].id].ownerId = 'p1';
    state.boardPlacements[stations[1].id].clan = 'red';
    expect(evaluateMissionCondition(condition, state, 'p1')).toEqual({ current: 2, target: 2, completed: true });
  });

  it('scores only tiles in incomplete settlements at game end on both maps', () => {
    for (const map of [SCOTLAND_MAP, IRELAND_MAP]) {
      const state = createInitialGameState({
        roomCode: 'SCORE',
        mapId: map.id,
        seed: 1,
        players: [
          { id: 'a', name: 'A', clan: 'red' },
          { id: 'b', name: 'B', clan: 'blue' },
        ],
      });
      const availableGroups = map.settlementGroups.filter(
        (group) => group.spaceIds.every((id) => !state.blockedSpaceIds.includes(id))
      );
      const partial = availableGroups.find((group) => group.size === 3)!;
      const full = availableGroups.find((group) => group.size === 1)!;
      state.players.a.secretMissions = [];
      state.players.b.secretMissions = [];
      state.boardPlacements[partial.spaceIds[0]] = {
        tile: { id: 'a1', kind: 'settlement', value: 3 },
        ownerId: 'a', clan: 'red', placedTurn: 1,
      };
      state.boardPlacements[partial.spaceIds[1]] = {
        tile: { id: 'b1', kind: 'settlement', value: 2 },
        ownerId: 'b', clan: 'blue', placedTurn: 2,
      };
      state.boardPlacements[full.spaceIds[0]] = {
        tile: { id: 'a2', kind: 'settlement', value: 4 },
        ownerId: 'a', clan: 'red', placedTurn: 3,
      };
      state.players.a.score = 4;

      const result = computeFinalScoring(state);
      expect(result.standings.map((row) => row.incompleteSettlementScore)).toEqual([3, 2]);
      expect(result.standings.map((row) => row.totalScore)).toEqual([7, 2]);
    }
  });

  it('initializes 2P, 3P, and 4P tile counts and blocked spaces accurately', () => {
    const s2 = createInitialGameState({
      roomCode: 'TEST2P',
      mapId: 'scotland',
      seed: 101,
      players: [
        { id: 'p1', name: 'ผู้เล่น 1', clan: 'red' },
        { id: 'p2', name: 'ผู้เล่น 2', clan: 'blue' },
      ],
    });
    expect(s2.blockedSpaceIds.length).toBe(32);
    expect(s2.players.p1.remainingTilesCount).toBe(34);
    expect(s2.players.p1.removedTilesCount).toBe(2);
    expect(s2.players.p1.secretMissions.length).toBe(1);
    expect(Object.keys(s2.castles).length).toBe(8);
    expect(Object.keys(s2.cathedrals).length).toBe(8);

    const s3 = createInitialGameState({
      roomCode: 'TEST3P',
      mapId: 'ireland',
      seed: 202,
      players: [
        { id: 'p1', name: 'ผู้เล่น 1', clan: 'red' },
        { id: 'p2', name: 'ผู้เล่น 2', clan: 'blue' },
        { id: 'p3', name: 'ผู้เล่น 3', clan: 'yellow' },
      ],
    });
    expect(s3.blockedSpaceIds.length).toBe(24);
    expect(s3.players.p1.remainingTilesCount).toBe(27);
    expect(s3.players.p1.removedTilesCount).toBe(9);
    expect(s3.publicMissions.length).toBe(8);
    expect(Object.keys(s3.roundTowers).length).toBe(8);

    // Check exact 3P/4P tile composition: 9 food, 9 energy, 9 settlement (3x1, 2x2, 2x3, 2x4)
    const p1All = [s3.players.p1.handTile!, ...s3.players.p1.tileBag];
    expect(p1All.filter((t) => t.kind === 'food').length).toBe(9);
    expect(p1All.filter((t) => t.kind === 'energy').length).toBe(9);
    const p1Settle = p1All.filter((t) => t.kind === 'settlement');
    expect(p1Settle.length).toBe(9);
    expect(p1Settle.filter((t) => t.value === 1).length).toBe(3);
    expect(p1Settle.filter((t) => t.value === 2).length).toBe(2);
    expect(p1Settle.filter((t) => t.value === 3).length).toBe(2);
    expect(p1Settle.filter((t) => t.value === 4).length).toBe(2);

    const s4 = createInitialGameState({
      roomCode: 'TEST4P',
      mapId: 'scotland',
      seed: 303,
      players: [
        { id: 'p1', name: 'ผู้เล่น 1', clan: 'red' },
        { id: 'p2', name: 'ผู้เล่น 2', clan: 'blue' },
        { id: 'p3', name: 'ผู้เล่น 3', clan: 'yellow' },
        { id: 'p4', name: 'ผู้เล่น 4', clan: 'purple' },
      ],
    });
    expect(s4.blockedSpaceIds.length).toBe(0);
    expect(s4.players.p1.remainingTilesCount).toBe(27);
  });

  it('scores connected farm clusters and port/offshore bonuses properly', () => {
    const state = createInitialGameState({
      roomCode: 'FARM',
      mapId: 'scotland',
      seed: 1,
      players: [
        { id: 'p1', name: 'A', clan: 'red' },
        { id: 'p2', name: 'B', clan: 'blue' },
      ],
    });

    const spaceById = makeSpaceMap(SCOTLAND_MAP.spaces);
    const portFood = SCOTLAND_MAP.spaces.find(
      (s) =>
        !s.blockedIn23P &&
        s.isPort &&
        (s.terrain === 'food' || s.terrain === 'blank') &&
        getNeighborSpaceIds(s.id, spaceById).some((nid) => {
          const n = spaceById.get(nid)!;
          return !n.blockedIn23P && (n.terrain === 'food' || n.terrain === 'blank');
        })
    )!;
    const adjFoodId = getNeighborSpaceIds(portFood.id, spaceById).find((nid) => {
      const n = spaceById.get(nid)!;
      return !n.blockedIn23P && (n.terrain === 'food' || n.terrain === 'blank');
    })!;

    state.players.p1.handTile = { id: 'f1', kind: 'food', value: 1 };
    const prev1 = previewMove(state, 'p1', portFood.id);
    expect(prev1.isLegal).toBe(true);
    expect(prev1.farmClusterPoints).toBe(1);
    expect(prev1.portOrOffshorePoints).toBe(1);
    expect(prev1.totalPointsForActivePlayer).toBe(2);

    let next = applyMove(state, 'p1', portFood.id);
    expect(next.players.p1.score).toBe(2);

    // P2 plays elsewhere on food/blank
    next.players.p2.handTile = { id: 'f_p2', kind: 'food', value: 1 };
    const p2Space = getLegalSpaces(next, 'p2')[0];
    next = applyMove(next, 'p2', p2Space);

    // P1 places adjacent food tile -> cluster of 2 (+2 pts) + optional port
    next.players.p1.handTile = { id: 'f2', kind: 'food', value: 1 };
    const adjSpace = spaceById.get(adjFoodId)!;
    const expectedPort = adjSpace.isPort ? 1 : 0;
    const prev2 = previewMove(next, 'p1', adjFoodId);
    expect(prev2.farmClusterPoints).toBe(2);
    expect(prev2.portOrOffshorePoints).toBe(expectedPort);
  });

  it('scores settlements for solo & contested groups with completing-player-loses-ties rule', () => {
    const state = createInitialGameState({
      roomCode: 'SETTLE',
      mapId: 'ireland',
      seed: 7,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
        { id: 'p3', name: 'P3', clan: 'yellow' },
      ],
    });

    // Solo size-2 settlement => 8 pts
    const size2 = IRELAND_MAP.settlementGroups.find(
      (g) => g.size === 2 && !IRELAND_MAP.spaces.find((s) => s.id === g.spaceIds[0])?.blockedIn23P
    )!;
    state.boardPlacements[size2.spaceIds[0]] = {
      tile: { id: 's1', kind: 'settlement', value: 2 },
      ownerId: 'p1',
      clan: 'red',
      placedTurn: 1,
    };
    state.players.p1.handTile = { id: 's2', kind: 'settlement', value: 1 };
    const soloPrev = previewMove(state, 'p1', size2.spaceIds[1]);
    expect(soloPrev.settlementCompletions.length).toBe(1);
    expect(soloPrev.settlementCompletions[0].awards).toEqual([
      { playerId: 'p1', clan: 'red', points: 8, isSolo: true },
    ]);

    // Contested size-3 settlement with 3-way tie (value 2 each): p2 completes -> p2 loses tie!
    // Clockwise from p2 (seat 1) in [p1, p2, p3]: p3 (seat 2) is 1st clockwise -> 8 pts, p1 (seat 0) is 2nd -> 5 pts, p2 gets 0!
    const size3 = IRELAND_MAP.settlementGroups.find(
      (g) => g.size === 3 && !IRELAND_MAP.spaces.find((s) => s.id === g.spaceIds[0])?.blockedIn23P
    )!;
    state.activePlayerIndex = 1; // p2
    state.boardPlacements[size3.spaceIds[0]] = {
      tile: { id: 't1', kind: 'settlement', value: 2 },
      ownerId: 'p1',
      clan: 'red',
      placedTurn: 2,
    };
    state.boardPlacements[size3.spaceIds[1]] = {
      tile: { id: 't3', kind: 'settlement', value: 2 },
      ownerId: 'p3',
      clan: 'yellow',
      placedTurn: 3,
    };
    state.players.p2.handTile = { id: 't2', kind: 'settlement', value: 2 };
    const tiePrev = previewMove(state, 'p2', size3.spaceIds[2]);
    expect(tiePrev.settlementCompletions[0].awards).toEqual([
      { playerId: 'p3', clan: 'yellow', points: 8, isSolo: false },
      { playerId: 'p1', clan: 'red', points: 5, isSolo: false },
    ]);

    // Solo size-4 Ireland sprawling settlement => 25 pts
    const size4 = IRELAND_MAP.settlementGroups.find(
      (g) => g.size === 4 && !IRELAND_MAP.spaces.find((s) => s.id === g.spaceIds[0])?.blockedIn23P
    )!;
    state.activePlayerIndex = 0;
    for (let i = 0; i < 3; i++) {
      state.boardPlacements[size4.spaceIds[i]] = {
        tile: { id: `sp4_${i}`, kind: 'settlement', value: 1 },
        ownerId: 'p1',
        clan: 'red',
        placedTurn: i + 1,
      };
    }
    state.players.p1.handTile = { id: 'sp4_3', kind: 'settlement', value: 1 };
    const solo4Prev = previewMove(state, 'p1', size4.spaceIds[3]);
    expect(solo4Prev.settlementCompletions[0].awards[0].points).toBe(25);
  });

  it('resolves dynamic castle control with adjacent-farm tie-break and active-player-loses-tie', () => {
    const state = createInitialGameState({
      roomCode: 'CASTLE',
      mapId: 'scotland',
      seed: 12,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
      ],
    });
    const spaceById = makeSpaceMap(SCOTLAND_MAP.spaces);
    const edinburgh = state.castles.castle_edinburgh;
    const neighbors = getNeighborSpaceIds(edinburgh.spaceId, spaceById).filter((nid) => {
      const sp = spaceById.get(nid)!;
      return sp.terrain === 'food' || sp.terrain === 'energy' || sp.terrain === 'blank';
    });
    expect(neighbors.length).toBeGreaterThanOrEqual(2);

    // P1 places 1 farm adjacent -> P1 controls Edinburgh
    const n0Terrain = spaceById.get(neighbors[0])?.terrain;
    state.players.p1.handTile = {
      id: 'f1',
      kind: n0Terrain === 'energy' ? 'energy' : 'food',
      value: 1,
    };
    let next = applyMove(state, 'p1', neighbors[0]);
    expect(next.castles.castle_edinburgh.controllerId).toBe('p1');

    // P2 places 1 farm adjacent -> tied 1 tile & 1 farm, P2 is active so P2 loses tie! P1 keeps control!
    const n1Terrain = spaceById.get(neighbors[1])?.terrain;
    next.players.p2.handTile = {
      id: 'f2',
      kind: n1Terrain === 'energy' ? 'energy' : 'food',
      value: 1,
    };
    next = applyMove(next, 'p2', neighbors[1]);
    expect(next.castles.castle_edinburgh.controllerId).toBe('p1');

    // Check tie-break 1: adjacent farm beats adjacent settlement when tied on total adjacent tiles
    const stirling = next.castles.castle_stirling;
    const stAdj = getNeighborSpaceIds(stirling.spaceId, spaceById);
    const settleAdj = stAdj.find((id) => spaceById.get(id)?.terrain === 'settlement')!;
    const farmAdj = stAdj.find((id) => {
      const t = spaceById.get(id)?.terrain;
      return t === 'food' || t === 'energy' || t === 'blank';
    })!;
    if (settleAdj && farmAdj) {
      next.activePlayerIndex = 0;
      next.players.p1.handTile = { id: 's1', kind: 'settlement', value: 1 };
      next = applyMove(next, 'p1', settleAdj);
      expect(next.castles.castle_stirling.controllerId).toBe('p1');

      // P2 places a farm -> 1 tile (1 farm) vs P1 1 tile (0 farms) -> P2 takes Stirling!
      const farmTerrain = spaceById.get(farmAdj)?.terrain;
      next.players.p2.handTile = {
        id: 'f3',
        kind: farmTerrain === 'energy' ? 'energy' : 'food',
        value: 1,
      };
      next = applyMove(next, 'p2', farmAdj);
      expect(next.castles.castle_stirling.controllerId).toBe('p2');
    }
  });

  it('claims Scotland Cathedrals (Secret Mission) and redacts hidden info in sanitizeStateForPlayer', () => {
    const state = createInitialGameState({
      roomCode: 'CATH',
      mapId: 'scotland',
      seed: 42,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
      ],
    });
    const spaceById = makeSpaceMap(SCOTLAND_MAP.spaces);
    const cath = Object.values(state.cathedrals)[0];
    const adjPlayable = getNeighborSpaceIds(cath.spaceId, spaceById).find((nid) => {
      const sp = spaceById.get(nid)!;
      return !sp.blockedIn23P && (sp.terrain === 'food' || sp.terrain === 'blank');
    })!;

    state.players.p1.handTile = { id: 'f_cath', kind: 'food', value: 1 };
    const next = applyMove(state, 'p1', adjPlayable);
    expect(next.cathedrals[cath.id].claimedByPlayerId).toBe('p1');
    expect(next.cathedrals[cath.id].claimedFromSpaceId).toBe(adjPlayable);
    expect(next.players.p1.secretMissions.length).toBe(2);

    // Sanitize for P2 -> P1's handTile and secretMissions MUST be hidden!
    const sanP2 = sanitizeStateForPlayer(next, 'p2');
    expect(sanP2.players.p1.handTile).toBeNull();
    expect(sanP2.players.p1.secretMissions).toEqual([]);
    expect(sanP2.players.p1.secretMissionCount).toBe(2);
    expect(sanP2.players.p2.handTile).not.toBeNull();
    expect(sanP2.players.p2.secretMissions.length).toBe(1);

    // When finished, secretMissions are revealed
    const finished: GameState = { ...next, phase: 'finished' };
    const sanFinished = sanitizeStateForPlayer(finished, 'p2');
    expect(sanFinished.players.p1.secretMissions.length).toBe(2);
  });

  it('triggers Ireland Round Tower extra turn and Public Mission scoring', () => {
    const state = createInitialGameState({
      roomCode: 'IRE',
      mapId: 'ireland',
      seed: 55,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
      ],
    });
    const spaceById = makeSpaceMap(IRELAND_MAP.spaces);
    const rt = Object.values(state.roundTowers)[0];
    rt.token = {
      id: 'tok_test_extra',
      titleTh: 'เทิร์นพิเศษทดสอบ',
      descriptionTh: 'ได้เล่นต่อทันที',
      badgeTh: 'เทิร์นพิเศษ',
      effectType: 'extra_turn',
      value: 1,
    };

    const adjPlayable = getNeighborSpaceIds(rt.spaceId, spaceById).find((nid) => {
      const sp = spaceById.get(nid)!;
      return !sp.blockedIn23P && (sp.terrain === 'food' || sp.terrain === 'blank');
    })!;

    state.players.p1.handTile = { id: 'f_rt', kind: 'food', value: 1 };
    const afterRt = applyMove(state, 'p1', adjPlayable);
    expect(afterRt.roundTowers[rt.id].claimedByPlayerId).toBe('p1');
    // Extra turn keeps activePlayerIndex on p1 (index 0)
    expect(afterRt.activePlayerIndex).toBe(0);
  });

  it('resolves Scotland and Ireland endgame tie-breakers accurately', () => {
    // Scotland: Edinburgh wins tie over Stirling
    const scot = createInitialGameState({
      roomCode: 'TIE_S',
      mapId: 'scotland',
      seed: 9,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
      ],
    });
    scot.players.p1.secretMissions = [];
    scot.players.p2.secretMissions = [];
    scot.players.p1.score = 30;
    scot.players.p2.score = 30;
    scot.castles.castle_edinburgh.controllerId = 'p2';
    scot.castles.castle_stirling.controllerId = 'p1';
    const scotSummary = computeFinalScoring(scot);
    expect(scotSummary.winnerIds).toEqual(['p2']);
    expect(scotSummary.isSharedVictory).toBe(false);

    // Ireland: Blarney wins tie; if neither has Blarney, Hill of Tara adjacency wins tie
    const ire = createInitialGameState({
      roomCode: 'TIE_I',
      mapId: 'ireland',
      seed: 10,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
      ],
    });
    ire.players.p1.score = 40;
    ire.players.p2.score = 40;
    const ireById = makeSpaceMap(IRELAND_MAP.spaces);
    const taraAdj = getNeighborSpaceIds(IRELAND_MAP.hillOfTaraSpaceId!, ireById);
    ire.boardPlacements[taraAdj[0]] = {
      tile: { id: 'x1', kind: 'food', value: 1 },
      ownerId: 'p2',
      clan: 'blue',
      placedTurn: 1,
    };
    ire.boardPlacements[taraAdj[1]] = {
      tile: { id: 'x2', kind: 'food', value: 1 },
      ownerId: 'p2',
      clan: 'blue',
      placedTurn: 2,
    };
    ire.boardPlacements[taraAdj[2]] = {
      tile: { id: 'x3', kind: 'food', value: 1 },
      ownerId: 'p1',
      clan: 'red',
      placedTurn: 3,
    };
    const ireSummary = computeFinalScoring(ire);
    expect(ireSummary.winnerIds).toEqual(['p2']);
    expect(ireSummary.tieBreakerUsedTh).toContain('เนินเขาทารา');
  });

  it('awards Ireland Public Missions 1st/2nd and Round Tower endgame bonuses', () => {
    const state = createInitialGameState({
      roomCode: 'PUB',
      mapId: 'ireland',
      seed: 99,
      players: [
        { id: 'p1', name: 'P1', clan: 'red' },
        { id: 'p2', name: 'P2', clan: 'blue' },
      ],
    });
    // Replace public mission 0 with balanced_farms eachCount 1 for quick test
    state.publicMissions = [
      {
        id: 'pm_test_offshore',
        titleTh: 'ทดสอบนอกชายฝั่ง',
        descriptionTh: 'วางนอกชายฝั่ง 1 ช่อง',
        firstPlacePoints: 7,
        secondPlacePoints: 3,
        target: 1,
        condition: { type: 'port_or_offshore_tiles', count: 1 },
        claimedFirstByPlayerId: null,
        claimedSecondByPlayerIds: [],
      },
    ];
    const offshoreSpaces = IRELAND_MAP.spaces.filter(
      (s) => !s.blockedIn23P && s.isOffshore && (s.terrain === 'food' || s.terrain === 'blank')
    );
    state.players.p1.handTile = { id: 'f_off1', kind: 'food', value: 1 };
    let next = applyMove(state, 'p1', offshoreSpaces[0].id);
    // 1 farm + 1 offshore + 7 public mission 1st = 9
    expect(next.players.p1.score).toBe(9);
    expect(next.publicMissions[0].claimedFirstByPlayerId).toBe('p1');

    next.players.p2.handTile = { id: 'f_off2', kind: 'food', value: 1 };
    next = applyMove(next, 'p2', offshoreSpaces[1].id);
    expect(next.publicMissions[0].claimedSecondByPlayerIds).toContain('p2');
    // p2 gets at least 1 farm + 1 offshore + 3 public mission 2nd = 5
    expect(next.players.p2.score).toBeGreaterThanOrEqual(5);

    // Give p1 an endgame Round Tower token (+2 per castle) and 1 castle
    next.players.p1.roundTowerTokens.push({
      id: 'tok_end_c',
      titleTh: 'พันธสัญญาปราสาท',
      descriptionTh: '+2 ต่อปราสาท',
      badgeTh: '+2/ปราสาท',
      effectType: 'endgame_per_castle',
      value: 2,
    });
    next.castles.castle_dublin.controllerId = 'p1';

    const summary = computeFinalScoring(next);
    const p1Standing = summary.standings.find((s) => s.playerId === 'p1')!;
    expect(p1Standing.castleScore).toBe(5);
    expect(p1Standing.roundTowerEndgameScore).toBe(2);
  });

  it('plays through to the final score on every map with 2–4 players', () => {
    for (const mapId of ['scotland', 'ireland', 'thailand', 'iceland', 'dubai'] as const) {
      for (const count of [2, 3, 4] as const) {
        const roster = Array.from({ length: count }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `ผู้เล่น ${idx + 1}`,
          clan: (['red', 'blue', 'yellow', 'purple'] as const)[idx],
        }));

        let state = createInitialGameState({
          roomCode: `FULL_${mapId}_${count}`,
          mapId,
          seed: mapId === 'scotland' ? 777 + count : 888 + count,
          players: roster,
        });

        let guard = 0;
        while (state.phase === 'playing' && guard < 300) {
          guard++;
          const activeId = state.playerOrder[state.activePlayerIndex];
          const legal = getLegalSpaces(state, activeId);
          expect(legal.length).toBeGreaterThan(0);
          state = applyMove(state, activeId, legal[0]);
        }

        expect(state.phase).toBe('finished');
        expect(state.gameOverSummary).toBeDefined();
        expect(state.gameOverSummary!.standings.length).toBe(count);
        for (const row of state.gameOverSummary!.standings) {
          const recordedScore = state.actionLog
            .flatMap((entry) => entry.scoreAwards ?? [])
            .filter((award) => award.playerId === row.playerId)
            .reduce((total, award) => total + award.points, 0);
          expect(recordedScore).toBe(row.inGameScore);
          expect(row.totalScore).toBe(
            recordedScore + row.incompleteSettlementScore + row.castleScore +
              row.secretMissionScore + row.roundTowerEndgameScore
          );
        }

        if (mapId !== 'ireland') {
          const prog = getMissionProgress(state.players.p1.secretMissions[0], state, 'p1');
          expect(prog.target).toBeGreaterThan(0);
        } else {
          const prog = getMissionProgress(state.publicMissions[0], state, 'p1');
          expect(prog.target).toBeGreaterThan(0);
        }
      }
    }
  });

  it('requires both banks of the Chao Phraya to be connected by the same clan', () => {
    const state = createInitialGameState({
      roomCode: 'THAI',
      mapId: 'thailand',
      seed: 1,
      players: [
        { id: 'p1', name: 'A', clan: 'red' },
        { id: 'p2', name: 'B', clan: 'blue' },
      ],
    });
    const condition = { type: 'connect_spaces', spaceIds: ['-1,0', '1,0'] } as const;
    const mission = { ...condition, spaceIds: [...condition.spaceIds] };
    const tile = { id: 'food', kind: 'food', value: 1 } as const;
    state.boardPlacements['-1,0'] = { tile, ownerId: 'p1', clan: 'red', placedTurn: 1 };
    state.boardPlacements['1,0'] = { tile, ownerId: 'p1', clan: 'red', placedTurn: 3 };
    expect(evaluateMissionCondition(mission, state, 'p1').completed).toBe(false);
    state.boardPlacements['0,0'] = { tile, ownerId: 'p2', clan: 'blue', placedTurn: 2 };
    expect(evaluateMissionCondition(mission, state, 'p1').completed).toBe(false);
    state.boardPlacements['0,0'] = { tile, ownerId: 'p1', clan: 'red', placedTurn: 4 };
    expect(evaluateMissionCondition(mission, state, 'p1').completed).toBe(true);
  });

  it('previews and awards each expansion placement bonus once', () => {
    const cases = [
      { mapId: 'thailand', target: '0,0', kind: 'food', supports: [['-1,0', 'food'], ['1,0', 'food']], points: 4 },
      { mapId: 'iceland', target: '4,-4', kind: 'energy', supports: [
        ['2,-4', 'energy'],
        ['3,-4', 'energy'], ['4,-3', 'energy'], ['5,-3', 'energy'],
      ], points: 4 },
      { mapId: 'dubai', target: '0,-4', kind: 'settlement', supports: [['1,-4', 'food'], ['1,-5', 'energy']], points: 3 },
    ] as const;

    for (const { mapId, target, kind, supports, points } of cases) {
      const state = createInitialGameState({
        roomCode: 'BONUS',
        mapId,
        seed: 1,
        players: [
          { id: 'p1', name: 'A', clan: 'red' },
          { id: 'p2', name: 'B', clan: 'blue' },
        ],
      });
      state.players.p1.handTile = { id: 'new', kind, value: 1 };
      for (const [spaceId, supportKind] of supports) {
        expect(isSpacePlayableForTile(
          BOARD_MAPS[mapId].spaces.find((space) => space.id === spaceId)!,
          { id: spaceId, kind: supportKind, value: 1 }, new Set(state.blockedSpaceIds), state.boardPlacements
        ).ok).toBe(true);
        state.boardPlacements[spaceId] = {
          ownerId: 'p1', clan: 'red', placedTurn: 1,
          tile: { id: spaceId, kind: supportKind, value: 1 },
        };
      }
      const preview = previewMove(state, 'p1', target);
      expect(preview.isLegal).toBe(true);
      expect(preview.mapBonuses?.map((bonus) => bonus.points)).toEqual([points]);

      const next = applyMove(state, 'p1', target);
      expect(next.players.p1.score).toBe(preview.totalPointsForActivePlayer);
      expect(next.actionLog[0].scoreAwards?.filter((award) => award.category === 'mapBonus'))
        .toEqual([{ playerId: 'p1', category: 'mapBonus', points }]);
    }
  });

  it('limits uncontested repeated farm scoring through the layout using the actual preview rules', () => {
    for (const mapId of ['thailand', 'iceland', 'dubai'] as const) {
      const map = BOARD_MAPS[mapId];
      for (const compact of [false, true]) {
        const byId = new Map(map.spaces.map((space) => [space.id, space]));
        for (const kind of ['food', 'energy'] as const) {
          const eligible = new Set(map.spaces.filter((space) => (!compact || !space.blockedIn23P) &&
            (space.terrain === kind || space.terrain === 'blank')).map((space) => space.id));
          const regions = getAllConnectedComponents([...eligible], byId, (id) => eligible.has(id))
            .sort((a, b) => b.length - a.length);
          for (const budget of [9, 12]) {
            const state = createInitialGameState({
              roomCode: 'GROWTH', mapId, seed: 42,
              players: (compact ? ['red', 'blue'] as const : ['red', 'blue', 'yellow', 'purple'] as const)
                .map((clan, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, clan })),
            });
            let remaining = budget;
            let points = 0;
            for (const region of regions) {
              for (const spaceId of region.slice(0, remaining)) {
                const tile = { id: spaceId, kind, value: 1 } as const;
                state.players.p1.handTile = tile;
                const preview = previewMove(state, 'p1', spaceId);
                expect(preview.isLegal).toBe(true);
                expect(preview.farmClusterPoints).toBeLessThanOrEqual(7);
                points += preview.farmClusterPoints;
                state.boardPlacements[spaceId] = { tile, ownerId: 'p1', clan: 'red', placedTurn: budget - remaining + 1 };
                remaining--;
              }
              if (!remaining) break;
            }
            const layout = analyzeResourceLayout(map, kind, compact);
            expect(remaining).toBe(0);
            expect(points).toBe(budget === 9 ? layout.farmScoreCeiling9 : layout.farmScoreCeiling12);
          }
        }
      }
    }
  });

  it('awards Thai crossings to either resource regardless of which of the three spaces is completed last', () => {
    for (const kind of ['food', 'energy'] as const) {
      for (const r of [-4, 0, 4]) {
        const q = -Math.floor(r / 2);
        const crossing = [hexKey(q - 1, r), hexKey(q, r), hexKey(q + 1, r)];
        for (const target of crossing) {
          const state = createInitialGameState({
            roomCode: 'CROSSING', mapId: 'thailand', seed: 1,
            players: [{ id: 'p1', name: 'A', clan: 'red' }, { id: 'p2', name: 'B', clan: 'blue' }],
          });
          state.players.p1.handTile = { id: 'last', kind, value: 1 };
          for (const id of crossing.filter((id) => id !== target)) {
            state.boardPlacements[id] = {
              ownerId: 'p1', clan: 'red', placedTurn: 1,
              tile: { id, kind, value: 1 },
            };
          }
          const preview = previewMove(state, 'p1', target);
          expect(preview.isLegal).toBe(true);
          expect(preview.mapBonuses?.map((bonus) => bonus.points)).toEqual([4]);
          expect(preview.portOrOffshorePoints).toBe(0);
          const next = applyMove(state, 'p1', target);
          expect(next.actionLog[0].scoreAwards?.filter((award) => award.category === 'mapBonus'))
            .toEqual([{ playerId: 'p1', category: 'mapBonus', points: 4 }]);
          expect(evaluateMissionCondition({ type: 'port_or_offshore_tiles', count: 1 }, next, 'p1').current).toBe(0);
        }
      }
    }
  });
});
