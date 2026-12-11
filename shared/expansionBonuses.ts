import { getAllConnectedComponents, getNeighborSpaceIds, hexKey } from './hex';
import type { BoardMap, HexSpace, MovePreview, PlacedTile } from './types';

type PlacementBonus = NonNullable<MovePreview['mapBonuses']>[number];

export const EXPANSION_PLACEMENT_RULES_TH = {
  thailand: 'ครองท่าข้ามและช่องตรงข้ามทั้งสองฝั่งด้วยไทล์ของคุณ รับ +4 ครั้งเดียวต่อท่าข้าม',
  iceland: 'ต่อไทล์พลังงานของคุณให้สถานีความร้อนเชื่อมถึงกัน รับ +4 ต่อการเชื่อมใหม่',
  dubai: 'วางอาคารติดเหมืองแร่หรือบ่อน้ำมันของคุณ รับ +1 ถ้าติดทั้งสองชนิดรับ +3',
};

export function getExpansionBonuses(
  map: BoardMap,
  spaces: ReadonlyMap<string, HexSpace>,
  placements: Record<string, PlacedTile>,
  spaceId: string,
  energyCluster: string[],
): PlacementBonus[] {
  const { ownerId, tile } = placements[spaceId];
  const owns = (id: string) => placements[id]?.ownerId === ownerId;

  if (map.id === 'thailand') {
    return map.spaces.filter((space) => space.isCrossing).flatMap(({ id, coord: { q, r } }) => {
      const crossing = [hexKey(q - 1, r), id, hexKey(q + 1, r)];
      return crossing.includes(spaceId) && crossing.every(owns)
        ? [{ labelTh: 'เชื่อมท่าข้ามสองฝั่ง', points: 4, spaceIds: crossing }]
        : [];
    });
  }

  if (map.id === 'iceland' && tile.kind === 'energy') {
    const stations = energyCluster.filter((id) => spaces.get(id)?.isGeothermal);
    if (stations.length < 2) return [];
    const oldTiles = energyCluster.filter((id) => id !== spaceId);
    const oldTileSet = new Set(oldTiles);
    const oldNetworks = getAllConnectedComponents(oldTiles, spaces, (id) => oldTileSet.has(id));
    const linkedBefore = oldNetworks.reduce((sum, group) =>
      sum + Math.max(0, group.filter((id) => spaces.get(id)?.isGeothermal).length - 1), 0);
    const newLinks = stations.length - 1 - linkedBefore;
    return newLinks > 0
      ? [{ labelTh: 'เชื่อมสถานีความร้อนใต้พิภพ', points: newLinks * 4, spaceIds: stations }]
      : [];
  }

  if (map.id === 'dubai' && tile.kind === 'settlement') {
    const suppliers = getNeighborSpaceIds(spaceId, spaces)
      .filter((id) => owns(id) && placements[id].tile.kind !== 'settlement');
    const kinds = new Set(suppliers.map((id) => placements[id].tile.kind));
    return kinds.size > 0
      ? [{ labelTh: 'วัสดุก่อสร้างจากพื้นที่ติดกัน', points: kinds.size === 2 ? 3 : 1, spaceIds: suppliers }]
      : [];
  }

  return [];
}
