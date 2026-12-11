import { hexKey } from '../hex';
import type { BoardMap, HexSpace, SettlementGroup, TerrainType } from '../types';

// f/e: resources, g: geothermal energy, -: flexible resource space, ~: river crossing.
// Ports are overlays on existing coastal resource cells; they do not change terrain.
// Digits identify a settlement within one row; . is outside the board.
const terrainBySymbol: Record<string, TerrainType> = {
  f: 'food', e: 'energy', g: 'energy', '-': 'blank', '~': 'blank',
  '#': 'castle', '!': 'cathedral',
  '1': 'settlement', '2': 'settlement', '3': 'settlement',
};

function buildExpansion(
  meta: Pick<BoardMap, 'id' | 'nameTh' | 'subtitleTh' | 'descriptionTh'>,
  rows: string[],
  namedSpaces: Record<string, string>,
  blockedCells: string[],
  portCells: string[],
): BoardMap {
  const blocked = new Set(blockedCells);
  const ports = new Set(portCells);
  const spaces: HexSpace[] = [];
  const groups = new Map<string, string[]>();
  rows.forEach((row, rowIndex) => {
    const r = rowIndex - Math.floor(rows.length / 2);
    [...row].forEach((symbol, index) => {
      if (symbol === '.') return;
      const col = index - Math.floor(row.length / 2);
      const q = col - Math.floor(r / 2);
      const id = hexKey(q, r);
      const terrain = terrainBySymbol[symbol];
      const settlementGroupId = terrain === 'settlement' ? `${meta.id}-${r}-${symbol}` : undefined;
      const cellKey = `${col},${r}`;
      const nameTh = namedSpaces[cellKey] ?? (ports.has(cellKey) ? `ท่าเรือ ${portCells.indexOf(cellKey) + 1}` : undefined);
      spaces.push({
        id,
        coord: { q, r },
        terrain,
        nameTh: nameTh ?? (terrain === 'castle' ? `ป้อมชายแดน ${spaces.length + 1}`
          : terrain === 'cathedral' ? `วิหาร ${spaces.length + 1}` : undefined),
        settlementGroupId,
        blockedIn23P: blocked.has(`${col},${r}`),
        castleId: symbol === '#' ? `${meta.id}-fort-${id}` : undefined,
        cathedralId: symbol === '!' ? `${meta.id}-temple-${id}` : undefined,
        isPort: ports.has(cellKey),
        isCrossing: symbol === '~',
        isGeothermal: symbol === 'g',
      });
      if (settlementGroupId) {
        const group = groups.get(settlementGroupId) ?? [];
        group.push(id);
        groups.set(settlementGroupId, group);
      }
    });
  });

  const settlementGroups: SettlementGroup[] = Array.from(groups, ([id, spaceIds], index) => {
    const size = spaceIds.length as SettlementGroup['size'];
    return {
      id,
      nameTh: `${meta.id === 'dubai' ? 'เขตก่อสร้าง' : 'ชุมชน'} ${index + 1}`,
      size,
      spaceIds,
      payouts: size === 2 ? [5, 3] : size === 3 ? [8, 5] : size === 4 ? [12, 8, 5] : [],
      soloBonus: size === 2 ? 8 : size === 3 ? 13 : size === 4 ? 25 : 0,
    };
  });
  return { ...meta, spaces, settlementGroups };
}

export const THAILAND_MAP = buildExpansion({
  id: 'thailand',
  nameTh: 'ไทย',
  subtitleTh: 'ลุ่มน้ำเจ้าพระยา',
  descriptionTh: 'แย่งท่าข้ามสามแห่ง เชื่อมชุมชนสองฝั่ง และเลือกขยายฟาร์มเป็นหย่อมตามลำน้ำ',
}, [
  '.......ef.ee.......',
  '.....f11..f22e.....',
  '....f3!ee.e#1ef....',
  '....f11f-~-222.....',
  '.eeee.#ff.ef!.f....',
  '11ef...ef.f22fe....',
  '..ffe3!ee.e#1f.....',
  '....e111-~-222f....',
  '....fe#ff.f!eeefe..',
  '.....11fe.e..e.fe22',
  '....ee!ee.ff#.feff.',
  '....f111-~-22ff....',
  '....ee#ff.e!-ef....',
  '......11e.f22......',
  '.......f-.f........',
], {
  '0,-4': 'ท่าข้ามปากน้ำโพ',
  '0,0': 'ท่าข้ามกรุงเก่า',
  '0,4': 'ท่าข้ามปากเกร็ด',
  '-1,0': 'ทุ่งฝั่งตะวันตก',
  '1,0': 'ทุ่งฝั่งตะวันออก',
  '-3,-5': 'วิหารต้นน้ำ',
  '2,-5': 'ป้อมคุ้งเหนือ',
  '2,-1': 'ป้อมกรุงเก่า',
  '-3,1': 'ป้อมฝั่งตะวันตก',
}, [
  '-2,-7', '-1,-7', '1,-7', '2,-7',
  '-4,-6', '-3,-6', '-2,-6', '1,-6', '2,-6', '3,-6', '4,-6',
  '-8,-3', '-7,-3',
  '-7,-1',
  '7,1',
  '7,3', '8,3',
  '-3,6', '-2,6', '-1,6', '1,6', '2,6', '3,6',
  '-2,7', '-1,7', '1,7',
], [
  '-5,-5', '5,-5',
  '-6,-3',
  '-7,-2',
  '6,1',
  '6,3',
  '-5,5', '5,5',
]);

