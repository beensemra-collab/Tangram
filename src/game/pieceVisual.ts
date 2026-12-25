import { Point2D } from './geometry';

/**
 * Pure visual rendering helpers that inset a piece polygon inward to create a
 * crisp, uniform physical gap/channel between adjacent tiles and round corners
 * gently like glazed ceramic / milled hardwood blocks.
 *
 * Never modifies mathematical puzzle geometry, hit-testing, coverage, or snapping.
 */

export const GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;
export const GOLDEN_INV = 1 / GOLDEN_RATIO; // ≈ 0.618034
export const GOLDEN_INV_SQ = GOLDEN_INV * GOLDEN_INV; // ≈ 0.381966

/**
 * Altın oran (φ = 1.618) ile bölünmüş oturmuş parça derz ölçüleri:
 * - İki komşu üst yüzey arasındaki toplam kanal = SEATED_SEAM_TOTAL (0.072).
 * - Bunun φ⁻¹ (%61.8) kısmı açık koyu yuva kanalı, φ⁻² (%38.2) kısmı azami 3B yan duvar izdüşümüdür.
 * - Böylece hiçbir yan duvar komşu parçanın hücre sınırını geçemez; parçalar üst üste binmeden aynı hizada durur.
 */
const SEATED_SEAM_TOTAL = 0.072;
const SEATED_INSET = SEATED_SEAM_TOTAL * 0.5;
const SEATED_WALL_MAX_PROJ = SEATED_SEAM_TOTAL * GOLDEN_INV_SQ;
const SEATED_EXTRUDE_RATIO_X = 0.31;
const SEATED_EXTRUDE_Y = SEATED_WALL_MAX_PROJ / Math.hypot(SEATED_EXTRUDE_RATIO_X, 1);
const SEATED_EXTRUDE_X = SEATED_EXTRUDE_Y * SEATED_EXTRUDE_RATIO_X;

export const SEATED_JOINT = {
  seamTotal: SEATED_SEAM_TOTAL,
  inset: SEATED_INSET,
  openChannelMin: SEATED_SEAM_TOTAL * GOLDEN_INV,
  wallMaxProj: SEATED_WALL_MAX_PROJ,
  extrudeX: SEATED_EXTRUDE_X,
  extrudeY: SEATED_EXTRUDE_Y,
  cornerRadius: SEATED_INSET * GOLDEN_INV,
  rimWidth: SEATED_INSET * GOLDEN_INV_SQ,
} as const;

function signedArea(verts: readonly Point2D[]): number {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a * 0.5;
}

/**
 * Offsets every edge of a simple polygon inward by `inset` units (using
 * miter-clamped line intersections). Safely falls back to centroid scaling if
 * a polygon is extraordinarily thin or degenerates under the inset.
 */
export function insetPolygon(vertices: readonly Point2D[], inset: number): Point2D[] {
  const n = vertices.length;
  if (n < 3 || inset <= 0) return vertices.map((v) => ({ ...v }));

  const area = signedArea(vertices);
  if (Math.abs(area) < 1e-6) return vertices.map((v) => ({ ...v }));

  // Compute safe maximum inset based on polygon area/perimeter ratio (inradius proxy)
  let perim = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    perim += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const approxInradius = (2 * Math.abs(area)) / Math.max(perim, 1e-6);
  const safeInset = Math.min(inset, approxInradius * 0.42);
  if (safeInset <= 1e-5) return vertices.map((v) => ({ ...v }));

  // In SVG coordinates (+y down), positive signedArea means CW winding.
  // Inward unit normal for edge a -> b:
  // CW (area > 0): (-ey/len, ex/len)
  // CCW (area < 0): (ey/len, -ex/len)
  const dir = area >= 0 ? 1 : -1;

  const lines: { px: number; py: number; dx: number; dy: number; nx: number; ny: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-6) {
      lines.push({ px: a.x, py: a.y, dx: 1, dy: 0, nx: 0, ny: 0 });
      continue;
    }
    const dx = ex / len;
    const dy = ey / len;
    const nx = (-dir * ey) / len;
    const ny = (dir * ex) / len;
    lines.push({
      px: a.x + nx * safeInset,
      py: a.y + ny * safeInset,
      dx,
      dy,
      nx,
      ny,
    });
  }

  // 45° interior angle requires miter = 1 / sin(22.5°) ≈ 2.6131.
  // Keeping maxMiter at 2.68 preserves exact parallel edges at 45° tips while clamping ultra-thin spikes.
  const maxMiter = safeInset * 2.68;
  const out: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n];
    const l2 = lines[i];
    const v = vertices[i];
    const det = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(det) < 1e-5) {
      out.push({ x: v.x + (l1.nx + l2.nx) * 0.5 * safeInset, y: v.y + (l1.ny + l2.ny) * 0.5 * safeInset });
      continue;
    }
    const rx = l2.px - l1.px;
    const ry = l2.py - l1.py;
    const t = (rx * l2.dy - ry * l2.dx) / det;
    let ix = l1.px + l1.dx * t;
    let iy = l1.py + l1.dy * t;

    const shift = Math.hypot(ix - v.x, iy - v.y);
    if (shift > maxMiter) {
      const scale = maxMiter / shift;
      ix = v.x + (ix - v.x) * scale;
      iy = v.y + (iy - v.y) * scale;
    }
    out.push({ x: ix, y: iy });
  }

  // Verify winding did not flip (degenerate self-intersection guard)
  const outArea = signedArea(out);
  if (outArea * area <= 0 || Math.abs(outArea) < Math.abs(area) * 0.25) {
    // Graceful centroid shrink fallback
    let cx = 0;
    let cy = 0;
    for (const v of vertices) {
      cx += v.x;
      cy += v.y;
    }
    cx /= n;
    cy /= n;
    const s = Math.max(0.75, 1 - safeInset / Math.max(approxInradius, 1e-3));
    return vertices.map((v) => ({ x: cx + (v.x - cx) * s, y: cy + (v.y - cy) * s }));
  }

  return out;
}

