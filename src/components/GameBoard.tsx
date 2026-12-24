import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  FlipHorizontal2,
  HelpCircle,
  Lightbulb,
  Maximize2,
  Minimize2,
  Moon,
  Palette,
  RefreshCcw,
  RotateCcw,
  RotateCw,
  Star,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PieceDef,
  PiecePlacement,
  Point2D,
  getBoundingBox,
  getLocalCentroid,
  getSymmetryAxesSegments,
  normalizeAngle,
  polygonToSvgPath,
  transformPolygonNum,
} from '../game/geometry';
import { DIFFICULTY_LABEL } from '../game/pieces';
import { getLetterPiecesById } from '../game/letterPieces';
import { PuzzleDef } from '../game/puzzlesT';
import {
  CoverageReport,
  evaluateCoverage,
  getOverlappingPieceIds,
  getPlacementPolygonNum,
} from '../game/coverage';
import { computeSoftSnap } from '../game/snap';
import { computeStarsForHints } from '../game/storage';
import {
  MaterialPaletteId,
  MaterialWeight,
  SoundProfileId,
  StudioTheme,
  WoodThemeId,
  getMaterialCollection,
  getPieceOutlineColor,
  getPieceTonesForMaterial,
  isDarkColor,
} from '../game/themes';
import {
  playHintSound,
  playRotateSound,
  playVictorySound,
  playWoodDrop,
  playWoodPickup,
  playWoodSnap,
} from '../game/audio';
import { triggerHaptic } from '../game/haptics';
import { useFullscreen } from '../game/fullscreen';
import { StudioBackdrop } from './StudioBackdrop';
import { StudioChassis } from './StudioChassis';
import { StudioBar } from './StudioBar';
import { WoodDefs } from './WoodDefs';
import { WoodenPiece } from './WoodenPiece';
import { VictoryModal } from './VictoryModal';

interface GameBoardProps {
  puzzle: PuzzleDef;
  studioTheme: StudioTheme;
  woodTheme: WoodThemeId;
  materialPalette: MaterialPaletteId;
  soundProfile: SoundProfileId;
  soundEnabled: boolean;
  hasNext: boolean;
  nextLabel?: string;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSelectTheme: (id: WoodThemeId) => void;
  onSelectMaterial: (id: MaterialPaletteId) => void;
  onSelectSound: (id: SoundProfileId) => void;
  onHarmony: () => void;
  onBack: () => void;
  onSolved: (earnedStars: 1 | 2 | 3, hintsUsed: number) => void;
  onNext: () => void;
}

interface SnapFeedback {
  x: number;
  y: number;
  key: number;
}

interface BoardLayout {
  placements: PiecePlacement[];
  viewBox: { minX: number; minY: number; width: number; height: number };
  mode: 'wings' | 'bottom';
  trayScale: number;
  leftDividerX?: number;
  rightDividerX?: number;
  bottomDividerY?: number;
}

const VICTORY_SPARKS = [
  { vx: '-64px', vy: '-58px', vr: '-160deg', delay: '0ms' },
  { vx: '-26px', vy: '-82px', vr: '120deg', delay: '40ms' },
  { vx: '28px', vy: '-76px', vr: '-110deg', delay: '70ms' },
  { vx: '66px', vy: '-52px', vr: '190deg', delay: '30ms' },
  { vx: '78px', vy: '18px', vr: '140deg', delay: '90ms' },
  { vx: '-74px', vy: '22px', vr: '-140deg', delay: '60ms' },
  { vx: '0px', vy: '-92px', vr: '210deg', delay: '110ms' },
];

function getWorldCentroid(
  p: PiecePlacement,
  pieceMap: Readonly<Record<string, PieceDef>>
): Point2D {
  const poly = getPlacementPolygonNum(p, pieceMap);
  return getLocalCentroid(poly);
}

function transformKeepingCentroid(
  p: PiecePlacement,
  nextRot: number,
  nextFlip: boolean,
  pieceMap: Readonly<Record<string, PieceDef>>
): PiecePlacement {
  const before = getWorldCentroid(p, pieceMap);
  const rotated: PiecePlacement = {
    ...p,
    rotation: normalizeAngle(nextRot),
    flipped: nextFlip,
  };
  const after = getWorldCentroid(rotated, pieceMap);
  return {
    ...rotated,
    x: rotated.x + (before.x - after.x),
    y: rotated.y + (before.y - after.y),
  };
}

function orientPieceForTray(piece: PieceDef, maxAspectRatio = 1.35) {
  const bb0 = getBoundingBox(piece.vertices);
  const rot = bb0.height > bb0.width * maxAspectRatio ? 90 : 0;
  const poly = transformPolygonNum(piece.vertices, 0, 0, rot, false);
  const bb = getBoundingBox(poly);
  return { piece, rot, bb };
}

/**
 * Pick the most compact low-height orientation for resting wing tray previews.
 * Prefers orthogonal 0°/90° unless a 45° angle cuts height by >20% (e.g. T's D piece).
 */
function orientPieceCompactForWing(piece: PieceDef) {
  const opts = [0, 45, 90, 135].map((rot) => {
    const bb = getBoundingBox(transformPolygonNum(piece.vertices, 0, 0, rot, false));
    return { rot, bb, h: bb.height, w: bb.width };
  });
  opts.sort((a, b) => a.h - b.h || a.w - b.w);
  const r0 = opts.find((o) => o.rot === 0)!;
  const r90 = opts.find((o) => o.rot === 90)!;
  const orthoBest = r0.h <= r90.h ? r0 : r90;
  const chosen = opts[0].h < orthoBest.h * 0.8 ? opts[0] : orthoBest;
  return { piece, rot: chosen.rot, bb: chosen.bb };
}

function isPieceInTray(
  p: PiecePlacement,
  layout: BoardLayout,
  pieceMap: Readonly<Record<string, PieceDef>>
): boolean {
  if (
    layout.mode !== 'wings' ||
    layout.leftDividerX === undefined ||
    layout.rightDividerX === undefined
  ) {
    return false;
  }
  const c = getWorldCentroid(p, pieceMap);
  return c.x < layout.leftDividerX || c.x > layout.rightDividerX;
}

/**
 * Wide landscape layout: renders resting pieces compactly in left/right wings so the
 * central target silhouette pocket expands to fill almost the entire cavity height.
 * When grabbed/dragged into the center workbench, pieces expand immediately to true 1:1.
 */
