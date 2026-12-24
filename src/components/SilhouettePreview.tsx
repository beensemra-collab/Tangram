import { useId } from 'react';
import { getSymmetryAxesSegments, polygonToSvgPath } from '../game/geometry';
import { insetPolygon, roundedPolygonSvgPath } from '../game/pieceVisual';
import { getPieceMapForPuzzle } from '../game/allPuzzles';
import { getPlacementPolygonNum } from '../game/coverage';
import { PuzzleDef } from '../game/puzzlesT';
import {
  MaterialPaletteId,
  getPieceOutlineColor,
  getPieceTonesForMaterial,
} from '../game/themes';
import { WoodDefs } from './WoodDefs';

interface SilhouettePreviewProps {
  puzzle: PuzzleDef;
  solved?: boolean;
  showSymmetryAxes?: boolean;
  materialPalette?: MaterialPaletteId;
  isDark?: boolean;
  className?: string;
}

/**
 * Clean inline SVG preview of a puzzle silhouette.
 * Unsolved cards render pure matte silhouette with zero interior piece seams.
 * Solved cards (and the victory modal) show the exact assembled pillowed tiles with uniform physical gaps.
 */
export function SilhouettePreview({
  puzzle,
  solved = false,
  showSymmetryAxes = false,
  materialPalette = 'iznik',
  isDark = true,
  className = 'w-full h-full',
}: SilhouettePreviewProps) {
  const rawId = useId().replace(/:/g, '');
  const pad = Math.max(puzzle.bbox.width, puzzle.bbox.height) * 0.16;
  const minX = puzzle.bbox.minX - pad;
  const minY = puzzle.bbox.minY - pad;
  const width = puzzle.bbox.width + pad * 2;
  const height = puzzle.bbox.height + pad * 2;
  const silPath = polygonToSvgPath(puzzle.silhouette);
  const symAxes = showSymmetryAxes ? getSymmetryAxesSegments(puzzle.silhouette) : [];
  const pieceMap = getPieceMapForPuzzle(puzzle.letterId);
  const tones = getPieceTonesForMaterial(materialPalette);

  return (
    <svg
      viewBox={`${minX} ${minY} ${width} ${height}`}
      className={className}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      {solved && <WoodDefs idPrefix={`prev-${rawId}`} material={materialPalette} isDarkCavity={isDark} />}

      <path
        d={silPath}
        fill={solved ? 'var(--silhouette-fill)' : 'var(--silhouette-fill)'}
        stroke={solved ? 'var(--silhouette-stroke)' : 'var(--silhouette-stroke)'}
        strokeWidth={0.045}
        strokeLinejoin="round"
      />

      {solved &&
        puzzle.solution.map((pl) => {
          const piece = pieceMap[pl.pieceId];
          if (!piece) return null;
          const poly = getPlacementPolygonNum(pl, pieceMap);
          const inset = insetPolygon(poly, 0.036);
          const tilePath = roundedPolygonSvgPath(inset, 0.068);
          const code = piece.id.charCodeAt(0) - 65;
          const toneIdx = code >= 0 && code < 26 ? code % tones.length : piece.toneIndex % tones.length;
          const tone = tones[toneIdx];
          const outline = getPieceOutlineColor(tone, isDark);
          const clipId = `prev-clip-${rawId}-${pl.pieceId}`;
          return (
            <g key={pl.pieceId}>
              <defs>
                <clipPath id={clipId}>
                  <path d={tilePath} />
                </clipPath>
              </defs>
              <path
                d={tilePath}
                fill={`url(#prev-${rawId}-wood-grad-${toneIdx})`}
                stroke={outline}
                strokeWidth={0.018}
                strokeOpacity={0.4}
                strokeLinejoin="round"
              />
              <g clipPath={`url(#${clipId})`}>
                <path d={tilePath} fill={`url(#prev-${rawId}-wood-grain-${toneIdx})`} />
                <path
                  d={tilePath}
                  fill="none"
                  stroke={`url(#prev-${rawId}-bevel-grad-${toneIdx})`}
                  strokeWidth={0.095}
                  strokeLinejoin="round"
                />
              </g>
            </g>
          );
        })}

      {showSymmetryAxes &&
        symAxes.map((seg, i) => (
          <line
            key={i}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke="var(--slider-via)"
            strokeWidth={0.06}
            strokeDasharray="0.16 0.12"
            strokeLinecap="round"
            className="animate-kintsugi-seam"
          />
        ))}
    </svg>
  );
}
