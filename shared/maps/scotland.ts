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
  cathedralId?: string;
  blockedIn23P?: boolean;
  isPort?: boolean;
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
  // r = -7 (Far North / Caithness & Orkney - 7 cells, 6 blocked in 2-3P)
  cell(-2, -7, 'food', { blockedIn23P: true, isPort: true, regionTh: 'เคทเนสส์' }),
  cell(-1, -7, 'blank', { blockedIn23P: true, regionTh: 'เคทเนสส์' }),
  cell(0, -7, 'energy', { blockedIn23P: true, isPort: true, regionTh: 'เคทเนสส์' }),
  cell(1, -7, 'settlement', { settlementGroupId: 'scot_sb2a', blockedIn23P: true, regionTh: 'เคทเนสส์' }),
  cell(2, -7, 'settlement', { settlementGroupId: 'scot_sb2a', blockedIn23P: true, regionTh: 'เคทเนสส์' }),
  cell(3, -7, 'food', { blockedIn23P: true, isPort: true, regionTh: 'เคทเนสส์' }),
  cell(4, -7, 'energy', { isPort: true, regionTh: 'ซัทเทอร์แลนด์' }),

  // r = -6 (Northern Highlands - 9 cells, 6 blocked)
  cell(-3, -6, 'energy', { blockedIn23P: true, isPort: true, regionTh: 'ไฮแลนด์เหนือ' }),
  cell(-2, -6, 'food', { blockedIn23P: true, regionTh: 'ไฮแลนด์เหนือ' }),
  cell(-1, -6, 'settlement', { settlementGroupId: 'scot_sb1a', blockedIn23P: true, regionTh: 'ไฮแลนด์เหนือ' }),
  cell(0, -6, 'blank', { blockedIn23P: true, regionTh: 'ไฮแลนด์เหนือ' }),
  cell(1, -6, 'cathedral', { cathedralId: 'cath_dornoch', nameTh: 'อาสนวิหารดอร์นอค', regionTh: 'ไฮแลนด์เหนือ' }),
  cell(2, -6, 'food', { regionTh: 'ไฮแลนด์เหนือ' }),
  cell(3, -6, 'energy', { regionTh: 'ไฮแลนด์เหนือ' }),
  cell(4, -6, 'blank', { blockedIn23P: true, regionTh: 'มอร์เรย์เฟิร์ท' }),
  cell(5, -6, 'food', { blockedIn23P: true, isPort: true, regionTh: 'มอร์เรย์เฟิร์ท' }),

  // r = -5 (Hebrides & Moray - 10 cells, 5 blocked)
  cell(-4, -5, 'blank', { blockedIn23P: true, isPort: true, regionTh: 'เฮบริดีส' }),
  cell(-3, -5, 'food', { blockedIn23P: true, regionTh: 'ไฮแลนด์ตะวันตก' }),
  cell(-2, -5, 'energy', { regionTh: 'ไฮแลนด์ตะวันตก' }),
  cell(-1, -5, 'settlement', { settlementGroupId: 'scot_s2a', regionTh: 'อินเวอร์เนสส์' }),
  cell(0, -5, 'settlement', { settlementGroupId: 'scot_s2a', regionTh: 'อินเวอร์เนสส์' }),
  cell(1, -5, 'blank', { regionTh: 'อินเวอร์เนสส์' }),
  cell(2, -5, 'castle', { castleId: 'castle_urquhart', nameTh: 'ปราสาทเออร์คาร์ต', regionTh: 'ล็อคเนสส์' }),
  cell(3, -5, 'food', { regionTh: 'มอร์เรย์' }),
  cell(4, -5, 'cathedral', { cathedralId: 'cath_elgin', nameTh: 'อาสนวิหารเอลกิน', regionTh: 'มอร์เรย์' }),
  cell(5, -5, 'energy', { blockedIn23P: true, isPort: true, regionTh: 'แบนฟ์' }),

  // r = -4 (Skye, Great Glen & Aberdeenshire - 11 cells, 3 blocked)
  cell(-4, -4, 'energy', { blockedIn23P: true, isPort: true, regionTh: 'เกาะสกาย' }),
  cell(-3, -4, 'castle', { castleId: 'castle_eilean_donan', nameTh: 'ปราสาทเอลีนโดนัน', regionTh: 'ไฮแลนด์ตะวันตก' }),
  cell(-2, -4, 'food', { regionTh: 'เกรทเกลน' }),
  cell(-1, -4, 'blank', { regionTh: 'เกรทเกลน' }),
  cell(0, -4, 'energy', { regionTh: 'เกรทเกลน' }),
  cell(1, -4, 'settlement', { settlementGroupId: 'scot_s1a', regionTh: 'แบดโนช' }),
  cell(2, -4, 'food', { regionTh: 'แคร์นกอร์มส์' }),
  cell(3, -4, 'settlement', { settlementGroupId: 'scot_s3a', regionTh: 'อเบอร์ดีนเชียร์' }),
  cell(4, -4, 'settlement', { settlementGroupId: 'scot_s3a', regionTh: 'อเบอร์ดีนเชียร์' }),
  cell(5, -4, 'settlement', { settlementGroupId: 'scot_s3a', regionTh: 'อเบอร์ดีนเชียร์' }),
  cell(6, -4, 'blank', { blockedIn23P: true, isPort: true, regionTh: 'อเบอร์ดีน' }),

  // r = -3 (Lochaber & Aberdeen Coast - 11 cells, 2 blocked)
  cell(-4, -3, 'settlement', { settlementGroupId: 'scot_sb1b', blockedIn23P: true, regionTh: 'ล็อกอาเบอร์' }),
  cell(-3, -3, 'blank', { regionTh: 'ล็อกอาเบอร์' }),
  cell(-2, -3, 'castle', { castleId: 'castle_invergarry', nameTh: 'ปราสาทอินเวอร์การ์รี', regionTh: 'เกรทเกลน' }),
  cell(-1, -3, 'food', { regionTh: 'ไฮแลนด์กลาง' }),
  cell(0, -3, 'energy', { regionTh: 'ไฮแลนด์กลาง' }),
  cell(1, -3, 'blank', { regionTh: 'อาธอลล์' }),
  cell(2, -3, 'energy', { regionTh: 'แองกัส' }),
  cell(3, -3, 'food', { regionTh: 'แองกัส' }),
  cell(4, -3, 'cathedral', { cathedralId: 'cath_aberdeen', nameTh: 'อาสนวิหารอเบอร์ดีน', regionTh: 'อเบอร์ดีน' }),
  cell(5, -3, 'castle', { castleId: 'castle_dunnottar', nameTh: 'ปราสาทดันโนตตาร์', regionTh: 'คินคาร์ดีน' }),
  cell(6, -3, 'food', { blockedIn23P: true, isPort: true, regionTh: 'ชายฝั่งตะวันออก' }),

  // r = -2 (Argyll, Atholl & Angus - 11 cells, 0 blocked)
  cell(-4, -2, 'food', { isPort: true, regionTh: 'อาร์กายล์' }),
  cell(-3, -2, 'settlement', { settlementGroupId: 'scot_s2b', regionTh: 'อาร์กายล์' }),
  cell(-2, -2, 'settlement', { settlementGroupId: 'scot_s2b', regionTh: 'อาร์กายล์' }),
  cell(-1, -2, 'blank', { regionTh: 'เพิร์ทเชียร์' }),
  cell(0, -2, 'castle', { castleId: 'castle_blair', nameTh: 'ปราสาทแบลร์', regionTh: 'เพิร์ทเชียร์' }),
  cell(1, -2, 'food', { regionTh: 'เพิร์ทเชียร์' }),
  cell(2, -2, 'cathedral', { cathedralId: 'cath_dunkeld', nameTh: 'อาสนวิหารดันเคลด์', regionTh: 'เพิร์ทเชียร์' }),
  cell(3, -2, 'blank', { regionTh: 'แองกัส' }),
  cell(4, -2, 'settlement', { settlementGroupId: 'scot_s2c', regionTh: 'ดันดี' }),
  cell(5, -2, 'settlement', { settlementGroupId: 'scot_s2c', regionTh: 'ดันดี' }),
  cell(6, -2, 'energy', { isPort: true, regionTh: 'อาร์โบรธ' }),

  // r = -1 (Loch Lomond, Perth & Fife - 11 cells, 0 blocked)
  cell(-4, -1, 'energy', { isPort: true, regionTh: 'คินไทร์' }),
  cell(-3, -1, 'blank', { regionTh: 'อาร์กายล์ใต้' }),
  cell(-2, -1, 'energy', { regionTh: 'ทรอสแซคส์' }),
  cell(-1, -1, 'settlement', { settlementGroupId: 'scot_s3b', regionTh: 'สแตรธเอิร์น' }),
  cell(0, -1, 'settlement', { settlementGroupId: 'scot_s3b', regionTh: 'สแตรธเอิร์น' }),
  cell(1, -1, 'settlement', { settlementGroupId: 'scot_s3b', regionTh: 'เพิร์ท' }),
  cell(2, -1, 'energy', { regionTh: 'ไฟฟ์' }),
  cell(3, -1, 'food', { regionTh: 'ไฟฟ์' }),
  cell(4, -1, 'cathedral', { cathedralId: 'cath_standrews', nameTh: 'อาสนวิหารเซนต์แอนดรูวส์', regionTh: 'ไฟฟ์' }),
  cell(5, -1, 'blank', { isPort: true, regionTh: 'ไฟฟ์ตะวันออก' }),
  cell(6, -1, 'food', { isPort: true, regionTh: 'เฟิร์ทออฟฟอร์ธ' }),

  // r = 0 (Central Belt: Stirling, Dunblane & Forth - 11 cells, 0 blocked)
  cell(-4, 0, 'blank', { isPort: true, regionTh: 'บิวต์' }),
  cell(-3, 0, 'food', { regionTh: 'ดันบาร์ตัน' }),
  cell(-2, 0, 'settlement', { settlementGroupId: 'scot_s1b', regionTh: 'สเตอร์ลิงตะวันตก' }),
  cell(-1, 0, 'cathedral', { cathedralId: 'cath_dunblane', nameTh: 'อาสนวิหารดันเบลน', regionTh: 'สเตอร์ลิง' }),
  cell(0, 0, 'castle', { castleId: 'castle_stirling', nameTh: 'ปราสาทสเตอร์ลิง', regionTh: 'สเตอร์ลิง' }),
  cell(1, 0, 'blank', { regionTh: 'แคล็กแมนแนน' }),
  cell(2, 0, 'settlement', { settlementGroupId: 'scot_s2d', regionTh: 'คิงฮอร์น' }),
  cell(3, 0, 'settlement', { settlementGroupId: 'scot_s2d', regionTh: 'คิงฮอร์น' }),
  cell(4, 0, 'energy', { regionTh: 'ลอเธียน' }),
  cell(5, 0, 'settlement', { settlementGroupId: 'scot_s1c', regionTh: 'นอร์ทเบอร์วิก' }),
  cell(6, 0, 'energy', { isPort: true, regionTh: 'ดันบาร์' }),

  // r = 1 (Glasgow & Edinburgh Corridor - 11 cells, 0 blocked)
  cell(-4, 1, 'food', { isPort: true, regionTh: 'เออร์ไวน์' }),
  cell(-3, 1, 'energy', { regionTh: 'เรนฟรูว์' }),
  cell(-2, 1, 'cathedral', { cathedralId: 'cath_glasgow', nameTh: 'อาสนวิหารกลาสโกว์', regionTh: 'กลาสโกว์' }),
  cell(-1, 1, 'settlement', { settlementGroupId: 'scot_s3c', regionTh: 'แลนาร์กเหนือ' }),
  cell(0, 1, 'settlement', { settlementGroupId: 'scot_s3c', regionTh: 'แลนาร์กเหนือ' }),
  cell(1, 1, 'settlement', { settlementGroupId: 'scot_s3c', regionTh: 'เวสต์ลอเธียน' }),
  cell(2, 1, 'food', { regionTh: 'เอดินบะระ' }),
  cell(3, 1, 'castle', { castleId: 'castle_edinburgh', nameTh: 'ปราสาทเอดินบะระ', regionTh: 'เอดินบะระ' }),
  cell(4, 1, 'cathedral', { cathedralId: 'cath_stgiles', nameTh: 'อาสนวิหารเซนต์ไจลส์', regionTh: 'เอดินบะระ' }),
  cell(5, 1, 'blank', { regionTh: 'อีสต์ลอเธียน' }),
  cell(6, 1, 'food', { isPort: true, regionTh: 'เซนต์แอบบ์ส' }),

  // r = 2 (Ayrshire, Clyde Valley & Lothians - 11 cells, 0 blocked)
  cell(-4, 2, 'energy', { isPort: true, regionTh: 'แอร์เชียร์' }),
  cell(-3, 2, 'blank', { regionTh: 'แอร์เชียร์' }),
  cell(-2, 2, 'food', { regionTh: 'คิลมาร์น็อค' }),
  cell(-1, 2, 'blank', { regionTh: 'แลนาร์ก' }),
  cell(0, 2, 'energy', { regionTh: 'บิกการ์' }),
  cell(1, 2, 'food', { regionTh: 'เพนต์แลนด์' }),
  cell(2, 2, 'blank', { regionTh: 'มิดลอเธียน' }),
  cell(3, 2, 'settlement', { settlementGroupId: 'scot_s2e', regionTh: 'ดัลคีธ' }),
  cell(4, 2, 'settlement', { settlementGroupId: 'scot_s2e', regionTh: 'ดัลคีธ' }),
  cell(5, 2, 'energy', { regionTh: 'แลมเมอร์มัวร์' }),
  cell(6, 2, 'blank', { regionTh: 'เบอร์วิกเชียร์' }),

  // r = 3 (South Ayrshire & Borders - 10 cells, 0 blocked)
  cell(-3, 3, 'castle', { castleId: 'castle_culzean', nameTh: 'ปราสาทคูลซีน', regionTh: 'แอร์เชียร์ใต้' }),
  cell(-2, 3, 'settlement', { settlementGroupId: 'scot_s3d', regionTh: 'แคร์ริก' }),
  cell(-1, 3, 'settlement', { settlementGroupId: 'scot_s3d', regionTh: 'กัลโลเวย์เหนือ' }),
  cell(0, 3, 'settlement', { settlementGroupId: 'scot_s3d', regionTh: 'ดัมฟรีส์เหนือ' }),
  cell(1, 3, 'blank', { regionTh: 'พีเบิลส์' }),
  cell(2, 3, 'energy', { regionTh: 'เอตทริก' }),
  cell(3, 3, 'food', { regionTh: 'เมลโรส' }),
  cell(4, 3, 'settlement', { settlementGroupId: 'scot_s1d', regionTh: 'เคลโซ' }),
  cell(5, 3, 'blank', { regionTh: 'ทวีดเดล' }),
  cell(6, 3, 'food', { regionTh: 'ชายแดนตะวันออก' }),

  // r = 4 (Galloway & Teviotdale - 10 cells, 0 blocked)
  cell(-3, 4, 'food', { isPort: true, regionTh: 'สแตรนราร์' }),
  cell(-2, 4, 'blank', { regionTh: 'วิกทาวน์' }),
  cell(-1, 4, 'energy', { regionTh: 'กัลโลเวย์' }),
  cell(0, 4, 'food', { regionTh: 'นิตส์เดล' }),
  cell(1, 4, 'settlement', { settlementGroupId: 'scot_s3e', regionTh: 'มอฟแฟต' }),
  cell(2, 4, 'settlement', { settlementGroupId: 'scot_s3e', regionTh: 'ฮอวิก' }),
  cell(3, 4, 'settlement', { settlementGroupId: 'scot_s3e', regionTh: 'เจดเบิร์ก' }),
  cell(4, 4, 'energy', { regionTh: 'เทวิออตเดล' }),
  cell(5, 4, 'food', { regionTh: 'เชวิออต' }),
  cell(6, 4, 'blank', { regionTh: 'ชายแดนใต้' }),

  // r = 5 (Solway & Annandale - 9 cells, 3 blocked)
  cell(-3, 5, 'energy', { blockedIn23P: true, isPort: true, regionTh: 'มัลล์ออฟกัลโลเวย์' }),
  cell(-2, 5, 'settlement', { settlementGroupId: 'scot_s2f', regionTh: 'เคิร์กคูดไบรท์' }),
  cell(-1, 5, 'settlement', { settlementGroupId: 'scot_s2f', regionTh: 'ดัมฟรีส์' }),
  cell(0, 5, 'blank', { regionTh: 'อันนันเดล' }),
  cell(1, 5, 'energy', { regionTh: 'เอสค์เดล' }),
  cell(2, 5, 'food', { regionTh: 'ลิดเดสเดล' }),
  cell(3, 5, 'blank', { regionTh: 'ชายแดน' }),
  cell(4, 5, 'food', { blockedIn23P: true, regionTh: 'ชายแดนตะวันออก' }),
  cell(5, 5, 'energy', { blockedIn23P: true, regionTh: 'ชายแดนตะวันออก' }),

  // r = 6 (Southern Solway Fringe - 7 cells, 7 blocked in 2-3P)
  cell(-2, 6, 'food', { blockedIn23P: true, isPort: true, regionTh: 'อ่าวซอลเวย์' }),
  cell(-1, 6, 'energy', { blockedIn23P: true, isPort: true, regionTh: 'อ่าวซอลเวย์' }),
  cell(0, 6, 'settlement', { settlementGroupId: 'scot_sb3a', blockedIn23P: true, regionTh: 'ซอลเวย์' }),
  cell(1, 6, 'settlement', { settlementGroupId: 'scot_sb3a', blockedIn23P: true, regionTh: 'เกรทนา' }),
  cell(2, 6, 'settlement', { settlementGroupId: 'scot_sb3a', blockedIn23P: true, regionTh: 'ลองทาวน์' }),
  cell(3, 6, 'settlement', { settlementGroupId: 'scot_sb2b', blockedIn23P: true, regionTh: 'เชวิออตใต้' }),
  cell(4, 6, 'settlement', { settlementGroupId: 'scot_sb2b', blockedIn23P: true, regionTh: 'เชวิออตใต้' }),

  // r = 7 (Extreme South Fringe - 4 cells, 0 blocked -> wait, let's block 1? Let's count blocked so far!)
  // Wait: let's count blocked so far:
  // r=-7: 6
  // r=-6: 6
  // r=-5: 3
  // r=-4: 2
  // r=-3: 2
  // r=5: 3
  // r=6: 7
  // Total so far = 6+6+3+2+2+3+7 = 29 blocked! We need 32 blocked!
  // Let's make r=7 have 3 blocked cells (and 1 settlement scot_sb1c blocked), or 3 cells total in r=7 all blocked!
  cell(-1, 7, 'blank', { blockedIn23P: true, regionTh: 'ซอลเวย์ใต้' }),
  cell(0, 7, 'settlement', { settlementGroupId: 'scot_sb1c', blockedIn23P: true, regionTh: 'ชายแดนใต้' }),
  cell(1, 7, 'energy', { blockedIn23P: true, regionTh: 'ชายแดนใต้' }),
];