/**
 * Offsets every edge of a simple polygon outward by `outset` units so the
 * carved board pocket leaves uniform breathing room around all four edges
 * (including bottom/right 3D side walls).
 */
export function outsetPolygon(vertices: readonly Point2D[], outset: number): Point2D[] {
  const n = vertices.length;
  if (n < 3 || outset <= 0) return vertices.map((v) => ({ ...v }));

  const area = signedArea(vertices);
  if (Math.abs(area) < 1e-6) return vertices.map((v) => ({ ...v }));

  const dir = area >= 0 ? 1 : -1;
  const lines: { px: number; py: number; dx: number; dy: number; nx: number; ny: number }[] = [];

  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-6) {
      lines.push({ px: a.x, py: a.y, dx: 1, dy: 0, nx: 0, ny: 0 });
      continue;
    }
    const dx = ex / len;
    const dy = ey / len;
    // Outward normal is opposite of insetPolygon's inward normal
    const nx = (dir * ey) / len;
    const ny = (-dir * ex) / len;
    lines.push({
      px: a.x + nx * outset,
      py: a.y + ny * outset,
      dx,
      dy,
      nx,
      ny,
    });
  }

  const maxMiter = outset * 2.68;
  const out: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n];
    const l2 = lines[i];
    const v = vertices[i];
    const det = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(det) < 1e-5) {
      out.push({ x: v.x + (l1.nx + l2.nx) * 0.5 * outset, y: v.y + (l1.ny + l2.ny) * 0.5 * outset });
      continue;
    }
    const rx = l2.px - l1.px;
    const ry = l2.py - l1.py;
    const t = (rx * l2.dy - ry * l2.dx) / det;
    let ix = l1.px + l1.dx * t;
    let iy = l1.py + l1.dy * t;

    const shift = Math.hypot(ix - v.x, iy - v.y);
    if (shift > maxMiter) {
      const scale = maxMiter / shift;
      ix = v.x + (ix - v.x) * scale;
      iy = v.y + (iy - v.y) * scale;
    }
    out.push({ x: ix, y: iy });
  }

  const outArea = signedArea(out);
  if (outArea * area <= 0 || Math.abs(outArea) < Math.abs(area)) {
    return vertices.map((v) => ({ ...v }));
  }

  // Guard narrow slits/pinch notches: step down outset cleanly if edges cross
  if (hasPolygonSelfIntersection(out) && outset > 0.025) {
    const stepped = outset * 0.55;
    if (stepped >= 0.025) {
      return outsetPolygon(vertices, stepped);
    }
    return vertices.map((v) => ({ ...v }));
  }

  return out;
}

function segmentsCross(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const ccw = (p: Point2D, q: Point2D, r: Point2D) =>
    (r.y - p.y) * (q.x - p.x) > (q.y - p.y) * (r.x - p.x);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

function hasPolygonSelfIntersection(poly: readonly Point2D[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(a, b, poly[j], poly[(j + 1) % n])) return true;
    }
  }
  return false;
}

export interface PocketWallQuad {
  kind: 'drop' | 'lit-bevel';
  d: string;
  crease: string;
  midLine: string;
  shade: number; // 0..1: higher = warmer sunlit wall, lower = deeper overhang shadow
}

/**
 * Builds true 3D carved inner pit walls for the target pocket ("çukur") matching
 * the studio's top-left 45-degree light and oblique front-bottom viewing angle:
 * - Top & left inner edges drop down along (wallDx, wallDy) showing solid shaded wall depth.
 * - Bottom & right inner edges catch top-left light with a crisp angled inner chamfer strip.
 */
