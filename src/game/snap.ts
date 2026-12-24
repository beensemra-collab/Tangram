import { PieceDef, PiecePlacement, Point2D } from './geometry';
import { getPlacementPolygonNum } from './coverage';
import { T_PIECES_MAP } from './pieces';

export interface SnapResult {
  readonly x: number;
  readonly y: number;
  readonly snapped: boolean;
  readonly snapKind?: 'vertex' | 'edge';
  readonly snapPoint?: Point2D;
}

/** Closest point on segment ab to point p. */
function closestPointOnSegment(p: Point2D, a: Point2D, b: Point2D): Point2D {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return a;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/**
 * Precision magnetic snapping for flush wooden block joinery:
 * 1. Priority 1: Snap moving vertex onto target vertex (silhouette or neighbor piece).
 * 2. Priority 2: Bidirectional vertex-to-edge snap (moving vertex -> target edge
 *    AND target vertex -> moving edge).
 * 3. Priority 3: Parallel overlapping edge flush snap (aligns two parallel sides seamlessly).
 */
export function computeSoftSnap(
  moving: PiecePlacement,
  silhouette: readonly Point2D[],
  others: readonly PiecePlacement[],
  vertexThreshold = 0.34,
  edgeThreshold = 0.22,
  pieceMap: Readonly<Record<string, PieceDef>> = T_PIECES_MAP
): SnapResult {
  const movingPoly = getPlacementPolygonNum(moving, pieceMap);
  const targetPolys: (readonly Point2D[])[] = [
    silhouette,
    ...others.map((o) => getPlacementPolygonNum(o, pieceMap)),
  ];

  // Priority 1: Vertex-to-vertex
  let bestDist = vertexThreshold;
  let bestDx = 0;
  let bestDy = 0;
  let bestPt: Point2D | undefined;

  for (const mv of movingPoly) {
    for (const poly of targetPolys) {
      for (const tv of poly) {
        const d = Math.hypot(tv.x - mv.x, tv.y - mv.y);
        if (d < bestDist) {
          bestDist = d;
          bestDx = tv.x - mv.x;
          bestDy = tv.y - mv.y;
          bestPt = tv;
        }
      }
    }
  }

  if (bestPt) {
    return {
      x: moving.x + bestDx,
      y: moving.y + bestDy,
      snapped: true,
      snapKind: 'vertex',
      snapPoint: bestPt,
    };
  }

  // Priority 2A: Moving vertex to target edge
  let bestEdgeDist = edgeThreshold;
  for (const mv of movingPoly) {
    for (const poly of targetPolys) {
      const n = poly.length;
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % n];
        const cp = closestPointOnSegment(mv, a, b);
        const d = Math.hypot(cp.x - mv.x, cp.y - mv.y);
        if (d < bestEdgeDist) {
          bestEdgeDist = d;
          bestDx = cp.x - mv.x;
          bestDy = cp.y - mv.y;
          bestPt = cp;
        }
      }
    }
  }

  // Priority 2B: Target vertex to moving edge
  const mn = movingPoly.length;
  for (const poly of targetPolys) {
    for (const tv of poly) {
      for (let i = 0; i < mn; i++) {
        const a = movingPoly[i];
        const b = movingPoly[(i + 1) % mn];
        const cp = closestPointOnSegment(tv, a, b);
        const d = Math.hypot(tv.x - cp.x, tv.y - cp.y);
        if (d < bestEdgeDist) {
          bestEdgeDist = d;
          bestDx = tv.x - cp.x;
          bestDy = tv.y - cp.y;
          bestPt = tv;
        }
      }
    }
  }

  if (bestPt) {
    return {
      x: moving.x + bestDx,
      y: moving.y + bestDy,
      snapped: true,
      snapKind: 'edge',
      snapPoint: bestPt,
    };
  }

  // Priority 3: Parallel edge flush alignment
  let bestParallelDist = edgeThreshold * 1.1;
  for (let i = 0; i < mn; i++) {
    const m1 = movingPoly[i];
    const m2 = movingPoly[(i + 1) % mn];
    const mdx = m2.x - m1.x;
    const mdy = m2.y - m1.y;
    const mLen = Math.hypot(mdx, mdy);
    if (mLen < 1e-6) continue;
    const mux = mdx / mLen;
    const muy = mdy / mLen;
    const mnx = -muy;
    const mny = mux;

    for (const poly of targetPolys) {
      const tn = poly.length;
      for (let j = 0; j < tn; j++) {
        const t1 = poly[j];
        const t2 = poly[(j + 1) % tn];
        const tdx = t2.x - t1.x;
        const tdy = t2.y - t1.y;
        const tLen = Math.hypot(tdx, tdy);
        if (tLen < 1e-6) continue;
        const dot = Math.abs(mux * (tdx / tLen) + muy * (tdy / tLen));
        if (dot < 0.994) continue;

        // Signed perpendicular offset from moving edge to target edge
        const signedDist = (t1.x - m1.x) * mnx + (t1.y - m1.y) * mny;
        const absDist = Math.abs(signedDist);
        if (absDist >= bestParallelDist) continue;

        // Check projection overlap along the shared axis
        const p1 = (t1.x - m1.x) * mux + (t1.y - m1.y) * muy;
        const p2 = (t2.x - m1.x) * mux + (t2.y - m1.y) * muy;
        const lo = Math.min(p1, p2);
        const hi = Math.max(p1, p2);
        const overlap = Math.min(mLen, hi) - Math.max(0, lo);
        if (overlap > 0.15) {
          bestParallelDist = absDist;
          bestDx = mnx * signedDist;
          bestDy = mny * signedDist;
          const midProj = (Math.max(0, lo) + Math.min(mLen, hi)) / 2;
          bestPt = { x: m1.x + mux * midProj + bestDx, y: m1.y + muy * midProj + bestDy };
        }
      }
    }
  }

  if (bestPt) {
    return {
      x: moving.x + bestDx,
      y: moving.y + bestDy,
      snapped: true,
      snapKind: 'edge',
      snapPoint: bestPt,
    };
  }

  return { x: moving.x, y: moving.y, snapped: false };
}
