import { describe, expect, it } from 'bun:test';
import {
  IRELAND_PUBLIC_MISSIONS,
  IRELAND_ROUND_TOWER_TOKENS,
  SCOTLAND_SECRET_MISSIONS,
} from '../cards';
import { getConnectedComponent, getNeighborSpaceIds } from '../hex';
import { IRELAND_MAP, SCOTLAND_MAP } from '../maps';
import type { BoardMap, HexSpace } from '../types';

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

  it('Mission decks and Round Tower tokens match official counts and have Thai labels', () => {
    expect(SCOTLAND_SECRET_MISSIONS.length).toBeGreaterThanOrEqual(24);
    expect(SCOTLAND_SECRET_MISSIONS.length).toBeLessThanOrEqual(32);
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
