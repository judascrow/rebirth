import { describe, expect, it } from 'bun:test';
import {
  IRELAND_PUBLIC_MISSIONS,
  IRELAND_ROUND_TOWER_TOKENS,
  SCOTLAND_SECRET_MISSIONS,
  getSecretMissionDeck,
} from '../cards';
import { getConnectedComponent, getNeighborCoords, getNeighborSpaceIds, hexKey } from '../hex';
import { BOARD_MAPS, IRELAND_MAP, SCOTLAND_MAP } from '../maps';
import { analyzeResourceLayout } from '../mapAnalysis';
import type { BoardMap, HexSpace } from '../types';

function exteriorWater(map: BoardMap) {
  const occupied = new Set(map.spaces.map((space) => space.id));
  const minQ = Math.min(...map.spaces.map((space) => space.coord.q)) - 1;
  const maxQ = Math.max(...map.spaces.map((space) => space.coord.q)) + 1;
  const minR = Math.min(...map.spaces.map((space) => space.coord.r)) - 1;
  const maxR = Math.max(...map.spaces.map((space) => space.coord.r)) + 1;
  const queue = [{ q: minQ, r: minR }];
  const water = new Set([hexKey(minQ, minR)]);
  for (const coord of queue) {
    for (const next of getNeighborCoords(coord)) {
      const id = hexKey(next.q, next.r);
      if (next.q < minQ || next.q > maxQ || next.r < minR || next.r > maxR || occupied.has(id) || water.has(id)) continue;
      water.add(id); queue.push(next);
    }
  }
  return water;
}

function checkMapInvariants(map: BoardMap, expectedBlocked: number) {
  const spaceById = new Map<string, HexSpace>();
  const coordKeys = new Set<string>();

  for (const sp of map.spaces) {
    expect(spaceById.has(sp.id)).toBe(false);
    spaceById.set(sp.id, sp);
    const ck = `${sp.coord.q},${sp.coord.r}`;
    expect(coordKeys.has(ck)).toBe(false);
    coordKeys.add(ck);
  }

  const blockedCount = map.spaces.filter((s) => s.blockedIn23P).length;
  expect(blockedCount).toBe(expectedBlocked);

  const isPlayable = (sp: HexSpace, includeBlocked: boolean): boolean => {
    if (!includeBlocked && sp.blockedIn23P) return false;
    if (sp.isLandmark) return false;
    return (
      sp.terrain === 'food' ||
      sp.terrain === 'energy' ||
      sp.terrain === 'blank' ||
      sp.terrain === 'settlement'
    );
  };

  // 4P capacity
  const playable4P = map.spaces.filter((s) => isPlayable(s, true));
  const settlement4P = playable4P.filter((s) => s.terrain === 'settlement').length;
  const foodEligible4P = playable4P.filter(
    (s) => s.terrain === 'food' || s.terrain === 'blank'
  ).length;
  const energyEligible4P = playable4P.filter(
    (s) => s.terrain === 'energy' || s.terrain === 'blank'
  ).length;
  const farmBlank4P = playable4P.filter(
    (s) => s.terrain === 'food' || s.terrain === 'energy' || s.terrain === 'blank'
  ).length;

  expect(settlement4P).toBeGreaterThanOrEqual(36);
  expect(foodEligible4P).toBeGreaterThanOrEqual(36);
  expect(energyEligible4P).toBeGreaterThanOrEqual(36);
  expect(farmBlank4P).toBeGreaterThanOrEqual(72);

  // 2P/3P capacity
  const playable23P = map.spaces.filter((s) => isPlayable(s, false));
  const settlement23P = playable23P.filter((s) => s.terrain === 'settlement').length;
  const foodEligible23P = playable23P.filter(
    (s) => s.terrain === 'food' || s.terrain === 'blank'
  ).length;
  const energyEligible23P = playable23P.filter(
    (s) => s.terrain === 'energy' || s.terrain === 'blank'
  ).length;
  const farmBlank23P = playable23P.filter(
    (s) => s.terrain === 'food' || s.terrain === 'energy' || s.terrain === 'blank'
  ).length;

  expect(settlement23P).toBeGreaterThanOrEqual(27);
  expect(foodEligible23P).toBeGreaterThanOrEqual(27);
  expect(energyEligible23P).toBeGreaterThanOrEqual(27);
  expect(farmBlank23P).toBeGreaterThanOrEqual(54);

  // Every Castle, Cathedral, Round Tower, and Landmark has adjacent playable spaces (both 4P and 2-3P)
  const specialSpaces = map.spaces.filter(
    (s) =>
      s.terrain === 'castle' ||
      s.terrain === 'cathedral' ||
      s.terrain === 'round_tower' ||
      s.isLandmark
  );
  for (const sp of specialSpaces) {
    expect(sp.blockedIn23P).not.toBe(true);
    const neighbors = getNeighborSpaceIds(sp.id, spaceById).map((id) => spaceById.get(id)!);
    const playableAdj4P = neighbors.filter((n) => isPlayable(n, true));
    const playableAdj23P = neighbors.filter((n) => isPlayable(n, false));
    expect(playableAdj4P.length).toBeGreaterThanOrEqual(1);
    expect(playableAdj23P.length).toBeGreaterThanOrEqual(1);
  }

  // Every SettlementGroup is contiguous, matches declared size, and has uniform blockedIn23P
  const seenSettlementSpaces = new Set<string>();
  for (const group of map.settlementGroups) {
    expect(group.spaceIds.length).toBe(group.size);
    const groupSet = new Set(group.spaceIds);
    const comp = getConnectedComponent(group.spaceIds[0], spaceById, (id) => groupSet.has(id));
    expect(comp.length).toBe(group.size);

    const firstBlocked = Boolean(spaceById.get(group.spaceIds[0])?.blockedIn23P);
    for (const sid of group.spaceIds) {
      const sp = spaceById.get(sid);
      expect(sp).toBeDefined();
      expect(sp!.terrain).toBe('settlement');
      expect(sp!.settlementGroupId).toBe(group.id);
      expect(Boolean(sp!.blockedIn23P)).toBe(firstBlocked);
      expect(seenSettlementSpaces.has(sid)).toBe(false);
      seenSettlementSpaces.add(sid);
    }
  }
  expect(seenSettlementSpaces.size).toBe(settlement4P);
}

