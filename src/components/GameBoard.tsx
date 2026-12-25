import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  FlipHorizontal2,
  HelpCircle,
  Home,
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
  Trash2,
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
  isPointInPolygonNum,
  normalizeAngle,
  polygonToSvgPath,
  transformPolygonNum,
} from '../game/geometry';
import {
  buildPocketInnerWalls,
  insetPolygon,
  outsetPolygon,
} from '../game/pieceVisual';
import { DIFFICULTY_LABEL } from '../game/pieces';
import { getLetterPiecesById } from '../game/letterPieces';
import { PuzzleDef } from '../game/puzzlesT';
import {
  CoverageReport,
  evaluateCoverage,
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
  blendHex,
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
import { PieceShelf } from './PieceShelf';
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
  onHome?: () => void;
  onResetAllProgress?: () => void;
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
  mode: 'shelves' | 'bottom';
  trayScale: number;
  bottomDividerY?: number;
}

interface HistorySnapshot {
  placements: PiecePlacement[];
  trayIds: string[];
}

interface ShelfDragState {
  pieceId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  clientX: number;
  clientY: number;
  moved: boolean;
  rotation: number;
  flipped: boolean;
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

/**
 * Wide landscape layout: the carved walnut board focuses 100% on the spacious
 * target silhouette pocket while pieces rest outside in clean left/right studio shelves.
 */
function createCenteredBoardLayout(puzzle: PuzzleDef, pieces: readonly PieceDef[]): BoardLayout {
  const silBB = puzzle.bbox;
  const padX = Math.max(0.38, silBB.width * 0.11);
  const padY = Math.max(0.36, silBB.height * 0.11);

  const cx = (silBB.minX + silBB.maxX) / 2;
  const cy = (silBB.minY + silBB.maxY) / 2;

  const placements: PiecePlacement[] = pieces.map((piece) => {
    const info = orientPieceForTray(piece, 1.35);
    const poly = transformPolygonNum(info.piece.vertices, 0, 0, info.rot, false);
    const localC = getLocalCentroid(poly);
    return {
      pieceId: piece.id,
      rotation: info.rot,
      flipped: false,
      x: cx - localC.x,
      y: cy - localC.y,
    };
  });

  return {
    placements,
    viewBox: {
      minX: silBB.minX - padX,
      minY: silBB.minY - padY,
      width: silBB.width + padX * 2,
      height: silBB.height + padY * 2,
    },
    mode: 'shelves',
    trayScale: 1,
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

  const minY = puzzle.bbox.minY - 0.44;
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
  onHome,
  onResetAllProgress,
  onSolved,
  onNext,
}: GameBoardProps) {
  const svgId = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const boardStageRef = useRef<HTMLDivElement | null>(null);

  const [isWide, setIsWide] = useState<boolean>(checkIsWideViewport);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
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
    () => (isWide ? createCenteredBoardLayout(puzzle, pieces) : createBottomTrayLayout(puzzle, pieces)),
    [isWide, puzzle, pieces]
  );

  const maxPieceSpan = useMemo(() => {
    let span = 1.4;
    for (const p of pieces) {
      const bb = getBoundingBox(p.vertices);
      span = Math.max(span, bb.width, bb.height);
    }
    return span;
  }, [pieces]);

  const leftShelfPieces = useMemo(
    () => pieces.slice(0, Math.ceil(pieces.length / 2)),
    [pieces]
  );
  const rightShelfPieces = useMemo(
    () => pieces.slice(Math.ceil(pieces.length / 2)),
    [pieces]
  );