function createWideWingLayout(puzzle: PuzzleDef, pieces: readonly PieceDef[]): BoardLayout {
  const oriented = pieces.map((p) => orientPieceCompactForWing(p));
  const splitIdx = Math.ceil(oriented.length / 2);
  const leftGroup = oriented.slice(0, splitIdx);
  const rightGroup = oriented.slice(splitIdx);

  const silBB = puzzle.bbox;
  const silCenterY = (silBB.minY + silBB.maxY) / 2;
  const rawGapY = 0.34;
  const maxTrayScale = 0.52;

  const leftRawW = Math.max(...leftGroup.map((o) => o.bb.width), 1.4);
  const rightRawW = Math.max(...rightGroup.map((o) => o.bb.width), 1.4);
  const leftRawH =
    leftGroup.reduce((s, o) => s + o.bb.height, 0) + Math.max(0, leftGroup.length - 1) * rawGapY;
  const rightRawH =
    rightGroup.reduce((s, o) => s + o.bb.height, 0) + Math.max(0, rightGroup.length - 1) * rawGapY;
  const maxRawH = Math.max(leftRawH, rightRawH);

  // Adaptive tray scale keeps wing stacks comfortably inside the silhouette's vertical band
  const fitScaleH = maxRawH > 0 ? (silBB.height * 0.94) / maxRawH : maxTrayScale;
  const trayScale = Math.max(0.3, Math.min(maxTrayScale, fitScaleH));

  const leftScaledW = leftRawW * trayScale;
  const rightScaledW = rightRawW * trayScale;
  const scaledGapY = rawGapY * trayScale;

  const divGap = Math.max(0.24, silBB.width * 0.085);
  const trayPad = 0.24;
  const outerPad = 0.2;
  const padY = 0.2;

  const leftDividerX = silBB.minX - divGap;
  const rightDividerX = silBB.maxX + divGap;

  const leftCenterX = leftDividerX - trayPad - leftScaledW / 2;
  const rightCenterX = rightDividerX + trayPad + rightScaledW / 2;

  const placements: PiecePlacement[] = [];

  const placeColumn = (group: typeof oriented, centerX: number) => {
    const totalScaledH =
      group.reduce((s, o) => s + o.bb.height * trayScale, 0) +
      Math.max(0, group.length - 1) * scaledGapY;
    let curY = silCenterY - totalScaledH / 2;
    for (const info of group) {
      const sh = info.bb.height * trayScale;
      const cy = curY + sh / 2;
      const poly = transformPolygonNum(info.piece.vertices, 0, 0, info.rot, false);
      const localC = getLocalCentroid(poly);
      const bcx = (info.bb.minX + info.bb.maxX) / 2;
      const bcy = (info.bb.minY + info.bb.maxY) / 2;
      // Place placement so centroid sits cleanly at slot center (visual scale pivots around centroid!)
      placements.push({
        pieceId: info.piece.id,
        rotation: info.rot,
        flipped: false,
        x: centerX - (bcx + (localC.x - bcx) * trayScale),
        y: cy - (bcy + (localC.y - bcy) * trayScale),
      });
      curY += sh + scaledGapY;
    }
  };

  placeColumn(leftGroup, leftCenterX);
  placeColumn(rightGroup, rightCenterX);

  const minX = leftCenterX - leftScaledW / 2 - outerPad;
  const maxX = rightCenterX + rightScaledW / 2 + outerPad;
  const minY = silBB.minY - padY;
  const maxY = silBB.maxY + padY;

  return {
    placements,
    viewBox: {
      minX,
      minY,
      width: maxX - minX,
      height: maxY - minY,
    },
    mode: 'wings',
    trayScale,
    leftDividerX,
    rightDividerX,
  };
}

/**
 * Portrait mobile layout: compact non-overlapping 2-row tray underneath the silhouette.
 */
function createBottomTrayLayout(puzzle: PuzzleDef, pieces: readonly PieceDef[]): BoardLayout {
  const cols = pieces.length <= 4 ? 2 : 3;
  const rows: PieceDef[][] = [];
  for (let i = 0; i < pieces.length; i += cols) {
    rows.push(pieces.slice(i, i + cols));
  }

  const oriented = pieces.map((p) => orientPieceForTray(p, 1.45));
  const byId = Object.fromEntries(oriented.map((o) => [o.piece.id, o]));

  const gapX = 0.52;
  const gapY = 0.52;
  let curY = puzzle.bbox.maxY + 0.85;
  let maxHalfW = Math.max(puzzle.bbox.maxX + 0.6, -puzzle.bbox.minX + 0.6, 3.2);
  const placements: PiecePlacement[] = [];

  for (const row of rows) {
    const rowWidth =
      row.reduce((s, p) => s + byId[p.id].bb.width, 0) + Math.max(0, row.length - 1) * gapX;
    const rowHeight = Math.max(...row.map((p) => byId[p.id].bb.height));
    maxHalfW = Math.max(maxHalfW, rowWidth / 2 + 0.45);

    let curX = -rowWidth / 2;
    for (const p of row) {
      const info = byId[p.id];
      const cx = curX + info.bb.width / 2;
      const cy = curY + rowHeight / 2;
      const bcx = (info.bb.minX + info.bb.maxX) / 2;
      const bcy = (info.bb.minY + info.bb.maxY) / 2;
      placements.push({
        pieceId: p.id,
        rotation: info.rot,
        flipped: false,
        x: cx - bcx,
        y: cy - bcy,
      });
      curX += info.bb.width + gapX;
    }
    curY += rowHeight + gapY;
  }

  const minY = puzzle.bbox.minY - 0.35;
  const maxY = curY + 0.05;
  return {
    placements,
    viewBox: {
      minX: -maxHalfW,
      minY,
      width: maxHalfW * 2,
      height: maxY - minY,
    },
    mode: 'bottom',
    trayScale: 1,
    bottomDividerY: puzzle.bbox.maxY + 0.42,
  };
}

function checkIsWideViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 680 && window.innerWidth >= window.innerHeight * 1.05;
}

function clonePlacements(list: readonly PiecePlacement[]): PiecePlacement[] {
  return list.map((p) => ({ ...p }));
}

