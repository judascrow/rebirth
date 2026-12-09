import { hexKey } from '../hex';
import type { BoardMap, HexSpace, SettlementGroup, TerrainType } from '../types';

interface RawCell {
  col: number;
  r: number;
  terrain: TerrainType;
  nameTh?: string;
  regionTh?: string;
  settlementGroupId?: string;
  castleId?: string;
  roundTowerId?: string;
  blockedIn23P?: boolean;
  isOffshore?: boolean;
  isLandmark?: boolean;
  isHillOfTara?: boolean;
}

function toAxial(col: number, r: number): { q: number; r: number } {
  return { q: col - Math.floor(r / 2), r };
}

function cell(
  col: number,
  r: number,
  terrain: TerrainType,
  extra: Omit<RawCell, 'col' | 'r' | 'terrain'> = {}
): RawCell {
  return { col, r, terrain, ...extra };
}

const RAW_CELLS: RawCell[] = [
  // r = -6 (Donegal & Antrim Coast - 8 cells, 6 blocked in 2-3P)
  cell(-3, -6, 'food', { blockedIn23P: true, isOffshore: true, regionTh: 'โดเนกัล' }),
  cell(-2, -6, 'blank', { blockedIn23P: true, regionTh: 'โดเนกัล' }),
  cell(-1, -6, 'settlement', { settlementGroupId: 'ire_sb2a', blockedIn23P: true, regionTh: 'เดอร์รี' }),
  cell(0, -6, 'settlement', { settlementGroupId: 'ire_sb2a', blockedIn23P: true, regionTh: 'เดอร์รี' }),
  cell(1, -6, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'ไจแอนต์คอสเวย์' }),
  cell(2, -6, 'food', { blockedIn23P: true, isOffshore: true, regionTh: 'แอนทริมเหนือ' }),
  cell(3, -6, 'energy', { isOffshore: true, regionTh: 'ชายฝั่งแอนทริม' }),
  cell(4, -6, 'blank', { regionTh: 'ชายฝั่งแอนทริม' }),

  // r = -5 (Ulster North - 10 cells, 3 blocked)
  cell(-4, -5, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'สลีฟลีก' }),
  cell(-3, -5, 'food', { regionTh: 'โดเนกัลใต้' }),
  cell(-2, -5, 'blank', { regionTh: 'ไทโรน' }),
  cell(-1, -5, 'settlement', { settlementGroupId: 'ire_s2a', regionTh: 'โอมาห์' }),
  cell(0, -5, 'settlement', { settlementGroupId: 'ire_s2a', regionTh: 'เออร์มาห์' }),
  cell(1, -5, 'round_tower', { roundTowerId: 'rt_antrim', nameTh: 'หอคอยกลมแอนทริม', regionTh: 'แอนทริม' }),
  cell(2, -5, 'food', { regionTh: 'เบลฟาสต์' }),
  cell(3, -5, 'settlement', { settlementGroupId: 'ire_sb1a', blockedIn23P: true, regionTh: 'อาร์ดส์' }),
  cell(4, -5, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'สแตรงฟอร์ด' }),
  cell(5, -5, 'blank', { isOffshore: true, regionTh: 'ดาวน์' }),

  // r = -4 (Sligo, Fermanagh & Down - 11 cells, 2 blocked)
  cell(-4, -4, 'settlement', { settlementGroupId: 'ire_sb1b', blockedIn23P: true, regionTh: 'อ่าวสไลโก' }),
  cell(-3, -4, 'blank', { regionTh: 'สไลโก' }),
  cell(-2, -4, 'round_tower', { roundTowerId: 'rt_devenish', nameTh: 'หอคอยกลมเดเวนิช', regionTh: 'เฟอร์มานาห์' }),
  cell(-1, -4, 'food', { regionTh: 'โมนาฮัน' }),
  cell(0, -4, 'energy', { regionTh: 'คาวาน' }),
  cell(1, -4, 'settlement', { settlementGroupId: 'ire_s3a', regionTh: 'อาร์มาห์ใต้' }),
  cell(2, -4, 'settlement', { settlementGroupId: 'ire_s3a', regionTh: 'นิวรี' }),
  cell(3, -4, 'settlement', { settlementGroupId: 'ire_s3a', regionTh: 'มอร์น' }),
  cell(4, -4, 'food', { regionTh: 'ลูธ' }),
  cell(5, -4, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'คาร์ลิงฟอร์ด' }),
  cell(6, -4, 'food', { isOffshore: true, regionTh: 'ทะเลไอริช' }),

  // r = -3 (Mayo, Roscommon & Meath North - 12 cells, 2 blocked)
  cell(-5, -3, 'food', { blockedIn23P: true, isOffshore: true, regionTh: 'เกาะอาชิลล์' }),
  cell(-4, -3, 'energy', { regionTh: 'เมโยตะวันตก' }),
  cell(-3, -3, 'castle', { castleId: 'castle_ashford', nameTh: 'ปราสาทแอชฟอร์ด', regionTh: 'เมโย' }),
  cell(-2, -3, 'blank', { regionTh: 'รอสคอมมอน' }),
  cell(-1, -3, 'settlement', { settlementGroupId: 'ire_s2b', regionTh: 'ลองฟอร์ด' }),
  cell(0, -3, 'settlement', { settlementGroupId: 'ire_s2b', regionTh: 'เวสต์มีธ' }),
  cell(1, -3, 'food', { regionTh: 'บอยน์' }),
  cell(2, -3, 'castle', { castleId: 'castle_trim', nameTh: 'ปราสาททริม', regionTh: 'มีธ' }),
  cell(3, -3, 'blank', { regionTh: 'มีธตะวันออก' }),
  cell(4, -3, 'settlement', { settlementGroupId: 'ire_s1a', regionTh: 'ดรอกดา' }),
  cell(5, -3, 'energy', { isOffshore: true, regionTh: 'สเกอร์รีส' }),
  cell(6, -3, 'blank', { blockedIn23P: true, isOffshore: true, regionTh: 'แลมเบย์' }),

  // r = -2 (Connemara, Midlands & Boyne Valley - 13 cells, 0 blocked)
  cell(-5, -2, 'blank', { isOffshore: true, regionTh: 'คอนเนมารา' }),
  cell(-4, -2, 'food', { regionTh: 'กอลเวย์ตะวันตก' }),
  cell(-3, -2, 'settlement', { settlementGroupId: 'ire_s4a', regionTh: 'กอลเวย์เหนือ' }),
  cell(-2, -2, 'settlement', { settlementGroupId: 'ire_s4a', regionTh: 'อาธโลน' }),
  cell(-1, -2, 'settlement', { settlementGroupId: 'ire_s4a', regionTh: 'มัลลิงการ์' }),
  cell(0, -2, 'settlement', { settlementGroupId: 'ire_s4a', regionTh: 'มีธกลาง' }),
  cell(1, -2, 'energy', { regionTh: 'ที่ราบมีธ' }),
  cell(2, -2, 'food', { regionTh: 'ทาราเหนือ' }),
  cell(3, -2, 'energy', { regionTh: 'ฟิงกัล' }),
  cell(4, -2, 'blank', { regionTh: 'ดับลินเหนือ' }),
  cell(5, -2, 'food', { isOffshore: true, regionTh: 'โฮว์ธ' }),
  cell(6, -2, 'energy', { isOffshore: true, regionTh: 'ทะเลไอริชกลาง' }),

  // r = -1 (Galway Bay, Clonmacnoise, Hill of Tara & Dublin - 12 cells, 0 blocked)
  cell(-5, -1, 'food', { isOffshore: true, regionTh: 'อ่าวคลิฟเดน' }),
  cell(-4, -1, 'energy', { isOffshore: true, regionTh: 'หมู่เกาะอารัน' }),
  cell(-3, -1, 'round_tower', { roundTowerId: 'rt_kilmacduagh', nameTh: 'หอคอยกลมคิลแมคดัว', regionTh: 'กอลเวย์ใต้' }),
  cell(-2, -1, 'blank', { regionTh: 'แชนนอน' }),
  cell(-1, -1, 'round_tower', { roundTowerId: 'rt_clonmacnoise', nameTh: 'หอคอยกลมคลอนแมคโนอิส', regionTh: 'ออฟฟาลี' }),
  cell(0, -1, 'food', { regionTh: 'เลช' }),
  cell(1, -1, 'blank', {
    isLandmark: true,
    isHillOfTara: true,
    nameTh: 'เนินเขาทารา',
    regionTh: 'มีธ',
  }),
  cell(2, -1, 'round_tower', { roundTowerId: 'rt_kildare', nameTh: 'หอคอยกลมคิลเดียร์', regionTh: 'คิลเดียร์' }),
  cell(3, -1, 'settlement', { settlementGroupId: 'ire_s2c', regionTh: 'ดับลินตะวันตก' }),
  cell(4, -1, 'settlement', { settlementGroupId: 'ire_s2c', regionTh: 'ดับลิน' }),
  cell(5, -1, 'castle', { castleId: 'castle_dublin', nameTh: 'ปราสาทดับลิน', regionTh: 'ดับลิน' }),
  cell(6, -1, 'blank', { isOffshore: true, regionTh: 'อ่าวดับลิน' }),

  // r = 0 (Clare, Tipperary, Wicklow - 12 cells, 0 blocked)
  cell(-5, 0, 'energy', { isOffshore: true, regionTh: 'เกาะอินิชมอร์' }),
  cell(-4, 0, 'food', { isOffshore: true, regionTh: 'หน้าผาโมเฮอร์' }),
  cell(-3, 0, 'settlement', { settlementGroupId: 'ire_s1b', regionTh: 'เอนนิส' }),
  cell(-2, 0, 'energy', { regionTh: 'ลอฟเดิร์ก' }),
  cell(-1, 0, 'blank', { regionTh: 'ทิปเปอรารีเหนือ' }),
  cell(0, 0, 'energy', { regionTh: 'สไลฟ์บลูม' }),
  cell(1, 0, 'settlement', { settlementGroupId: 'ire_s3b', regionTh: 'คิลเดียร์ใต้' }),
  cell(2, 0, 'settlement', { settlementGroupId: 'ire_s3b', regionTh: 'คาร์โลว์' }),
  cell(3, 0, 'settlement', { settlementGroupId: 'ire_s3b', regionTh: 'วิกโลว์' }),
  cell(4, 0, 'round_tower', { roundTowerId: 'rt_glendalough', nameTh: 'หอคอยกลมเกลนดาล็อก', regionTh: 'วิกโลว์' }),
  cell(5, 0, 'energy', { isOffshore: true, regionTh: 'เบรย์' }),
  cell(6, 0, 'food', { isOffshore: true, regionTh: 'วิกโลว์เฮด' }),

  // r = 1 (Shannon Estuary, Cashel & Kilkenny - 11 cells, 0 blocked)
  cell(-5, 1, 'energy', { isOffshore: true, regionTh: 'ลูปเฮด' }),
  cell(-4, 1, 'blank', { isOffshore: true, regionTh: 'แคลร์ใต้' }),
  cell(-3, 1, 'castle', { castleId: 'castle_bunratty', nameTh: 'ปราสาทบุนแรตตี', regionTh: 'แคลร์' }),
  cell(-2, 1, 'food', { regionTh: 'ลิมเมอริก' }),
  cell(-1, 1, 'blank', { regionTh: 'โกลเดนเวล' }),
  cell(0, 1, 'round_tower', { roundTowerId: 'rt_cashel', nameTh: 'หอคอยกลมแคเชล', regionTh: 'ทิปเปอรารี' }),
  cell(1, 1, 'food', { regionTh: 'คิลเคนนีเหนือ' }),
  cell(2, 1, 'castle', { castleId: 'castle_kilkenny', nameTh: 'ปราสาทคิลเคนนี', regionTh: 'คิลเคนนี' }),
  cell(3, 1, 'energy', { regionTh: 'เว็กซ์ฟอร์ดเหนือ' }),
  cell(4, 1, 'blank', { regionTh: 'อาร์กโลว์' }),
  cell(5, 1, 'food', { isOffshore: true, regionTh: 'ทะเลเคลติก' }),

  // r = 2 (Kerry, Limerick & Wexford - 11 cells, 0 blocked)
  cell(-5, 2, 'food', { isOffshore: true, regionTh: 'คาบสมุทรดิงเกิล' }),
  cell(-4, 2, 'energy', { isOffshore: true, regionTh: 'เคอร์รีเหนือ' }),
  cell(-3, 2, 'settlement', { settlementGroupId: 'ire_s2d', regionTh: 'ทรัลลี' }),
  cell(-2, 2, 'settlement', { settlementGroupId: 'ire_s2d', regionTh: 'แอดแดร์' }),
  cell(-1, 2, 'castle', { castleId: 'castle_cahir', nameTh: 'ปราสาทเคอร์', regionTh: 'ทิปเปอรารีใต้' }),
  cell(0, 2, 'settlement', { settlementGroupId: 'ire_s4b', regionTh: 'คลอนเมล' }),
  cell(1, 2, 'settlement', { settlementGroupId: 'ire_s4b', regionTh: 'วอเตอร์ฟอร์ดเหนือ' }),
  cell(2, 2, 'settlement', { settlementGroupId: 'ire_s4b', regionTh: 'นิวรอสส์' }),
  cell(3, 2, 'settlement', { settlementGroupId: 'ire_s4b', regionTh: 'เว็กซ์ฟอร์ด' }),
  cell(4, 2, 'food', { isOffshore: true, regionTh: 'รอสส์แลร์' }),
  cell(5, 2, 'energy', { isOffshore: true, regionTh: 'ทัสการ์ร็อก' }),

  // r = 3 (Killarney, Cork & Waterford - 10 cells, 0 blocked)
  cell(-5, 3, 'blank', { isOffshore: true, regionTh: 'หมู่เกาะเบลสเกต' }),
  cell(-4, 3, 'food', { isOffshore: true, regionTh: 'ดิงเกิล' }),
  cell(-3, 3, 'castle', { castleId: 'castle_ross', nameTh: 'ปราสาทโรสส์', regionTh: 'คิลลาร์นีย์' }),
  cell(-2, 3, 'energy', { regionTh: 'คอร์กตะวันตก' }),
  cell(-1, 3, 'blank', { regionTh: 'แบล็ควอเตอร์' }),
  cell(0, 3, 'food', { regionTh: 'เฟอร์มอย' }),
  cell(1, 3, 'round_tower', { roundTowerId: 'rt_ardmore', nameTh: 'หอคอยกลมอาร์ดมอร์', regionTh: 'วอเตอร์ฟอร์ด' }),
  cell(2, 3, 'energy', { regionTh: 'ดังการ์แวน' }),
  cell(3, 3, 'blank', { isOffshore: true, regionTh: 'ฮุกเฮด' }),
  cell(4, 3, 'energy', { isOffshore: true, regionTh: 'คิลมอร์' }),

  // r = 4 (Blarney & Cork Coast - 9 cells, 0 blocked)
  cell(-5, 4, 'energy', { isOffshore: true, regionTh: 'วาเลนเทีย' }),
  cell(-4, 4, 'settlement', { settlementGroupId: 'ire_s1c', regionTh: 'คิลลาร์นีย์ใต้' }),
  cell(-3, 4, 'blank', { regionTh: 'แมโครม' }),
  cell(-2, 4, 'castle', { castleId: 'castle_blarney', nameTh: 'ปราสาทบลาร์นีย์', regionTh: 'คอร์ก' }),
  cell(-1, 4, 'settlement', { settlementGroupId: 'ire_s3c', regionTh: 'คอร์กกลาง' }),
  cell(0, 4, 'settlement', { settlementGroupId: 'ire_s3c', regionTh: 'มิดเดิลตัน' }),
  cell(1, 4, 'settlement', { settlementGroupId: 'ire_s3c', regionTh: 'ยอฮอล' }),
  cell(2, 4, 'food', { isOffshore: true, regionTh: 'อ่าววอเตอร์ฟอร์ด' }),
  cell(3, 4, 'blank', { isOffshore: true, regionTh: 'อ่าวแทรเมอร์' }),

  // r = 5 (West Cork & Kinsale - 8 cells, 3 blocked)
  cell(-4, 5, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'เบียรา' }),
  cell(-3, 5, 'food', { regionTh: 'แบนทรี' }),
  cell(-2, 5, 'settlement', { settlementGroupId: 'ire_s2e', regionTh: 'คินเซล' }),
  cell(-1, 5, 'settlement', { settlementGroupId: 'ire_s2e', regionTh: 'คอร์กใต้' }),
  cell(0, 5, 'blank', { regionTh: 'โคบห์' }),
  cell(1, 5, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'ชายฝั่งเคลติก' }),
  cell(2, 5, 'food', { blockedIn23P: true, isOffshore: true, regionTh: 'ชายฝั่งเคลติก' }),

  // r = 6 (Southern Islands / Mizen & Cape Clear - 8 cells, 8 blocked)
  cell(-4, 6, 'blank', { blockedIn23P: true, isOffshore: true, regionTh: 'ไมเซนเฮด' }),
  cell(-3, 6, 'settlement', { settlementGroupId: 'ire_sb4a', blockedIn23P: true, regionTh: 'เคปเคลียร์' }),
  cell(-2, 6, 'settlement', { settlementGroupId: 'ire_sb4a', blockedIn23P: true, regionTh: 'สกิบเบอรีน' }),
  cell(-1, 6, 'settlement', { settlementGroupId: 'ire_sb4a', blockedIn23P: true, regionTh: 'โคลนาคิลตี' }),
  cell(0, 6, 'settlement', { settlementGroupId: 'ire_sb4a', blockedIn23P: true, regionTh: 'บัลลิคอตตัน' }),
  cell(1, 6, 'settlement', { settlementGroupId: 'ire_sb2b', blockedIn23P: true, regionTh: 'เกาะเคป' }),
  cell(2, 6, 'settlement', { settlementGroupId: 'ire_sb2b', blockedIn23P: true, regionTh: 'เกาะซอลตี' }),
  cell(3, 6, 'energy', { blockedIn23P: true, isOffshore: true, regionTh: 'ซอลตีใต้' }),
];

