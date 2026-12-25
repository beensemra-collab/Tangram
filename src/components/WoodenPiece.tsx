import React, { useMemo } from 'react';
import { Point2D, polygonToSvgPath } from '../game/geometry';
import { SEATED_JOINT, insetPolygon, roundedPolygonSvgPath } from '../game/pieceVisual';
import { DerivedPieceTone, blendHex } from '../game/themes';

interface WoodenPieceProps {
  id: string;
  clipId: string;
  idPrefix: string;
  toneIdx: number;
  tone: DerivedPieceTone;
  vertices: readonly Point2D[];
  localVertices?: readonly Point2D[];
  grainTransform?: string;
  state?: 'seated' | 'rest' | 'selected' | 'dragging';
  flush?: boolean;
  layer?: 'shadow' | 'walls' | 'top' | 'all';
  settleKey?: number;
  impulse?: { kind: 'rot-cw' | 'rot-ccw' | 'flip'; key: number } | null;
  lampIntensity?: number;
  unifiedPlaque?: boolean;
  visualScale?: number;
  scaleCenter?: Point2D;
  isOverlapping?: boolean;
  accentStroke?: string;
  baseOutline: string;
  interactive?: boolean;
  omitShadowFilter?: boolean;
  onPointerDown?: (e: React.PointerEvent<SVGPathElement>) => void;
}

interface SideWallQuad {
  d: string;
  lowerLip: string;
  midGrain: string;
  fill: string;
  lipFill: string;
}

