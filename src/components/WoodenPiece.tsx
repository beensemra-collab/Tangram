import React, { useMemo } from 'react';
import { Point2D, polygonToSvgPath } from '../game/geometry';
import { insetPolygon, roundedPolygonSvgPath } from '../game/pieceVisual';
import { DerivedPieceTone, blendHex } from '../game/themes';

interface WoodenPieceProps {
  id: string;
  clipId: string;
  idPrefix: string;
  toneIdx: number;
  tone: DerivedPieceTone;
  vertices: readonly Point2D[];
  /** Optional local untransformed vertices so pattern fills accurately and rotates with the piece. */
  localVertices?: readonly Point2D[];
  /** World-space transform matching piece placement (applied around localVertices for texture). */
  grainTransform?: string;
  /** Physical state controls extrusion thickness & shadow drop. */
  state?: 'seated' | 'rest' | 'selected' | 'dragging';
  /** Keep flush (no extrusion/drop shadow) when seated in pocket even while selected. */
  flush?: boolean;
  /** Incremented key when this piece just snapped/settled into place to trigger weighted drop animation. */
  settleKey?: number;
  /** Weighted angular/flip inertia impulse played around exact SVG centroid. */
  impulse?: { kind: 'rot-cw' | 'rot-ccw' | 'flip'; key: number } | null;
  /** 0..1 intensity from the top-left studio lamp based on piece position on board. */
  lampIntensity?: number;
  /** Softly highlights puzzle completion while preserving unmistakable tile gaps & beveled borders. */
  unifiedPlaque?: boolean;
  /** Optional visual scale around scaleCenter for compact side-tray resting previews. */
  visualScale?: number;
  scaleCenter?: Point2D;
  isOverlapping?: boolean;
  /** Active outline highlight (e.g., brass rim when selected). */
  accentStroke?: string;
  /** Base crisp inner joinery edge color. */
  baseOutline: string;
  interactive?: boolean;
  onPointerDown?: (e: React.PointerEvent<SVGPathElement>) => void;
}

interface SideWallQuad {
  d: string;
  midLine: string;
  fill: string;
}

/**
 * Exact 3D oblique backface-culled side walls connecting every visible polygon edge
 * down-right by (dx, dy), lit by a single top-left 45° workshop lamp.
 */
function buildSideWalls(
  vertices: readonly Point2D[],
  dx: number,
  dy: number,
  tone: DerivedPieceTone
): SideWallQuad[] {
  const n = vertices.length;
  if (n < 3) return [];

  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    area2 += a.x * b.y - b.x * a.y;
  }
  const cw = area2 >= 0 ? 1 : -1;

  const walls: SideWallQuad[] = [];
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-5) continue;

    const nx = (cw * ey) / len;
    const ny = (-cw * ex) / len;

    if (nx * dx + ny * dy <= 0.002) continue;

    const shadeFactor = Math.max(0, Math.min(1, 0.5 + 0.36 * ny - 0.38 * nx));
    const fill =
      shadeFactor < 0.48
        ? blendHex(tone.edge, tone.fill, (0.48 - shadeFactor) * 0.42)
        : blendHex(tone.edge, tone.stroke, (shadeFactor - 0.48) * 0.92);

    const ax2 = a.x + dx;
    const ay2 = a.y + dy;
    const bx2 = b.x + dx;
    const by2 = b.y + dy;

    const d = `M${a.x} ${a.y} L${b.x} ${b.y} L${bx2} ${by2} L${ax2} ${ay2} Z`;
    const mx1 = a.x + dx * 0.5;
    const my1 = a.y + dy * 0.5;
    const mx2 = b.x + dx * 0.5;
    const my2 = b.y + dy * 0.5;
    const midLine = `M${mx1} ${my1} L${mx2} ${my2}`;

    walls.push({ d, midLine, fill });
  }
  return walls;
}

/**
 * Pillowed, rounded-corner 3D ceramic / solid hardwood tile with a TRUE physical
 * uniform inset gap (`insetPolygon`) around every edge so neighboring tiles NEVER
 * overlap or hide one another's borders regardless of paint order.
 */