const SETTLEMENT_META: Record<string, { nameTh: string; size: 1 | 2 | 3 | 4 }> = {
  ire_s1a: { nameTh: 'หมู่บ้านดรอกดา', size: 1 },
  ire_s1b: { nameTh: 'หมู่บ้านเอนนิส', size: 1 },
  ire_s1c: { nameTh: 'หมู่บ้านคิลลาร์นีย์ใต้', size: 1 },
  ire_sb1a: { nameTh: 'หมู่บ้านอาร์ดส์', size: 1 },
  ire_sb1b: { nameTh: 'หมู่บ้านสไลโก', size: 1 },

  ire_s2a: { nameTh: 'เมืองโอมาห์-เออร์มาห์', size: 2 },
  ire_s2b: { nameTh: 'เมืองลองฟอร์ด', size: 2 },
  ire_s2c: { nameTh: 'เมืองดับลิน', size: 2 },
  ire_s2d: { nameTh: 'เมืองทรัลลี', size: 2 },
  ire_s2e: { nameTh: 'เมืองคินเซล', size: 2 },
  ire_sb2a: { nameTh: 'เมืองเดอร์รี', size: 2 },
  ire_sb2b: { nameTh: 'เมืองหมู่เกาะใต้', size: 2 },

  ire_s3a: { nameTh: 'นครมอร์น', size: 3 },
  ire_s3b: { nameTh: 'นครวิกโลว์', size: 3 },
  ire_s3c: { nameTh: 'นครคอร์ก', size: 3 },

  ire_s4a: { nameTh: 'มหานครที่ราบกลาง', size: 4 },
  ire_s4b: { nameTh: 'มหานครวอเตอร์ฟอร์ด-เว็กซ์ฟอร์ด', size: 4 },
  ire_sb4a: { nameTh: 'มหานครชายฝั่งใต้', size: 4 },
};

