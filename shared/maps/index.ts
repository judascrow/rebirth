import type { BoardMap, MapId } from '../types';
import { IRELAND_MAP } from './ireland';
import { SCOTLAND_MAP } from './scotland';

export { SCOTLAND_MAP } from './scotland';
export { IRELAND_MAP } from './ireland';

export const BOARD_MAPS: Record<MapId, BoardMap> = {
  scotland: SCOTLAND_MAP,
  ireland: IRELAND_MAP,
};

export function getBoardMap(mapId: MapId): BoardMap {
  return BOARD_MAPS[mapId];
}