const SETTLEMENT_META: Record<string, { nameTh: string; size: 1 | 2 | 3 }> = {
  scot_s1a: { nameTh: 'หมู่บ้านแบดโนช', size: 1 },
  scot_s1b: { nameTh: 'หมู่บ้านสเตอร์ลิงตะวันตก', size: 1 },
  scot_s1c: { nameTh: 'หมู่บ้านนอร์ทเบอร์วิก', size: 1 },
  scot_s1d: { nameTh: 'หมู่บ้านเคลโซ', size: 1 },
  scot_sb1a: { nameTh: 'หมู่บ้านไฮแลนด์เหนือ', size: 1 },
  scot_sb1b: { nameTh: 'หมู่บ้านล็อกอาเบอร์', size: 1 },
  scot_sb1c: { nameTh: 'หมู่บ้านชายแดนใต้', size: 1 },

  scot_s2a: { nameTh: 'เมืองอินเวอร์เนสส์', size: 2 },
  scot_s2b: { nameTh: 'เมืองอาร์กายล์', size: 2 },
  scot_s2c: { nameTh: 'เมืองดันดี', size: 2 },
  scot_s2d: { nameTh: 'เมืองคิงฮอร์น', size: 2 },
  scot_s2e: { nameTh: 'เมืองดัลคีธ', size: 2 },
  scot_s2f: { nameTh: 'เมืองดัมฟรีส์', size: 2 },
  scot_sb2a: { nameTh: 'เมืองเคทเนสส์', size: 2 },
  scot_sb2b: { nameTh: 'เมืองเชวิออตใต้', size: 2 },

  scot_s3a: { nameTh: 'นครอเบอร์ดีนเชียร์', size: 3 },
  scot_s3b: { nameTh: 'นครสแตรธเอิร์น', size: 3 },
  scot_s3c: { nameTh: 'นครแลนาร์ก-ลอเธียน', size: 3 },
  scot_s3d: { nameTh: 'นครกัลโลเวย์เหนือ', size: 3 },
  scot_s3e: { nameTh: 'นครเทวิออตเดล', size: 3 },
  scot_sb3a: { nameTh: 'นครซอลเวย์', size: 3 },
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
    cathedralId: c.cathedralId,
    blockedIn23P: c.blockedIn23P,
    isPort: c.isPort,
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
  const payouts = meta.size === 1 ? [0] : meta.size === 2 ? [5, 3] : [8, 5];
  const soloBonus = meta.size === 1 ? 0 : meta.size === 2 ? 8 : 13;
  return {
    id,
    nameTh: meta.nameTh,
    size: meta.size,
    spaceIds,
    payouts,
    soloBonus,
  };
});

export const SCOTLAND_MAP: BoardMap = {
  id: 'scotland',
  nameTh: 'สกอตแลนด์',
  subtitleTh: 'ดินแดนแห่งปราสาท อาสนวิหาร และภารกิจลับ',
  descriptionTh:
    'แผนที่หลักที่เน้นการขยายฟาร์มรอบชายฝั่งและท่าเรือ (+1 คะแนนทันที) การชิงปราสาท 8 แห่ง และอาสนวิหาร 8 แห่งที่มอบการ์ดภารกิจลับเฉพาะตัว เหมาะสำหรับผู้เริ่มต้นและเกมเชิงกลยุทธ์ที่ซ่อนแผนการ',
  spaces,
  settlementGroups,
  edinburghCastleId: 'castle_edinburgh',
  stirlingCastleId: 'castle_stirling',
  invergarryCastleId: 'castle_invergarry',
};
