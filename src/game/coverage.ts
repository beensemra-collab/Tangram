import {
  PieceDef,
  PiecePlacement,
  Point2D,
  getBoundingBox,
  getMultiBoundingBox,
  isPointInPolygonNum,
  transformPolygonNum,
} from './geometry';
import { T_PIECES_MAP } from './pieces';

export interface CoverageReport {
  /** Fraction of silhouette covered by union of placed pieces (0..1). */
  readonly coverage: number;
  /** Fraction of silhouette area equivalent that lies outside the silhouette (>=0). */
  readonly overflow: number;
  /** Fraction of silhouette area equivalent where 2+ pieces overlap each other (>=0). */
  readonly overlap: number;
  /** True iff coverage >= 0.98 AND overflow < 0.02 (also implies overlap <= 0.04 for equal area). */
  readonly solved: boolean;
}

export function getPlacementPolygonNum(
  p: PiecePlacement,
  pieceMap: Readonly<Record<string, PieceDef>> = T_PIECES_MAP
): Point2D[] {
  const def = pieceMap[p.pieceId];
  return transformPolygonNum(def.vertices, p.x, p.y, p.rotation, p.flipped);
}

/** Fast float pairwise overlap check for live collision warning UI. */
export function getOverlappingPieceIds(
  placements: readonly PiecePlacement[],
  pieceMap: Readonly<Record<string, PieceDef>> = T_PIECES_MAP
): Set<string> {
  const overlapping = new Set<string>();
  const polys = placements.map((p) => ({ id: p.pieceId, poly: getPlacementPolygonNum(p, pieceMap) }));
  const bbs = polys.map((p) => getBoundingBox(p.poly));

  const cross = (a: Point2D, b: Point2D, c: Point2D) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const onSeg = (a: Point2D, p: Point2D, b: Point2D) =>
    Math.abs(cross(a, p, b)) < 0.01 &&
    p.x >= Math.min(a.x, b.x) - 0.01 &&
    p.x <= Math.max(a.x, b.x) + 0.01 &&
    p.y >= Math.min(a.y, b.y) - 0.01 &&
    p.y <= Math.max(a.y, b.y) + 0.01;

  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      const b1 = bbs[i];
      const b2 = bbs[j];
      if (b1.maxX <= b2.minX + 0.02 || b2.maxX <= b1.minX + 0.02 || b1.maxY <= b2.minY + 0.02 || b2.maxY <= b1.minY + 0.02) {
        continue;
      }
      const p1 = polys[i].poly;
      const p2 = polys[j].poly;
      let hit = false;
      // Check proper edge crossings
      for (let a = 0; a < p1.length && !hit; a++) {
        const u = p1[a];
        const v = p1[(a + 1) % p1.length];
        for (let b = 0; b < p2.length && !hit; b++) {
          const w = p2[b];
          const z = p2[(b + 1) % p2.length];
          if (cross(u, v, w) * cross(u, v, z) < -0.002 && cross(w, z, u) * cross(w, z, v) < -0.002) {
            hit = true;
          }
        }
      }
      // Check centroid inside other polygon (handles full containment)
      if (!hit) {
        const c1 = { x: p1.reduce((s, v) => s + v.x, 0) / p1.length, y: p1.reduce((s, v) => s + v.y, 0) / p1.length };
        const c2 = { x: p2.reduce((s, v) => s + v.x, 0) / p2.length, y: p2.reduce((s, v) => s + v.y, 0) / p2.length };
        if (isPointInPolygonNum(c1.x, c1.y, p2) && !p2.some((a, k) => onSeg(a, c1, p2[(k + 1) % p2.length]))) hit = true;
        if (isPointInPolygonNum(c2.x, c2.y, p1) && !p1.some((a, k) => onSeg(a, c2, p1[(k + 1) % p1.length]))) hit = true;
      }
      if (hit) {
        overlapping.add(polys[i].id);
        overlapping.add(polys[j].id);
      }
    }
  }
  return overlapping;
}

/**
 * Evaluate silhouette coverage & overflow using a deterministic uniform scan grid.
 * Because it checks area-based union rather than exact coordinates of a stored solution,
 * alternative valid solutions are automatically accepted!
 *
 * Grid covers the union bounding box of silhouette and all placed pieces.
 * Win condition: coverage >= 98% AND overflow < 2%.
 */