export const ICELAND_MAP = buildExpansion({
  id: 'iceland',
  nameTh: 'ไอซ์แลนด์',
  subtitleTh: 'วงแหวนภูเขาไฟ',
  descriptionTh: 'วางแผนผ่านชายฝั่งที่สลับทรัพยากร เชื่อมสถานีเป็นคู่ และชิงเส้นทางรอบภูเขาไฟ',
}, [
  '.....111..222......',
  '.......efe.........',
  '.....e11efe22f.....',
  '....f.!ff#fe!ff....',
  '....f11efge-22e....',
  '.eeeeffe...eg!f....',
  '11ee........e2.....',
  '..eff!f......#e....',
  '....ff-.....ffg....',
  '....f#e.....!!eff..',
  '.....11.......-ff22',
  '....f!.e...ee#efef.',
  '....f111f-222.g....',
  '....ee#fffe!ef.....',
  '.....e11e-f22e.....',
  '.......fe.e........',
  '.....11f.f22fe3....',
], {
  '-2,-4': 'ลานพลังงานฝั่งตะวันตก',
  '0,-4': 'สถานีความร้อนตะวันตกเฉียงเหนือ',
  '5,4': 'ลานพลังงานฝั่งตะวันออก',
  '3,-3': 'สถานีความร้อนเหนือ',
  '5,0': 'สถานีความร้อนตะวันออก',
  '-5,-3': 'ทางผ่านชายฝั่งเหนือ',
  '4,3': 'ป้อมชายฝั่งใต้',
}, [
  '1,-8', '2,-8', '3,-8',
  '-1,-7', '0,-7',
  '-8,-3', '-7,-3',
  '-7,-1',
  '7,1',
  '7,3', '8,3',
  '-2,7', '-1,7',
  '-4,8', '-3,8', '-2,8', '0,8', '3,8', '4,8', '5,8',
], [
  '-5,-5', '5,-5',
  '-6,-3',
  '-7,-2',
  '5,1', '6,1',
  '6,3',
  '-5,5',
]);

export const DUBAI_MAP = buildExpansion({
  id: 'dubai',
  nameTh: 'ดูไบ',
  subtitleTh: 'มหานครกลางทะเลทราย',
  descriptionTh: 'จัดเหมืองแร่และบ่อน้ำมันเป็นย่านรอบเขตก่อสร้าง แย่งจุดส่งวัสดุและท่าเรือ',
}, [
  '......ee...........',
  '.....f11..f22e.....',
  '....ff!ee.e#ee.....',
  '.....111f-e222f....',
  '.feff#eef.fe!ff....',
  '3333.11ef-ef22.....',
  '..fff11ef.ee22e....',
  '....e....-....e....',
  '....ee!fe.f#ffeef..',
  '....f11ef-f222.3333',
  '....ff#fe.e!f.efff.',
  '....e111e-f222e....',
  '....e-!fe.f#-fe....',
  '.....f11f.f22e.....',
  '......eef.ee.......',
], {
  '-1,-2': 'แหล่งแร่ฝั่งตะวันตก',
  '1,-2': 'แหล่งน้ำมันฝั่งตะวันออก',
  '-3,-5': 'ศูนย์สำรวจทะเลทราย',
  '2,-5': 'ป้อมอ่าวเหนือ',
  '2,1': 'ป้อมอ่าวกลาง',
}, [
  '-3,-7', '-2,-7',
  '-4,-6', '-3,-6', '-2,-6', '1,-6', '2,-6', '3,-6', '4,-6',
  '-8,-3',
  '-7,-1',
  '7,1',
  '8,3',
  '-4,6', '-3,6', '-2,6', '-1,6', '1,6', '2,6', '3,6', '4,6',
  '-3,7', '-2,7', '-1,7', '1,7', '2,7',
], [
  '5,-4',
  '-7,-3',
  '-6,-1',
  '6,1',
  '-5,2',
  '7,3',
  '-5,5', '5,5',
]);
