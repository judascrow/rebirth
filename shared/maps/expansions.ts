import { hexKey } from '../hex';
import type { BoardMap, HexSpace, SettlementGroup, TerrainType } from '../types';

const terrainBySymbol: Record<string, TerrainType> = {
  f: 'food', e: 'energy', g: 'energy', '-': 'blank', '+': 'blank',
  '#': 'castle', '!': 'cathedral',
  '1': 'settlement', '2': 'settlement', '3': 'settlement',
};

function buildExpansion(
  meta: Pick<BoardMap, 'id' | 'nameTh' | 'subtitleTh' | 'descriptionTh'>,
  rows: string[],
  namedSpaces: Record<string, string>,
): BoardMap {
  const spaces: HexSpace[] = [];
  const groups = new Map<string, string[]>();
  rows.forEach((row, rowIndex) => {
    const r = rowIndex - Math.floor(rows.length / 2);
    [...row].forEach((symbol, index) => {
      if (symbol === '.') return;
      const col = index - 5;
      const q = col - Math.floor(r / 2);
      const id = hexKey(q, r);
      const terrain = terrainBySymbol[symbol];
      const settlementGroupId = terrain === 'settlement' ? `${meta.id}-${r}-${symbol}` : undefined;
      const nameTh = namedSpaces[`${col},${r}`];
      spaces.push({
        id,
        coord: { q, r },
        terrain,
        nameTh: nameTh ?? (terrain === 'castle' ? `ป้อมชายแดน ${spaces.length + 1}`
          : terrain === 'cathedral' ? `วิหาร ${spaces.length + 1}` : undefined),
        settlementGroupId,
        castleId: symbol === '#' ? `${meta.id}-fort-${id}` : undefined,
        cathedralId: symbol === '!' ? `${meta.id}-temple-${id}` : undefined,
        isPort: symbol === '+',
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
  descriptionTh: 'ขยายฟาร์มริมน้ำและแย่งจุดข้ามแม่น้ำสามแห่งเพื่อเชื่อมชุมชนสองฝั่ง',
}, [
  '..fe-.fe...',
  '.f11e.e22f.',
  'e3!ef.f#1ef',
  'f11-f+f222e',
  'ef#ff.f-!fe',
  'e11-f.f22-e',
  'f3!ef.f#1ef',
  'e111f+f222e',
  'e-#ef.f!f-e',
  'f11-f.f22ee',
  'ee!ef.f-#fe',
  'e111f+f22ef',
  'e-#ff.f!-ef',
  '.e11f.f22f.',
  '..ee-.ef...',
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
});

export const ICELAND_MAP = buildExpansion({
  id: 'iceland',
  nameTh: 'ไอซ์แลนด์',
  subtitleTh: 'วงแหวนภูเขาไฟ',
  descriptionTh: 'เชื่อมแหล่งพลังงานตามชายฝั่งรอบเขตภูเขาไฟกลางเกาะ',
}, [
  '.111ff222e.',
  '...fe-e....',
  '.e11e--22e.',
  'ef!ef#fe!-e',
  'f11ge-e-22f',
  'e--e...eg!f',
  'e11.....-2f',
  'e!f.....-#e',
  'fe-.....e-e',
  'e#g.....!!e',
  'f11.....22-',
  'e!fe...fe#e',
  'e111--222fg',
  'ef#e-ee!fef',
  '.e11f-f22e.',
  '...e-fe....',
  '.11fff22ee3',
], {
  '-2,-4': 'ลานพลังงานฝั่งตะวันตก',
  '5,4': 'ลานพลังงานฝั่งตะวันออก',
  '3,-3': 'สถานีความร้อนเหนือ',
  '-3,1': 'สถานีความร้อนใต้',
  '-5,-3': 'ทางผ่านชายฝั่งเหนือ',
  '4,3': 'ป้อมชายฝั่งใต้',
});

export const DUBAI_MAP = buildExpansion({
  id: 'dubai',
  nameTh: 'ดูไบ',
  subtitleTh: 'มหานครกลางทะเลทราย',
  descriptionTh: 'ขยายเหมืองแร่และบ่อน้ำมัน พัฒนาเขตก่อสร้าง และแย่งพื้นที่รอบท่าเรือ',
}, [
  '..ff-.ee...',
  '.f11f.e22e.',
  'ff!ef.e#ee-',
  'f111f+e222e',
  'f#eef.ef!ef',
  'f11ef+ee22e',
  'f11ef.fe22e',
  'f1111+2222e',
  'ef!ef.f#fef',
  'e11fe+f222e',
  'fe#ff.e!eef',
  'f111f+e222e',
  'e-!ff.e#-ee',
  '.e11f.e22e.',
  '..fef.ee...',
], {
  '0,-4': 'ท่าเรือเหนือ',
  '0,-2': 'ท่าเรือเขตอุตสาหกรรม',
  '0,0': 'ท่าเรือกลางเมือง',
  '0,2': 'ท่าเรือเขตก่อสร้าง',
  '0,4': 'ท่าเรือใต้',
  '-1,-2': 'แหล่งแร่ฝั่งตะวันตก',
  '1,-2': 'แหล่งน้ำมันฝั่งตะวันออก',
  '-3,-5': 'ศูนย์สำรวจทะเลทราย',
  '2,-5': 'ป้อมอ่าวเหนือ',
  '2,1': 'ป้อมอ่าวกลาง',
});
