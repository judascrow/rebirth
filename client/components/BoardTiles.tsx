import React from 'react';
import { House, Wheat, Zap } from 'lucide-react';
import {
  CLAN_META,
  type CastleState,
  type CathedralState,
  type ClanColor,
  type HexSpace,
  type PlacedTile,
  type RoundTowerState,
  type Tile,
} from '../../shared/types';

export function TileKindIcon({ kind, size, x, y }: {
  kind: Tile['kind'];
  size: number;
  x?: number;
  y?: number;
}) {
  const Icon = { food: Wheat, energy: Zap, settlement: House }[kind];
  return <Icon x={x} y={y} size={size} color="#fffdf1" strokeWidth={2.5} aria-hidden="true" />;
}

function BoardSprite({ name, size, y = 0 }: { name: string; size: number; y?: number }) {
  return (
    <image href={`/art/${name}.png`} x={-size / 2} y={y - size / 2} width={size} height={size} />
  );
}

/** Compute pointy-top hex polygon points string centered at (0, 0). */
export function hexPointsString(radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 90);
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Return the 6 vertices of a pointy-top hex centered at (cx, cy) */
export function getHexVertices(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const verts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 90);
    verts.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }
  return verts;
}

export const BoardSvgDefs: React.FC = () => (
  <defs>
    {/* Terrain gradients */}
    <linearGradient id="terrain-food" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stopColor="#EFF5CD" />
      <stop offset="100%" stopColor="#D3E49F" />
    </linearGradient>
    <linearGradient id="terrain-energy" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stopColor="#DCF1EE" />
      <stop offset="100%" stopColor="#B8E0DB" />
    </linearGradient>
    <linearGradient id="terrain-blank" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stopColor="#F5F0DC" />
      <stop offset="100%" stopColor="#E3DCBE" />
    </linearGradient>
    <linearGradient id="terrain-settlement" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stopColor="#F7E8CC" />
      <stop offset="100%" stopColor="#E7CCA1" />
    </linearGradient>
    <linearGradient id="terrain-castle" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#E7E1D3" />
      <stop offset="100%" stopColor="#C4BCAE" />
    </linearGradient>
    <linearGradient id="terrain-cathedral" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#F2EAF7" />
      <stop offset="100%" stopColor="#D9C8E6" />
    </linearGradient>
    <linearGradient id="terrain-round_tower" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#E2ECE1" />
      <stop offset="100%" stopColor="#BDCEBC" />
    </linearGradient>
    <linearGradient id="terrain-blocked" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#949B8F" />
      <stop offset="100%" stopColor="#6D7469" />
    </linearGradient>

    {/* Ocean & Landmass backdrop gradients */}
    <radialGradient id="ocean-bg" cx="50%" cy="45%" r="70%">
      <stop offset="0%" stopColor="#B7DCE2" />
      <stop offset="55%" stopColor="#8FC3CE" />
      <stop offset="100%" stopColor="#6AA5B4" />
    </radialGradient>
    <linearGradient id="highland-shelf" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stopColor="#DCE7BA" />
      <stop offset="100%" stopColor="#C4D49E" />
    </linearGradient>

    {/* Clan tactile tile gradients */}
    {(['red', 'blue', 'yellow', 'purple'] as ClanColor[]).map((clan) => {
      const meta = CLAN_META[clan];
      return (
        <linearGradient key={clan} id={`clan-tile-${clan}`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor={meta.color} />
          <stop offset="100%" stopColor={meta.darkColor} />
        </linearGradient>
      );
    })}

    {/* Subtle paper grain / wave pattern */}
    <pattern id="sea-waves" width="90" height="44" patternUnits="userSpaceOnUse">
      <path
        d="M 0 14 Q 22 6 45 14 T 90 14"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      <path
        d="M -20 34 Q 2 26 25 34 T 70 34"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.12"
        strokeWidth="1.3"
      />
    </pattern>

    {/* Drop shadow for placed wooden/ceramic tiles */}
    <filter id="tile-shadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="2.2" stdDeviation="1.6" floodColor="#1D2B1F" floodOpacity="0.32" />
    </filter>

    {/* Soft glow for legal spaces */}
    <filter id="legal-glow" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="0" stdDeviation="3.2" floodColor="#F59E0B" floodOpacity="0.7" />
    </filter>

    {/* Highlight glow for selected / preview */}
    <filter id="selected-glow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#10B981" floodOpacity="0.85" />
    </filter>
  </defs>
);

interface EmptyHexArtworkProps {
  space: HexSpace;
  radius: number;
  isBlocked: boolean;
}

export const EmptyHexArtwork: React.FC<EmptyHexArtworkProps> = ({ space, radius, isBlocked }) => {
  const s = radius / 34;

  if (isBlocked) {
    return (
      <g pointerEvents="none" opacity={0.9}>
        {/* Mossy stone boulder */}
        <path
          d={`M ${-13 * s} ${6 * s} Q ${-15 * s} ${-6 * s} ${-4 * s} ${-11 * s} Q ${9 * s} ${-13 * s} ${14 * s} ${-2 * s} Q ${15 * s} ${9 * s} ${4 * s} ${11 * s} Q ${-8 * s} ${12 * s} ${-13 * s} ${6 * s} Z`}
          fill="#636A5E"
          stroke="#4B5147"
          strokeWidth={1.2}
        />
        <path
          d={`M ${-9 * s} ${-3 * s} Q ${-2 * s} ${-10 * s} ${8 * s} ${-6 * s} Q ${4 * s} ${-1 * s} ${-3 * s} ${-1 * s} Z`}
          fill="#7D9A6B"
          opacity={0.85}
        />
        <circle cx={6 * s} cy={4 * s} r={3.2 * s} fill="#6F8C5E" opacity={0.8} />
        <line
          x1={-7 * s}
          y1={-7 * s}
          x2={7 * s}
          y2={7 * s}
          stroke="#3E433A"
          strokeWidth={1.4}
          strokeLinecap="round"
          opacity={0.55}
        />
      </g>
    );
  }

  return (
    <g pointerEvents="none">
      {space.terrain === 'food' && (
        <g opacity={0.78}>
          {/* Terraced crop rows */}
          <path
            d={`M ${-14 * s} ${-4 * s} Q 0 ${-9 * s} ${14 * s} ${-4 * s}`}
            fill="none"
            stroke="#8FAF48"
            strokeWidth={1.7 * s}
            strokeLinecap="round"
          />
          <path
            d={`M ${-16 * s} ${3 * s} Q 0 ${-2 * s} ${16 * s} ${3 * s}`}
            fill="none"
            stroke="#8FAF48"
            strokeWidth={1.7 * s}
            strokeLinecap="round"
          />
          <path
            d={`M ${-12 * s} ${10 * s} Q 0 ${5 * s} ${12 * s} ${10 * s}`}
            fill="none"
            stroke="#8FAF48"
            strokeWidth={1.7 * s}
            strokeLinecap="round"
          />
          {/* Wheat sprout */}
          <path
            d={`M 0 ${-1 * s} L 0 ${-13 * s} M 0 ${-7 * s} L ${-4 * s} ${-10 * s} M 0 ${-5 * s} L ${4 * s} ${-8 * s}`}
            fill="none"
            stroke="#6C8C2B"
            strokeWidth={1.8 * s}
            strokeLinecap="round"
          />
        </g>
      )}

      {space.terrain === 'energy' && (
        <g opacity={0.82}>
          {/* Sun & breeze waves */}
          <circle cx={0} cy={-6 * s} r={5.2 * s} fill="#F4C753" opacity={0.85} />
          <path
            d={`M ${-12 * s} ${4 * s} Q ${-4 * s} ${0 * s} ${4 * s} ${4 * s} T ${14 * s} ${4 * s}`}
            fill="none"
            stroke="#3B8D86"
            strokeWidth={1.8 * s}
            strokeLinecap="round"
          />
          <path
            d={`M ${-10 * s} ${10 * s} Q ${-2 * s} ${6 * s} ${6 * s} ${10 * s} T ${13 * s} ${10 * s}`}
            fill="none"
            stroke="#3B8D86"
            strokeWidth={1.5 * s}
            strokeLinecap="round"
            opacity={0.75}
          />
        </g>
      )}

      {space.terrain === 'blank' && (
        <g opacity={0.62}>
          {/* Wildflower meadow tuft */}
          <path
            d={`M ${-6 * s} ${8 * s} Q ${-8 * s} ${1 * s} ${-11 * s} ${-2 * s} M ${-6 * s} ${8 * s} Q ${-5 * s} ${0 * s} ${-4 * s} ${-4 * s} M ${-6 * s} ${8 * s} Q ${-2 * s} ${2 * s} ${1 * s} ${-1 * s}`}
            fill="none"
            stroke="#7B8E5B"
            strokeWidth={1.5 * s}
            strokeLinecap="round"
          />
          <circle cx={7 * s} cy={-4 * s} r={2.1 * s} fill="#E0A93E" />
          <circle cx={10 * s} cy={3 * s} r={1.8 * s} fill="#8FA86C" />
        </g>
      )}

      {space.terrain === 'settlement' && (
        <g opacity={0.72}>
          {/* Cobblestone plaza ring */}
          <circle
            cx={0}
            cy={0}
            r={12 * s}
            fill="none"
            stroke="#B68B52"
            strokeWidth={1.5 * s}
            strokeDasharray={`${3.2 * s} ${2.5 * s}`}
          />
          <path
            d={`M ${-6 * s} ${4 * s} L ${-6 * s} ${-2 * s} L 0 ${-7 * s} L ${6 * s} ${-2 * s} L ${6 * s} ${4 * s} Z`}
            fill="none"
            stroke="#9B6F39"
            strokeWidth={1.5 * s}
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Port / Offshore / Hill of Tara badges */}
      {space.isPort && (
        <g transform={`translate(0, ${14 * s})`}>
          <rect
            x={-13 * s}
            y={-5.5 * s}
            width={26 * s}
            height={11 * s}
            rx={5 * s}
            fill="#1D5C7A"
            stroke="#E6F4F8"
            strokeWidth={0.9}
          />
          <text
            x={0}
            y={2.4 * s}
            textAnchor="middle"
            fontSize={7.2 * s}
            fontWeight={700}
            fill="#FFFFFF"
          >
            ท่าเรือ+1
          </text>
        </g>
      )}

      {space.isOffshore && (
        <g transform={`translate(0, ${14 * s})`}>
          <rect
            x={-13 * s}
            y={-5.5 * s}
            width={26 * s}
            height={11 * s}
            rx={5 * s}
            fill="#1E6B7B"
            stroke="#E0F7FA"
            strokeWidth={0.9}
          />
          <text
            x={0}
            y={2.4 * s}
            textAnchor="middle"
            fontSize={7.2 * s}
            fontWeight={700}
            fill="#FFFFFF"
          >
            ทะเล+1
          </text>
        </g>
      )}

      {space.isHillOfTara && (
        <g transform={`translate(0, ${-13 * s})`}>
          <circle cx={0} cy={0} r={6.5 * s} fill="#D49B27" stroke="#FFFDF5" strokeWidth={1.1} />
          <path
            d={`M ${-3 * s} ${1.5 * s} L ${-2 * s} ${-2.5 * s} L 0 ${-0.2 * s} L ${2 * s} ${-2.5 * s} L ${3 * s} ${1.5 * s} Z`}
            fill="#FFFDF5"
          />
        </g>
      )}
    </g>
  );
};

interface LandmarkArtworkProps {
  space: HexSpace;
  radius: number;
  castle?: CastleState;
  cathedral?: CathedralState;
  roundTower?: RoundTowerState;
}

export const LandmarkArtwork: React.FC<LandmarkArtworkProps> = ({
  space,
  radius,
  castle,
  cathedral,
  roundTower,
}) => {
  const s = radius / 34;

  if (space.terrain === 'castle') {
    const clanMeta = castle?.controllerClan ? CLAN_META[castle.controllerClan] : null;
    const flagColor = clanMeta ? clanMeta.color : '#8E8B82';
    const flagBorder = clanMeta ? clanMeta.darkColor : '#57534E';

    return (
      <g pointerEvents="none">
        {/* Aura ring when controlled by a clan */}
        {clanMeta && (
          <polygon
            points={hexPointsString(radius * 0.88)}
            fill="none"
            stroke={clanMeta.color}
            strokeWidth={2.6}
            opacity={0.85}
          />
        )}
        <BoardSprite name="castle" size={36 * s} />
        {/* Flagpole & Clan Crest Banner */}
        <line
          x1={0}
          y1={-3 * s}
          x2={0}
          y2={-20 * s}
          stroke="#3D362E"
          strokeWidth={1.8 * s}
          strokeLinecap="round"
        />
        <path
          d={`M 0 ${-20 * s} L ${13 * s} ${-16 * s} L 0 ${-11.5 * s} Z`}
          fill={flagColor}
          stroke={flagBorder}
          strokeWidth={1 * s}
          strokeLinejoin="round"
        />
        {/* 5pt shield badge */}
        <g transform={`translate(${12 * s}, ${11 * s})`}>
          <circle
            cx={0}
            cy={0}
            r={6.8 * s}
            fill={clanMeta ? clanMeta.color : '#57534E'}
            stroke="#FFFDF7"
            strokeWidth={1.2}
          />
          <text
            x={0}
            y={2.8 * s}
            textAnchor="middle"
            fontSize={8 * s}
            fontWeight={800}
            fill="#FFFFFF"
          >
            {castle?.points ?? 5}
          </text>
        </g>
      </g>
    );
  }

  if (space.terrain === 'cathedral') {
    const clanMeta = cathedral?.claimedByClan ? CLAN_META[cathedral.claimedByClan] : null;
    return (
      <g pointerEvents="none">
        <BoardSprite name="cathedral" size={36 * s} />
        {/* Claimed seal */}
        {clanMeta ? (
          <g transform={`translate(${11 * s}, ${-10 * s})`}>
            <circle cx={0} cy={0} r={6.5 * s} fill={clanMeta.color} stroke="#FFFFFF" strokeWidth={1.3} />
            <path
              d={`M ${-2.6 * s} ${0.2 * s} L ${-0.6 * s} ${2.4 * s} L ${3 * s} ${-2.2 * s}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={1.8 * s}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          <g transform={`translate(${11 * s}, ${-10 * s})`}>
            <circle cx={0} cy={0} r={6 * s} fill="#7B4FA3" stroke="#FFFDF7" strokeWidth={1.2} />
            <text x={0} y={2.6 * s} textAnchor="middle" fontSize={7.5 * s} fontWeight={800} fill="#FFF">
              ภ
            </text>
          </g>
        )}
      </g>
    );
  }

  if (space.terrain === 'round_tower') {
    const clanMeta = roundTower?.claimedByClan ? CLAN_META[roundTower.claimedByClan] : null;
    const isExtraTurn = roundTower?.token.effectType === 'extra_turn';

    return (
      <g pointerEvents="none">
        <BoardSprite name="round_tower" size={34 * s} y={-4 * s} />

        {/* Bonus Token Badge */}
        {clanMeta ? (
          <g transform={`translate(${11 * s}, ${10 * s})`}>
            <circle cx={0} cy={0} r={6.5 * s} fill={clanMeta.color} stroke="#FFFFFF" strokeWidth={1.3} />
            <path
              d={`M ${-2.6 * s} ${0.2 * s} L ${-0.6 * s} ${2.4 * s} L ${3 * s} ${-2.2 * s}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={1.8 * s}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          <g transform={`translate(0, ${14 * s})`}>
            <rect
              x={-16 * s}
              y={-5.8 * s}
              width={32 * s}
              height={11.5 * s}
              rx={5.5 * s}
              fill={isExtraTurn ? '#D97706' : '#0F766E'}
              stroke="#FFFBEB"
              strokeWidth={1.1}
            />
            <text
              x={0}
              y={2.5 * s}
              textAnchor="middle"
              fontSize={7.2 * s}
              fontWeight={800}
              fill="#FFFFFF"
            >
              {roundTower?.token.badgeTh ?? 'โบนัส'}
            </text>
          </g>
        )}
      </g>
    );
  }

  return null;
};

interface TileSymbolProps {
  tile: Tile;
  clan: ClanColor;
  radius: number;
  isGhost?: boolean;
}

export const PlacedTileArtwork: React.FC<TileSymbolProps> = ({
  tile,
  clan,
  radius,
  isGhost = false,
}) => {
  const s = radius / 34;
  const meta = CLAN_META[clan];
  const innerRadius = radius * 0.87;

  return (
    <g
      pointerEvents="none"
      opacity={isGhost ? 0.82 : 1}
      filter={isGhost ? undefined : 'url(#tile-shadow)'}
    >
      {/* 3D dark bevel base */}
      <polygon
        points={hexPointsString(innerRadius)}
        transform={`translate(0, ${2.2 * s})`}
        fill={meta.darkColor}
      />
      {/* Main tactile tile face */}
      <polygon
        points={hexPointsString(innerRadius)}
        fill={`url(#clan-tile-${clan})`}
        stroke={isGhost ? '#FFFFFF' : meta.lightColor}
        strokeWidth={isGhost ? 2 : 1.5}
        strokeDasharray={isGhost ? '4 2.5' : undefined}
      />
      {/* Subtle inner highlight rim */}
      <polygon
        points={hexPointsString(innerRadius * 0.88)}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.28}
        strokeWidth={1}
      />

      <circle r={18 * s} fill="#173228" stroke="#fffdf1" strokeWidth={1.3 * s} />
      <TileKindIcon kind={tile.kind} size={27 * s} x={-13.5 * s} y={-13.5 * s} />

      {tile.kind === 'settlement' && (
        <g>
          {/* Bold readable influence number 1-4 */}
          <g transform={`translate(${14 * s}, ${14 * s})`}>
            <circle
              cx={0}
              cy={0}
              r={8.4 * s}
              fill="#FFFFFF"
              stroke={meta.darkColor}
              strokeWidth={1.6 * s}
            />
            <text
              x={0}
              y={3.8 * s}
              textAnchor="middle"
              fontSize={11.5 * s}
              fontWeight={800}
              fill={meta.darkColor}
            >
              {tile.value}
            </text>
          </g>
        </g>
      )}
    </g>
  );
};

interface PlacedTileWrapperProps {
  placed: PlacedTile;
  radius: number;
  isRecent?: boolean;
}

export const PlacedTileToken: React.FC<PlacedTileWrapperProps> = ({
  placed,
  radius,
  isRecent = false,
}) => (
  <g className={isRecent ? 'rebirth-tile-pop' : undefined}>
    <PlacedTileArtwork tile={placed.tile} clan={placed.clan} radius={radius} />
  </g>
);