export function evaluateCoverage(
  silhouette: readonly Point2D[],
  placements: readonly PiecePlacement[],
  gridRes = 120,
  pieceMap: Readonly<Record<string, PieceDef>> = T_PIECES_MAP
): CoverageReport {
  const piecePolys = placements.map((p) => getPlacementPolygonNum(p, pieceMap));
  const silBB = getBoundingBox(silhouette);
  const allBB = getMultiBoundingBox([silhouette, ...piecePolys]);

  // Fast coarse check: if pieces are way outside silhouette, still compute accurately over allBB
  // To avoid diluting resolution when a player drags a piece far away, compute coverage on silBB
  // and overflow per-piece inside allBB or directly on a grid slightly padded around silBB
  // plus analytical count for points completely outside silBB.
  const pad = 0.25;
  const x0 = silBB.minX - pad;
  const y0 = silBB.minY - pad;
  const w = silBB.width + pad * 2;
  const h = silBB.height + pad * 2;
  const nx = gridRes;
  const ny = Math.max(60, Math.round((gridRes * h) / Math.max(w, 1e-6)));
  const dx = w / nx;
  const dy = h / ny;

  // Check if any piece vertex leaves the padded silhouette box significantly
  const hasFarOutside =
    allBB.minX < x0 - 0.05 ||
    allBB.maxX > x0 + w + 0.05 ||
    allBB.minY < y0 - 0.05 ||
    allBB.maxY > y0 + h + 0.05;

  let silCells = 0;
  let coveredCells = 0;
  let overflowCells = 0;
  let overlapCells = 0;

  for (let iy = 0; iy < ny; iy++) {
    // Deterministic sub-cell jitter eliminates axis-aligned edge aliasing (e.g., on T harfi)
    const rowJitter = ((iy * 0.618033988749895) % 1) - 0.5;
    const y = y0 + (iy + 0.5 + rowJitter * 0.45) * dy;
    for (let ix = 0; ix < nx; ix++) {
      const colJitter = (((ix * 0.7548776662466927 + iy * 0.5698402909980532) % 1) - 0.5);
      const x = x0 + (ix + 0.5 + colJitter * 0.45) * dx;
      const inSil = isPointInPolygonNum(x, y, silhouette);
      let pieceHitCount = 0;
      for (let pi = 0; pi < piecePolys.length; pi++) {
        if (isPointInPolygonNum(x, y, piecePolys[pi])) {
          pieceHitCount++;
        }
      }
      if (inSil) {
        silCells++;
        if (pieceHitCount >= 1) coveredCells++;
      } else if (pieceHitCount >= 1) {
        overflowCells++;
      }
      if (pieceHitCount >= 2) {
        overlapCells += pieceHitCount - 1;
      }
    }
  }

  if (silCells === 0) {
    return { coverage: 0, overflow: 1, overlap: 0, solved: false };
  }

  let coverage = coveredCells / silCells;
  let overflow = overflowCells / silCells;
  const overlap = overlapCells / silCells;

  // If a piece extends beyond our padded silhouette box, measure true excess on wider bbox
  if (hasFarOutside) {
    const fw = allBB.width + 0.2;
    const fh = allBB.height + 0.2;
    const fx0 = allBB.minX - 0.1;
    const fy0 = allBB.minY - 0.1;
    const fnx = 64;
    const fny = Math.max(40, Math.round((64 * fh) / Math.max(fw, 1e-6)));
    const fdx = fw / fnx;
    const fdy = fh / fny;
    let fSil = 0;
    let fOut = 0;
    for (let iy = 0; iy < fny; iy++) {
      const y = fy0 + (iy + 0.5) * fdy;
      for (let ix = 0; ix < fnx; ix++) {
        const x = fx0 + (ix + 0.5) * fdx;
        const inSil = isPointInPolygonNum(x, y, silhouette);
        if (inSil) {
          fSil++;
          continue;
        }
        for (let pi = 0; pi < piecePolys.length; pi++) {
          if (isPointInPolygonNum(x, y, piecePolys[pi])) {
            fOut++;
            break;
          }
        }
      }
    }
    if (fSil > 0) {
      overflow = Math.max(overflow, fOut / fSil);
    } else {
      overflow = 1;
    }
  }

  const solved = coverage >= 0.98 && overflow < 0.02;
  return { coverage, overflow, overlap, solved };
}
