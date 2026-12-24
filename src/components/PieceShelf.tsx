import React, { useId } from 'react';
import { Check } from 'lucide-react';
import {
  PieceDef,
  PiecePlacement,
  getBoundingBox,
  polygonToSvgPath,
  transformPolygonNum,
} from '../game/geometry';
import {
  DerivedPieceTone,
  MaterialPaletteId,
  StudioTheme,
  getPieceOutlineColor,
} from '../game/themes';
import { WoodDefs } from './WoodDefs';
import { WoodenPiece } from './WoodenPiece';

interface PieceShelfProps {
  side: 'left' | 'right';
  label: string;
  pieces: readonly PieceDef[];
  placements: readonly PiecePlacement[];
  trayIds: ReadonlySet<string>;
  draggingPieceId: string | null;
  selectedId: string | null;
  maxSpan: number;
  studioTheme: StudioTheme;
  materialPalette: MaterialPaletteId;
  tones: readonly DerivedPieceTone[];
  getPieceToneSlot: (piece: PieceDef) => number;
  onSlotPointerDown: (pieceId: string, e: React.PointerEvent<HTMLButtonElement>) => void;
  onBoardSlotClick: (pieceId: string) => void;
}

/**
 * Clean external workshop piece shelf flanking the carved walnut board on wide viewports.
 * Resting pieces render at uniform proportional scale with real matte solid-hardwood finish;
 * placed pieces leave quiet recessed dashed silhouette placeholders.
 */