const spaces: HexSpace[] = RAW_CELLS.map((c) => {
  const coord = toAxial(c.col, c.r);
  return {
    id: hexKey(coord.q, coord.r),
    coord,
    terrain: c.terrain,
    nameTh: c.nameTh,
    regionTh: c.regionTh,
    settlementGroupId: c.settlementGroupId,
    castleId: c.castleId,
    roundTowerId: c.roundTowerId,
    blockedIn23P: c.blockedIn23P,
    isOffshore: c.isOffshore,
    isLandmark: c.isLandmark,
    isHillOfTara: c.isHillOfTara,
  };
});

const groupSpacesMap = new Map<string, string[]>();
for (const sp of spaces) {
  if (sp.settlementGroupId) {
    const arr = groupSpacesMap.get(sp.settlementGroupId) ?? [];
    arr.push(sp.id);
    groupSpacesMap.set(sp.settlementGroupId, arr);
  }
}

const settlementGroups: SettlementGroup[] = Object.entries(SETTLEMENT_META).map(([id, meta]) => {
  const spaceIds = groupSpacesMap.get(id) ?? [];
  let payouts: number[] = [0];
  let soloBonus = 0;
  if (meta.size === 2) {
    payouts = [5, 3];
    soloBonus = 8;
  } else if (meta.size === 3) {
    payouts = [8, 5];
    soloBonus = 13;
  } else if (meta.size === 4) {
    payouts = [12, 8, 5];
    soloBonus = 25;
  }
  return {
    id,
    nameTh: meta.nameTh,
    size: meta.size,
    spaceIds,
    payouts,
    soloBonus,
  };
});

const hillOfTaraSpace = spaces.find((s) => s.isHillOfTara);

export const IRELAND_MAP: BoardMap = {
  id: 'ireland',
  nameTh: 'ไอร์แลนด์',
  subtitleTh: 'ดินแดนหอคอยกลม ภารกิจสาธารณะ และมหานครขนาดใหญ่',
  descriptionTh:
    'แผนที่ขั้นสูงที่เพิ่มความท้าทายด้วยฟาร์มนอกชายฝั่ง (+1 คะแนนทันที) หอคอยกลม 8 แห่งที่มอบโบนัสพิเศษรวมถึงเทิร์นพิเศษ ภารกิจสาธารณะที่ต้องแย่งชิงลำดับก่อน-หลัง และชุมชนขนาดใหญ่ 4 ช่อง',
  spaces,
  settlementGroups,
  blarneyCastleId: 'castle_blarney',
  hillOfTaraSpaceId: hillOfTaraSpace?.id,
};