export function WoodenPiece({
  id,
  clipId,
  idPrefix,
  toneIdx,
  tone,
  vertices,
  localVertices,
  grainTransform,
  state = 'rest',
  flush = false,
  settleKey,
  impulse = null,
  lampIntensity = 0.72,
  unifiedPlaque = false,
  visualScale = 1,
  scaleCenter,
  isOverlapping = false,
  accentStroke,
  interactive = true,
  onPointerDown,
}: WoodenPieceProps) {
  const isSeatedFlush = (state === 'seated' || flush) && state !== 'dragging';
  const isHighlighted = state === 'selected' || state === 'dragging';

  // Pure visual gap: every piece is uniformly inset inside its mathematical cell
  // creating a razor-clean dark recessed channel between EVERY adjacent piece!
  const visualInset = isSeatedFlush ? 0.036 : 0.022;
  const cornerRadius = isSeatedFlush ? 0.068 : 0.062;

  const { fullPath, tilePath, insetVerts, localTilePath } = useMemo(() => {
    const iv = insetPolygon(vertices, visualInset);
    const liv = localVertices ? insetPolygon(localVertices, visualInset) : null;
    return {
      fullPath: polygonToSvgPath(vertices),
      tilePath: roundedPolygonSvgPath(iv, cornerRadius),
      insetVerts: iv,
      localTilePath: liv ? roundedPolygonSvgPath(liv, cornerRadius) : null,
    };
  }, [vertices, localVertices, visualInset, cornerRadius]);

  const shadowFilter = isSeatedFlush
    ? `url(#${idPrefix}-shadow-seated)`
    : state === 'dragging' || state === 'selected'
      ? `url(#${idPrefix}-shadow-lift)`
      : `url(#${idPrefix}-shadow-rest)`;

  // Subtle plump thickness outside pocket; tiny 0.024 cushion drop when seated inside pocket well
  const extrudeY = isSeatedFlush
    ? 0.018
    : state === 'dragging'
      ? 0.135
      : state === 'selected'
        ? 0.105
        : 0.082;
  const extrudeX = isSeatedFlush ? 0 : extrudeY * 0.28;

  const sideWalls = useMemo(
    () => (extrudeY > 0 ? buildSideWalls(insetVerts, extrudeX, extrudeY, tone) : []),
    [insetVerts, extrudeX, extrudeY, tone]
  );

  const scaleTransform =
    visualScale !== 1 && scaleCenter
      ? `translate(${scaleCenter.x} ${scaleCenter.y}) scale(${visualScale}) translate(${-scaleCenter.x} ${-scaleCenter.y})`
      : undefined;

  const outerRimColor = isOverlapping
    ? 'var(--overlap-stroke)'
    : isHighlighted && accentStroke
      ? accentStroke
      : '#091120';

  const outerRimWidth = isOverlapping
    ? 0.044
    : isHighlighted
      ? 0.036
      : isSeatedFlush
        ? 0.022
        : 0.024;

  const impulseClass =
    impulse && state !== 'dragging'
      ? impulse.kind === 'rot-cw'
        ? 'animate-rot-cw'
        : impulse.kind === 'rot-ccw'
          ? 'animate-rot-ccw'
          : 'animate-flip-inertia'
      : undefined;
  const clampedLamp = Math.max(0.12, Math.min(1, lampIntensity));
  const sheenOpacity = unifiedPlaque ? 1 : 0.42 + clampedLamp * 0.58;

  return (
    <g
      transform={scaleTransform}
      filter={shadowFilter}
      className={isOverlapping ? 'animate-dead-pocket' : undefined}
      style={{
        transition: state === 'dragging' ? 'none' : 'transform 220ms cubic-bezier(0.32, 0, 0.28, 1)',
      }}
    >
      <g
        key={impulse ? `imp-${impulse.key}` : settleKey ? `settle-${settleKey}` : 'steady'}
        className={impulseClass ?? (settleKey && state !== 'dragging' ? 'animate-block-settle' : undefined)}
        style={
          impulseClass && scaleCenter
            ? { transformOrigin: `${scaleCenter.x}px ${scaleCenter.y}px` }
            : undefined
        }
      >
        <defs>
          <clipPath id={clipId}>
            <path d={tilePath} />
          </clipPath>
        </defs>

        {/* Invisible full-cell hit target so grabbing near beveled gaps feels effortless */}
        {interactive && (
          <path
            data-piece-id={id}
            d={fullPath}
            fill="transparent"
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={onPointerDown}
          />
        )}

        {/* Layer 1: Exact 3D oblique base wall / glazed tile underside skirt */}
        {sideWalls.length > 0 && (
          <g pointerEvents="none">
            {sideWalls.map((wall, idx) => (
              <g key={idx}>
                <path
                  d={wall.d}
                  fill={wall.fill}
                  stroke={tone.stroke}
                  strokeWidth={0.01}
                  strokeLinejoin="round"
                  shapeRendering="geometricPrecision"
                />
                {!isSeatedFlush && (
                  <path
                    d={wall.midLine}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={0.22}
                    strokeWidth={0.008}
                    shapeRendering="geometricPrecision"
                  />
                )}
              </g>
            ))}
          </g>
        )}

        {/* Layer 2: Pillowed glazed/oiled rounded tile body */}
        <path
          data-piece-id={interactive ? id : undefined}
          d={tilePath}
          fill={`url(#${idPrefix}-wood-grad-${toneIdx})`}
          className={interactive ? 'cursor-grab active:cursor-grabbing' : undefined}
          onPointerDown={onPointerDown}
          shapeRendering="geometricPrecision"
        />

        {/* Layer 3: Clipped tile decoration (İznik lale/çiçek, wood grain, marble, etc.) */}
        <g clipPath={`url(#${clipId})`} pointerEvents="none">
          {localTilePath && grainTransform ? (
            <g transform={grainTransform}>
              <path
                d={localTilePath}
                fill={`url(#${idPrefix}-wood-grain-${toneIdx})`}
                shapeRendering="geometricPrecision"
              />
            </g>
          ) : (
            <path
              d={tilePath}
              fill={`url(#${idPrefix}-wood-grain-${toneIdx})`}
              shapeRendering="geometricPrecision"
            />
          )}

          {/* Soft pillowed glaze top-left dome sheen */}
          <path
            d={tilePath}
            fill={`url(#${idPrefix}-varnish-sheen)`}
            fillOpacity={sheenOpacity}
            shapeRendering="geometricPrecision"
          />

          {/* True INNER rounded 3D pillow bevel (clipped 100% INSIDE the tile edge!) */}
          <path
            d={tilePath}
            fill="none"
            stroke={`url(#${idPrefix}-bevel-grad-${toneIdx})`}
            strokeWidth={0.11}
            strokeLinejoin="round"
            shapeRendering="geometricPrecision"
          />

          {/* Crisp specular inner edge lip catching top-left light */}
          <path
            d={tilePath}
            fill="none"
            stroke={`url(#${idPrefix}-bevel-grad-${toneIdx})`}
            strokeWidth={0.045}
            strokeOpacity={0.92}
            strokeLinejoin="round"
            shapeRendering="geometricPrecision"
          />
        </g>

        {/* Selection dark backing ring keeps pale tiles (Akçaağaç / İznik Krem) razor-sharp */}
        {isHighlighted && !isOverlapping && (
          <path
            d={tilePath}
            fill="none"
            stroke="#060D1A"
            strokeWidth={0.062}
            strokeLinejoin="round"
            strokeOpacity={0.78}
            pointerEvents="none"
            shapeRendering="geometricPrecision"
          />
        )}

        {/* Layer 4: Crisp outer tile rim seated cleanly inside its dark recessed channel */}
        <path
          d={tilePath}
          fill="none"
          stroke={outerRimColor}
          strokeWidth={outerRimWidth}
          strokeLinejoin="round"
          strokeOpacity={isHighlighted || isOverlapping ? 1 : 0.72}
          pointerEvents="none"
          shapeRendering="geometricPrecision"
        />
      </g>
    </g>
  );
}