export function PieceShelf({
  side,
  label,
  pieces,
  placements,
  trayIds,
  draggingPieceId,
  selectedId,
  maxSpan,
  studioTheme,
  materialPalette,
  tones,
  getPieceToneSlot,
  onSlotPointerDown,
  onBoardSlotClick,
}: PieceShelfProps) {
  const uid = useId().replace(/:/g, '');
  const shelfIsDark = studioTheme.isDark;
  const idPrefix = `shelf-${side}-${uid}`;
  const inShelfCount = pieces.filter((p) => trayIds.has(p.id)).length;

  return (
    <aside
      aria-label={label}
      className="w-[164px] lg:w-[196px] xl:w-[216px] shrink-0 h-full min-h-0 rounded-2xl border p-2.5 flex flex-col gap-2 backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--studio-panel-bg) 94%, transparent)',
        borderColor: 'var(--studio-panel-border)',
        boxShadow: '0 8px 24px -14px rgba(24, 16, 8, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
      }}
    >
      <div className="flex items-center justify-between px-1 shrink-0">
        <span className="text-[10.5px] font-mono-num uppercase tracking-[0.12em] text-[var(--text-muted)]">
          {label}
        </span>
        <span className="text-[10.5px] font-mono-num text-[var(--text-muted)]">
          {inShelfCount}/{pieces.length}
        </span>
      </div>

      {/* Shared hidden SVG defs container so every shelf piece shares one pattern set */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <WoodDefs idPrefix={idPrefix} material={materialPalette} isDarkCavity={shelfIsDark} />
      </svg>

      <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto pr-0.5">
        {pieces.map((piece) => {
          const placement = placements.find((p) => p.pieceId === piece.id);
          const rot = placement?.rotation ?? 0;
          const flipped = placement?.flipped ?? false;
          const inTray = trayIds.has(piece.id);
          const isBeingDragged = draggingPieceId === piece.id;
          const isSelected = selectedId === piece.id;

          const toneIdx = getPieceToneSlot(piece);
          const tone = tones[toneIdx];
          const outline = getPieceOutlineColor(tone, shelfIsDark);

          const poly = transformPolygonNum(piece.vertices, 0, 0, rot, flipped);
          const bb = getBoundingBox(poly);
          const cx = (bb.minX + bb.maxX) / 2;
          const cy = (bb.minY + bb.maxY) / 2;
          const half = Math.max(maxSpan * 0.44, Math.max(bb.width, bb.height) * 0.58);
          const vb = `${cx - half} ${cy - half} ${half * 2} ${half * 2}`;
          const grainTransform = `rotate(${rot}) ${flipped ? 'scale(-1 1)' : ''}`;

          if (!inTray || isBeingDragged) {
            return (
              <button
                key={piece.id}
                type="button"
                data-shelf-piece={piece.id}
                onClick={() => onBoardSlotClick(piece.id)}
                aria-label={`Parça ${piece.id} (tahtada) — seçmek için tıkla`}
                title={`Parça ${piece.id} tahtada`}
                className="relative flex-1 min-h-[72px] rounded-xl border p-2 flex items-center justify-center transition-colors cursor-pointer"
                style={{
                  backgroundColor: shelfIsDark
                    ? 'rgba(0, 0, 0, 0.16)'
                    : 'rgba(120, 92, 58, 0.055)',
                  borderColor: isSelected
                    ? studioTheme.sliderFrom
                    : 'color-mix(in srgb, var(--studio-panel-border) 85%, transparent)',
                }}
              >
                <span className="absolute top-1.5 left-2 text-[10px] font-mono-num font-semibold text-[var(--text-muted)]">
                  {piece.id}
                </span>
                {!isBeingDragged && (
                  <Check
                    className="absolute top-1.5 right-2 w-3.5 h-3.5 text-[var(--success-text)] opacity-80"
                    aria-hidden="true"
                  />
                )}
                <svg
                  viewBox={vb}
                  className="w-full h-full max-w-[168px] max-h-[168px] overflow-visible opacity-35"
                  preserveAspectRatio="xMidYMid meet"
                  aria-hidden="true"
                >
                  <path
                    d={polygonToSvgPath(poly)}
                    fill={tone.fill}
                    fillOpacity={0.28}
                    stroke="var(--text-muted)"
                    strokeWidth={0.075}
                    strokeDasharray="0.18 0.14"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            );
          }

          return (
            <button
              key={piece.id}
              type="button"
              data-shelf-piece={piece.id}
              onPointerDown={(e) => onSlotPointerDown(piece.id, e)}
              aria-label={`Parça ${piece.id} — tahtaya sürükle veya seç`}
              title={`Parça ${piece.id} (${rot}°${flipped ? ' · Ayna' : ''}) — sürükle veya tıkla`}
              className="relative flex-1 min-h-[72px] rounded-xl border p-2 flex items-center justify-center transition-all touch-none cursor-grab active:cursor-grabbing hover:brightness-[1.02]"
              style={{
                backgroundColor: isSelected
                  ? `color-mix(in srgb, ${studioTheme.sliderFrom} ${shelfIsDark ? '14%' : '12%'}, var(--studio-panel-surface))`
                  : 'var(--studio-panel-surface)',
                borderColor: isSelected ? studioTheme.sliderFrom : 'var(--studio-panel-border)',
                boxShadow: isSelected
                  ? `0 0 0 1px ${studioTheme.sliderFrom}44, inset 0 1px 0 rgba(255,255,255,0.22)`
                  : 'inset 0 1px 0 rgba(255,255,255,0.28)',
              }}
            >
              <span className="absolute top-1.5 left-2 text-[10px] font-mono-num font-semibold text-[var(--text-muted)]">
                {piece.id}
              </span>
              {(rot !== 0 || flipped) && (
                <span className="absolute bottom-1 right-1.5 text-[9.5px] font-mono-num text-[var(--text-muted)]">
                  {rot}°{flipped ? ' · A' : ''}
                </span>
              )}
              <svg
                viewBox={vb}
                className="w-full h-full max-w-[172px] max-h-[172px] overflow-visible pointer-events-none"
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                <WoodenPiece
                  id={piece.id}
                  clipId={`${idPrefix}-clip-${piece.id}`}
                  idPrefix={idPrefix}
                  toneIdx={toneIdx}
                  tone={tone}
                  vertices={poly}
                  localVertices={piece.vertices}
                  grainTransform={grainTransform}
                  state={isSelected ? 'selected' : 'rest'}
                  lampIntensity={0.85}
                  accentStroke={studioTheme.sliderFrom}
                  baseOutline={outline}
                  interactive={false}
                />
              </svg>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
