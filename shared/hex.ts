import type { HexCoord, HexSpace, PlacedTile } from './types';

export const HEX_DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
] as const;

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

export function getNeighborCoords(coord: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map((d) => ({ q: coord.q + d.q, r: coord.r + d.r }));
}

function lookupSpace(
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>,
  id: string
): HexSpace | undefined {
  if (spaceById instanceof Map) {
    return spaceById.get(id);
  }
  return (spaceById as Record<string, HexSpace>)[id];
}

export function getNeighborSpaceIds(
  spaceId: string,
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>
): string[] {
  const space = lookupSpace(spaceById, spaceId);
  if (!space) return [];
  const result: string[] = [];
  for (const d of HEX_DIRECTIONS) {
    const nid = hexKey(space.coord.q + d.q, space.coord.r + d.r);
    const neighbor = lookupSpace(spaceById, nid);
    if (neighbor) {
      result.push(nid);
    }
  }
  return result;
}

export function getConnectedComponent(
  startId: string,
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>,
  predicate: (spaceId: string) => boolean
): string[] {
  if (!predicate(startId)) return [];
  const visited = new Set<string>([startId]);
  const queue: string[] = [startId];
  const component: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    component.push(current);
    for (const neighborId of getNeighborSpaceIds(current, spaceById)) {
      if (!visited.has(neighborId) && predicate(neighborId)) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    }
  }

  return component;
}

export function getAllConnectedComponents(
  spaceIds: Iterable<string>,
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>,
  predicate: (spaceId: string) => boolean
): string[][] {
  const visited = new Set<string>();
  const components: string[][] = [];

  for (const id of spaceIds) {
    if (visited.has(id) || !predicate(id)) continue;
    const comp = getConnectedComponent(id, spaceById, predicate);
    for (const memberId of comp) {
      visited.add(memberId);
    }
    components.push(comp);
  }

  return components;
}

/**
 * Checks whether two landmark/board spaces are connected via a contiguous chain of
 * tiles owned by `playerId` (where either endpoint can be touched via any adjacent tile of `playerId`).
 */
export function areSpacesConnectedByPlayer(
  spaceAId: string,
  spaceBId: string,
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>,
  placements: Record<string, PlacedTile>,
  playerId: string
): boolean {
  if (spaceAId === spaceBId) return true;

  const startTiles = getNeighborSpaceIds(spaceAId, spaceById).filter(
    (id) => placements[id]?.ownerId === playerId
  );
  if (placements[spaceAId]?.ownerId === playerId) {
    startTiles.push(spaceAId);
  }
  if (startTiles.length === 0) return false;

  const targetNeighbors = new Set(
    getNeighborSpaceIds(spaceBId, spaceById).filter((id) => placements[id]?.ownerId === playerId)
  );
  if (placements[spaceBId]?.ownerId === playerId) {
    targetNeighbors.add(spaceBId);
  }
  if (targetNeighbors.size === 0) return false;

  const visited = new Set<string>(startTiles);
  const queue = [...startTiles];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (targetNeighbors.has(current)) return true;
    for (const neighborId of getNeighborSpaceIds(current, spaceById)) {
      if (!visited.has(neighborId) && placements[neighborId]?.ownerId === playerId) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    }
  }

  return false;
}

/**
 * Counts how many distinct target spaces (e.g. castles) are in the largest
 * connected component of `playerId`'s placed tiles (including adjacency to each target space).
 */
export function maxTargetsConnectedByPlayer(
  targetSpaceIds: string[],
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>,
  placements: Record<string, PlacedTile>,
  playerId: string
): number {
  const playerSpaceIds = Object.keys(placements).filter(
    (id) => placements[id]?.ownerId === playerId
  );
  const components = getAllConnectedComponents(
    playerSpaceIds,
    spaceById,
    (id) => placements[id]?.ownerId === playerId
  );

  let maxTargets = 0;
  for (const comp of components) {
    const compSet = new Set(comp);
    let count = 0;
    for (const targetId of targetSpaceIds) {
      if (compSet.has(targetId)) {
        count++;
        continue;
      }
      const touchesComp = getNeighborSpaceIds(targetId, spaceById).some((nid) =>
        compSet.has(nid)
      );
      if (touchesComp) count++;
    }
    if (count > maxTargets) maxTargets = count;
  }

  return maxTargets;
}

export function getPlayerLargestNetworkSize(
  spaceById: ReadonlyMap<string, HexSpace> | Record<string, HexSpace>,
  placements: Record<string, PlacedTile>,
  playerId: string
): number {
  const playerSpaceIds = Object.keys(placements).filter(
    (id) => placements[id]?.ownerId === playerId
  );
  const components = getAllConnectedComponents(
    playerSpaceIds,
    spaceById,
    (id) => placements[id]?.ownerId === playerId
  );
  let max = 0;
  for (const comp of components) {
    if (comp.length > max) max = comp.length;
  }
  return max;
}

/** Pointy-top axial to 2D pixel conversion (convenient for SVG rendering). */
export function axialToPixel(coord: HexCoord, size: number): { x: number; y: number } {
  const x = size * (Math.sqrt(3) * coord.q + (Math.sqrt(3) / 2) * coord.r);
  const y = size * ((3 / 2) * coord.r);
  return { x, y };
}