export function GameBoard({
  puzzle,
  studioTheme,
  woodTheme,
  materialPalette,
  soundProfile,
  soundEnabled,
  hasNext,
  nextLabel,
  onToggleTheme,
  onToggleSound,
  onSelectTheme,
  onSelectMaterial,
  onSelectSound,
  onHarmony,
  onBack,
  onSolved,
  onNext,
}: GameBoardProps) {
  const svgId = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [isWide, setIsWide] = useState<boolean>(checkIsWideViewport);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const notifyUnsupportedFullscreen = useCallback(() => {
    setStatusMessage('Bu görünümde tam ekran desteklenmiyor.');
  }, []);
  const { isFullscreen, toggleFullscreen } = useFullscreen(notifyUnsupportedFullscreen);

  useEffect(() => {
    const onResize = () => setIsWide(checkIsWideViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const pieces = useMemo(() => getLetterPiecesById(puzzle.letterId), [puzzle.letterId]);
  const pieceMap = useMemo(
    () => Object.fromEntries(pieces.map((p) => [p.id, p])),
    [pieces]
  );
  const tones = useMemo(() => getPieceTonesForMaterial(materialPalette), [materialPalette]);

  const getPieceToneSlot = useCallback(
    (piece: PieceDef): number => {
      const code = piece.id.charCodeAt(0) - 65;
      return code >= 0 && code < 26 ? code % tones.length : piece.toneIndex % tones.length;
    },
    [tones.length]
  );

  const getPieceWeight = useCallback(
    (pieceId: string): MaterialWeight => {
      const piece = pieceMap[pieceId];
      if (!piece) return 'medium';
      return tones[getPieceToneSlot(piece)].weight;
    },
    [pieceMap, tones, getPieceToneSlot]
  );
  const darkCavity = isDarkColor(studioTheme.cavityBg);

  const initialLayout = useMemo(
    () => (isWide ? createWideWingLayout(puzzle, pieces) : createBottomTrayLayout(puzzle, pieces)),
    [isWide, puzzle, pieces]
  );

  const [placements, setPlacements] = useState<PiecePlacement[]>(initialLayout.placements);
  const [order, setOrder] = useState<string[]>(() => pieces.map((p) => p.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<PiecePlacement[][]>([]);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [revealedHintIds, setRevealedHintIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [snapFeedback, setSnapFeedback] = useState<SnapFeedback | null>(null);
  const [snapPreview, setSnapPreview] = useState<{
    poly: Point2D[];
    snapPoint: Point2D;
    snapKind: 'vertex' | 'edge';
  } | null>(null);
  const [settleEvent, setSettleEvent] = useState<{ pieceId: string; key: number } | null>(null);
  const [transformImpulse, setTransformImpulse] = useState<{
    pieceId: string;
    kind: 'rot-cw' | 'rot-ccw' | 'flip';
    key: number;
  } | null>(null);
  const [svgSize, setSvgSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [solvedReported, setSolvedReported] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [lockGlow, setLockGlow] = useState(false);
  const [coverage, setCoverage] = useState<CoverageReport>(() =>
    evaluateCoverage(
      puzzle.silhouette,
      initialLayout.placements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
      96,
      pieceMap
    )
  );

  const dragRef = useRef<{
    pieceId: string;
    pointerId: number;
    startSvgX: number;
    startSvgY: number;
    startPieceX: number;
    startPieceY: number;
    moved: boolean;
    preDragSnapshot: PiecePlacement[];
  } | null>(null);

  const lastTapRef = useRef<{ pieceId: string; time: number } | null>(null);
  const lastWheelRef = useRef<number>(0);
  const victoryTimerRef = useRef<number | null>(null);
  const prevPuzzleIdRef = useRef<string>(puzzle.id);
  const prevLayoutModeRef = useRef<'wings' | 'bottom'>(initialLayout.mode);
  const hasInteractedRef = useRef<boolean>(false);

  const activePlacements = useMemo(
    () => placements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
    [placements, initialLayout, pieceMap]
  );

  const overlappingIds = useMemo(
    () => getOverlappingPieceIds(activePlacements, pieceMap),
    [activePlacements, pieceMap]
  );

  const viewBox = initialLayout.viewBox;

  useEffect(() => {
    const puzzleChanged = prevPuzzleIdRef.current !== puzzle.id;
    const modeChanged = prevLayoutModeRef.current !== initialLayout.mode;
    prevPuzzleIdRef.current = puzzle.id;
    prevLayoutModeRef.current = initialLayout.mode;

    if (puzzleChanged) {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }
      hasInteractedRef.current = false;
      setPlacements(initialLayout.placements);
      setOrder(pieces.map((p) => p.id));
      setSelectedId(null);
      setHistory([]);
      setHintsUsed(0);
      setRevealedHintIds([]);
      setDraggingId(null);
      setSnapFeedback(null);
      setSnapPreview(null);
      setSettleEvent(null);
      setTransformImpulse(null);
      setVictoryOpen(false);
      setSolvedReported(false);
      setStatusMessage(null);
      setLockGlow(false);
      setCoverage(
        evaluateCoverage(
          puzzle.silhouette,
          initialLayout.placements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
          96,
          pieceMap
        )
      );
    } else if (!hasInteractedRef.current) {
      // Viewport resized before player moved anything: smoothly rearrange pieces into new wing/bottom layout
      setPlacements(initialLayout.placements);
      setCoverage(
        evaluateCoverage(
          puzzle.silhouette,
          initialLayout.placements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
          96,
          pieceMap
        )
      );
    } else if (modeChanged) {
      // Preserve pieces already inside the centered target, relocate any off-screen wing/tray pieces
      const vb = initialLayout.viewBox;
      const pad = 0.45;
      setPlacements((prev) =>
        prev.map((p) => {
          const c = getWorldCentroid(p, pieceMap);
          const outOfBounds =
            c.x < vb.minX + pad ||
            c.x > vb.minX + vb.width - pad ||
            c.y < vb.minY + pad ||
            c.y > vb.minY + vb.height - pad;
          if (!outOfBounds) return p;
          const fallback = initialLayout.placements.find((f) => f.pieceId === p.pieceId);
          return fallback ? { ...fallback } : p;
        })
      );
    }
  }, [puzzle, pieces, pieceMap, initialLayout]);

  useEffect(() => {
    return () => {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
    };
  }, []);

  const potentialStars = computeStarsForHints(hintsUsed);

  const checkSolution = useCallback(
    (nextPlacements: PiecePlacement[]) => {
      const inPlay = nextPlacements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap));
      const report = evaluateCoverage(puzzle.silhouette, inPlay, 112, pieceMap);
      setCoverage(report);
      if (report.solved && !solvedReported) {
        setSolvedReported(true);
        setLockGlow(true);
        setSelectedId(null);
        document.body.dataset.state = 'solved';
        playVictorySound(soundEnabled);
        triggerHaptic('victory');
        const stars = computeStarsForHints(hintsUsed);
        onSolved(stars, hintsUsed);
        victoryTimerRef.current = window.setTimeout(() => {
          setVictoryOpen(true);
        }, 680);
      }
    },
    [puzzle, pieceMap, initialLayout, solvedReported, hintsUsed, soundEnabled, onSolved]
  );

  const clientToSvg = useCallback((clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  }, []);

  const bringToFront = useCallback((pieceId: string) => {
    setOrder((prev) => {
      const filtered = prev.filter((id) => id !== pieceId);
      return [...filtered, pieceId];
    });
  }, []);

  const rotatePieceById = useCallback(
    (targetId: string, deltaDeg: number) => {
      if (victoryOpen) return;
      hasInteractedRef.current = true;
      setSelectedId(targetId);
      bringToFront(targetId);
      setHistory((h) => [...h.slice(-29), clonePlacements(placements)]);
      const next = placements.map((p) =>
        p.pieceId === targetId
          ? transformKeepingCentroid(p, p.rotation + deltaDeg, p.flipped, pieceMap)
          : p
      );
      setPlacements(next);
      setSettleEvent((ev) => (ev && ev.pieceId === targetId ? null : ev));
      setTransformImpulse({
        pieceId: targetId,
        kind: deltaDeg >= 0 ? 'rot-cw' : 'rot-ccw',
        key: Date.now(),
      });
      playRotateSound(soundEnabled, getPieceWeight(targetId));
      triggerHaptic('rotate');
      checkSolution(next);
    },
    [victoryOpen, bringToFront, placements, pieceMap, soundEnabled, getPieceWeight, checkSolution]
  );

  const rotateSelected = useCallback(
    (deltaDeg: number) => {
      const targetId = selectedId ?? order[order.length - 1];
      if (!targetId) return;
      rotatePieceById(targetId, deltaDeg);
    },
    [selectedId, order, rotatePieceById]
  );

  // Non-passive mouse wheel rotation on hovered or selected piece
  const wheelStateRef = useRef({
    rotatePieceById,
    selectedId,
    order,
    victoryOpen,
    helpOpen,
    studioOpen,
  });
  wheelStateRef.current = {
    rotatePieceById,
    selectedId,
    order,
    victoryOpen,
    helpOpen,
    studioOpen,
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      const st = wheelStateRef.current;
      if (st.victoryOpen || st.helpOpen || st.studioOpen) return;
      if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4) return;

      const targetEl = e.target as Element | null;
      const hoveredId = targetEl?.getAttribute?.('data-piece-id') ?? null;
      const targetId = hoveredId ?? st.selectedId;
      if (!targetId) return;

      e.preventDefault();
      const now = performance.now();
      if (now - lastWheelRef.current < 75) return;
      lastWheelRef.current = now;

      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const deg = delta > 0 ? 45 : -45;
      st.rotatePieceById(targetId, deg);
      setStatusMessage(`${targetId} ${deg > 0 ? '+45°' : '−45°'} döndürüldü.`);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const handlePiecePointerDown = (pieceId: string, e: React.PointerEvent<SVGPathElement>) => {
    if (victoryOpen) return;
    e.stopPropagation();
    const svgPt = clientToSvg(e.clientX, e.clientY);
    if (!svgPt) return;
    const current = placements.find((p) => p.pieceId === pieceId);
    if (!current) return;

    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }

    hasInteractedRef.current = true;
    setSelectedId(pieceId);
    setDraggingId(pieceId);
    setSettleEvent((ev) => (ev && ev.pieceId === pieceId ? null : ev));
    setTransformImpulse((im) => (im && im.pieceId === pieceId ? null : im));
    bringToFront(pieceId);
    playWoodPickup(soundEnabled, getPieceWeight(pieceId));
    triggerHaptic('pickup');

    dragRef.current = {
      pieceId,
      pointerId: e.pointerId,
      startSvgX: svgPt.x,
      startSvgY: svgPt.y,
      startPieceX: current.x,
      startPieceY: current.y,
      moved: false,
      preDragSnapshot: clonePlacements(placements),
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const svgPt = clientToSvg(e.clientX, e.clientY);
    if (!svgPt) return;

    const dx = svgPt.x - drag.startSvgX;
    const dy = svgPt.y - drag.startSvgY;
    if (!drag.moved && Math.hypot(dx, dy) > 0.06) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const targetX = drag.startPieceX + dx;
    const targetY = drag.startPieceY + dy;

    const curPiece = placements.find((p) => p.pieceId === drag.pieceId);
    if (!curPiece) return;
    const moved: PiecePlacement = { ...curPiece, x: targetX, y: targetY };
    const c = getWorldCentroid(moved, pieceMap);
    const clampedDx =
      c.x < viewBox.minX + 0.35
        ? viewBox.minX + 0.35 - c.x
        : c.x > viewBox.minX + viewBox.width - 0.35
          ? viewBox.minX + viewBox.width - 0.35 - c.x
          : 0;
    const clampedDy =
      c.y < viewBox.minY + 0.35
        ? viewBox.minY + 0.35 - c.y
        : c.y > viewBox.minY + viewBox.height - 0.35
          ? viewBox.minY + viewBox.height - 0.35 - c.y
          : 0;
    const clamped: PiecePlacement = {
      ...curPiece,
      x: moved.x + clampedDx,
      y: moved.y + clampedDy,
    };

    setPlacements((prev) =>
      prev.map((p) => (p.pieceId === drag.pieceId ? clamped : p))
    );

    // Pure visual magnetic preview: shows exact flush landing outline before releasing
    if (isPieceInTray(clamped, initialLayout, pieceMap)) {
      setSnapPreview(null);
    } else {
      const others = placements.filter(
        (p) => p.pieceId !== drag.pieceId && !isPieceInTray(p, initialLayout, pieceMap)
      );
      const preview = computeSoftSnap(clamped, puzzle.silhouette, others, 0.34, 0.22, pieceMap);
      if (preview.snapped && preview.snapPoint) {
        const landedPoly = getPlacementPolygonNum(
          { ...clamped, x: preview.x, y: preview.y },
          pieceMap
        );
        setSnapPreview({
          poly: landedPoly,
          snapPoint: preview.snapPoint,
          snapKind: preview.snapKind ?? 'edge',
        });
      } else {
        setSnapPreview(null);
      }
    }
  };

  const finishDrag = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      try {
        svgRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
      setDraggingId(null);
      setSnapPreview(null);

      if (!drag.moved) {
        const now = Date.now();
        const prevTap = lastTapRef.current;
        if (prevTap && prevTap.pieceId === drag.pieceId && now - prevTap.time < 320) {
          lastTapRef.current = null;
          rotatePieceById(drag.pieceId, 45);
          setStatusMessage(`${drag.pieceId} +45° döndürüldü.`);
        } else {
          lastTapRef.current = { pieceId: drag.pieceId, time: now };
        }
        return;
      }

      lastTapRef.current = null;
      const moving = placements.find((p) => p.pieceId === drag.pieceId);
      if (!moving) return;
      const movingInTray = isPieceInTray(moving, initialLayout, pieceMap);
      const others = placements.filter(
        (p) => p.pieceId !== drag.pieceId && !isPieceInTray(p, initialLayout, pieceMap)
      );

      const snap = movingInTray
        ? { x: moving.x, y: moving.y, snapped: false as const }
        : computeSoftSnap(moving, puzzle.silhouette, others, 0.34, 0.22, pieceMap);
      const nextPlacements = placements.map((p) =>
        p.pieceId === drag.pieceId ? { ...p, x: snap.x, y: snap.y } : p
      );

      setHistory((h) => [...h.slice(-29), drag.preDragSnapshot]);
      setPlacements(nextPlacements);

      const nextInPlay = nextPlacements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap));
      const hasOverlapNow = getOverlappingPieceIds(nextInPlay, pieceMap).size > 0;
      if (hasOverlapNow) {
        setStatusMessage(null);
        triggerHaptic('invalid');
        playWoodDrop(soundEnabled, getPieceWeight(drag.pieceId));
      } else if (snap.snapped && snap.snapPoint) {
        const ts = Date.now();
        playWoodSnap(soundEnabled, getPieceWeight(drag.pieceId));
        triggerHaptic('place');
        setSnapFeedback({ x: snap.snapPoint.x, y: snap.snapPoint.y, key: ts });
        setSettleEvent({ pieceId: drag.pieceId, key: ts });
      } else {
        if (!movingInTray) {
          setSettleEvent({ pieceId: drag.pieceId, key: Date.now() });
        }
        playWoodDrop(soundEnabled, getPieceWeight(drag.pieceId));
      }

      const hintSol = puzzle.solution.find((s) => s.pieceId === drag.pieceId);
      if (hintSol && revealedHintIds.includes(drag.pieceId)) {
        const placedNow = nextPlacements.find((p) => p.pieceId === drag.pieceId)!;
        const c1 = getWorldCentroid(placedNow, pieceMap);
        const c2 = getWorldCentroid(hintSol, pieceMap);
        if (Math.hypot(c1.x - c2.x, c1.y - c2.y) < 0.25) {
          setRevealedHintIds((ids) => ids.filter((id) => id !== drag.pieceId));
        }
      }

      checkSolution(nextPlacements);
    },
    [placements, initialLayout, puzzle, pieceMap, revealedHintIds, soundEnabled, getPieceWeight, rotatePieceById, checkSolution]
  );

  const flipSelected = useCallback(() => {
    if (victoryOpen) return;
    const targetId = selectedId ?? order[order.length - 1];
    if (!targetId) return;
    hasInteractedRef.current = true;
    setSelectedId(targetId);
    bringToFront(targetId);
    setHistory((h) => [...h.slice(-29), clonePlacements(placements)]);
    const next = placements.map((p) =>
      p.pieceId === targetId
        ? transformKeepingCentroid(p, p.rotation, !p.flipped, pieceMap)
        : p
    );
    setPlacements(next);
    setSettleEvent((ev) => (ev && ev.pieceId === targetId ? null : ev));
    setTransformImpulse({ pieceId: targetId, kind: 'flip', key: Date.now() });
    playRotateSound(soundEnabled, getPieceWeight(targetId));
    triggerHaptic('rotate');
    checkSolution(next);
  }, [selectedId, order, placements, pieceMap, victoryOpen, bringToFront, soundEnabled, getPieceWeight, checkSolution]);

  const handleUndo = useCallback(() => {
    if (history.length === 0 || victoryOpen) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setPlacements(prev);
    setCoverage(
      evaluateCoverage(
        puzzle.silhouette,
        prev.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
        96,
        pieceMap
      )
    );
    playWoodDrop(soundEnabled);
  }, [history, victoryOpen, initialLayout, puzzle.silhouette, pieceMap, soundEnabled]);

  const handleReset = useCallback(() => {
    if (victoryOpen) return;
    hasInteractedRef.current = false;
    setHistory((h) => [...h.slice(-29), clonePlacements(placements)]);
    setPlacements(initialLayout.placements);
    setSelectedId(null);
    setRevealedHintIds([]);
    setSnapPreview(null);
    setSettleEvent(null);
    setTransformImpulse(null);
    setCoverage(
      evaluateCoverage(
        puzzle.silhouette,
        initialLayout.placements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
        96,
        pieceMap
      )
    );
    setStatusMessage('Parçalar başlangıca alındı.');
    playWoodDrop(soundEnabled);
  }, [victoryOpen, placements, initialLayout, puzzle.silhouette, pieceMap, soundEnabled]);

  const handleHint = useCallback(() => {
    if (victoryOpen) return;
    const candidate = puzzle.solution.find((sol) => {
      if (revealedHintIds.includes(sol.pieceId)) return false;
      const cur = placements.find((p) => p.pieceId === sol.pieceId);
      if (!cur) return true;
      const c1 = getWorldCentroid(cur, pieceMap);
      const c2 = getWorldCentroid(sol, pieceMap);
      const dist = Math.hypot(c1.x - c2.x, c1.y - c2.y);
      return dist > 0.25 || cur.rotation !== sol.rotation || cur.flipped !== sol.flipped;
    });

    if (!candidate) {
      setStatusMessage('Tüm parçalar için ipucu zaten açık.');
      return;
    }

    setHintsUsed((n) => n + 1);
    setRevealedHintIds((ids) => [...ids, candidate.pieceId]);
    setSelectedId(candidate.pieceId);
    bringToFront(candidate.pieceId);
    setStatusMessage(`${candidate.pieceId} parçasının yeri gösterildi.`);
    playHintSound(soundEnabled);
    triggerHaptic('slider');
  }, [victoryOpen, puzzle.solution, revealedHintIds, placements, pieceMap, bringToFront, soundEnabled]);

  const handleReplayPuzzle = useCallback(() => {
    hasInteractedRef.current = false;
    setVictoryOpen(false);
    setSolvedReported(false);
    setLockGlow(false);
    setPlacements(initialLayout.placements);
    setHistory([]);
    setHintsUsed(0);
    setRevealedHintIds([]);
    setSelectedId(null);
    setSnapPreview(null);
    setSettleEvent(null);
    setTransformImpulse(null);
    setCoverage(
      evaluateCoverage(
        puzzle.silhouette,
        initialLayout.placements.filter((p) => !isPieceInTray(p, initialLayout, pieceMap)),
        96,
        pieceMap
      )
    );
    document.body.dataset.state = 'playing';
  }, [initialLayout, puzzle.silhouette, pieceMap]);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (victoryOpen || helpOpen || studioOpen) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateSelected(e.shiftKey ? -45 : 45);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        flipSelected();
      } else if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleHint();
      } else if (e.key === 'Escape') {
        setSelectedId(null);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const idx = selectedId ? order.indexOf(selectedId) : -1;
        setSelectedId(order[(idx + 1) % order.length]);
      } else if (
        selectedId &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 0.25 : 0.08;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const next = placements.map((p) =>
          p.pieceId === selectedId ? { ...p, x: p.x + dx, y: p.y + dy } : p
        );
        setPlacements(next);
        checkSolution(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    victoryOpen,
    helpOpen,
    studioOpen,
    selectedId,
    order,
    placements,
    toggleFullscreen,
    rotateSelected,
    flipSelected,
    handleUndo,
    handleHint,
    checkSolution,
  ]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const updateSize = () => {
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSvgSize((prev) =>
          Math.abs(prev.width - rect.width) > 0.5 || Math.abs(prev.height - rect.height) > 0.5
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(svg);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const silPath = useMemo(() => polygonToSvgPath(puzzle.silhouette), [puzzle.silhouette]);
  const symmetryAxes = useMemo(() => getSymmetryAxesSegments(puzzle.silhouette), [puzzle.silhouette]);
  const fillPct = Math.min(100, Math.round(coverage.coverage * 100));
  const ovfPct = Math.min(100, Math.round(coverage.overflow * 100));

  const gridDots = useMemo(() => {
    if (puzzle.hideInnerGrid) return [];
    const pts: Point2D[] = [];
    const startX = Math.floor(puzzle.bbox.minX * 2) / 2;
    const endX = Math.ceil(puzzle.bbox.maxX * 2) / 2;
    const startY = Math.floor(puzzle.bbox.minY * 2) / 2;
    const endY = Math.ceil(puzzle.bbox.maxY * 2) / 2;
    for (let x = startX; x <= endX + 0.001; x += 0.5) {
      for (let y = startY; y <= endY + 0.001; y += 0.5) {
        pts.push({ x, y });
      }
    }
    return pts;
  }, [puzzle]);

  const headerKicker = puzzle.letterId.startsWith('FINAL_')
    ? `${puzzle.letterId.replace('FINAL_', '').split('').join('–')} · Efsane`
    : `${puzzle.letterId} · ${DIFFICULTY_LABEL[puzzle.difficulty]}`;

  return (
    <div className="relative h-[100dvh] w-full flex flex-col text-[var(--text-primary)] select-none overflow-hidden">
      <StudioBackdrop theme={studioTheme} mode="play" />

      {/* Airy soft-rounded top workshop bar */}
      <header className="relative z-10 shrink-0 w-full px-2 sm:px-4 lg:px-6 pt-2 pb-1">
        <div
          className="max-w-[1440px] mx-auto h-12 sm:h-13 px-2.5 sm:px-4 rounded-2xl border flex items-center justify-between gap-2 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--studio-panel-bg) 92%, transparent)',
            borderColor: 'var(--studio-panel-border)',
            boxShadow: '0 4px 16px -10px rgba(24, 16, 8, 0.14)',
          }}
        >
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Bulmaca listesine dön"
            title="Bulmaca listesine dön"
            className="min-h-[40px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] -ml-0.5 sm:-ml-1 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-[15px] sm:text-lg font-bold leading-tight truncate">
              {puzzle.index}. {puzzle.name}
            </h1>
            <div className="text-[11px] font-mono-num text-[var(--text-muted)] leading-tight whitespace-nowrap">
              {headerKicker}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0 sm:gap-1 shrink-0">
          <div
            className="hidden sm:flex items-center gap-0.5 pr-2"
            aria-label={`Bu çözüm için ${potentialStars} yıldız kazanılacak`}
          >
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className="w-4 h-4"
                fill={s <= potentialStars ? 'var(--star-filled)' : 'transparent'}
                stroke={s <= potentialStars ? 'var(--star-filled)' : 'var(--star-empty)'}
                strokeWidth={1.8}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            aria-pressed={isFullscreen}
            title={isFullscreen ? 'Tam ekrandan çık (F11)' : 'Tam ekran (F11)'}
            className="min-h-[40px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            ) : (
              <Maximize2 className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            aria-label="Atölye teması ve malzeme seç"
            title="Atölye teması ve malzeme"
            className="min-h-[40px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Palette className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Nasıl oynanır"
            title="Nasıl oynanır"
            className="min-h-[40px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <HelpCircle className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            className="min-h-[40px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            ) : (
              <VolumeX className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            title={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            className="min-h-[40px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] -mr-0.5 sm:-mr-1 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {studioTheme.isDark ? (
              <Sun className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            ) : (
              <Moon className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            )}
          </button>
        </div>
        </div>
      </header>

      {/* Main expanded 6-layer workshop playfield */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-2 sm:px-4 lg:px-6 pt-1 pb-1.5">
        {/* Airy monospace status strip */}
        <div
          className="w-full max-w-[1440px] flex items-center justify-between gap-3 px-3 py-1 mb-1 rounded-xl border text-[11px] font-mono-num text-[var(--text-secondary)] backdrop-blur-[3px]"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--studio-panel-bg) 88%, transparent)',
            borderColor: 'var(--studio-panel-border)',
          }}
        >
          <div className="flex items-center gap-2 shrink-0">
            {(() => {
              const placedCount = activePlacements.filter((p) => {
                const c = getWorldCentroid(p, pieceMap);
                return (
                  c.x >= puzzle.bbox.minX - 0.25 &&
                  c.x <= puzzle.bbox.maxX + 0.25 &&
                  c.y >= puzzle.bbox.minY - 0.25 &&
                  c.y <= puzzle.bbox.maxY + 0.25
                );
              }).length;
              if (placedCount === 0 && fillPct === 0) {
                return (
                  <span className="whitespace-nowrap text-[var(--text-muted)]">
                    {pieces.length} parça hazır
                  </span>
                );
              }
              if (placedCount < pieces.length) {
                return (
                  <>
                    <span className="whitespace-nowrap">
                      {placedCount}/{pieces.length} yuvada
                    </span>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <span className="whitespace-nowrap">%{fillPct} doldu</span>
                  </>
                );
              }
              return (
                <>
                  <span className="whitespace-nowrap">%{fillPct} doldu</span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span
                    className="whitespace-nowrap"
                    style={ovfPct >= 2 ? { color: 'var(--warn-icon)', fontWeight: 600 } : undefined}
                  >
                    %{ovfPct} taşma
                  </span>
                </>
              );
            })()}
          </div>
          <div
            className={`truncate text-right min-w-0 ${
              !statusMessage && overlappingIds.size > 0 ? 'font-semibold' : 'text-[var(--text-muted)]'
            }`}
            style={
              !statusMessage && overlappingIds.size > 0
                ? { color: 'var(--overlap-stroke)' }
                : undefined
            }
          >
            {statusMessage ??
              (solvedReported
                ? 'Tamamlandı · İnceleme modu'
                : overlappingIds.size > 0
                  ? 'Parçalar çakışıyor'
                  : selectedId
                    ? isWide
                      ? `${selectedId} seçili · tekerlek veya çift dokun`
                      : `${selectedId} seçili · çift dokun`
                    : isWide
                      ? 'Sürükle · tekerlek ile döndür'
                      : 'Parçayı seç veya sürükle')}
          </div>
        </div>

        {/* Thin brushed-brass progress indicator */}
        <div className="w-full max-w-[1440px] h-1 rounded-full bg-[var(--border-hairline)] overflow-hidden mb-1.5">
          <div
            className="h-full transition-all duration-150"
            style={{
              width: `${fillPct}%`,
              background: `linear-gradient(90deg, ${studioTheme.sliderTo}, ${studioTheme.sliderFrom})`,
            }}
          />
        </div>

        {/* Interactive SVG board framed inside heavy heirloom solid-walnut StudioChassis */}
        <StudioChassis
          theme={studioTheme}
          variant="board"
          shimmerActive={lockGlow}
          railLabel={`${studioTheme.name} · ${getMaterialCollection(materialPalette).name} · ${puzzle.letterId.startsWith('FINAL_') ? 'Efsane' : puzzle.letterId} · ${pieces.length} Parça`}
          className="flex-1 min-h-0 w-full max-w-[1440px]"
        >
          <svg
            ref={svgRef}
            data-testid="tangram-board"
            viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
            className="w-full h-full touch-none block"
            preserveAspectRatio="xMidYMid meet"
            onPointerMove={handleSvgPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onPointerDown={() => setSelectedId(null)}
          >
            <WoodDefs
              idPrefix={`board-${svgId}`}
              material={materialPalette}
              isDarkCavity={darkCavity}
            />

            <clipPath id={`sil-clip-${svgId}`}>
              <path d={silPath} />
            </clipPath>

            <linearGradient id={`brass-bar-${svgId}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={studioTheme.sliderTo} />
              <stop offset="32%" stopColor={studioTheme.sliderFrom} />
              <stop offset="56%" stopColor={studioTheme.sliderVia} />
              <stop offset="100%" stopColor={studioTheme.sliderTo} />
            </linearGradient>

            {/* Milled deep cavity floor grain */}
            <rect
              x={viewBox.minX - 2}
              y={viewBox.minY - 2}
              width={viewBox.width + 4}
              height={viewBox.height + 4}
              fill={`url(#board-${svgId}-cavity-grain)`}
              pointerEvents="none"
            />

            {/* Softly milled 6-layer carved target pocket (yuva) with unmistakable refined inlaid rim */}
            {/* 1. Outer milled recess shoulder shadow grounding pocket in solid walnut */}
            <path
              d={silPath}
              fill="none"
              stroke={lockGlow ? studioTheme.sliderFrom : '#060301'}
              strokeWidth={lockGlow ? 0.068 : 0.09}
              strokeLinejoin="round"
              strokeOpacity={lockGlow ? 0.45 : 0.74}
              pointerEvents="none"
            />
            {/* 2. Deep espresso pocket bottom floor */}
            <path
              d={silPath}
              fill="var(--silhouette-fill)"
              stroke="none"
            />
            {/* 3. Subtle dark grain etched on bottom of pocket */}
            <path
              d={silPath}
              fill={`url(#board-${svgId}-cavity-grain)`}
              opacity={0.78}
              pointerEvents="none"
            />
            {/* 4. Soft recessed inner wall depth shadow carved inside top-left edges */}
            <path
              d={silPath}
              fill="#000000"
              filter={`url(#board-${svgId}-pocket-depth)`}
              pointerEvents="none"
            />
            {/* 4b. Balanced concave corner Ambient Occlusion */}
            <path
              d={silPath}
              fill="#000000"
              filter={`url(#board-${svgId}-pocket-ao)`}
              pointerEvents="none"
            />
            {/* 5. Primary crisp CNC milled rim edge (unmistakable champagne/brass frame line) */}
            <path
              d={silPath}
              fill="none"
              stroke={lockGlow ? studioTheme.sliderFrom : `url(#board-${svgId}-pocket-rim)`}
              strokeWidth={lockGlow ? 0.056 : 0.044}
              strokeLinejoin="round"
              strokeOpacity={lockGlow ? 1 : 0.96}
              pointerEvents="none"
              shapeRendering="geometricPrecision"
            />
            {/* 6. Whisper-fine outer brass inlay hairline locking the silhouette boundary sharply */}
            {!lockGlow && (
              <path
                d={silPath}
                fill="none"
                stroke={darkCavity ? '#ECD49B' : '#2C3E50'}
                strokeWidth={0.015}
                strokeLinejoin="round"
                strokeOpacity={darkCavity ? 0.56 : 0.52}
                pointerEvents="none"
                shapeRendering="geometricPrecision"
              />
            )}

            {/* Very quiet half-unit drafting dots (hidden on Uzman & Efsane) */}
            {!puzzle.hideInnerGrid && (
              <g clipPath={`url(#sil-clip-${svgId})`} pointerEvents="none">
                {gridDots.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={0.024}
                    fill="#FFF2D6"
                    fillOpacity={0.115}
                  />
                ))}
              </g>
            )}

            {/* Revealed Hint ghost outlines */}
            {revealedHintIds.map((hid) => {
              const sol = puzzle.solution.find((s) => s.pieceId === hid);
              if (!sol) return null;
              const poly = getPlacementPolygonNum(sol, pieceMap);
              const c = getWorldCentroid(sol, pieceMap);
              return (
                <g key={`hint-${hid}`} pointerEvents="none">
                  <path
                    d={polygonToSvgPath(poly)}
                    fill={studioTheme.sliderFrom}
                    fillOpacity={0.28}
                    stroke={studioTheme.sliderFrom}
                    strokeWidth={0.06}
                    strokeDasharray="0.16 0.1"
                    strokeLinejoin="round"
                  />
                  <text
                    x={c.x}
                    y={c.y + 0.13}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={0.4}
                    fontWeight={700}
                    className="font-display"
                  >
                    {hid}
                  </text>
                </g>
              );
            })}

            {/* Sleek brushed-brass vertical divider bars matching Gece Safiri & Pirinç reference */}
            {initialLayout.mode === 'wings' &&
              initialLayout.leftDividerX !== undefined &&
              initialLayout.rightDividerX !== undefined && (
                <g pointerEvents="none">
                  {[initialLayout.leftDividerX, initialLayout.rightDividerX].map((dx, i) => {
                    const barW = 0.145;
                    const barTop = viewBox.minY + 0.34;
                    const barH = viewBox.height - 0.68;
                    const barBottom = barTop + barH;
                    const sheenH = barH * 0.36;
                    const sheenY = barTop + (barH - sheenH) * 0.5;
                    return (
                      <g key={`brass-div-${i}`}>
                        {/* Subtle contact shadow grounding brass bar */}
                        <rect
                          x={dx - barW / 2 + 0.02}
                          y={barTop + 0.03}
                          width={barW}
                          height={barH}
                          rx={barW / 2}
                          fill="#040812"
                          fillOpacity={0.55}
                        />
                        {/* Rounded brushed-brass bar body */}
                        <rect
                          x={dx - barW / 2}
                          y={barTop}
                          width={barW}
                          height={barH}
                          rx={barW / 2}
                          fill={`url(#brass-bar-${svgId})`}
                          stroke={studioTheme.sliderTo}
                          strokeWidth={0.012}
                        />
                        {/* Luminous vertical center sheen slot */}
                        <rect
                          x={dx - barW * 0.16}
                          y={sheenY}
                          width={barW * 0.32}
                          height={sheenH}
                          rx={barW * 0.16}
                          fill="#FFF6D8"
                          fillOpacity={0.58}
                        />
                        {/* Small recessed brass end-dots */}
                        <circle cx={dx} cy={barTop + barW * 0.92} r={barW * 0.24} fill="#5C4418" fillOpacity={0.62} />
                        <circle cx={dx} cy={barBottom - barW * 0.92} r={barW * 0.24} fill="#5C4418" fillOpacity={0.62} />
                      </g>
                    );
                  })}
                </g>
              )}

            {/* Sleek brushed-brass horizontal divider line (portrait mobile layout) */}
            {initialLayout.mode === 'bottom' && initialLayout.bottomDividerY !== undefined && (
              <g pointerEvents="none">
                <rect
                  x={viewBox.minX + 0.4}
                  y={initialLayout.bottomDividerY - 0.04}
                  width={viewBox.width - 0.8}
                  height={0.08}
                  rx={0.04}
                  fill={`url(#brass-bar-${svgId})`}
                  opacity={0.82}
                />
              </g>
            )}

            {/* Pre-release magnetic snap landing preview ghost (underneath dragged piece) */}
            {snapPreview && (
              <g pointerEvents="none">
                <path
                  d={polygonToSvgPath(snapPreview.poly)}
                  fill={studioTheme.sliderFrom}
                  fillOpacity={darkCavity ? 0.14 : 0.22}
                  stroke={studioTheme.sliderFrom}
                  strokeWidth={0.032}
                  strokeDasharray="0.14 0.08"
                  strokeLinejoin="round"
                />
                <circle
                  cx={snapPreview.snapPoint.x}
                  cy={snapPreview.snapPoint.y}
                  r={snapPreview.snapKind === 'vertex' ? 0.072 : 0.056}
                  fill={studioTheme.sliderFrom}
                  fillOpacity={0.92}
                  stroke={darkCavity ? '#120B07' : '#FFFFFF'}
                  strokeWidth={0.022}
                />
              </g>
            )}

            {/* 3D 1cm solid hardwood tangram pieces */}
            {order.map((id) => {
              const placement = placements.find((p) => p.pieceId === id);
              if (!placement) return null;
              const piece = pieceMap[id];
              if (!piece) return null;
              const poly = getPlacementPolygonNum(placement, pieceMap);
              const toneIdx = getPieceToneSlot(piece);
              const tone = tones[toneIdx];
              const isSelected = selectedId === id;
              const isDragging = draggingId === id;
              const isOverlapping = overlappingIds.has(id);

              // Check if piece rests behind a wing divider (compact preview) or sits inside pocket (flush joinery)
              const c = getLocalCentroid(poly);
              const inTray = !isDragging && isPieceInTray(placement, initialLayout, pieceMap);
              const inPocket =
                !inTray &&
                c.x >= puzzle.bbox.minX - 0.25 &&
                c.x <= puzzle.bbox.maxX + 0.25 &&
                c.y >= puzzle.bbox.minY - 0.25 &&
                c.y <= puzzle.bbox.maxY + 0.25;

              const pieceState: 'seated' | 'rest' | 'selected' | 'dragging' = isDragging
                ? 'dragging'
                : isSelected
                  ? 'selected'
                  : inPocket
                    ? 'seated'
                    : 'rest';

              // Always crisp dark hardwood edge contrast on the deep dark espresso board
              const baseOutline = getPieceOutlineColor(tone, true);
              const grainTransform = `translate(${placement.x} ${placement.y}) rotate(${placement.rotation}) ${placement.flipped ? 'scale(-1 1)' : ''}`;
              const visualScale = inTray ? initialLayout.trayScale : 1;
              // Position-dependent live top-left studio lamp intensity (0.12..1)
              const nx = Math.max(0, Math.min(1, (c.x - viewBox.minX) / Math.max(0.001, viewBox.width)));
              const ny = Math.max(0, Math.min(1, (c.y - viewBox.minY) / Math.max(0.001, viewBox.height)));
              const lampIntensity = Math.max(0.12, Math.min(1, 1 - (nx * 0.58 + ny * 0.42)));

              return (
                <WoodenPiece
                  key={id}
                  id={id}
                  clipId={`pc-${svgId}-${id}`}
                  idPrefix={`board-${svgId}`}
                  toneIdx={toneIdx}
                  tone={tone}
                  vertices={poly}
                  localVertices={piece.vertices}
                  grainTransform={grainTransform}
                  state={pieceState}
                  flush={inPocket && !isDragging}
                  settleKey={settleEvent?.pieceId === id ? settleEvent.key : undefined}
                  impulse={transformImpulse?.pieceId === id ? transformImpulse : null}
                  lampIntensity={lampIntensity}
                  unifiedPlaque={lockGlow}
                  visualScale={visualScale}
                  scaleCenter={c}
                  isOverlapping={isOverlapping}
                  accentStroke={studioTheme.sliderFrom}
                  baseOutline={baseOutline}
                  onPointerDown={(e) => handlePiecePointerDown(id, e)}
                />
              );
            })}

            {/* Unified oiled-wood plaque finale: jewelry-fine gold kintsugi symmetry wire */}
            {lockGlow && symmetryAxes.length > 0 && (
              <g pointerEvents="none" clipPath={`url(#sil-clip-${svgId})`}>
                {symmetryAxes.map((seg, i) => (
                  <g key={`kintsugi-${i}`}>
                    <line
                      x1={seg.x1}
                      y1={seg.y1}
                      x2={seg.x2}
                      y2={seg.y2}
                      pathLength={100}
                      stroke="#140C07"
                      strokeOpacity={0.42}
                      strokeWidth={0.058}
                      strokeLinecap="round"
                      className="animate-kintsugi-seam"
                    />
                    <line
                      x1={seg.x1}
                      y1={seg.y1}
                      x2={seg.x2}
                      y2={seg.y2}
                      pathLength={100}
                      stroke={studioTheme.sliderFrom}
                      strokeOpacity={0.95}
                      strokeWidth={0.026}
                      strokeLinecap="round"
                      className="animate-kintsugi-seam"
                    />
                  </g>
                ))}
              </g>
            )}

            {/* Dual concentric brass snap confirmation rings */}
            {snapFeedback && (
              <g key={snapFeedback.key} pointerEvents="none">
                <circle
                  cx={snapFeedback.x}
                  cy={snapFeedback.y}
                  r={0.18}
                  fill="none"
                  stroke={studioTheme.sliderFrom}
                  strokeWidth={0.055}
                  className="animate-snap-pulse"
                />
                <circle
                  cx={snapFeedback.x}
                  cy={snapFeedback.y}
                  r={0.14}
                  fill="none"
                  stroke={studioTheme.sliderFrom}
                  strokeWidth={0.028}
                  className="animate-snap-pulse-outer"
                />
                <circle
                  cx={snapFeedback.x}
                  cy={snapFeedback.y}
                  r={0.055}
                  fill="#FFF7DC"
                  fillOpacity={0.9}
                  className="animate-snap-pulse"
                />
              </g>
            )}
          </svg>

          {/* Mobile floating thumb rotate/flip pill beside the selected piece */}
          {!isWide &&
            selectedId &&
            !draggingId &&
            !victoryOpen &&
            svgSize.width > 0 &&
            svgSize.height > 0 &&
            (() => {
              const selPlacement = placements.find((p) => p.pieceId === selectedId);
              const selPiece = pieceMap[selectedId];
              if (!selPlacement || !selPiece) return null;
              const poly = getPlacementPolygonNum(selPlacement, pieceMap);
              const bb = getBoundingBox(poly);
              const c = getLocalCentroid(poly);
              const scale = Math.min(
                svgSize.width / Math.max(0.001, viewBox.width),
                svgSize.height / Math.max(0.001, viewBox.height)
              );
              const offsetX = (svgSize.width - viewBox.width * scale) / 2;
              const offsetY = (svgSize.height - viewBox.height * scale) / 2;
              const cxPx = offsetX + (c.x - viewBox.minX) * scale;
              const topPx = offsetY + (bb.minY - viewBox.minY) * scale;
              const bottomPx = offsetY + (bb.maxY - viewBox.minY) * scale;
              const pillW = 129;
              const pillH = 44;
              const rawLeft = cxPx - pillW / 2;
              const left = Math.max(8, Math.min(svgSize.width - pillW - 8, rawLeft));
              const placeBelow = topPx < pillH + 18;
              const rawTop = placeBelow ? bottomPx + 10 : topPx - pillH - 10;
              const top = Math.max(8, Math.min(svgSize.height - pillH - 8, rawTop));

              return (
                <div
                  className="animate-soft-pop absolute z-20 rounded-full border backdrop-blur-md flex items-center gap-0.5 p-1"
                  style={{
                    left: `${left}px`,
                    top: `${top}px`,
                    backgroundColor: 'color-mix(in srgb, var(--studio-panel-bg) 92%, transparent)',
                    borderColor: 'var(--studio-panel-border)',
                    boxShadow: '0 10px 26px -10px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  role="toolbar"
                  aria-label={`Parça ${selectedId} hızlı kontrolleri`}
                >
                  <button
                    type="button"
                    onClick={() => rotatePieceById(selectedId, -45)}
                    aria-label="Seçili parçayı sola 45 derece döndür"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotatePieceById(selectedId, 45)}
                    aria-label="Seçili parçayı sağa 45 derece döndür"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <div className="w-px h-4 bg-[var(--border-hairline)] mx-0.5" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={flipSelected}
                    aria-label="Seçili parçayı çevir"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })()}

          {/* 7-direction brass victory sparks */}
          {lockGlow && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
              {VICTORY_SPARKS.map((sp, i) => (
                <span
                  key={i}
                  className="absolute w-2 h-2 rounded-full animate-victory-spark"
                  style={
                    {
                      backgroundColor: i % 2 === 0 ? studioTheme.sliderFrom : 'var(--primary)',
                      '--vx': sp.vx,
                      '--vy': sp.vy,
                      '--vr': sp.vr,
                      animationDelay: sp.delay,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </StudioChassis>

        {/* Post-victory board inspect bar */}
        {solvedReported && !victoryOpen && (
          <div
            className="w-full max-w-[1440px] mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--success-border)]"
            style={{ backgroundColor: 'var(--success-bg)', color: 'var(--success-text)' }}
          >
            <span className="text-xs font-semibold truncate">
              {puzzle.name} tamamlandı
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setVictoryOpen(true)}
                className="h-8 px-2.5 rounded-lg border border-current/25 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Özet</span>
              </button>
              <button
                type="button"
                onClick={handleReplayPuzzle}
                className="h-8 px-2.5 rounded-lg border border-current/25 text-xs font-semibold cursor-pointer"
              >
                Tekrar
              </button>
              {hasNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="btn-terracotta h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <span>Sonraki</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Grounded solid console dock with live selected-piece preview chip */}
      <footer className="relative z-10 shrink-0 w-full px-2 sm:px-4 lg:px-6 pt-0.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="console-dock max-w-[1440px] mx-auto rounded-2xl p-1.5 sm:px-3 sm:py-1.5 flex items-center gap-2 sm:gap-2.5">
          {/* Selected-piece miniature wooden preview badge (desktop & tablet) */}
          {(() => {
            const activeId = selectedId ?? order[order.length - 1];
            const activePiece = activeId ? pieceMap[activeId] : undefined;
            const activePlacement = activeId ? placements.find((p) => p.pieceId === activeId) : undefined;
            if (!activePiece || !activePlacement) return null;
            const activeTone = tones[getPieceToneSlot(activePiece)];
            const activePoly = getPlacementPolygonNum(activePlacement, pieceMap);
            const activeBB = getBoundingBox(activePoly);
            const pad = 0.25;
            return (
              <div className="hidden md:flex items-center gap-2.5 pr-3 mr-1 border-r border-[var(--border-hairline)] shrink-0">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center border"
                  style={{
                    backgroundColor: 'var(--studio-panel-surface)',
                    borderColor: 'var(--studio-panel-border)',
                  }}
                >
                  <svg
                    viewBox={`${activeBB.minX - pad} ${activeBB.minY - pad} ${activeBB.width + pad * 2} ${activeBB.height + pad * 2}`}
                    className="w-8 h-8"
                    aria-hidden="true"
                  >
                    <path
                      d={polygonToSvgPath(activePoly)}
                      fill={activeTone.fill}
                      stroke={activeTone.stroke}
                      strokeWidth={0.14}
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <div className="leading-tight min-w-[76px]">
                  <div className="text-xs font-display font-bold text-[var(--text-primary)] whitespace-nowrap">
                    Parça {activeId}
                  </div>
                  <div className="text-[11px] font-mono-num text-[var(--text-muted)] whitespace-nowrap">
                    {activePlacement.rotation}°{activePlacement.flipped ? ' · Ayna' : ''}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="flex-1 grid grid-cols-6 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => rotateSelected(-45)}
              aria-label="Seçili parçayı sola 45 derece döndür"
              title="Sola 45° döndür (Shift+R veya tekerlek)"
              className="console-btn min-h-[46px] sm:min-h-[44px] px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">−45°</span>
            </button>

            <button
              type="button"
              onClick={() => rotateSelected(45)}
              aria-label="Seçili parçayı sağa 45 derece döndür"
              title="Sağa 45° döndür (R veya tekerlek)"
              className="console-btn min-h-[46px] sm:min-h-[44px] px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCw className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">+45°</span>
            </button>

            <button
              type="button"
              onClick={flipSelected}
              aria-label="Seçili parçayı çevir"
              title="Çevir (F)"
              className="console-btn min-h-[46px] sm:min-h-[44px] px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <FlipHorizontal2 className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">Çevir</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              aria-label="Son hamleyi geri al"
              title="Geri Al (Z)"
              className="console-btn min-h-[46px] sm:min-h-[44px] px-1 sm:px-3 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <Undo2 className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">Geri Al</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              aria-label="İpucu göster"
              title="İpucu (H)"
              className="min-h-[46px] sm:min-h-[44px] px-1 sm:px-3 rounded-xl border active:translate-y-[1px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-transform cursor-pointer"
              style={{
                backgroundColor: 'var(--hint-bg)',
                borderColor: 'var(--hint-border)',
                color: 'var(--hint-text)',
                boxShadow: '0 2px 0 rgba(130, 88, 12, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.5)',
              }}
            >
              <Lightbulb className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">İpucu</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Parçaları başlangıca sıfırla"
              title="Başlangıca sıfırla"
              className="console-btn min-h-[46px] sm:min-h-[44px] px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <RefreshCcw className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">Sıfırla</span>
            </button>
          </div>
        </div>
      </footer>

      {/* In-game Studio Theme & Material Drawer */}
      {studioOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 8, 6, 0.58)', backdropFilter: 'blur(4px)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="studio-title"
          onClick={() => setStudioOpen(false)}
        >
          <div
            className="animate-soft-pop w-full max-w-md rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-2xl p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 id="studio-title" className="font-display text-lg font-bold">
                  Atölye Ayarları
                </h2>
                <p className="text-xs font-mono-num text-[var(--text-muted)]">
                  {studioTheme.name} · {studioTheme.motif}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudioOpen(false)}
                aria-label="Ayarları kapat"
                className="min-h-[40px] min-w-[40px] -mr-2 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <StudioBar
              compact
              woodTheme={woodTheme}
              materialPalette={materialPalette}
              soundProfile={soundProfile}
              soundEnabled={soundEnabled}
              onSelectTheme={onSelectTheme}
              onSelectMaterial={onSelectMaterial}
              onSelectSound={onSelectSound}
              onToggleSound={onToggleSound}
              onHarmony={onHarmony}
            />
            <button
              type="button"
              onClick={() => setStudioOpen(false)}
              className="btn-terracotta h-11 w-full rounded-xl font-display font-semibold text-sm cursor-pointer"
            >
              Tamam
            </button>
          </div>
        </div>
      )}

      {/* How to Play Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 8, 6, 0.58)', backdropFilter: 'blur(4px)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-title"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="animate-soft-pop w-full max-w-sm rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-2xl p-5 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="help-title" className="font-display text-lg font-bold">
                Nasıl Oynanır?
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Yardımı kapat"
                className="min-h-[40px] min-w-[40px] -mr-2 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="text-sm text-[var(--text-secondary)] flex flex-col gap-2 leading-relaxed">
              <li>Parçayı sürükleyip koyu siluetin içine bırak; köşe ve kenarlar yumuşakça yapışır.</li>
              <li><strong>Fare tekerleği</strong>, <strong>çift dokunuş</strong> veya düğmelerle 45° döndür ve çevir.</li>
              <li>Tam ekran için sağ üstteki simgeyi veya <strong>F11</strong> tuşunu kullanabilirsin.</li>
              <li>Siluet %98 dolduğunda ve taşma %2’nin altında kaldığında çözüm kabul edilir.</li>
            </ul>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="btn-terracotta h-11 w-full rounded-xl font-display font-semibold text-sm mt-1 cursor-pointer"
            >
              Tamam
            </button>
          </div>
        </div>
      )}

      {victoryOpen && (
        <VictoryModal
          puzzle={puzzle}
          studioTheme={studioTheme}
          materialPalette={materialPalette}
          earnedStars={computeStarsForHints(hintsUsed)}
          hintsUsed={hintsUsed}
          hasNext={hasNext}
          nextLabel={nextLabel}
          onNext={onNext}
          onReplay={handleReplayPuzzle}
          onBackToList={onBack}
          onInspectBoard={() => setVictoryOpen(false)}
        />
      )}
    </div>
  );
}