export function buildPocketInnerWalls(
  rimVertices: readonly Point2D[],
  wallDx = 0.02,
  wallDy = 0.064
): PocketWallQuad[] {
  const n = rimVertices.length;
  if (n < 3) return [];

  const area = signedArea(rimVertices);
  const dir = area >= 0 ? 1 : -1;
  const walls: PocketWallQuad[] = [];

  for (let i = 0; i < n; i++) {
    const a = rimVertices[i];
    const b = rimVertices[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-5) continue;

    // Inward unit normal pointing into the carved pocket interior
    const nx = (-dir * ey) / len;
    const ny = (dir * ex) / len;

    // Visibility projection along camera look vector (wallDx, wallDy)
    const proj = nx * wallDx + ny * wallDy;
    // Top-left 45° light vector (-1/sqrt(2), -1/sqrt(2)): positive = wall faces light
    const light = (-nx - ny) * Math.SQRT1_2;
    const shade = Math.max(0, Math.min(1, 0.5 + light * 0.5));

    if (proj > 0.002) {
      // Shaded vertical/oblique drop wall visible on top, left, and top-left concave edges
      const ax2 = a.x + wallDx;
      const ay2 = a.y + wallDy;
      const bx2 = b.x + wallDx;
      const by2 = b.y + wallDy;

      const d = `M${a.x.toFixed(4)} ${a.y.toFixed(4)} L${b.x.toFixed(4)} ${b.y.toFixed(4)} L${bx2.toFixed(4)} ${by2.toFixed(4)} L${ax2.toFixed(4)} ${ay2.toFixed(4)} Z`;
      const crease = `M${ax2.toFixed(4)} ${ay2.toFixed(4)} L${bx2.toFixed(4)} ${by2.toFixed(4)}`;
      const midLine = `M${(a.x + wallDx * 0.45).toFixed(4)} ${(a.y + wallDy * 0.45).toFixed(4)} L${(b.x + wallDx * 0.45).toFixed(4)} ${(b.y + wallDy * 0.45).toFixed(4)}`;
      walls.push({ kind: 'drop', d, crease, midLine, shade });
    } else {
      // Sunlit bottom/right inner chamfer lip catching top-left 45° light as edge descends into pit
      const bev = 0.022;
      const ax2 = a.x + nx * bev;
      const ay2 = a.y + ny * bev;
      const bx2 = b.x + nx * bev;
      const by2 = b.y + ny * bev;

      const d = `M${a.x.toFixed(4)} ${a.y.toFixed(4)} L${b.x.toFixed(4)} ${b.y.toFixed(4)} L${bx2.toFixed(4)} ${by2.toFixed(4)} L${ax2.toFixed(4)} ${ay2.toFixed(4)} Z`;
      const crease = `M${ax2.toFixed(4)} ${ay2.toFixed(4)} L${bx2.toFixed(4)} ${by2.toFixed(4)}`;
      const midLine = `M${a.x.toFixed(4)} ${a.y.toFixed(4)} L${b.x.toFixed(4)} ${b.y.toFixed(4)}`;
      walls.push({ kind: 'lit-bevel', d, crease, midLine, shade });
    }
  }

  return walls;
}

/**
 * Generates a smooth SVG path string with subtly filleted quadratic corners.
 * Scales corner fillet radius by both neighbor edge length and interior angle
 * so 45-degree acute tangram tips stay crisp without needle distortion or gaps.
 */
export function roundedPolygonSvgPath(vertices: readonly Point2D[], cornerRadius: number): string {
  const n = vertices.length;
  if (n < 3) return '';
  if (cornerRadius <= 1e-5) {
    return (
      vertices
        .map((v, i) => `${i === 0 ? 'M' : 'L'}${v.x.toFixed(4)} ${v.y.toFixed(4)}`)
        .join(' ') + ' Z'
    );
  }

  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1e-5 || len2 < 1e-5) {
      parts.push(`${i === 0 ? 'M' : 'L'}${curr.x.toFixed(4)} ${curr.y.toFixed(4)}`);
      continue;
    }

    const ux1 = v1x / len1;
    const uy1 = v1y / len1;
    const ux2 = v2x / len2;
    const uy2 = v2y / len2;
    const dot = Math.max(-1, Math.min(1, ux1 * ux2 + uy1 * uy2));
    const halfAngle = Math.acos(dot) * 0.5;
    // Acute 45° corners get ~0.54x corner trim distance so sharp tips stay true and aligned
    const angleFactor = Math.max(0.28, Math.min(1.08, Math.sin(halfAngle) / Math.SQRT1_2));

    const maxR = Math.min(len1, len2) * 0.22;
    const r = Math.min(cornerRadius * angleFactor, maxR);

    if (r < 1e-4) {
      parts.push(`${i === 0 ? 'M' : 'L'}${curr.x.toFixed(4)} ${curr.y.toFixed(4)}`);
      continue;
    }

    const sx = curr.x + ux1 * r;
    const sy = curr.y + uy1 * r;
    const ex = curr.x + ux2 * r;
    const ey = curr.y + uy2 * r;

    parts.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(4)} ${sy.toFixed(4)}`);
    parts.push(`Q${curr.x.toFixed(4)} ${curr.y.toFixed(4)} ${ex.toFixed(4)} ${ey.toFixed(4)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}