describe('Board Maps Invariants', () => {
  for (const [mapId, blocked] of [['thailand', 26], ['iceland', 20], ['dubai', 26]] as const) {
    const map = BOARD_MAPS[mapId];
    it(`${mapId} redistributes its existing spaces into lateral peninsulas`, () => {
      expect(map.spaces).toHaveLength({ thailand: 139, iceland: 135, dubai: 141 }[mapId]);
      if (mapId === 'dubai') {
        for (const group of map.settlementGroups.filter((group) => group.size === 4)) {
          const cols = group.spaceIds.map((id) => map.spaces.find((space) => space.id === id)!)
            .map((space) => space.coord.q + Math.floor(space.coord.r / 2));
          expect(cols.every((col) => col <= -6) || cols.every((col) => col >= 6)).toBe(true);
        }
      }
    });
    if (mapId !== 'dubai') {
      it(`${mapId} keeps every inherited mission and adapts its actual map targets`, () => {
        const deck = getSecretMissionDeck(mapId);
        expect(deck).toHaveLength(SCOTLAND_SECRET_MISSIONS.length + 1 + (mapId === 'iceland' ? 2 : 0));
        expect(new Set(deck.map((card) => card.id)).size).toBe(deck.length);
        const pairs = deck.filter((card) => card.condition.type === 'control_specific_castles');
        expect(pairs).toHaveLength(4);
        for (const card of pairs) {
          if (card.condition.type !== 'control_specific_castles') continue;
          expect(new Set(card.condition.castleIds).size).toBe(2);
          for (const id of card.condition.castleIds) {
            expect(map.spaces.some((space) => space.castleId === id)).toBe(true);
          }
        }
        const coastal = deck.filter((card) => card.condition.type === 'port_or_offshore_tiles');
        expect(coastal.map((card) => card.target).sort()).toEqual([3, 5]);
        if (mapId === 'iceland') {
          expect(deck.filter((card) => card.condition.type === 'geothermal_tiles').map((card) => card.target).sort()).toEqual([2, 3]);
        }
      });
    }
    it(`${mapId} preserves capacity, whole settlements, and access to landmarks in both board sizes`, () => {
      checkMapInvariants(map, blocked);
    });

    for (const compact of [false, true]) {
      const spaces = map.spaces.filter((space) => !compact || !space.blockedIn23P);
      const byId = new Map(spaces.map((space) => [space.id, space]));
      it(`${mapId} has playable projections on both sides in each board size (compact=${compact})`, () => {
        const cols = spaces.map((space) => space.coord.q + Math.floor(space.coord.r / 2));
        expect(Math.max(...cols) - Math.min(...cols) + 1).toBe(19);
        expect(cols.some((col) => col <= -8)).toBe(true);
        expect(cols.some((col) => col >= 8)).toBe(true);
      });
      it(`${mapId} keeps eight balanced ports on the exterior coast (compact=${compact})`, () => {
        const ports = spaces.filter((space) => space.isPort);
        const water = exteriorWater(map);
        expect(ports).toHaveLength(8);
        expect(ports.filter((space) => space.terrain === 'food')).toHaveLength(4);
        expect(ports.filter((space) => space.terrain === 'energy')).toHaveLength(4);
        for (const port of ports) {
          expect(port.isCrossing).not.toBe(true);
          expect(port.blockedIn23P).not.toBe(true);
          expect(getNeighborCoords(port.coord).some((coord) => water.has(hexKey(coord.q, coord.r)))).toBe(true);
        }
      });
      it(`${mapId} keeps every tile placement connected to the playable board (compact=${compact})`, () => {
        const ids = spaces.filter((space) => ['food', 'energy', 'blank', 'settlement'].includes(space.terrain))
          .map((space) => space.id);
        const playable = new Set(ids);
        expect(getConnectedComponent(ids[0], byId, (id) => playable.has(id))).toHaveLength(ids.length);
      });
      it(`${mapId} breaks scoring routes into small regions, including every flexible space (compact=${compact})`, () => {
        const food = analyzeResourceLayout(map, 'food', compact);
        const energy = analyzeResourceLayout(map, 'energy', compact);
        expect(Math.abs(food.capacity - energy.capacity)).toBeLessThanOrEqual(4);
        for (const layout of [food, energy]) {
          expect(layout.networks[0]).toBe(7); // Retain the seven-tile missions.
          expect(layout.networks.filter((size) => size >= 3).length).toBeGreaterThanOrEqual(3);
          expect(layout.longestStraight).toBeLessThanOrEqual(4);
          expect(layout.farmScoreCeiling9).toBeLessThanOrEqual(31);
          expect(layout.farmScoreCeiling12).toBeLessThanOrEqual(43);
        }
      });

      if (mapId === 'thailand') {
        it(`allows either resource to compete for every river crossing (compact=${compact})`, () => {
          const crossings = spaces.filter((space) => space.isCrossing);
          expect(crossings).toHaveLength(3);
          for (const crossing of crossings) {
            expect(crossing.isPort).not.toBe(true);
            const { q, r } = crossing.coord;
            for (const id of [hexKey(q - 1, r), crossing.id, hexKey(q + 1, r)]) {
              expect(byId.get(id)?.terrain).toBe('blank');
            }
          }
        });
      }
      if (mapId === 'iceland') {
        it(`separates geothermal stations into two pairs reachable within seven tiles (compact=${compact})`, () => {
          const stations = spaces.filter((space) => space.isGeothermal);
          expect(stations).toHaveLength(4);
          for (const station of stations) {
            const seen = new Set([station.id]);
            const queue = [{ id: station.id, tiles: 1 }];
            let reachable = false;
            for (const { id, tiles } of queue) {
              if (id !== station.id && byId.get(id)?.isGeothermal) { reachable = true; break; }
              if (tiles === 7) continue;
              for (const neighbor of getNeighborSpaceIds(id, byId)) {
                const terrain = byId.get(neighbor)!.terrain;
                if (!seen.has(neighbor) && (terrain === 'energy' || terrain === 'blank')) {
                  seen.add(neighbor);
                  queue.push({ id: neighbor, tiles: tiles + 1 });
                }
              }
            }
            expect(reachable).toBe(true);
          }
          const stationNetworks = new Set(stations.map((station) =>
            getConnectedComponent(station.id, byId, (id) => ['energy', 'blank'].includes(byId.get(id)?.terrain ?? ''))
              .filter((id) => byId.get(id)?.isGeothermal).sort().join('|')
          ));
          expect(stationNetworks.size).toBe(2);
          for (const network of stationNetworks) expect(network.split('|')).toHaveLength(2);
        });
      }
      if (mapId === 'dubai') {
        it(`offers mixed supplies to at least half the building sites (compact=${compact})`, () => {
          const sites = spaces.filter((space) => space.terrain === 'settlement');
          const mixed = sites.filter((site) => {
            const neighbors = getNeighborSpaceIds(site.id, byId).map((id) => byId.get(id)!);
            return neighbors.some((space) => space.terrain === 'food' || space.terrain === 'blank') &&
              neighbors.some((space) => space.terrain === 'energy' || space.terrain === 'blank') &&
              // Two distinct supplier spaces are needed to own both resource kinds.
              neighbors.filter((space) => ['food', 'energy', 'blank'].includes(space.terrain)).length >= 2;
          });
          expect(mixed.length).toBeGreaterThanOrEqual(Math.ceil(sites.length / 2));
        });
      }
    }

    it(`${mapId} never deals a port mission requiring more ports than the compact board contains`, () => {
      const ports = map.spaces.filter((space) => !space.blockedIn23P && (space.isPort || space.isOffshore)).length;
      for (const mission of getSecretMissionDeck(mapId)) {
        if (mission.condition.type === 'port_or_offshore_tiles') {
          expect(mission.condition.count).toBeLessThanOrEqual(ports);
        }
      }
    });
  }

  it('Scotland map satisfies all capacity, landmark, and settlement invariants', () => {
    checkMapInvariants(SCOTLAND_MAP, 32);

    const castles = SCOTLAND_MAP.spaces.filter((s) => s.terrain === 'castle');
    const cathedrals = SCOTLAND_MAP.spaces.filter((s) => s.terrain === 'cathedral');
    const ports = SCOTLAND_MAP.spaces.filter((s) => s.isPort);

    expect(castles.length).toBe(8);
    expect(cathedrals.length).toBe(8);
    expect(ports.length).toBeGreaterThan(0);

    const castleNames = castles.map((c) => c.nameTh);
    expect(castleNames).toContain('ปราสาทเอดินบะระ');
    expect(castleNames).toContain('ปราสาทสเตอร์ลิง');
    expect(castleNames).toContain('ปราสาทอินเวอร์การ์รี');

    const sizes = new Set(SCOTLAND_MAP.settlementGroups.map((g) => g.size));
    expect(sizes.has(1)).toBe(true);
    expect(sizes.has(2)).toBe(true);
    expect(sizes.has(3)).toBe(true);
    expect(sizes.has(4)).toBe(false);
  });

  it('Ireland map satisfies all capacity, landmark, round tower, and sprawling invariants', () => {
    checkMapInvariants(IRELAND_MAP, 24);

    const castles = IRELAND_MAP.spaces.filter((s) => s.terrain === 'castle');
    const roundTowers = IRELAND_MAP.spaces.filter((s) => s.terrain === 'round_tower');
    const offshore = IRELAND_MAP.spaces.filter((s) => s.isOffshore);
    const hillOfTara = IRELAND_MAP.spaces.filter((s) => s.isHillOfTara);

    expect(castles.length).toBe(8);
    expect(roundTowers.length).toBe(8);
    expect(offshore.length).toBeGreaterThan(0);
    expect(hillOfTara.length).toBe(1);
    expect(hillOfTara[0].isLandmark).toBe(true);
    expect(hillOfTara[0].nameTh).toBe('เนินเขาทารา');

    const castleNames = castles.map((c) => c.nameTh);
    expect(castleNames).toContain('ปราสาทบลาร์นีย์');

    const sizes = new Set(IRELAND_MAP.settlementGroups.map((g) => g.size));
    expect(sizes.has(1)).toBe(true);
    expect(sizes.has(2)).toBe(true);
    expect(sizes.has(3)).toBe(true);
    expect(sizes.has(4)).toBe(true);
  });

  it('Mission decks and Round Tower tokens match implemented local counts and have Thai labels', () => {
    expect(SCOTLAND_SECRET_MISSIONS.length).toBe(28);
    expect(IRELAND_PUBLIC_MISSIONS.length).toBe(12);
    expect(IRELAND_ROUND_TOWER_TOKENS.length).toBe(14);

    for (const m of SCOTLAND_SECRET_MISSIONS) {
      expect(m.titleTh.length).toBeGreaterThan(0);
      expect(m.descriptionTh.length).toBeGreaterThan(0);
    }
    for (const pm of IRELAND_PUBLIC_MISSIONS) {
      expect(pm.firstPlacePoints).toBeGreaterThanOrEqual(6);
      expect(pm.firstPlacePoints).toBeLessThanOrEqual(8);
      expect(pm.secondPlacePoints).toBeGreaterThanOrEqual(3);
      expect(pm.secondPlacePoints).toBeLessThanOrEqual(4);
    }
  });
});