  const [placements, setPlacements] = useState<PiecePlacement[]>(initialLayout.placements);
  const [trayIds, setTrayIds] = useState<Set<string>>(() =>
    initialLayout.mode === 'shelves' ? new Set(pieces.map((p) => p.id)) : new Set()
  );
  const [shelfDrag, setShelfDrag] = useState<ShelfDragState | null>(null);
  const [order, setOrder] = useState<string[]>(() => pieces.map((p) => p.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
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
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [lockGlow, setLockGlow] = useState(false);
  const [coverage, setCoverage] = useState<CoverageReport>(() =>
    evaluateCoverage(
      puzzle.silhouette,
      initialLayout.mode === 'shelves' ? [] : initialLayout.placements,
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
    preDragSnapshot: HistorySnapshot;
  } | null>(null);

  const shelfDragRef = useRef<ShelfDragState | null>(null);
  const lastTapRef = useRef<{ pieceId: string; time: number } | null>(null);
  const lastWheelRef = useRef<number>(0);
  const victoryTimerRef = useRef<number | null>(null);
  const prevPuzzleIdRef = useRef<string>(puzzle.id);
  const prevLayoutModeRef = useRef<'shelves' | 'bottom'>(initialLayout.mode);
  const hasInteractedRef = useRef<boolean>(false);

  const activePlacements = useMemo(
    () =>
      initialLayout.mode === 'shelves'
        ? placements.filter((p) => !trayIds.has(p.pieceId))
        : placements,
    [placements, initialLayout.mode, trayIds]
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
      const nextTray =
        initialLayout.mode === 'shelves' ? new Set(pieces.map((p) => p.id)) : new Set<string>();
      setPlacements(initialLayout.placements);
      setTrayIds(nextTray);
      setShelfDrag(null);
      shelfDragRef.current = null;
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
          initialLayout.mode === 'shelves' ? [] : initialLayout.placements,
          96,
          pieceMap
        )
      );
    } else if (!hasInteractedRef.current) {
      const nextTray =
        initialLayout.mode === 'shelves' ? new Set(pieces.map((p) => p.id)) : new Set<string>();
      setPlacements(initialLayout.placements);
      setTrayIds(nextTray);
      setCoverage(
        evaluateCoverage(
          puzzle.silhouette,
          initialLayout.mode === 'shelves' ? [] : initialLayout.placements,
          96,
          pieceMap
        )
      );
    } else if (modeChanged) {
      if (initialLayout.mode === 'shelves') {
        // Switching from mobile bottom tray to wide desktop: keep pieces inside pocket on board, move rest to shelves
        const nextTray = new Set<string>();
        setPlacements((prev) =>
          prev.map((p) => {
            const c = getWorldCentroid(p, pieceMap);
            const nearPocket =
              c.x >= puzzle.bbox.minX - 0.65 &&
              c.x <= puzzle.bbox.maxX + 0.65 &&
              c.y >= puzzle.bbox.minY - 0.65 &&
              c.y <= puzzle.bbox.maxY + 0.65;
            if (!nearPocket) {
              nextTray.add(p.pieceId);
            }
            return p;
          })
        );
        setTrayIds(nextTray);
      } else {
        // Switching from desktop shelves to mobile bottom tray: relocate shelf pieces neatly into bottom tray
        setPlacements((prev) =>
          prev.map((p) => {
            if (!trayIds.has(p.pieceId)) return p;
            const fallback = initialLayout.placements.find((f) => f.pieceId === p.pieceId);
            return fallback ? { ...fallback } : p;
          })
        );
        setTrayIds(new Set());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    (nextPlacements: PiecePlacement[], nextTrayIds: ReadonlySet<string> = trayIds) => {
      const inPlay =
        initialLayout.mode === 'shelves'
          ? nextPlacements.filter((p) => !nextTrayIds.has(p.pieceId))
          : nextPlacements;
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
    [puzzle, pieceMap, initialLayout.mode, trayIds, solvedReported, hintsUsed, soundEnabled, onSolved]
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
      setHistory((h) => [
        ...h.slice(-29),
        { placements: clonePlacements(placements), trayIds: Array.from(trayIds) },
      ]);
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
      if (!trayIds.has(targetId) || initialLayout.mode !== 'shelves') {
        checkSolution(next, trayIds);
      }
    },
    [
      victoryOpen,
      bringToFront,
      placements,
      trayIds,
      initialLayout.mode,
      pieceMap,
      soundEnabled,
      getPieceWeight,
      checkSolution,
    ]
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
      preDragSnapshot: { placements: clonePlacements(placements), trayIds: Array.from(trayIds) },
    };
  };

  // Cross-boundary drag from external desktop piece shelves into the carved board
  const latestRef = useRef({
    placements,
    trayIds,
    puzzle,
    pieceMap,
    viewBox,
    revealedHintIds,
    soundEnabled,
    getPieceWeight,
    checkSolution,
    rotatePieceById,
    clientToSvg,
  });
  latestRef.current = {
    placements,
    trayIds,
    puzzle,
    pieceMap,
    viewBox,
    revealedHintIds,
    soundEnabled,
    getPieceWeight,
    checkSolution,
    rotatePieceById,
    clientToSvg,
  };

  const handleShelfSlotPointerDown = useCallback(
    (pieceId: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (victoryOpen) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();

      const cur = placements.find((p) => p.pieceId === pieceId);
      if (!cur) return;

      hasInteractedRef.current = true;
      setSelectedId(pieceId);
      bringToFront(pieceId);
      playWoodPickup(soundEnabled, getPieceWeight(pieceId));
      triggerHaptic('pickup');

      const dragState: ShelfDragState = {
        pieceId,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        moved: false,
        rotation: cur.rotation,
        flipped: cur.flipped,
      };
      shelfDragRef.current = dragState;
      setShelfDrag(dragState);

      const onWindowMove = (ev: PointerEvent) => {
        const sd = shelfDragRef.current;
        if (!sd || sd.pointerId !== ev.pointerId) return;
        const dist = Math.hypot(ev.clientX - sd.startClientX, ev.clientY - sd.startClientY);
        const moved = sd.moved || dist > 5;
        const nextSd: ShelfDragState = {
          ...sd,
          clientX: ev.clientX,
          clientY: ev.clientY,
          moved,
        };
        shelfDragRef.current = nextSd;
        setShelfDrag(nextSd);

        if (moved) {
          const st = latestRef.current;
          const svgEl = svgRef.current;
          if (!svgEl) {
            setSnapPreview(null);
            return;
          }
          const rect = svgEl.getBoundingClientRect();
          const inside =
            ev.clientX >= rect.left - 12 &&
            ev.clientX <= rect.right + 12 &&
            ev.clientY >= rect.top - 12 &&
            ev.clientY <= rect.bottom + 12;
          if (!inside) {
            setSnapPreview(null);
            return;
          }
          const pt = st.clientToSvg(ev.clientX, ev.clientY);
          if (!pt) {
            setSnapPreview(null);
            return;
          }
          const pc = st.pieceMap[sd.pieceId];
          if (!pc) return;
          const localPoly = transformPolygonNum(pc.vertices, 0, 0, sd.rotation, sd.flipped);
          const localC = getLocalCentroid(localPoly);
          const tentative: PiecePlacement = {
            pieceId: sd.pieceId,
            rotation: sd.rotation,
            flipped: sd.flipped,
            x: pt.x - localC.x,
            y: pt.y - localC.y,
          };
          const others = st.placements.filter(
            (p) => p.pieceId !== sd.pieceId && !st.trayIds.has(p.pieceId)
          );
          const preview = computeSoftSnap(
            tentative,
            st.puzzle.silhouette,
            others,
            0.34,
            0.22,
            st.pieceMap
          );
          if (preview.snapped && preview.snapPoint) {
            setSnapPreview({
              poly: getPlacementPolygonNum({ ...tentative, x: preview.x, y: preview.y }, st.pieceMap),
              snapPoint: preview.snapPoint,
              snapKind: preview.snapKind ?? 'edge',
            });
          } else {
            setSnapPreview(null);
          }
        }
      };

      const onWindowUp = (ev: PointerEvent) => {
        const sd = shelfDragRef.current;
        if (!sd || sd.pointerId !== ev.pointerId) return;
        window.removeEventListener('pointermove', onWindowMove);
        window.removeEventListener('pointerup', onWindowUp);
        window.removeEventListener('pointercancel', onWindowUp);
        shelfDragRef.current = null;
        setShelfDrag(null);
        setSnapPreview(null);

        const st = latestRef.current;
        if (!sd.moved) {
          const now = Date.now();
          const prevTap = lastTapRef.current;
          if (prevTap && prevTap.pieceId === sd.pieceId && now - prevTap.time < 320) {
            lastTapRef.current = null;
            st.rotatePieceById(sd.pieceId, 45);
            setStatusMessage(`${sd.pieceId} +45° döndürüldü.`);
          } else {
            lastTapRef.current = { pieceId: sd.pieceId, time: now };
          }
          return;
        }

        lastTapRef.current = null;
        const svgEl = svgRef.current;
        if (!svgEl) return;
        const rect = svgEl.getBoundingClientRect();
        const inside =
          ev.clientX >= rect.left - 18 &&
          ev.clientX <= rect.right + 18 &&
          ev.clientY >= rect.top - 18 &&
          ev.clientY <= rect.bottom + 18;
        if (!inside) return;

        const pt = st.clientToSvg(ev.clientX, ev.clientY);
        const pc = st.pieceMap[sd.pieceId];
        if (!pt || !pc) return;

        const localPoly = transformPolygonNum(pc.vertices, 0, 0, sd.rotation, sd.flipped);
        const localC = getLocalCentroid(localPoly);
        const rawPlacement: PiecePlacement = {
          pieceId: sd.pieceId,
          rotation: sd.rotation,
          flipped: sd.flipped,
          x: pt.x - localC.x,
          y: pt.y - localC.y,
        };
        const vb = st.viewBox;
        const clampDx =
          pt.x < vb.minX + 0.35
            ? vb.minX + 0.35 - pt.x
            : pt.x > vb.minX + vb.width - 0.35
              ? vb.minX + vb.width - 0.35 - pt.x
              : 0;
        const clampDy =
          pt.y < vb.minY + 0.35
            ? vb.minY + 0.35 - pt.y
            : pt.y > vb.minY + vb.height - 0.35
              ? vb.minY + vb.height - 0.35 - pt.y
              : 0;
        const placed: PiecePlacement = {
          ...rawPlacement,
          x: rawPlacement.x + clampDx,
          y: rawPlacement.y + clampDy,
        };

        const others = st.placements.filter(
          (p) => p.pieceId !== sd.pieceId && !st.trayIds.has(p.pieceId)
        );
        const snap = computeSoftSnap(
          placed,
          st.puzzle.silhouette,
          others,
          0.34,
          0.22,
          st.pieceMap
        );

        const nextTray = new Set(st.trayIds);
        nextTray.delete(sd.pieceId);
        const nextPlacements = st.placements.map((p) =>
          p.pieceId === sd.pieceId ? { ...placed, x: snap.x, y: snap.y } : p
        );

        setHistory((h) => [
          ...h.slice(-29),
          { placements: clonePlacements(st.placements), trayIds: Array.from(st.trayIds) },
        ]);
        setTrayIds(nextTray);
        setPlacements(nextPlacements);

        const ts = Date.now();
        const placedPiece = { ...placed, x: snap.x, y: snap.y };
        const ringPt = snap.snapped && snap.snapPoint ? snap.snapPoint : getWorldCentroid(placedPiece, st.pieceMap);
        playWoodSnap(st.soundEnabled, st.getPieceWeight(sd.pieceId));
        triggerHaptic('place');
        setSnapFeedback({ x: ringPt.x, y: ringPt.y, key: ts });
        setSettleEvent({ pieceId: sd.pieceId, key: ts });

        const hintSol = st.puzzle.solution.find((s) => s.pieceId === sd.pieceId);
        if (hintSol && st.revealedHintIds.includes(sd.pieceId)) {
          const placedNow = nextPlacements.find((p) => p.pieceId === sd.pieceId)!;
          const c1 = getWorldCentroid(placedNow, st.pieceMap);
          const c2 = getWorldCentroid(hintSol, st.pieceMap);
          if (Math.hypot(c1.x - c2.x, c1.y - c2.y) < 0.25) {
            setRevealedHintIds((ids) => ids.filter((id) => id !== sd.pieceId));
          }
        }

        st.checkSolution(nextPlacements, nextTray);
      };

      window.addEventListener('pointermove', onWindowMove);
      window.addEventListener('pointerup', onWindowUp);
      window.addEventListener('pointercancel', onWindowUp);
    },
    [victoryOpen, placements, bringToFront, soundEnabled, getPieceWeight]
  );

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

    const others = placements.filter(
      (p) =>
        p.pieceId !== drag.pieceId &&
        (initialLayout.mode !== 'shelves' || !trayIds.has(p.pieceId))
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

      // On desktop shelves mode, releasing well outside the board well returns the piece cleanly to its shelf
      if (initialLayout.mode === 'shelves' && svgRef.current) {
        const rect = svgRef.current.getBoundingClientRect();
        const releasedOutside =
          e.clientX < rect.left - 24 ||
          e.clientX > rect.right + 24 ||
          e.clientY < rect.top - 24 ||
          e.clientY > rect.bottom + 24;
        if (releasedOutside) {
          const nextTray = new Set(trayIds);
          nextTray.add(drag.pieceId);
          setHistory((h) => [...h.slice(-29), drag.preDragSnapshot]);
          setTrayIds(nextTray);
          playWoodDrop(soundEnabled, getPieceWeight(drag.pieceId));
          setStatusMessage(`${drag.pieceId} rafa geri kondu.`);
          checkSolution(placements, nextTray);
          return;
        }
      }

      const others = placements.filter(
        (p) =>
          p.pieceId !== drag.pieceId &&
          (initialLayout.mode !== 'shelves' || !trayIds.has(p.pieceId))
      );

      const snap = computeSoftSnap(moving, puzzle.silhouette, others, 0.34, 0.22, pieceMap);
      const nextPlacements = placements.map((p) =>
        p.pieceId === drag.pieceId ? { ...p, x: snap.x, y: snap.y } : p
      );

      setHistory((h) => [...h.slice(-29), drag.preDragSnapshot]);
      setPlacements(nextPlacements);

      const ts = Date.now();
      const landedPiece = { ...moving, x: snap.x, y: snap.y };
      const ringPt = snap.snapped && snap.snapPoint ? snap.snapPoint : getWorldCentroid(landedPiece, pieceMap);
      playWoodSnap(soundEnabled, getPieceWeight(drag.pieceId));
      triggerHaptic('place');
      setSnapFeedback({ x: ringPt.x, y: ringPt.y, key: ts });
      setSettleEvent({ pieceId: drag.pieceId, key: ts });

      const hintSol = puzzle.solution.find((s) => s.pieceId === drag.pieceId);
      if (hintSol && revealedHintIds.includes(drag.pieceId)) {
        const placedNow = nextPlacements.find((p) => p.pieceId === drag.pieceId)!;
        const c1 = getWorldCentroid(placedNow, pieceMap);
        const c2 = getWorldCentroid(hintSol, pieceMap);
        if (Math.hypot(c1.x - c2.x, c1.y - c2.y) < 0.25) {
          setRevealedHintIds((ids) => ids.filter((id) => id !== drag.pieceId));
        }
      }

      checkSolution(nextPlacements, trayIds);
    },
    [
      placements,
      trayIds,
      initialLayout.mode,
      puzzle,
      pieceMap,
      revealedHintIds,
      soundEnabled,
      getPieceWeight,
      rotatePieceById,
      checkSolution,
    ]
  );

