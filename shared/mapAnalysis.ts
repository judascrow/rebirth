import { getAllConnectedComponents, hexKey } from './hex';
import type { BoardMap } from './types';

// Static geometry audit: blanks are usable by either resource, so they must be
// included when looking for long scoring routes, even before any tiles are placed.
export function analyzeResourceLayout(map: BoardMap, kind: 'food' | 'energy', compact: boolean) {
  const spaces = map.spaces.filter((space) => !compact || !space.blockedIn23P);
  const byId = new Map(spaces.map((space) => [space.id, space]));
  const ids = spaces.filter((space) => space.terrain === kind || space.terrain === 'blank').map((space) => space.id);
  const eligible = new Set(ids);
  const networks = getAllConnectedComponents(ids, byId, (id) => eligible.has(id))
    .map((group) => group.length).sort((a, b) => b - a);
  let longestStraight = 0;
  for (const id of ids) {
    const { q, r } = byId.get(id)!.coord;
    for (const [dq, dr] of [[1, 0], [0, 1], [1, -1]]) {
      let length = 0;
      while (eligible.has(hexKey(q + dq * length, r + dr * length))) length++;
      longestStraight = Math.max(longestStraight, length);
    }
  }
  function farmScoreCeiling(budget: number) {
    // With s tiles in one region, even uninterrupted growth pays at most
    // 1+2+...+s. Splitting or merging within the region cannot increase this.
    let best = Array(budget + 1).fill(-Infinity) as number[];
    best[0] = 0;
    for (const size of networks) {
      const next = [...best];
      for (let used = 0; used <= budget; used++) {
        for (let added = 1; added <= size && used + added <= budget; added++) {
          next[used + added] = Math.max(next[used + added], best[used] + added * (added + 1) / 2);
        }
      }
      best = next;
    }
    return best[budget];
  }
  return {
    capacity: ids.length, networks, longestStraight,
    farmScoreCeiling9: farmScoreCeiling(9),
    farmScoreCeiling12: farmScoreCeiling(12),
  };
}
