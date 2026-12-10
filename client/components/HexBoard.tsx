import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, LocateFixed, Minus, Plus } from 'lucide-react';
import { axialToPixel, HEX_DIRECTIONS, hexKey } from '../../shared/hex';
import { EXPANSION_PLACEMENT_RULES_TH } from '../../shared/expansionBonuses';
import {
  CLAN_META,
  getTileLabelsTh,
  type BoardMap,
  type ClanColor,
  type HexSpace,
  type MovePreview,
  type SanitizedGameState,
  type SettlementGroup,
  type Tile,
} from '../../shared/types';
import { playSelectTile } from '../audio/sfx';
import {
  BoardSvgDefs,
  EmptyHexArtwork,
  getHexVertices,
  hexPointsString,
  LandmarkArtwork,
  PlacedTileArtwork,
  TileKindIcon,
  terrainIconColors,
  PlacedTileToken,
} from './BoardTiles';

export interface HexBoardProps {
  boardMap: BoardMap;
  gameState: SanitizedGameState;
  isMyTurn: boolean;
  handTile: Tile | null;
  viewerClan: ClanColor | null;
  selectedSpaceId: string | null;
  movePreview: MovePreview | null;
  onSelectSpace: (spaceId: string | null) => void;
}

const HEX_RADIUS = 36;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.8;

/** Maps HEX_DIRECTIONS index -> pointy-top hex vertex pair [vA, vB] */
const DIR_EDGE_VERTICES: readonly [number, number][] = [
  [1, 2], // { q: 1, r: 0 }
  [0, 1], // { q: 1, r: -1 }
  [5, 0], // { q: 0, r: -1 }
  [4, 5], // { q: -1, r: 0 }
  [3, 4], // { q: -1, r: 1 }
  [2, 3], // { q: 0, r: 1 }
];

interface Point {
  x: number;
  y: number;
}

interface PositionedSpace {
  space: HexSpace;
  x: number;
  y: number;
}

interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  points: number;
  clan: ClanColor;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getTerrainFill(space: HexSpace, isBlocked: boolean): string {
  if (isBlocked) return 'url(#terrain-blocked)';
  return `url(#terrain-${space.terrain})`;
}

function getSettlementPayoutLabel(group: SettlementGroup): string {
  if (group.size === 1) return 'ค่าเบี้ย';
  return group.payouts.join('/');
}

function buildGroupPerimeterSegments(
  group: SettlementGroup,
  posById: Map<string, PositionedSpace>,
  radius: number
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const memberSet = new Set(group.spaceIds);
  const segments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const outlineRadius = radius * 0.94;

  for (const sid of group.spaceIds) {
    const pos = posById.get(sid);
    if (!pos) continue;
    const verts = getHexVertices(pos.x, pos.y, outlineRadius);
    for (let dIdx = 0; dIdx < HEX_DIRECTIONS.length; dIdx++) {
      const dir = HEX_DIRECTIONS[dIdx];
      const neighborId = hexKey(pos.space.coord.q + dir.q, pos.space.coord.r + dir.r);
      if (!memberSet.has(neighborId)) {
        const [vA, vB] = DIR_EDGE_VERTICES[dIdx];
        segments.push({
          x1: verts[vA].x,
          y1: verts[vA].y,
          x2: verts[vB].x,
          y2: verts[vB].y,
        });
      }
    }
  }
  return segments;
}