  const flipSelected = useCallback(() => {
    if (victoryOpen) return;
    const targetId = selectedId ?? order[order.length - 1];
    if (!targetId) return;
    hasInteractedRef.current = true;
    setSelectedId(targetId);
    bringToFront(targetId);
    setHistory((h) => [
      ...h.slice(-29),
      { placements: clonePlacements(placements), trayIds: Array.from(trayIds) },
    ]);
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
    if (!trayIds.has(targetId) || initialLayout.mode !== 'shelves') {
      checkSolution(next, trayIds);
    }
  }, [
    selectedId,
    order,
    placements,
    trayIds,
    initialLayout.mode,
    pieceMap,
    victoryOpen,
    bringToFront,
    soundEnabled,
    getPieceWeight,
    checkSolution,
  ]);

  const handleUndo = useCallback(() => {
    if (history.length === 0 || victoryOpen) return;
    const prev = history[history.length - 1];
    const nextTray = new Set(prev.trayIds);
    setHistory((h) => h.slice(0, -1));
    setPlacements(prev.placements);
    setTrayIds(nextTray);
    const inPlay =
      initialLayout.mode === 'shelves'
        ? prev.placements.filter((p) => !nextTray.has(p.pieceId))
        : prev.placements;
    setCoverage(evaluateCoverage(puzzle.silhouette, inPlay, 96, pieceMap));
    playWoodDrop(soundEnabled);
  }, [history, victoryOpen, initialLayout.mode, puzzle.silhouette, pieceMap, soundEnabled]);

  const handleReset = useCallback(() => {
    if (victoryOpen) return;
    hasInteractedRef.current = false;
    const nextTray =
      initialLayout.mode === 'shelves' ? new Set(pieces.map((p) => p.id)) : new Set<string>();
    setHistory((h) => [
      ...h.slice(-29),
      { placements: clonePlacements(placements), trayIds: Array.from(trayIds) },
    ]);
    setPlacements(initialLayout.placements);
    setTrayIds(nextTray);
    setSelectedId(null);
    setRevealedHintIds([]);
    setSnapPreview(null);
    setSettleEvent(null);
    setTransformImpulse(null);
    setCoverage(
      evaluateCoverage(
        puzzle.silhouette,
        initialLayout.mode === 'shelves' ? [] : initialLayout.placements,
        96,
        pieceMap
      )
    );
    setStatusMessage('Parçalar başlangıca alındı.');
    playWoodDrop(soundEnabled);
  }, [victoryOpen, placements, trayIds, initialLayout, pieces, puzzle.silhouette, pieceMap, soundEnabled]);

