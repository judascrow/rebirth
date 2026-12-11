import { axialToPixel, getAllConnectedComponents } from '../shared/hex';
import { BOARD_MAPS } from '../shared/maps';

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const palette = ['#86c5a6', '#f3c67b', '#98bde2', '#c2a4d8', '#e6a5a8', '#9fccc9', '#c5ce87'];
const size = 16;
const panelWidth = 600;
const panels: string[] = [];
for (const [row, mapId] of (['thailand', 'iceland', 'dubai'] as const).entries()) {
  const map = BOARD_MAPS[mapId];
  const byId = new Map(map.spaces.map((space) => [space.id, space]));
  const positions = map.spaces.map((space) => axialToPixel(space.coord, size));
  const minX = Math.min(...positions.map((point) => point.x));
  const maxX = Math.max(...positions.map((point) => point.x));
  const minY = Math.min(...positions.map((point) => point.y));
  for (const [column, kind] of (['food', 'energy'] as const).entries()) {
    const eligible = new Set(map.spaces.filter((space) => space.terrain === kind || space.terrain === 'blank').map((space) => space.id));
    const groups = getAllConnectedComponents([...eligible], byId, (id) => eligible.has(id)).sort((a, b) => b.length - a.length);
    const regions = new Map(groups.flatMap((group, index) => group.map((id) => [id, { index, size: group.length }] as const)));
    const xOffset = column * panelWidth + panelWidth / 2 - (minX + maxX) / 2;
    const yOffset = row * 485 + 110 - minY;
    const tiles = map.spaces.map((space, index) => {
      const region = regions.get(space.id);
      const x = positions[index].x + xOffset;
      const y = positions[index].y + yOffset;
      const polygon = Array.from({ length: 6 }, (_, corner) => {
        const angle = (60 * corner - 30) * Math.PI / 180;
        return `${(x + size * Math.cos(angle)).toFixed(1)},${(y + size * Math.sin(angle)).toFixed(1)}`;
      }).join(' ');
      const color = region ? palette[region.index % palette.length] : '#edf0f2';
      const badge = region ? space.isGeothermal ? 'G' : space.isPort ? 'P' : space.isCrossing ? 'X' : String(region.size) : '';
      return `<g><title>${escape(`${space.id}: ${space.terrain}${region ? `; region ${region.size}` : ''}`)}</title>
        <polygon points="${polygon}" fill="${color}" stroke="${space.blockedIn23P ? '#64748b' : '#ffffff'}" stroke-width="1.2" ${space.blockedIn23P ? 'stroke-dasharray="2 2"' : ''}/>
        <text x="${x}" y="${y + 3}" text-anchor="middle" font-size="9" fill="#253640">${badge}</text></g>`;
    }).join('\n');
    panels.push(`<text x="${column * panelWidth + panelWidth / 2}" y="${row * 485 + 68}" text-anchor="middle" font-size="20" font-weight="bold">${map.nameTh} · ${kind === 'food' ? mapId === 'dubai' ? 'แร่' : 'อาหาร' : mapId === 'dubai' ? 'น้ำมัน' : 'พลังงาน'}</text>${tiles}`);
  }
}
await Bun.write('docs/resource-layouts.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1495" viewBox="0 0 1200 1495">
  <rect width="1200" height="1495" fill="#ffffff"/>
  <g font-family="Tahoma, sans-serif" fill="#1e293b">
    <text x="600" y="26" text-anchor="middle" font-size="16">กระดาน 4 คน · สีแสดงกลุ่มที่ต่อถึงกันได้ รวมช่องว่าง · ตัวเลขคือขนาดกลุ่ม</text>
    <text x="600" y="46" text-anchor="middle" font-size="12">สีเทาวางทรัพยากรชนิดนั้นไม่ได้ · เส้นประคือช่องที่ปิดในเกม 2–3 คน · G สถานี · P ท่าเรือ · X จุดข้าม</text>
    ${panels.join('\n')}
  </g>
</svg>`);
console.log('Wrote docs/resource-layouts.svg');