export const HexBoard: React.FC<HexBoardProps> = ({
  boardMap,
  gameState,
  isMyTurn,
  handTile,
  viewerClan,
  selectedSpaceId,
  movePreview,
  onSelectSpace,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Camera transform: screen = world * zoom + pan
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [hasInitializedView, setHasInitializedView] = useState(false);

  // Hover & pointer interaction state
  const [hoveredSpaceId, setHoveredSpaceId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const dragStateRef = useRef<{
    isDragging: boolean;
    movedDistance: number;
    lastCenter: Point;
    lastPinchDist: number | null;
  }>({
    isDragging: false,
    movedDistance: 0,
    lastCenter: { x: 0, y: 0 },
    lastPinchDist: null,
  });

  // Recent move animation & floating "+X" popup
  const [floatingPopups, setFloatingPopups] = useState<FloatingPopup[]>([]);
  const lastMoveKeyRef = useRef<string | null>(null);

  // Compute world coordinates for all hexes
  const { positionedSpaces, posById, bounds } = useMemo(() => {
    const list: PositionedSpace[] = [];
    const map = new Map<string, PositionedSpace>();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const space of boardMap.spaces) {
      const { x, y } = axialToPixel(space.coord, HEX_RADIUS);
      const item: PositionedSpace = { space, x, y };
      list.push(item);
      map.set(space.id, item);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    if (!Number.isFinite(minX)) {
      minX = -200;
      maxX = 200;
      minY = -200;
      maxY = 200;
    }

    const pad = HEX_RADIUS * 2.4;
    return {
      positionedSpaces: list,
      posById: map,
      bounds: {
        minX: minX - pad,
        maxX: maxX + pad,
        minY: minY - pad,
        maxY: maxY + pad,
        width: maxX - minX + pad * 2,
        height: maxY - minY + pad * 2,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
      },
    };
  }, [boardMap]);

  // Fit map cleanly into viewport
  const resetView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = rect.width / bounds.width;
    const scaleY = rect.height / bounds.height;
    const fitZoom = clamp(Math.min(scaleX, scaleY) * 0.96, MIN_ZOOM, 1.35);

    setZoom(fitZoom);
    setPan({
      x: rect.width / 2 - bounds.centerX * fitZoom,
      y: rect.height / 2 - bounds.centerY * fitZoom,
    });
    setHasInitializedView(true);
  }, [bounds]);

  useEffect(() => {
    setHasInitializedView(false);
  }, [boardMap.id]);

  useEffect(() => {
    if (!hasInitializedView) {
      resetView();
    }
  }, [hasInitializedView, resetView]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => {
      if (!hasInitializedView) {
        resetView();
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasInitializedView, resetView]);

  // Trigger floating "+X" score popup on new moves
  useEffect(() => {
    const lm = gameState.lastMove;
    if (!lm) return;
    const key = `${lm.timestamp}-${lm.spaceId}-${lm.playerId}`;
    if (lastMoveKeyRef.current === key) return;
    lastMoveKeyRef.current = key;

    const pos = posById.get(lm.spaceId);
    if (!pos || lm.pointsGained <= 0) return;

    const popup: FloatingPopup = {
      id: key,
      x: pos.x,
      y: pos.y - HEX_RADIUS * 0.55,
      points: lm.pointsGained,
      clan: lm.clan,
    };
    setFloatingPopups((prev) => [...prev.slice(-4), popup]);

    const timer = window.setTimeout(() => {
      setFloatingPopups((prev) => prev.filter((p) => p.id !== key));
    }, 1850);

    return () => window.clearTimeout(timer);
  }, [gameState.lastMove, posById]);

  const blockedSet = useMemo(
    () => new Set(gameState.blockedSpaceIds),
    [gameState.blockedSpaceIds]
  );

  const legalSet = useMemo(
    () => new Set(isMyTurn && gameState.phase === 'playing' ? gameState.legalSpaceIds : []),
    [isMyTurn, gameState.phase, gameState.legalSpaceIds]
  );

  const previewHighlightSet = useMemo(
    () => new Set(movePreview?.highlightsSpaceIds ?? []),
    [movePreview]
  );

  const previewFarmSet = useMemo(
    () => new Set(movePreview?.farmClusterSpaceIds ?? []),
    [movePreview]
  );

  // Precompute settlement outlines and live clan tallies (hide groups completely blocked in 2-3P)
  const settlementOverlays = useMemo(() => {
    return boardMap.settlementGroups
      .filter((group) => !group.spaceIds.every((sid) => blockedSet.has(sid)))
      .map((group) => {
        const segments = buildGroupPerimeterSegments(group, posById, HEX_RADIUS);
        let sumX = 0;
        let minY = Infinity;
        let count = 0;
        let filledCount = 0;
        const clanInfluence: Partial<Record<ClanColor, number>> = {};

        for (const sid of group.spaceIds) {
          const pos = posById.get(sid);
          if (pos) {
            sumX += pos.x;
            if (pos.y < minY) minY = pos.y;
            count++;
          }
          const placed = gameState.boardPlacements[sid];
          if (placed) {
            filledCount++;
            clanInfluence[placed.clan] = (clanInfluence[placed.clan] ?? 0) + placed.tile.value;
          }
        }

        const cx = count > 0 ? sumX / count : 0;
        const badgeY = (Number.isFinite(minY) ? minY : 0) - HEX_RADIUS * 0.88;
        const isComplete = filledCount === group.spaceIds.length && group.spaceIds.length > 0;

        return {
          group,
          segments,
          cx,
          badgeY,
          filledCount,
          isComplete,
          clanInfluence,
        };
      });
  }, [boardMap.settlementGroups, posById, gameState.boardPlacements, blockedSet]);

  // Zoom helper anchored at a viewport coordinate
  const zoomAtPoint = useCallback((nextZoomRaw: number, clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    setZoom((prevZoom) => {
      const nextZoom = clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM);
      const ratio = nextZoom / prevZoom;
      setPan((prevPan) => ({
        x: localX - (localX - prevPan.x) * ratio,
        y: localY - (localY - prevPan.y) * ratio,
      }));
      return nextZoom;
    });
  }, []);

  const handleZoomStep = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      zoomAtPoint(zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [zoom, zoomAtPoint]
  );

  // Wheel zoom
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAtPoint(zoom * factor, e.clientX, e.clientY);
    },
    [zoom, zoomAtPoint]
  );

  // Pointer drag + two-finger pinch-to-zoom
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      dragStateRef.current = {
        isDragging: true,
        movedDistance: 0,
        lastCenter: pts[0],
        lastPinchDist: null,
      };
    } else if (pts.length >= 2) {
      try {
        if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture is unavailable
      }
      setIsPanning(true);
      const center = {
        x: (pts[0].x + pts[1].x) / 2,
        y: (pts[0].y + pts[1].y) / 2,
      };
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragStateRef.current = {
        isDragging: true,
        movedDistance: 99,
        lastCenter: center,
        lastPinchDist: dist,
      };
    }
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      const pts = Array.from(pointersRef.current.values());
      const ds = dragStateRef.current;
      if (!ds.isDragging) return;

      if (pts.length === 1) {
        const dx = pts[0].x - ds.lastCenter.x;
        const dy = pts[0].y - ds.lastCenter.y;
        ds.movedDistance += Math.hypot(dx, dy);
        ds.lastCenter = pts[0];
        if (ds.movedDistance > 6) {
          try {
            if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          } catch {
            // Ignore if pointer capture is unavailable
          }
          setIsPanning(true);
          setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
        }
      } else if (pts.length >= 2) {
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        } catch {
          // Ignore if pointer capture is unavailable
        }
        setIsPanning(true);
        const center = {
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
        };
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const dx = center.x - ds.lastCenter.x;
        const dy = center.y - ds.lastCenter.y;
        setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));

        if (ds.lastPinchDist && ds.lastPinchDist > 10 && dist > 10) {
          const factor = dist / ds.lastPinchDist;
          zoomAtPoint(zoom * factor, center.x, center.y);
        }
        ds.lastCenter = center;
        ds.lastPinchDist = dist;
        ds.movedDistance += Math.hypot(dx, dy) + 5;
      }
    },
    [zoom, zoomAtPoint]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    pointersRef.current.delete(e.pointerId);
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      dragStateRef.current.lastCenter = pts[0];
      dragStateRef.current.lastPinchDist = null;
    } else if (pts.length === 0) {
      dragStateRef.current.isDragging = false;
      dragStateRef.current.lastPinchDist = null;
      setIsPanning(false);
    }
  }, []);

  const handleSpaceClick = useCallback(
    (spaceId: string) => {
      if (dragStateRef.current.movedDistance > 6) return;
      setHoveredSpaceId(spaceId);
      if (!isMyTurn || gameState.phase !== 'playing') return;
      if (!legalSet.has(spaceId)) {
        if (selectedSpaceId) {
          onSelectSpace(null);
        }
        return;
      }
      if (selectedSpaceId === spaceId) {
        onSelectSpace(null);
        return;
      }
      playSelectTile();
      onSelectSpace(spaceId);
    },
    [isMyTurn, gameState.phase, legalSet, selectedSpaceId, onSelectSpace]
  );

  const handleBackdropClick = useCallback(() => {
    if (dragStateRef.current.movedDistance > 6) return;
    setHoveredSpaceId(null);
    if (selectedSpaceId) {
      onSelectSpace(null);
    }
  }, [selectedSpaceId, onSelectSpace]);

  const selectedPos = selectedSpaceId ? posById.get(selectedSpaceId) : undefined;
  const tileLabels = getTileLabelsTh(boardMap.id);
  const hexPoints = useMemo(() => hexPointsString(HEX_RADIUS), []);
  const hexInnerPoints = useMemo(() => hexPointsString(HEX_RADIUS * 0.92), []);

  const focusedSettlementId = [hoveredSpaceId, selectedSpaceId]
    .map((id) => id && !blockedSet.has(id) ? posById.get(id)?.space.settlementGroupId : undefined)
    .find(Boolean);
  const focusedSettlement = settlementOverlays.find(({ group }) => group.id === focusedSettlementId);
  const inspectedSpace = hoveredSpaceId ? posById.get(hoveredSpaceId)?.space : selectedPos?.space;
  const settlementAwards = movePreview?.settlementCompletions.find(
    ({ groupId }) => groupId === focusedSettlementId
  )?.awards;
  const hoveredPos = hoveredSpaceId ? posById.get(hoveredSpaceId) : undefined;
  const hoveredTile = hoveredSpaceId ? gameState.boardPlacements[hoveredSpaceId] : undefined;
  const landmarkLinks = hoveredPos && hoveredTile?.tile.kind === 'settlement' &&
    hoveredTile.ownerId === gameState.viewerPlayerId
    ? HEX_DIRECTIONS.flatMap(({ q, r }) => {
        const neighbor = posById.get(hexKey(hoveredPos.space.coord.q + q, hoveredPos.space.coord.r + r));
        if (!neighbor) return [];
        const { castleId, cathedralId } = neighbor.space;
        const castle = castleId ? gameState.castles[castleId] : undefined;
        const cathedral = cathedralId ? gameState.cathedrals[cathedralId] : undefined;
        const landmark = castle ?? cathedral;
        if (!landmark) return [];
        const ownerId = castle?.controllerId ?? cathedral?.claimedByPlayerId;
        const ownerName = ownerId ? gameState.players[ownerId]?.name : undefined;
        const detail = castle
          ? `บ้านนี้นับ 1 ช่องในการชิงปราสาท · ${ownerName ? `ผู้ครอง ${ownerName}` : 'ยังไม่มีผู้ครอง'}`
          : cathedral?.claimedFromSpaceId === hoveredSpaceId
            ? 'บ้านนี้ใช้อ้างสิทธิ์และจั่วภารกิจลับ'
            : ownerName ? `อ้างสิทธิ์แล้วโดย ${ownerName}` : 'อยู่ติดกัน · ยังไม่มีผู้รับภารกิจ';
        return [{
          target: neighbor,
          name: landmark.nameTh,
          color: castle ? '#985211' : '#8052a1',
          detail,
        }];
      })
    : [];

  const hoveredInfo = useMemo(() => {
    if (!hoveredSpaceId) return null;
    const pos = posById.get(hoveredSpaceId);
    if (!pos) return null;
    const { space } = pos;
    const isBlocked = blockedSet.has(space.id);
    const placed = gameState.boardPlacements[space.id];
    const castle = space.castleId ? gameState.castles[space.castleId] : undefined;
    const cathedral = space.cathedralId ? gameState.cathedrals[space.cathedralId] : undefined;
    const roundTower = space.roundTowerId ? gameState.roundTowers[space.roundTowerId] : undefined;
    const group = space.settlementGroupId
      ? boardMap.settlementGroups.find((g) => g.id === space.settlementGroupId)
      : undefined;

    if (castle) {
      const owner = castle.controllerClan ? CLAN_META[castle.controllerClan].nameTh : 'ยังไม่มีผู้ครอบครอง';
      return {
        title: castle.nameTh,
        detail: `ผู้ครอบครอง: ${owner} (${castle.points} คะแนนจบเกม)`,
      };
    }
    if (cathedral) {
      const owner = cathedral.claimedByClan
        ? `อ้างสิทธิ์แล้วโดย ${CLAN_META[cathedral.claimedByClan].nameTh}`
        : 'วางเบี้ยติดช่องนี้เพื่อจั่วภารกิจลับ';
      return { title: cathedral.nameTh, detail: owner };
    }
    if (roundTower) {
      const owner = roundTower.claimedByClan
        ? `รับโบนัสแล้ว (${CLAN_META[roundTower.claimedByClan].nameTh})`
        : `${roundTower.token.titleTh}: ${roundTower.token.descriptionTh}`;
      return { title: roundTower.nameTh, detail: owner };
    }
    if (isBlocked) {
      return { title: 'โขดหินมอสปิดกั้น', detail: 'ช่องนี้ปิดใช้งานในเกม 2–3 ผู้เล่น' };
    }
    if (placed) {
      const kindLabel = tileLabels[placed.tile.kind] +
        (placed.tile.kind === 'settlement' ? ` (อิทธิพล ${placed.tile.value})` : '');
      const ownerName = gameState.players[placed.ownerId]?.name ?? CLAN_META[placed.clan].nameTh;
      return {
        title: `${kindLabel} — ${ownerName}`,
        detail: group ? `${group.nameTh} (${group.size} ช่อง)` : space.regionTh ?? 'วางเบี้ยแล้ว',
      };
    }

    const terrainLabels: Record<HexSpace['terrain'], string> = {
      food: `พื้นที่${tileLabels.food}`,
      energy: `พื้นที่${tileLabels.energy}`,
      blank: `วาง${tileLabels.food}หรือ${tileLabels.energy}ได้`,
      settlement: boardMap.id === 'dubai' ? 'เขตก่อสร้าง' : 'พื้นที่ชุมชน',
      castle: 'ปราสาท',
      cathedral: 'มหาวิหาร',
      round_tower: 'หอคอยกลม',
    };
    const extras: string[] = [];
    if (space.isPort) {
      extras.push(boardMap.id === 'thailand'
        ? `ท่าข้าม +1 คะแนน · ${EXPANSION_PLACEMENT_RULES_TH.thailand}`
        : 'ท่าเรือ +1 คะแนน');
    }
    if (space.isGeothermal) extras.push(EXPANSION_PLACEMENT_RULES_TH.iceland);
    if (space.isOffshore) extras.push('นอกชายฝั่ง +1 คะแนน');
    if (space.isHillOfTara) extras.push('เนินเขาทารา (สำคัญในการตัดสินเสมอ)');
    if (group) {
      extras.push(
        group.size === 1
          ? `${group.nameTh} (1 ช่อง)`
          : `${group.nameTh} (${group.payouts.join('/')} หรือเดี่ยว ${group.soloBonus})`
      );
    }
    return {
      title: space.nameTh ? `${space.nameTh} (${terrainLabels[space.terrain]})` : terrainLabels[space.terrain],
      detail: extras.join(' • ') || space.regionTh || 'ช่องวางเบี้ย',
    };
  }, [hoveredSpaceId, posById, blockedSet, gameState, boardMap, tileLabels]);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="rb-board-wrap"
      data-map={boardMap.id}
      style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
    >
      {/* Self-contained styles & SVG animations for tactile board feel */}
      <style>{`
        .rb-board-wrap {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          user-select: none;
          -webkit-user-select: none;
          touch-action: none;
          border-radius: 16px;
          border: 1px solid rgba(20, 83, 45, 0.16);
          background: #7BB8C6;
          box-shadow: inset 0 2px 8px rgba(15, 45, 55, 0.14);
        }
        .rb-board-svg {
          display: block;
          width: 100%;
          height: 100%;
        }
        .rb-board-top-left {
          pointer-events: none;
          position: absolute;
          top: 12px;
          left: 12px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          max-width: calc(100% - 140px);
        }
        .rb-board-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border-radius: 9999px;
          background: rgba(255, 255, 255, 0.9);
          padding: 5px 12px;
          font-size: 12px;
          font-weight: 600;
          color: #064E3B;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(20, 83, 45, 0.12);
        }
        .rb-board-turn-tag {
          margin-left: 4px;
          border-radius: 9999px;
          background: #FEF3C7;
          padding: 2px 8px;
          font-size: 11px;
          font-weight: 700;
          color: #92400E;
        }
        .rb-board-legend {
          pointer-events: none;
          position: absolute;
          bottom: 12px;
          left: 12px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.88);
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 500;
          color: #44403C;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(20, 83, 45, 0.12);
        }
        .rb-legend-item {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .rb-legend-dot {
          width: 10px;
          height: 10px;
          border-radius: 9999px;
          display: inline-block;
        }
        .rb-board-inspector {
          pointer-events: none;
          position: absolute;
          bottom: 12px;
          right: 12px;
          max-width: 280px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.94);
          padding: 8px 12px;
          font-size: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(20, 83, 45, 0.16);
        }
        .rb-inspector-title {
          font-weight: 700;
          color: #064E3B;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .rb-inspector-detail {
          font-size: 11px;
          color: #57534E;
          line-height: 1.35;
          margin-top: 2px;
        }
        .rb-board-controls {
          position: absolute;
          top: 12px;
          right: 12px;
          display: flex;
          align-items: center;
          gap: 4px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.92);
          padding: 4px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(20, 83, 45, 0.12);
        }
        .rb-zoom-btn {
          display: inline-flex;
          height: 32px;
          min-width: 32px;
          align-items: center;
          justify-content: center;
          gap: 4px;
          border: none;
          border-radius: 8px;
          background: transparent;
          color: #064E3B;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          padding: 0 6px;
          transition: background-color 0.15s ease, transform 0.1s ease;
        }
        .rb-zoom-btn:hover {
          background: #D1FAE5;
        }
        .rb-zoom-btn:active {
          transform: scale(0.95);
        }
        @media (max-width: 640px) {
          .rb-board-legend {
            display: none;
          }
          .rb-reset-label {
            display: none;
          }
        }
        @keyframes rebirthLegalPulse {
          0%, 100% { stroke-opacity: 0.95; fill-opacity: 0.14; }
          50% { stroke-opacity: 0.45; fill-opacity: 0.28; }
        }
        @keyframes rebirthTilePop {
          0% { transform: scale(0.65); opacity: 0.4; }
          70% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes rebirthFloatScore {
          0% { transform: translateY(6px) scale(0.85); opacity: 0; }
          18% { transform: translateY(-6px) scale(1.08); opacity: 1; }
          80% { transform: translateY(-28px) scale(1); opacity: 1; }
          100% { transform: translateY(-42px) scale(0.95); opacity: 0; }
        }
        .rebirth-legal-pulse {
          animation: rebirthLegalPulse 1.9s ease-in-out infinite;
        }
        .rebirth-tile-pop {
          animation: rebirthTilePop 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .rebirth-float-score {
          animation: rebirthFloatScore 1.85s ease-out forwards;
        }
      `}</style>

      {/* Main SVG Board */}
      <svg className="rb-board-svg" onClick={handleBackdropClick}>
        <BoardSvgDefs />

        {/* Ocean Background */}
        <rect x="0" y="0" width="100%" height="100%" fill="url(#ocean-bg)" opacity={0.36} />
        <rect x="0" y="0" width="100%" height="100%" fill="url(#sea-waves)" opacity={0.2} />
        <rect x="0" y="0" width="100%" height="100%" fill="#eff9ef"
          opacity={boardMap.id === 'scotland' || boardMap.id === 'ireland' ? 0.6 : 0.28} />

        {/* World Pan & Zoom Group */}
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {boardMap.id === 'iceland' && (
            <g pointerEvents="none" aria-hidden="true">
              <ellipse cy={5} rx={100} ry={80} fill="#c1cccf" />
              <path d="M -90 45 L -43 -38 L -20 -20 L 0 -62 L 64 45 Z" fill="#6a7479" />
              <path d="M -20 -20 L 0 -62 L 27 -18 L 6 -27 L -4 -20 L -12 -27 Z" fill="#f5fcff" />
              <path d="M 12 45 L 51 -20 L 91 45 Z" fill="#838d92" />
              <text y={63} textAnchor="middle" fontSize={12} fontWeight={700} fill="#263d46">
                เขตภูเขาไฟ
              </text>
            </g>
          )}
          {/* Layer 1: Organic Solarpunk Highlands Coastline & Shelf */}
          <g pointerEvents="none">
            {/* Outer shallow water / seafoam aura */}
            {positionedSpaces.map(({ space, x, y }) => (
              <circle
                key={`foam-${space.id}`}
                cx={x}
                cy={y}
                r={HEX_RADIUS * 1.48}
                fill="#DDF2F4"
                fillOpacity={0.34}
              />
            ))}
            {/* Sandy shoreline */}
            {positionedSpaces.map(({ space, x, y }) => (
              <circle
                key={`shore-${space.id}`}
                cx={x}
                cy={y}
                r={HEX_RADIUS * 1.24}
                fill="#E8DFC0"
              />
            ))}
            {/* Lush highland turf base */}
            {positionedSpaces.map(({ space, x, y }) => (
              <circle
                key={`turf-${space.id}`}
                cx={x}
                cy={y}
                r={HEX_RADIUS * 1.13}
                fill="url(#highland-shelf)"
              />
            ))}
          </g>

          {/* Layer 2: Map Title & Compass Decoration in World Space */}
          <g
            transform={`translate(${bounds.minX + 78}, ${bounds.minY + 58})`}
            pointerEvents="none"
            opacity={0.85}
          >
            <circle cx={0} cy={0} r={22} fill="#FAF5E4" fillOpacity={0.8} stroke="#4A6B53" strokeWidth={1.5} />
            <path d="M 0 -16 L 4.5 -2 L 0 -5 L -4.5 -2 Z" fill="#C94A3D" />
            <path d="M 0 16 L 4.5 2 L 0 5 L -4.5 2 Z" fill="#57755E" />
            <text x={0} y={-25} textAnchor="middle" fontSize={10} fontWeight={700} fill="#214232">
              น.
            </text>
            <text x={32} y={-4} fontSize={16} fontWeight={700} fill="#1E3F31">
              {boardMap.nameTh}
            </text>
            <text x={32} y={13} fontSize={10.5} fontWeight={500} fill="#315946">
              {boardMap.subtitleTh}
            </text>
          </g>

          {/* Layer 3: Subtle decorative coastline highlights */}

          {/* Layer 4: Hex Spaces */}
          {positionedSpaces.map(({ space, x, y }) => {
            const isBlocked = blockedSet.has(space.id);
            const placed = gameState.boardPlacements[space.id];
            const isLegal = legalSet.has(space.id);
            const isSelected = selectedSpaceId === space.id;
            const isHovered = hoveredSpaceId === space.id;
            const isRecent = gameState.lastMove?.spaceId === space.id;
            const isFarmPreview = previewFarmSet.has(space.id);
            const isHighlightPreview = previewHighlightSet.has(space.id);
            const isFocusedSettlement = focusedSettlementId !== undefined &&
              space.settlementGroupId === focusedSettlementId && !isBlocked;

            const castle = space.castleId ? gameState.castles[space.castleId] : undefined;
            const cathedral = space.cathedralId ? gameState.cathedrals[space.cathedralId] : undefined;
            const roundTower = space.roundTowerId
              ? gameState.roundTowers[space.roundTowerId]
              : undefined;

            return (
              <g
                key={space.id}
                transform={`translate(${x}, ${y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSpaceClick(space.id);
                }}
                onMouseEnter={() => setHoveredSpaceId(space.id)}
                onMouseLeave={() => setHoveredSpaceId((cur) => (cur === space.id ? null : cur))}
                style={{ cursor: isLegal ? 'pointer' : 'default' }}
              >
                {/* Base terrain polygon */}
                <polygon
                  points={hexPoints}
                  fill={getTerrainFill(space, isBlocked)}
                  stroke={
                    isSelected
                      ? '#059669'
                      : isLegal
                        ? '#D97706'
                        : isBlocked
                          ? '#555C51'
                          : '#86966C'
                  }
                  strokeWidth={isSelected ? 2.8 : isLegal ? 1.9 : 1.15}
                />

                {/* Legal placement pulse overlay */}
                {isLegal && !placed && !isSelected && (
                  <polygon
                    points={hexInnerPoints}
                    fill="#FBBF24"
                    stroke="#F59E0B"
                    strokeWidth={1.8}
                    className="rebirth-legal-pulse"
                    pointerEvents="none"
                  />
                )}

                {/* Hover ring on legal space */}
                {isHovered && isLegal && !isSelected && (
                  <polygon
                    points={hexInnerPoints}
                    fill="#FEF3C7"
                    fillOpacity={0.35}
                    stroke="#D97706"
                    strokeWidth={2.2}
                    pointerEvents="none"
                  />
                )}

                {/* Terrain or Landmark artwork */}
                {space.terrain === 'castle' ||
                space.terrain === 'cathedral' ||
                space.terrain === 'round_tower' ? (
                  <LandmarkArtwork
                    space={space}
                    radius={HEX_RADIUS}
                    castle={castle}
                    cathedral={cathedral}
                    roundTower={roundTower}
                  />
                ) : (
                  !placed && (
                    <EmptyHexArtwork mapId={boardMap.id} space={space} radius={HEX_RADIUS} isBlocked={isBlocked} />
                  )
                )}

                {/* Placed Player Tile */}
                {placed && (
                  <PlacedTileToken mapId={boardMap.id} placed={placed} radius={HEX_RADIUS} isRecent={isRecent} />
                )}

                {/* Keep Hill of Tara crown visible even when occupied */}
                {placed && space.isHillOfTara && (
                  <g transform={`translate(0, ${-HEX_RADIUS * 0.68})`} pointerEvents="none">
                    <circle cx={0} cy={0} r={6} fill="#D49B27" stroke="#FFFDF5" strokeWidth={1.1} />
                    <path
                      d="M -2.8 1.4 L -1.8 -2.2 L 0 -0.2 L 1.8 -2.2 L 2.8 1.4 Z"
                      fill="#FFFDF5"
                    />
                  </g>
                )}

                {/* Ghost Tile Preview when space is selected */}
                {isSelected && handTile && viewerClan && !placed && (
                  <g filter="url(#selected-glow)">
                    <PlacedTileArtwork
                      mapId={boardMap.id}
                      tile={handTile}
                      clan={viewerClan}
                      radius={HEX_RADIUS}
                      isGhost
                    />
                    <polygon
                      points={hexPoints}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={2.6}
                      strokeDasharray="5 3"
                    />
                  </g>
                )}

                {isFocusedSettlement && (
                  <polygon points={hexPointsString(HEX_RADIUS * 0.91)}
                    fill="#ffd24a" fillOpacity={0.16} pointerEvents="none" />
                )}
                {/* Connected Farm Cluster / Affected Landmark preview highlight */}
                {(isFarmPreview || isHighlightPreview) && !isSelected && (
                  <polygon
                    points={hexInnerPoints}
                    fill={isFarmPreview ? '#10B981' : '#F59E0B'}
                    fillOpacity={0.18}
                    stroke={isFarmPreview ? '#059669' : '#D97706'}
                    strokeWidth={2.3}
                    strokeDasharray="4 2"
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}

          {/* Layer 5: Preview connector lines from selected hex to connected farm/landmark highlights */}
          {selectedPos && movePreview && (
            <g pointerEvents="none">
              {[...new Set([...previewFarmSet, ...previewHighlightSet])]
                .filter((id) => id !== selectedSpaceId)
                .map((targetId) => {
                  const targetPos = posById.get(targetId);
                  if (!targetPos) return null;
                  const isFarm = previewFarmSet.has(targetId);
                  return (
                    <line
                      key={`conn-${targetId}`}
                      x1={selectedPos.x}
                      y1={selectedPos.y}
                      x2={targetPos.x}
                      y2={targetPos.y}
                      stroke={isFarm ? '#059669' : '#D97706'}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      strokeOpacity={0.7}
                    />
                  );
                })}
            </g>
          )}

          {hoveredPos && landmarkLinks.length > 0 && (
            <g pointerEvents="none">
              {landmarkLinks.map(({ target, color }) => {
                const dx = target.x - hoveredPos.x;
                const dy = target.y - hoveredPos.y;
                const connector = `M ${hoveredPos.x + dx * 0.27} ${hoveredPos.y + dy * 0.27} L ${target.x - dx * 0.38} ${target.y - dy * 0.38}`;
                return (
                  <g key={target.space.id}>
                    <circle cx={target.x} cy={target.y} r={HEX_RADIUS * 0.75}
                      fill="none" stroke={color} strokeWidth={2} strokeDasharray="4 3" />
                    <path d={connector}
                      stroke="#fffdf1" strokeWidth={6} strokeLinecap="round" />
                    <path d={connector}
                      stroke={color} strokeWidth={3} strokeDasharray="5 4" strokeLinecap="round" />
                  </g>
                );
              })}
            </g>
          )}

          {/* Layer 6: Settlement Group Outlines & Live Badges */}
          <g pointerEvents="none">
            {settlementOverlays.map(({ group, segments, cx, badgeY, filledCount, isComplete, clanInfluence }) => {
              const clanEntries = Object.entries(clanInfluence) as Array<[ClanColor, number]>;
              const focused = group.id === focusedSettlementId;
              const badgeWidth = Math.max(64, 56 + clanEntries.length * 22);

              return (
                <g key={`settle-group-${group.id}`}>
                  {segments.map((seg, idx) => (
                    <line
                      key={idx}
                      x1={seg.x1}
                      y1={seg.y1}
                      x2={seg.x2}
                      y2={seg.y2}
                      stroke={focused ? '#ffe065' : isComplete ? '#6B7280' : '#92400e'}
                      strokeWidth={focused ? 5 : group.size > 1 ? 3.1 : 1.9}
                      strokeLinecap="round"
                      strokeDasharray={focused || isComplete ? undefined : '5 3'}
                      opacity={focused ? 1 : isComplete ? 0.65 : 0.92}
                    />
                  ))}

                  {/* Compact live settlement score & influence badge */}
                  <g transform={`translate(${cx}, ${badgeY})`}>
                    <rect
                      x={-badgeWidth / 2}
                      y={-9.5}
                      width={badgeWidth}
                      height={17}
                      rx={8.5}
                      fill={isComplete ? '#374151' : '#FFFBEB'}
                      stroke={isComplete ? '#9CA3AF' : '#D97706'}
                      strokeWidth={1.1}
                    />
                    <text
                      x={clanEntries.length > 0 ? -badgeWidth / 2 + 7 : 0}
                      y={2.5}
                      textAnchor={clanEntries.length > 0 ? 'start' : 'middle'}
                      fontSize={8.5}
                      fontWeight={800}
                      fill={isComplete ? '#F9FAFB' : '#92400E'}
                    >
                      {getSettlementPayoutLabel(group)}
                      {group.size > 1 ? ` (${filledCount}/${group.size})` : ''}
                    </text>
                    {clanEntries.map(([clan, inf], idx) => (
                      <g
                        key={clan}
                        transform={`translate(${badgeWidth / 2 - 11 - (clanEntries.length - 1 - idx) * 19}, -1)`}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={6.8}
                          fill={CLAN_META[clan].color}
                          stroke="#FFFFFF"
                          strokeWidth={1}
                        />
                        <text
                          x={0}
                          y={2.6}
                          textAnchor="middle"
                          fontSize={7.8}
                          fontWeight={800}
                          fill="#FFFFFF"
                        >
                          {inf}
                        </text>
                      </g>
                    ))}
                  </g>
                </g>
              );
            })}
          </g>

          {/* Layer 7: Landmark Thai Name Labels (Castles, Cathedrals, Round Towers, Hill of Tara) */}
          <g pointerEvents="none">
            {positionedSpaces
              .filter(
                ({ space }) =>
                  space.nameTh &&
                  (space.terrain === 'castle' ||
                    space.terrain === 'cathedral' ||
                    space.terrain === 'round_tower' ||
                    space.isHillOfTara ||
                    space.isGeothermal ||
                    boardMap.id === 'thailand' ||
                    boardMap.id === 'iceland' ||
                    boardMap.id === 'dubai')
              )
              .map(({ space, x, y }) => {
                const label = space.nameTh!;
                const estWidth = Math.max(48, label.length * 4.7 + 12);
                const isCastle = space.terrain === 'castle';
                const isTara = Boolean(space.isHillOfTara);
                return (
                  <g key={`lbl-${space.id}`} transform={`translate(${x}, ${y + HEX_RADIUS * 0.72})`}>
                    <rect
                      x={-estWidth / 2}
                      y={-6}
                      width={estWidth}
                      height={12}
                      rx={6}
                      fill={isCastle ? '#292524' : isTara ? '#78350F' : '#1E293B'}
                      fillOpacity={0.88}
                      stroke="#FEF3C7"
                      strokeOpacity={0.55}
                      strokeWidth={0.75}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize={7.3}
                      fontWeight={700}
                      fill="#FFFBEB"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
          </g>

          {/* Layer 8: Selected Hex Live Points Pill */}
          {selectedPos && movePreview && movePreview.isLegal && (
            <g
              transform={`translate(${selectedPos.x}, ${selectedPos.y - HEX_RADIUS * 1.15})`}
              pointerEvents="none"
            >
              <rect
                x={-42}
                y={-11}
                width={84}
                height={20}
                rx={10}
                fill="#065F46"
                stroke="#A7F3D0"
                strokeWidth={1.4}
              />
              <text x={0} y={2.8} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#FFFFFF">
                {movePreview.roundTowerClaimed?.grantsExtraTurn
                  ? `+${movePreview.totalPointsForActivePlayer} | เทิร์นพิเศษ!`
                  : `+${movePreview.totalPointsForActivePlayer} คะแนน`}
              </text>
            </g>
          )}

          {/* Layer 9: Floating "+X" Score Popups on Recent Moves */}
          <g pointerEvents="none">
            {floatingPopups.map((p) => (
              <g key={p.id} transform={`translate(${p.x}, ${p.y})`}>
                <g className="rebirth-float-score">
                  <rect
                    x={-28}
                    y={-13}
                    width={56}
                    height={23}
                    rx={11.5}
                    fill={CLAN_META[p.clan].color}
                    stroke="#FFFFFF"
                    strokeWidth={1.8}
                  />
                  <text
                    x={0}
                    y={2.5}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={800}
                    fill="#FFFFFF"
                  >
                    +{p.points}
                  </text>
                </g>
              </g>
            ))}
          </g>
        </g>
      </svg>

      {/* Top-Left Map Hint Pill */}
      <div className="rb-board-top-left">
        <div className="rb-board-pill">
          <Compass size={14} color="#047857" />
          <span>{boardMap.nameTh}</span>
          {isMyTurn && gameState.phase === 'playing' && (
            <span className="rb-board-turn-tag">
              {selectedSpaceId ? 'กดยืนยันด้านล่างเพื่อวางเบี้ย' : 'เลือกช่องเรืองแสงบนกระดาน'}
            </span>
          )}
          {(boardMap.id === 'thailand' || boardMap.id === 'iceland' || boardMap.id === 'dubai') && (
            <span className="rb-board-turn-tag">{EXPANSION_PLACEMENT_RULES_TH[boardMap.id]}</span>
          )}
        </div>
      </div>

      {/* Bottom-Left Compact Thai Terrain Legend */}
      <div className="rb-board-legend">
        <span className="rb-legend-item">
          <TileKindIcon mapId={boardMap.id} kind="food" size={14} color={terrainIconColors.food} />
          {tileLabels.food}
        </span>
        <span className="rb-legend-item">
          <TileKindIcon mapId={boardMap.id} kind="energy" size={14} color={terrainIconColors.energy} />
          {tileLabels.energy}
        </span>
        <span className="rb-legend-item">
          <TileKindIcon mapId={boardMap.id} kind="settlement" size={14} color={terrainIconColors.settlement} />
          {tileLabels.settlement}
        </span>
        <span className="rb-legend-item">
          <span className="rb-legend-dot" style={{ background: '#C4BCAE', border: '1px solid #4F493F' }} />
          ปราสาท (5 คะแนน)
        </span>
        <span className="rb-legend-item">
          <span className="rb-legend-dot" style={{ background: '#D9C8E6', border: '1px solid #5C4473' }} />
          {boardMap.id === 'ireland' ? 'หอคอยกลม' : 'วิหาร'}
        </span>
      </div>

      {/* Bottom-Right Hover Space Inspector */}
      {(focusedSettlement || hoveredInfo) && (
        <div className="rb-board-inspector">
          {focusedSettlement ? (
            <>
              <div className="rb-inspector-title">
                {focusedSettlement.group.nameTh} · {focusedSettlement.filledCount}/{focusedSettlement.group.size} ช่อง
              </div>
              <div className="rb-inspector-detail">
                {focusedSettlement.group.size === 1
                  ? 'ได้คะแนนเท่าค่าอิทธิพลบนไทล์'
                  : `คะแนนตามอันดับ ${focusedSettlement.group.payouts.join(' / ')} · ครองเดี่ยว +${focusedSettlement.group.soloBonus}`}
              </div>
              {inspectedSpace?.settlementGroupId === focusedSettlementId &&
                (inspectedSpace?.isPort || inspectedSpace?.isOffshore) && (
                <div className="rb-inspector-detail">
                  {inspectedSpace.isPort ? 'ท่าเรือ' : 'นอกชายฝั่ง'} +1 คะแนน
                </div>
              )}
              {Object.entries(focusedSettlement.clanInfluence).map(([clan, value]) => (
                <div className="rb-inspector-detail" key={clan}>
                  {CLAN_META[clan as ClanColor].nameTh} · อิทธิพล {value}
                </div>
              ))}
              {settlementAwards?.map(({ playerId, points }) => (
                <div className="rb-inspector-detail" key={playerId}>
                  {gameState.players[playerId]?.name} จะได้ +{points} คะแนนเมื่อวาง
                </div>
              ))}
            </>
          ) : hoveredInfo && (
            <>
              <div className="rb-inspector-title">{hoveredInfo.title}</div>
              <div className="rb-inspector-detail">{hoveredInfo.detail}</div>
            </>
          )}
          {landmarkLinks.map(({ target, name, color, detail }) => (
            <div className="rb-inspector-detail" key={target.space.id}>
              <strong style={{ color }}>{name}</strong> · {detail}
            </div>
          ))}
        </div>
      )}

      {/* Top-Right Zoom & Reset Controls */}
      <div
        className="rb-board-controls"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => handleZoomStep(1.2)}
          title="ขยายกระดาน"
          aria-label="ขยายกระดาน"
          className="rb-zoom-btn"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          onClick={() => handleZoomStep(0.83)}
          title="ย่อกระดาน"
          aria-label="ย่อกระดาน"
          className="rb-zoom-btn"
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          onClick={resetView}
          title="รีเซ็ตมุมมอง"
          aria-label="รีเซ็ตมุมมอง"
          className="rb-zoom-btn"
        >
          <LocateFixed size={14} />
          <span className="rb-reset-label">รีเซ็ตมุมมอง</span>
        </button>
      </div>
    </div>
  );
};

export default HexBoard;