  const handleHint = useCallback(() => {
    if (victoryOpen) return;
    const candidate = puzzle.solution.find((sol) => {
      if (revealedHintIds.includes(sol.pieceId)) return false;
      if (initialLayout.mode === 'shelves' && trayIds.has(sol.pieceId)) return true;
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
  }, [
    victoryOpen,
    puzzle.solution,
    revealedHintIds,
    initialLayout.mode,
    trayIds,
    placements,
    pieceMap,
    bringToFront,
    soundEnabled,
  ]);

  const handleReplayPuzzle = useCallback(() => {
    hasInteractedRef.current = false;
    const nextTray =
      initialLayout.mode === 'shelves' ? new Set(pieces.map((p) => p.id)) : new Set<string>();
    setVictoryOpen(false);
    setSolvedReported(false);
    setLockGlow(false);
    setPlacements(initialLayout.placements);
    setTrayIds(nextTray);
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
        initialLayout.mode === 'shelves' ? [] : initialLayout.placements,
        96,
        pieceMap
      )
    );
    document.body.dataset.state = 'playing';
  }, [initialLayout, pieces, puzzle.silhouette, pieceMap]);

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
        !(initialLayout.mode === 'shelves' && trayIds.has(selectedId)) &&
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
        checkSolution(next, trayIds);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    victoryOpen,
    helpOpen,
    studioOpen,
    selectedId,
    trayIds,
    initialLayout.mode,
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
    const stage = boardStageRef.current;
    if (!svg && !stage) return;
    const updateSize = () => {
      if (svg) {
        const rect = svg.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setSvgSize((prev) =>
            Math.abs(prev.width - rect.width) > 0.5 || Math.abs(prev.height - rect.height) > 0.5
              ? { width: rect.width, height: rect.height }
              : prev
          );
        }
      }
      if (stage) {
        const sRect = stage.getBoundingClientRect();
        if (sRect.width > 0 && sRect.height > 0) {
          setStageSize((prev) =>
            Math.abs(prev.width - sRect.width) > 0.5 || Math.abs(prev.height - sRect.height) > 0.5
              ? { width: sRect.width, height: sRect.height }
              : prev
          );
        }
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      if (svg) ro.observe(svg);
      if (stage) ro.observe(stage);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [initialLayout.mode]);

  const pocketOuterVerts = useMemo(
    () => outsetPolygon(puzzle.silhouette, 0.044),
    [puzzle.silhouette]
  );
  const pocketPath = useMemo(() => polygonToSvgPath(pocketOuterVerts), [pocketOuterVerts]);
  const pocketRimPath = useMemo(
    () => polygonToSvgPath(outsetPolygon(puzzle.silhouette, 0.048)),
    [puzzle.silhouette]
  );
  const pocketWalls = useMemo(
    () => buildPocketInnerWalls(pocketOuterVerts, 0.02, 0.064),
    [pocketOuterVerts]
  );
  const fillPct = Math.min(100, Math.round(coverage.coverage * 100));
  const ovfPct = Math.min(100, Math.round(coverage.overflow * 100));

  const placedCount = useMemo(
    () =>
      activePlacements.filter((p) => {
        const c = getWorldCentroid(p, pieceMap);
        return (
          c.x >= puzzle.bbox.minX - 0.25 &&
          c.x <= puzzle.bbox.maxX + 0.25 &&
          c.y >= puzzle.bbox.minY - 0.25 &&
          c.y <= puzzle.bbox.maxY + 0.25
        );
      }).length,
    [activePlacements, pieceMap, puzzle.bbox]
  );

  const { chassisStyle, clusterMaxWidth } = useMemo<{
    chassisStyle: React.CSSProperties | undefined;
    clusterMaxWidth: number | undefined;
  }>(() => {
    if (initialLayout.mode !== 'shelves') {
      return { chassisStyle: undefined, clusterMaxWidth: undefined };
    }
    if (stageSize.width <= 0 || stageSize.height <= 0) {
      return { chassisStyle: undefined, clusterMaxWidth: undefined };
    }
    const leftEmpty = leftShelfPieces.every((p) => !trayIds.has(p.id));
    const rightEmpty = rightShelfPieces.every((p) => !trayIds.has(p.id));
    const fullShelfW = stageSize.width >= 1280 ? 196 : stageSize.width >= 1024 ? 176 : 152;
    const emptyShelfW = stageSize.width >= 1024 ? 68 : 60;
    const shelfGap = stageSize.width >= 1024 ? 16 : 12;
    const leftW = solvedReported ? 0 : leftEmpty ? emptyShelfW : fullShelfW;
    const rightW = solvedReported ? 0 : rightEmpty ? emptyShelfW : fullShelfW;
    const gapsTotal = solvedReported ? 0 : shelfGap * 2;
    const maxStageW = Math.min(stageSize.width, 1380);
    const maxBoardW = Math.max(240, maxStageW - leftW - rightW - gapsTotal);
    const availH = Math.max(200, stageSize.height - 4);
    const bezelPad = 32;
    const innerAvailW = Math.max(160, maxBoardW - bezelPad);
    const innerAvailH = Math.max(160, availH - bezelPad);
    const fitScale = Math.min(
      innerAvailW / Math.max(0.01, viewBox.width),
      innerAvailH / Math.max(0.01, viewBox.height)
    );
    const width = Math.min(maxBoardW, Math.max(240, Math.round(viewBox.width * fitScale + bezelPad)));
    const height = Math.min(availH, Math.max(220, Math.round(viewBox.height * fitScale + bezelPad)));
    const naturalTriad = width + leftW + rightW + gapsTotal;
    const alignedBarW = Math.min(maxStageW, Math.max(760, naturalTriad));
    return {
      chassisStyle: { width: `${width}px`, height: `${height}px` },
      clusterMaxWidth: alignedBarW,
    };
  }, [
    initialLayout.mode,
    stageSize.width,
    stageSize.height,
    viewBox.width,
    viewBox.height,
    leftShelfPieces,
    rightShelfPieces,
    trayIds,
    solvedReported,
  ]);

  const hasPieceInPocket = useMemo(() => placedCount > 0, [placedCount]);