/**
 * Tek sol-üst 45° atölye ışığı altında, gerçek end-grain kalınlık duvarları.
 * Kağıt gibi düz görünmemesi için alt etek çizgisi ve orta lif hattı taşır.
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

    // Sol-üst 45° ışık açısı: sağ/alt duvarlar belirgin koyu masif gölge alır
    const shade = Math.max(0, Math.min(1, 0.52 + 0.34 * ny - 0.38 * nx));
    const fill =
      shade < 0.45
        ? blendHex(tone.edge, tone.fill, (0.45 - shade) * 0.38)
        : blendHex(tone.edge, tone.stroke, (shade - 0.45) * 0.92);
    const lipFill = blendHex(fill, '#080402', 0.34);

    const ax2 = a.x + dx;
    const ay2 = a.y + dy;
    const bx2 = b.x + dx;
    const by2 = b.y + dy;

    const d = `M${a.x} ${a.y} L${b.x} ${b.y} L${bx2} ${by2} L${ax2} ${ay2} Z`;
    const lowerLip = `M${a.x + dx * 0.72} ${a.y + dy * 0.72} L${b.x + dx * 0.72} ${b.y + dy * 0.72} L${bx2} ${by2} L${ax2} ${ay2} Z`;
    const midGrain = `M${a.x + dx * 0.38} ${a.y + dy * 0.38} L${b.x + dx * 0.38} ${b.y + dy * 0.38}`;

    walls.push({ d, lowerLip, midGrain, fill, lipFill });
  }
  return walls;
}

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
  layer = 'all',
  settleKey,
  impulse = null,
  lampIntensity = 0.72,
  unifiedPlaque = false,
  visualScale = 1,
  scaleCenter,
  // Sıfır ipucu ilkesi: isOverlapping bilerek görsel uyarı üretmek için kullanılmaz!
  isOverlapping: _isOverlapping = false,
  accentStroke,
  baseOutline,
  interactive = true,
  omitShadowFilter = false,
  onPointerDown,
}: WoodenPieceProps) {
  void _isOverlapping;
  const isSeated = (state === 'seated' || flush) && state !== 'dragging';
  const isHighlighted = state === 'selected' || state === 'dragging';

  // ALTIN ORAN DERZ BOŞLUĞU (φ = 1.618):
  // Toplam kanalın %61.8'i açık koyu yuva boşluğu, %38.2'si azami yan duvar izdüşümüdür.
  // Hiçbir yan duvar komşu hücrenin sınır çizgisini geçemez; parçalar aynı düzlemde hizalanır.
  const visualInset = isSeated ? SEATED_JOINT.inset : 0.032;
  // Dar 45° uçları ezmeden elde hafif zımparalanmış altın oran ahşap pahı
  const cornerRadius = isSeated ? SEATED_JOINT.cornerRadius : 0.022;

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

  // EŞİT ZEMİN YÜKSEKLİĞİ:
  // Oturmuş parçaların yan duvarı kesinlikle kendi yarı-derz sınırının içinde kalır;
  // yalnızca gerçekten sürüklenen ('dragging') parça havalanır.
  const extrudeY = isSeated ? SEATED_JOINT.extrudeY : state === 'dragging' ? 0.215 : 0.095;
  const extrudeX = isSeated ? SEATED_JOINT.extrudeX : extrudeY * 0.31;

  const sideWalls = useMemo(
    () => buildSideWalls(insetVerts, extrudeX, extrudeY, tone),
    [insetVerts, extrudeX, extrudeY, tone]
  );

  // Yalnızca gerçek fiziksel yükselmeye göre gölge (seçili parça komşusunun üstünde yüzmez)
  const shadowFilter = isSeated
    ? `url(#${idPrefix}-shadow-seated)`
    : state === 'dragging'
      ? `url(#${idPrefix}-shadow-lift)`
      : `url(#${idPrefix}-shadow-rest)`;

  const scaleTransform =
    visualScale !== 1 && scaleCenter
      ? `translate(${scaleCenter.x} ${scaleCenter.y}) scale(${visualScale}) translate(${-scaleCenter.x} ${-scaleCenter.y})`
      : undefined;

  // Gerçek tema/malzeme uyumlu tek dış kontur (çift çizim yok)
  const outerRimColor = isHighlighted && accentStroke ? accentStroke : baseOutline;
  const outerRimWidth = isHighlighted ? 0.02 : isSeated ? SEATED_JOINT.rimWidth : 0.017;

  const impulseClass =
    impulse && state !== 'dragging'
      ? impulse.kind === 'rot-cw'
        ? 'animate-rot-cw'
        : impulse.kind === 'rot-ccw'
          ? 'animate-rot-ccw'
          : 'animate-flip-inertia'
      : undefined;

  const clampedLamp = Math.max(0.15, Math.min(1, lampIntensity));
  const sheenOpacity = unifiedPlaque ? 0.56 : 0.28 + clampedLamp * 0.3;

  const outerStyle: React.CSSProperties = {
    transition:
      state === 'dragging' ? 'none' : 'transform 250ms cubic-bezier(0.32, 0, 0.28, 1)',
  };

  const innerKey = impulse ? `imp-${impulse.key}` : settleKey ? `settle-${settleKey}` : 'steady';
  const innerClass =
    impulseClass ?? (settleKey && state !== 'dragging' ? 'animate-block-settle' : undefined);
  const innerStyle =
    impulseClass && scaleCenter
      ? { transformOrigin: `${scaleCenter.x}px ${scaleCenter.y}px` }
      : undefined;

  const showShadow = layer === 'all' || layer === 'shadow';
  const showWalls = layer === 'all' || layer === 'walls';
  const showTop = layer === 'all' || layer === 'top';

  if (layer === 'shadow') {
    return (
      <g
        transform={scaleTransform}
        filter={omitShadowFilter ? undefined : shadowFilter}
        style={outerStyle}
        pointerEvents="none"
      >
        <g key={innerKey} className={innerClass} style={innerStyle}>
          {sideWalls.map((wall, idx) => (
            <path key={idx} d={wall.d} fill="#080402" shapeRendering="geometricPrecision" />
          ))}
          <path d={tilePath} fill="#080402" shapeRendering="geometricPrecision" />
        </g>
      </g>
    );
  }

  return (
    <g
      transform={scaleTransform}
      filter={showShadow ? shadowFilter : undefined}
      style={outerStyle}
      pointerEvents={layer === 'walls' ? 'none' : undefined}
    >
      <g key={innerKey} className={innerClass} style={innerStyle}>
        {showTop && (
          <defs>
            <clipPath id={clipId}>
              <path d={tilePath} />
            </clipPath>
          </defs>
        )}

        {/* Tam hücre hit alanı: derz boşluğu kenarından yakalamak kolay */}
        {showTop && interactive && (
          <path
            data-piece-id={id}
            d={fullPath}
            fill="transparent"
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={onPointerDown}
          />
        )}

        {/* Katman 1: Dolgun 3B masif ahşap yan duvar + alt temas eteği */}
        {showWalls && (
          <g pointerEvents="none">
            {sideWalls.map((wall, idx) => (
              <g key={idx}>
                <path
                  d={wall.d}
                  fill={wall.fill}
                  stroke={isSeated ? wall.lipFill : tone.stroke}
                  strokeWidth={isSeated ? 0.003 : 0.008}
                  strokeLinejoin="round"
                  shapeRendering="geometricPrecision"
                />
                <path
                  d={wall.lowerLip}
                  fill={wall.lipFill}
                  fillOpacity={0.78}
                  shapeRendering="geometricPrecision"
                />
                <path
                  d={wall.midGrain}
                  fill="none"
                  stroke={tone.highlight}
                  strokeOpacity={0.14}
                  strokeWidth={isSeated ? 0.005 : 0.008}
                  shapeRendering="geometricPrecision"
                />
              </g>
            ))}
          </g>
        )}

        {/* Katman 2–4: Üst yüzey + damar + ince pah + tek dış kontur (filter YOK) */}
        {showTop && (
          <>
            <path
              data-piece-id={interactive ? id : undefined}
              d={tilePath}
              fill={`url(#${idPrefix}-wood-grad-${toneIdx})`}
              className={interactive ? 'cursor-grab active:cursor-grabbing' : undefined}
              onPointerDown={onPointerDown}
              shapeRendering="geometricPrecision"
            />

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

              <path
                d={tilePath}
                fill={`url(#${idPrefix}-varnish-sheen)`}
                fillOpacity={sheenOpacity}
                shapeRendering="geometricPrecision"
              />

              <path
                d={tilePath}
                fill="none"
                stroke={`url(#${idPrefix}-bevel-grad-${toneIdx})`}
                strokeWidth={0.04}
                strokeOpacity={0.66}
                strokeLinejoin="round"
                shapeRendering="geometricPrecision"
              />
              <path
                d={tilePath}
                fill="none"
                stroke={tone.highlight}
                strokeWidth={0.015}
                strokeOpacity={0.4}
                strokeLinejoin="round"
                shapeRendering="geometricPrecision"
              />
            </g>

            {/* Katman 4: Tek net marquetry / odak konturu */}
            <path
              d={tilePath}
              fill="none"
              stroke={outerRimColor}
              strokeWidth={outerRimWidth}
              strokeLinejoin="round"
              strokeOpacity={isHighlighted ? 0.85 : 0.72}
              pointerEvents="none"
              shapeRendering="geometricPrecision"
            />
          </>
        )}
      </g>
    </g>
  );
}
