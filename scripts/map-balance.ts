import { applyMove, createInitialGameState, getLegalSpaces, previewMove } from '../shared/engine';
import { analyzeResourceLayout } from '../shared/mapAnalysis';
import { BOARD_MAPS } from '../shared/maps';

const requestedMap = process.argv.find((arg) => arg.startsWith('--map='))?.split('=')[1];
const maps = (['thailand', 'iceland', 'dubai'] as const).filter((id) => !requestedMap || id === requestedMap);
if (!maps.length) throw new Error('--map must be thailand, iceland, or dubai');
const seeds = Number(process.argv.find((arg) => arg.startsWith('--seeds='))?.split('=')[1] ?? 0);
if (!Number.isInteger(seeds) || seeds < 0) throw new Error('--seeds must be a nonnegative integer');

for (const mapId of maps) {
  const map = BOARD_MAPS[mapId];
  for (const players of [2, 3, 4] as const) {
    const spaces = map.spaces.filter((space) => players === 4 || !space.blockedIn23P);
    const resources = (kind: 'food' | 'energy') => analyzeResourceLayout(map, kind, players < 4);
    console.log(JSON.stringify({
      mapId, players, food: resources('food'), energy: resources('energy'),
      spaces: spaces.length,
      columns: Math.max(...spaces.map((space) => space.coord.q + Math.floor(space.coord.r / 2))) -
        Math.min(...spaces.map((space) => space.coord.q + Math.floor(space.coord.r / 2))) + 1,
      ports: spaces.filter((space) => space.isPort).length,
      riverCrossings: spaces.filter((space) => space.isCrossing).length,
      settlement: spaces.filter((space) => space.terrain === 'settlement').length,
      blocked: map.spaces.length - spaces.length,
    }));

    if (!seeds) continue;
    const wins = Array(players).fill(0) as number[];
    const scores = Array(players).fill(0) as number[];
    let discarded = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      let state = createInitialGameState({
        roomCode: 'AUDIT', mapId, seed,
        players: Array.from({ length: players }, (_, index) => ({
          id: `p${index}`, name: `Seat ${index + 1}`,
          clan: (['red', 'blue', 'yellow', 'purple'] as const)[index],
        })),
      });
      const initialTiles = Object.values(state.players).reduce((sum, player) => sum + player.remainingTilesCount, 0);
      let moves = 0;
      while (state.phase === 'playing') {
        if (++moves > initialTiles) throw new Error(`Game did not finish: ${mapId}/${players}/${seed}`);
        const playerId = state.playerOrder[state.activePlayerIndex];
        const legal = getLegalSpaces(state, playerId);
        if (!legal.length) throw new Error(`No legal move: ${mapId}/${players}/${seed}`);
        // Identical greedy bots; rotate the scan to avoid favouring the first row on ties.
        const offset = (seed * 17 + moves * 13) % legal.length;
        const candidates = [...legal.slice(offset), ...legal.slice(0, offset)];
        let chosen = candidates[0];
        let best = -Infinity;
        for (const id of candidates) {
          const preview = previewMove(state, playerId, id);
          const value = preview.totalPointsForActivePlayer;
          if (value > best) { best = value; chosen = id; }
        }
        state = applyMove(state, playerId, chosen);
      }
      const standings = state.gameOverSummary!.standings;
      const top = Math.max(...standings.map((row) => row.totalScore));
      const winners = standings.filter((row) => row.totalScore === top);
      for (let seat = 0; seat < players; seat++) {
        scores[seat] += standings.find((row) => row.playerId === `p${seat}`)!.totalScore;
        if (winners.some((row) => row.playerId === `p${seat}`)) wins[seat] += 1 / winners.length;
      }
      discarded += initialTiles - moves;
    }
    console.log(JSON.stringify({
      mapId, players, seeds, policy: 'immediate-score greedy; rotated ties; tied top scores share wins',
      meanScoreBySeat: scores.map((score) => +(score / seeds).toFixed(1)),
      winShareBySeat: wins.map((wins) => +(wins / seeds).toFixed(3)),
      meanDiscardedTiles: +(discarded / seeds).toFixed(2),
    }));
  }
}