  const gridDots = useMemo(() => {
    if (puzzle.hideInnerGrid) return [];
    const innerMask = insetPolygon(puzzle.silhouette, 0.16);
    const pts: Point2D[] = [];
    const startX = Math.floor(puzzle.bbox.minX * 2) / 2;
    const endX = Math.ceil(puzzle.bbox.maxX * 2) / 2;
    const startY = Math.floor(puzzle.bbox.minY * 2) / 2;
    const endY = Math.ceil(puzzle.bbox.maxY * 2) / 2;
    for (let x = startX; x <= endX + 0.001; x += 0.5) {
      for (let y = startY; y <= endY + 0.001; y += 0.5) {
        if (isPointInPolygonNum(x, y, innerMask)) {
          pts.push({ x, y });
        }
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

      {/* Minimal single top workshop bar with embedded progress line */}
      <header className="relative z-10 shrink-0 w-full px-2 sm:px-4 lg:px-6 pt-2 pb-0.5">
        <div
          className="relative overflow-hidden mx-auto h-12 sm:h-13 px-2.5 sm:px-3.5 rounded-2xl border flex items-center justify-between gap-2 backdrop-blur-md transition-[max-width] duration-200"
          style={{
            maxWidth: clusterMaxWidth ? `${clusterMaxWidth}px` : '1380px',
            backgroundColor: 'color-mix(in srgb, var(--studio-panel-bg) 92%, transparent)',
            borderColor: 'var(--studio-panel-border)',
            boxShadow: '0 4px 16px -10px rgba(24, 16, 8, 0.14)',
          }}
        >
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Bulmaca listesine dön"
            title="Bulmaca listesine dön"
            className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[40px] -ml-0.5 sm:-ml-1 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              aria-label="Ana sayfa"
              title="Ana sayfa"
              className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <Home className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>
          )}
          <div className="hidden sm:block w-px h-6 bg-[var(--border-hairline)] mx-1 shrink-0" aria-hidden="true" />
          <div className="min-w-0 pl-0.5">
            <h1 className="font-display text-[15px] sm:text-lg font-bold leading-tight truncate">
              {puzzle.index}. {puzzle.name}
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-[var(--text-muted)] leading-tight whitespace-nowrap truncate">
              <span>{headerKicker}</span>
              {statusMessage ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate text-[var(--text-secondary)]">{statusMessage}</span>
                </>
              ) : solvedReported ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--success-text)' }}>Tamamlandı</span>
                </>
              ) : placedCount >= pieces.length && ovfPct >= 2 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--warn-icon)', fontWeight: 600 }}>%{ovfPct} taşma</span>
                </>
              ) : hasPieceInPocket || fillPct > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {placedCount}/{pieces.length} · %{fillPct}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0 sm:gap-0.5 shrink-0">
          <div
            className="hidden md:flex items-center gap-0.5 pr-1.5"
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
            className="hidden sm:flex min-h-[42px] min-w-[40px] rounded-xl items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-[18px] h-[18px]" />
            ) : (
              <Maximize2 className="w-[18px] h-[18px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            aria-label="Atölye teması ve malzeme seç"
            title="Atölye teması ve malzeme"
            className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Palette className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Nasıl oynanır"
            title="Nasıl oynanır"
            className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <HelpCircle className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
            ) : (
              <VolumeX className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            title={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {studioTheme.isDark ? (
              <Sun className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
            ) : (
              <Moon className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
            )}
          </button>
          {onResetAllProgress && (
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              aria-label="Oyunu sıfırla"
              title="Oyunu sıfırla"
              className="hidden sm:flex min-h-[42px] min-w-[40px] -mr-1 rounded-xl items-center justify-center text-[var(--text-secondary)] hover:text-[var(--warn-icon)] cursor-pointer"
            >
              <Trash2 className="w-[17px] h-[17px]" />
            </button>
          )}
        </div>

        {/* Embedded hairline brushed-brass fill gauge along header bottom */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--border-hairline)]/45"
        >
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${fillPct}%`,
              background: `linear-gradient(90deg, ${studioTheme.sliderTo}, ${studioTheme.sliderFrom})`,
            }}
          />
        </div>
        </div>
      </header>

      {/* Main expanded workshop playfield — cohesive tight centered triad */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-2 sm:px-4 lg:px-6 py-2 sm:py-2.5">
        {/* Playfield row: left shelf + aspect-fitted board + right shelf tightly clustered together */}
        <div
          ref={boardStageRef}
          className="flex-1 min-h-0 w-full max-w-[1440px] flex items-center justify-center gap-3 lg:gap-4"
        >
          {initialLayout.mode === 'shelves' && !solvedReported && (
            <div
              className="shrink-0 min-h-0 h-full"
              style={chassisStyle?.height ? { height: chassisStyle.height } : undefined}
            >
              <PieceShelf
                side="left"
                label="Sol Raf"
                pieces={leftShelfPieces}
                placements={placements}
                trayIds={trayIds}
                draggingPieceId={shelfDrag?.moved ? shelfDrag.pieceId : null}
                selectedId={selectedId}
                maxSpan={maxPieceSpan}
                studioTheme={studioTheme}
                materialPalette={materialPalette}
                tones={tones}
                getPieceToneSlot={getPieceToneSlot}
                onSlotPointerDown={handleShelfSlotPointerDown}
                onBoardSlotClick={(pid) => {
                  setSelectedId(pid);
                  bringToFront(pid);
                }}
              />
            </div>
          )}

          {/* Centered silhouette-fitted heirloom solid-hardwood StudioChassis */}
          <StudioChassis
            theme={studioTheme}
            variant="board"
            shimmerActive={lockGlow}
            style={chassisStyle}
            className={
              initialLayout.mode === 'shelves' && chassisStyle
                ? 'shrink-0'
                : 'flex-1 min-h-0 min-w-0 w-full h-full'
            }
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
              <path d={pocketPath} />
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

            {/* Hassas freze 3B çukur: sıkı çerçeve, malzeme uyumlu yumuşak gölgeli iç duvarlar */}
            {/* 1. Crisp micro-recess shoulder grounding pit opening cleanly in solid board */}
            <path
              d={pocketRimPath}
              fill="none"
              stroke={lockGlow ? studioTheme.sliderFrom : studioTheme.cavityBorder}
              strokeWidth={lockGlow ? 0.06 : 0.044}
              strokeLinejoin="round"
              strokeOpacity={lockGlow ? 0.45 : 0.48}
              pointerEvents="none"
            />
            {/* 2. Deep sunken pit bottom floor */}
            <path
              d={pocketPath}
              fill="var(--silhouette-fill)"
              stroke="none"
            />
            {/* 2b. Directional sunken depth falloff across pit floor */}
            <path
              d={pocketPath}
              fill={`url(#board-${svgId}-pocket-floor-grad)`}
              pointerEvents="none"
            />
            {/* 3. Subtle dark grain etched on bottom of pit */}
            <path
              d={pocketPath}
              fill={`url(#board-${svgId}-cavity-grain)`}
              opacity={0.72}
              pointerEvents="none"
            />
            {/* 4. Controlled top-left overhang shadow falling across sunken floor */}
            <path
              d={pocketPath}
              fill="#000000"
              filter={`url(#board-${svgId}-pocket-depth)`}
              pointerEvents="none"
            />
            {/* 4c. Material-tinted carved inner pit walls clipped cleanly to pit opening */}
            <g clipPath={`url(#sil-clip-${svgId})`} pointerEvents="none">
              {pocketWalls.map((wall, idx) => {
                if (wall.kind === 'drop') {
                  const wallFill = blendHex(
                    studioTheme.cavityBg,
                    studioTheme.silhouetteFill,
                    0.78 - wall.shade * 0.24
                  );
                  return (
                    <g key={`pwall-${idx}`}>
                      <path
                        d={wall.d}
                        fill={wallFill}
                        fillOpacity={0.92}
                        shapeRendering="geometricPrecision"
                      />
                      <path
                        d={wall.midLine}
                        fill="none"
                        stroke={studioTheme.sliderFrom}
                        strokeOpacity={0.09}
                        strokeWidth={0.007}
                        shapeRendering="geometricPrecision"
                      />
                      <path
                        d={wall.crease}
                        fill="none"
                        stroke={studioTheme.silhouetteFill}
                        strokeOpacity={0.55}
                        strokeWidth={0.012}
                        strokeLinecap="round"
                        shapeRendering="geometricPrecision"
                      />
                    </g>
                  );
                }
                const litFill = blendHex(
                  studioTheme.cavityBg,
                  studioTheme.chassisBorder,
                  0.32 + wall.shade * 0.28
                );
                return (
                  <g key={`pwall-${idx}`}>
                    <path
                      d={wall.d}
                      fill={litFill}
                      fillOpacity={0.78}
                      shapeRendering="geometricPrecision"
                    />
                    <path
                      d={wall.crease}
                      fill="none"
                      stroke={studioTheme.silhouetteFill}
                      strokeOpacity={0.45}
                      strokeWidth={0.011}
                      strokeLinecap="round"
                      shapeRendering="geometricPrecision"
                    />
                  </g>
                );
              })}
            </g>
            {/* 5. Primary crisp CNC milled rim edge hugging the pieces tightly */}
            <path
              d={pocketRimPath}
              fill="none"
              paintOrder="stroke"
              stroke={lockGlow ? studioTheme.sliderFrom : `url(#board-${svgId}-pocket-rim)`}
              strokeWidth={0.038}
              strokeLinejoin="round"
              strokeOpacity={lockGlow ? 1 : 0.94}
              pointerEvents="none"
              shapeRendering="geometricPrecision"
            />
            {/* 6. Whisper-fine outer brass inlay hairline locking the pit opening sharply */}
            {!lockGlow && (
              <path
                d={pocketRimPath}
                fill="none"
                stroke={darkCavity ? '#ECD49B' : '#2C3E50'}
                strokeWidth={0.014}
                strokeLinejoin="round"
                strokeOpacity={darkCavity ? 0.52 : 0.48}
                pointerEvents="none"
                shapeRendering="geometricPrecision"
              />
            )}

            {/* Very quiet half-unit drafting dots — smoothly hide as soon as any piece enters pocket */}
            {!puzzle.hideInnerGrid && (
              <g
                clipPath={`url(#sil-clip-${svgId})`}
                pointerEvents="none"
                style={{
                  opacity: hasPieceInPocket ? 0 : 1,
                  transition: 'opacity 180ms ease',
                }}
              >
                {gridDots.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={0.022}
                    fill="#FFF2D6"
                    fillOpacity={0.095}
                  />
                ))}
              </g>
            )}

            {/* Revealed Hint ghost outlines (auto-hide when placed cleanly or solved) */}
            {!solvedReported &&
              revealedHintIds.map((hid) => {
                const sol = puzzle.solution.find((s) => s.pieceId === hid);
                if (!sol) return null;
                const current = activePlacements.find((p) => p.pieceId === hid);
                if (
                  current &&
                  current.rotation === sol.rotation &&
                  current.flipped === sol.flipped &&
                  Math.hypot(current.x - sol.x, current.y - sol.y) < 0.14
                ) {
                  return null;
                }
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

            {/* Subtle etched horizontal groove separator (portrait mobile layout only) */}
            {initialLayout.mode === 'bottom' && initialLayout.bottomDividerY !== undefined && (
              <g pointerEvents="none">
                <line
                  x1={viewBox.minX + 0.55}
                  y1={initialLayout.bottomDividerY}
                  x2={viewBox.minX + viewBox.width - 0.55}
                  y2={initialLayout.bottomDividerY}
                  stroke={darkCavity ? 'rgba(0, 0, 0, 0.55)' : 'rgba(28, 34, 42, 0.22)'}
                  strokeWidth={0.032}
                  strokeLinecap="round"
                />
                <line
                  x1={viewBox.minX + 0.55}
                  y1={initialLayout.bottomDividerY + 0.028}
                  x2={viewBox.minX + viewBox.width - 0.55}
                  y2={initialLayout.bottomDividerY + 0.028}
                  stroke={darkCavity ? 'rgba(255, 240, 210, 0.14)' : 'rgba(255, 255, 255, 0.45)'}
                  strokeWidth={0.018}
                  strokeLinecap="round"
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

            {/* Global 3-katmanlı render: tüm yuvalı/bekleyen parçaların gölgeleri -> 3B duvarları -> üst yüzleri.
                Böylece son bırakılan veya seçili olan taş asla komşusunun üstüne çıkıp yüzüyor gibi görünmez. */}
            {(() => {
              const boardPieces = order
                .map((id) => {
                  if (initialLayout.mode === 'shelves' && trayIds.has(id)) return null;
                  const placement = placements.find((p) => p.pieceId === id);
                  if (!placement) return null;
                  const piece = pieceMap[id];
                  if (!piece) return null;
                  const poly = getPlacementPolygonNum(placement, pieceMap);
                  const toneIdx = getPieceToneSlot(piece);
                  const tone = tones[toneIdx];
                  const isSelected = selectedId === id;
                  const isDragging = draggingId === id;
                  const c = getLocalCentroid(poly);
                  const inPocket =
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
                  const baseOutline = getPieceOutlineColor(tone, darkCavity);
                  const grainTransform = `translate(${placement.x} ${placement.y}) rotate(${placement.rotation}) ${placement.flipped ? 'scale(-1 1)' : ''}`;
                  const nx = Math.max(0, Math.min(1, (c.x - viewBox.minX) / Math.max(0.001, viewBox.width)));
                  const ny = Math.max(0, Math.min(1, (c.y - viewBox.minY) / Math.max(0.001, viewBox.height)));
                  const lampIntensity = Math.max(0.12, Math.min(1, 1 - (nx * 0.58 + ny * 0.42)));

                  return {
                    id,
                    piece,
                    poly,
                    toneIdx,
                    tone,
                    isDragging,
                    inPocket,
                    pieceState,
                    baseOutline,
                    grainTransform,
                    c,
                    lampIntensity,
                  };
                })
                .filter((item): item is NonNullable<typeof item> => item !== null);

              const grounded = boardPieces.filter((p) => !p.isDragging);
              const groundedSeated = grounded.filter((p) => p.inPocket);
              const groundedRest = grounded.filter((p) => !p.inPocket);
              const dragged = boardPieces.find((p) => p.isDragging);

              return (
                <>
                  {/* Pass 1: Zemin temas gölgeleri (tek toplu filtre geçişiyle hızlı ve temiz gölge) */}
                  {groundedSeated.length > 0 && (
                    <g filter={`url(#board-${svgId}-shadow-seated)`} pointerEvents="none">
                      {groundedSeated.map((item) => (
                        <WoodenPiece
                          key={`sh-${item.id}`}
                          id={item.id}
                          clipId={`pc-${svgId}-${item.id}`}
                          idPrefix={`board-${svgId}`}
                          toneIdx={item.toneIdx}
                          tone={item.tone}
                          vertices={item.poly}
                          localVertices={item.piece.vertices}
                          grainTransform={item.grainTransform}
                          state={item.pieceState}
                          flush={item.inPocket}
                          layer="shadow"
                          omitShadowFilter
                          settleKey={settleEvent?.pieceId === item.id ? settleEvent.key : undefined}
                          impulse={transformImpulse?.pieceId === item.id ? transformImpulse : null}
                          lampIntensity={item.lampIntensity}
                          unifiedPlaque={lockGlow}
                          visualScale={1}
                          scaleCenter={item.c}
                          accentStroke={studioTheme.sliderFrom}
                          baseOutline={item.baseOutline}
                          interactive={false}
                        />
                      ))}
                    </g>
                  )}
                  {groundedRest.length > 0 && (
                    <g filter={`url(#board-${svgId}-shadow-rest)`} pointerEvents="none">
                      {groundedRest.map((item) => (
                        <WoodenPiece
                          key={`sh-${item.id}`}
                          id={item.id}
                          clipId={`pc-${svgId}-${item.id}`}
                          idPrefix={`board-${svgId}`}
                          toneIdx={item.toneIdx}
                          tone={item.tone}
                          vertices={item.poly}
                          localVertices={item.piece.vertices}
                          grainTransform={item.grainTransform}
                          state={item.pieceState}
                          flush={item.inPocket}
                          layer="shadow"
                          omitShadowFilter
                          settleKey={settleEvent?.pieceId === item.id ? settleEvent.key : undefined}
                          impulse={transformImpulse?.pieceId === item.id ? transformImpulse : null}
                          lampIntensity={item.lampIntensity}
                          unifiedPlaque={lockGlow}
                          visualScale={1}
                          scaleCenter={item.c}
                          accentStroke={studioTheme.sliderFrom}
                          baseOutline={item.baseOutline}
                          interactive={false}
                        />
                      ))}
                    </g>
                  )}

                  {/* Pass 2: 3B yan kalınlık duvarları (üst yüzeylerin altında) */}
                  <g pointerEvents="none">
                    {grounded.map((item) => (
                      <WoodenPiece
                        key={`wl-${item.id}`}
                        id={item.id}
                        clipId={`pc-${svgId}-${item.id}`}
                        idPrefix={`board-${svgId}`}
                        toneIdx={item.toneIdx}
                        tone={item.tone}
                        vertices={item.poly}
                        localVertices={item.piece.vertices}
                        grainTransform={item.grainTransform}
                        state={item.pieceState}
                        flush={item.inPocket}
                        layer="walls"
                        settleKey={settleEvent?.pieceId === item.id ? settleEvent.key : undefined}
                        impulse={transformImpulse?.pieceId === item.id ? transformImpulse : null}
                        lampIntensity={item.lampIntensity}
                        unifiedPlaque={lockGlow}
                        visualScale={1}
                        scaleCenter={item.c}
                        accentStroke={studioTheme.sliderFrom}
                        baseOutline={item.baseOutline}
                        interactive={false}
                      />
                    ))}
                  </g>

                  {/* Pass 3: Aynı zemin yüksekliğindeki üst yüzeyler ve damar dokusu */}
                  <g>
                    {grounded.map((item) => (
                      <WoodenPiece
                        key={`fc-${item.id}`}
                        id={item.id}
                        clipId={`pc-${svgId}-${item.id}`}
                        idPrefix={`board-${svgId}`}
                        toneIdx={item.toneIdx}
                        tone={item.tone}
                        vertices={item.poly}
                        localVertices={item.piece.vertices}
                        grainTransform={item.grainTransform}
                        state={item.pieceState}
                        flush={item.inPocket}
                        layer="top"
                        settleKey={settleEvent?.pieceId === item.id ? settleEvent.key : undefined}
                        impulse={transformImpulse?.pieceId === item.id ? transformImpulse : null}
                        lampIntensity={item.lampIntensity}
                        unifiedPlaque={lockGlow}
                        visualScale={1}
                        scaleCenter={item.c}
                        accentStroke={studioTheme.sliderFrom}
                        baseOutline={item.baseOutline}
                        onPointerDown={(e) => handlePiecePointerDown(item.id, e)}
                      />
                    ))}
                  </g>

                  {/* Pass 4: Yalnızca elde sürüklenen parça tüm taşların üzerinde havalanır */}
                  {dragged && (
                    <WoodenPiece
                      key={`dr-${dragged.id}`}
                      id={dragged.id}
                      clipId={`pc-${svgId}-${dragged.id}`}
                      idPrefix={`board-${svgId}`}
                      toneIdx={dragged.toneIdx}
                      tone={dragged.tone}
                      vertices={dragged.poly}
                      localVertices={dragged.piece.vertices}
                      grainTransform={dragged.grainTransform}
                      state="dragging"
                      flush={false}
                      layer="all"
                      lampIntensity={dragged.lampIntensity}
                      unifiedPlaque={lockGlow}
                      visualScale={1}
                      scaleCenter={dragged.c}
                      accentStroke={studioTheme.sliderFrom}
                      baseOutline={dragged.baseOutline}
                      onPointerDown={(e) => handlePiecePointerDown(dragged.id, e)}
                    />
                  )}
                </>
              );
            })()}

            {/* Neutral warm wood contact ring (zero-spoiler, 380ms) */}
            {snapFeedback && (
              <g key={snapFeedback.key} pointerEvents="none">
                <circle
                  cx={snapFeedback.x}
                  cy={snapFeedback.y}
                  r={0.18}
                  fill="none"
                  stroke="rgba(255, 240, 214, 0.28)"
                  strokeWidth={0.048}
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

          {initialLayout.mode === 'shelves' && !solvedReported && (
            <div
              className="shrink-0 min-h-0 h-full"
              style={chassisStyle?.height ? { height: chassisStyle.height } : undefined}
            >
              <PieceShelf
                side="right"
                label="Sağ Raf"
                pieces={rightShelfPieces}
                placements={placements}
                trayIds={trayIds}
                draggingPieceId={shelfDrag?.moved ? shelfDrag.pieceId : null}
                selectedId={selectedId}
                maxSpan={maxPieceSpan}
                studioTheme={studioTheme}
                materialPalette={materialPalette}
                tones={tones}
                getPieceToneSlot={getPieceToneSlot}
                onSlotPointerDown={handleShelfSlotPointerDown}
                onBoardSlotClick={(pid) => {
                  setSelectedId(pid);
                  bringToFront(pid);
                }}
              />
            </div>
          )}
        </div>
      </main>

      {/* Single morphing studio console dock */}
      <footer className="relative z-10 shrink-0 w-full px-2 sm:px-4 lg:px-6 pt-0.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {solvedReported && !victoryOpen ? (
          <div
            className="console-dock mx-auto rounded-2xl px-3 sm:px-4 py-2 flex items-center justify-between gap-2 transition-[max-width] duration-200"
            style={{
              maxWidth: clusterMaxWidth ? `${clusterMaxWidth}px` : '1380px',
              backgroundColor: 'var(--success-bg)',
              borderColor: 'var(--success-border)',
              color: 'var(--success-text)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-semibold truncate">
                {puzzle.name} tamamlandı
              </span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setVictoryOpen(true)}
                className="h-9 px-3 rounded-xl border border-current/25 text-xs sm:text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-black/5"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Özet</span>
              </button>
              <button
                type="button"
                onClick={handleReplayPuzzle}
                className="h-9 px-3 rounded-xl border border-current/25 text-xs sm:text-[13px] font-semibold cursor-pointer hover:bg-black/5"
              >
                Tekrar
              </button>
              {hasNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="btn-terracotta h-9 px-3.5 rounded-xl text-xs sm:text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Sonraki</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            className="console-dock mx-auto rounded-2xl p-1.5 sm:px-3 sm:py-1.5 flex items-center gap-2 sm:gap-2.5 transition-[max-width] duration-200"
            style={{ maxWidth: clusterMaxWidth ? `${clusterMaxWidth}px` : '1380px' }}
          >
            {/* Selected-piece miniature wooden preview badge + single-line label (desktop & tablet) */}
            {(() => {
              const activePiece = selectedId ? pieceMap[selectedId] : undefined;
              const activePlacement = selectedId ? placements.find((p) => p.pieceId === selectedId) : undefined;
              if (!selectedId || !activePiece || !activePlacement) {
                return (
                  <div className="hidden md:flex items-center gap-2 pr-3 mr-0.5 border-r border-[var(--border-hairline)] shrink-0">
                    <span className="text-xs font-mono-num text-[var(--text-muted)] whitespace-nowrap">
                      Parça seç
                    </span>
                  </div>
                );
              }
              const activeTone = tones[getPieceToneSlot(activePiece)];
              const activePoly = getPlacementPolygonNum(activePlacement, pieceMap);
              const activeBB = getBoundingBox(activePoly);
              const pad = 0.25;
              return (
                <div className="hidden md:flex items-center gap-2 pr-3 mr-0.5 border-r border-[var(--border-hairline)] shrink-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center border shrink-0"
                    style={{
                      backgroundColor: 'var(--studio-panel-surface)',
                      borderColor: 'var(--studio-panel-border)',
                    }}
                  >
                    <svg
                      viewBox={`${activeBB.minX - pad} ${activeBB.minY - pad} ${activeBB.width + pad * 2} ${activeBB.height + pad * 2}`}
                      className="w-6 h-6"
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
                  <span className="text-xs font-mono-num font-semibold text-[var(--text-primary)] whitespace-nowrap">
                    Parça {selectedId} · {activePlacement.rotation}°{activePlacement.flipped ? ' · Ayna' : ''}
                  </span>
                </div>
              );
            })()}

            <div className="flex-1 grid grid-cols-6 sm:flex sm:items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => rotateSelected(-45)}
                aria-label="Seçili parçayı sola 45 derece döndür"
                title="Sola 45° döndür (Shift+R veya tekerlek)"
                className="console-btn min-h-[46px] sm:min-h-0 sm:h-11 sm:flex-1 px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="w-[17px] h-[17px] sm:w-[16px] sm:h-[16px] shrink-0" />
                <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">−45°</span>
              </button>

              <button
                type="button"
                onClick={() => rotateSelected(45)}
                aria-label="Seçili parçayı sağa 45 derece döndür"
                title="Sağa 45° döndür (R veya tekerlek)"
                className="console-btn min-h-[46px] sm:min-h-0 sm:h-11 sm:flex-1 px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCw className="w-[17px] h-[17px] sm:w-[16px] sm:h-[16px] shrink-0" />
                <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">+45°</span>
              </button>

              <button
                type="button"
                onClick={flipSelected}
                aria-label="Seçili parçayı çevir"
                title="Çevir (F)"
                className="console-btn min-h-[46px] sm:min-h-0 sm:h-11 sm:flex-1 px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
              >
                <FlipHorizontal2 className="w-[17px] h-[17px] sm:w-[16px] sm:h-[16px] shrink-0" />
                <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">Çevir</span>
              </button>

              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                aria-label="Son hamleyi geri al"
                title="Geri Al (Z)"
                className="console-btn min-h-[46px] sm:min-h-0 sm:h-11 sm:flex-1 px-1 sm:px-3 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-primary)] cursor-pointer"
              >
                <Undo2 className="w-[17px] h-[17px] sm:w-[16px] sm:h-[16px] shrink-0" />
                <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">Geri Al</span>
              </button>

              <button
                type="button"
                onClick={handleHint}
                aria-label="İpucu göster"
                title="İpucu (H)"
                className="min-h-[46px] sm:min-h-0 sm:h-11 sm:flex-1 px-1 sm:px-3 rounded-xl border active:translate-y-[1px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-transform cursor-pointer"
                style={{
                  backgroundColor: 'var(--hint-bg)',
                  borderColor: 'var(--hint-border)',
                  color: 'var(--hint-text)',
                  boxShadow: '0 2px 0 rgba(130, 88, 12, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.5)',
                }}
              >
                <Lightbulb className="w-[17px] h-[17px] sm:w-[16px] sm:h-[16px] shrink-0" />
                <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">İpucu</span>
              </button>

              <div className="hidden sm:block w-px h-6 bg-[var(--border-hairline)] mx-1 shrink-0" aria-hidden="true" />

              <button
                type="button"
                onClick={handleReset}
                aria-label="Parçaları başlangıca sıfırla"
                title="Başlangıca sıfırla"
                className="console-btn min-h-[46px] sm:min-h-0 sm:h-11 sm:px-4 sm:shrink-0 px-1 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RefreshCcw className="w-[17px] h-[17px] sm:w-[16px] sm:h-[16px] shrink-0" />
                <span className="text-[11px] sm:text-[13px] font-semibold whitespace-nowrap">Sıfırla</span>
              </button>
            </div>
          </div>
        )}
      </footer>

      {/* Matched-scale floating drag preview during external shelf -> board drag */}
      {shelfDrag?.moved &&
        (() => {
          const piece = pieceMap[shelfDrag.pieceId];
          if (!piece) return null;
          const toneIdx = getPieceToneSlot(piece);
          const tone = tones[toneIdx];
          const localPoly = transformPolygonNum(
            piece.vertices,
            0,
            0,
            shelfDrag.rotation,
            shelfDrag.flipped
          );
          const localC = getLocalCentroid(localPoly);
          const bb = getBoundingBox(localPoly);
          const pad = 0.25;
          const vbW = bb.width + pad * 2;
          const vbH = bb.height + pad * 2;
          const boardPxPerUnit =
            svgSize.width > 0 && svgSize.height > 0
              ? Math.min(
                  svgSize.width / Math.max(0.001, viewBox.width),
                  svgSize.height / Math.max(0.001, viewBox.height)
                )
              : 78;
          const widthPx = vbW * boardPxPerUnit;
          const heightPx = vbH * boardPxPerUnit;
          const cxFrac = (localC.x - (bb.minX - pad)) / vbW;
          const cyFrac = (localC.y - (bb.minY - pad)) / vbH;
          const dragIdPrefix = `drag-${svgId}`;
          const grainTransform = `rotate(${shelfDrag.rotation}) ${shelfDrag.flipped ? 'scale(-1 1)' : ''}`;
          return (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed z-40"
              style={{
                left: `${shelfDrag.clientX - cxFrac * widthPx}px`,
                top: `${shelfDrag.clientY - cyFrac * heightPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
              }}
            >
              <svg
                viewBox={`${bb.minX - pad} ${bb.minY - pad} ${vbW} ${vbH}`}
                className="w-full h-full overflow-visible"
              >
                <WoodDefs idPrefix={dragIdPrefix} material={materialPalette} isDarkCavity={darkCavity} />
                <WoodenPiece
                  id={piece.id}
                  clipId={`${dragIdPrefix}-clip-${piece.id}`}
                  idPrefix={dragIdPrefix}
                  toneIdx={toneIdx}
                  tone={tone}
                  vertices={localPoly}
                  localVertices={piece.vertices}
                  grainTransform={grainTransform}
                  state="dragging"
                  lampIntensity={0.92}
                  accentStroke={studioTheme.sliderFrom}
                  baseOutline={getPieceOutlineColor(tone, darkCavity)}
                  interactive={false}
                />
              </svg>
            </div>
          );
        })()}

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
            {onResetAllProgress && (
              <button
                type="button"
                onClick={() => {
                  setStudioOpen(false);
                  setResetConfirmOpen(true);
                }}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--warn-icon)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Oyunu Sıfırla</span>
              </button>
            )}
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

      {/* In-app Reset All Progress Confirmation Modal */}
      {resetConfirmOpen && onResetAllProgress && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 8, 6, 0.58)', backdropFilter: 'blur(4px)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="board-reset-title"
          onClick={() => setResetConfirmOpen(false)}
        >
          <div
            className="animate-soft-pop w-full max-w-sm rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-2xl p-5 flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="board-reset-title" className="font-display text-lg font-bold">
                Oyunu Sıfırla
              </h2>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                aria-label="Kapat"
                className="min-h-[40px] min-w-[40px] -mr-2 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Tüm kazanılan yıldızlar ve açılan bulmacalar sıfırlanıp ilk bulmacadan başlanacak. Tema ve ses tercihlerin korunur.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="h-10 px-4 rounded-xl border border-[var(--border-hairline)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetConfirmOpen(false);
                  onResetAllProgress();
                }}
                className="h-10 px-4 rounded-xl text-sm font-semibold text-white cursor-pointer hover:brightness-95"
                style={{ backgroundColor: '#B84230' }}
              >
                Evet, Sıfırla
              </button>
            </div>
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
