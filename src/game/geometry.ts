import {
  COS_45_STEP,
  Q2,
  Q2_HALF,
  Q2_ZERO,
  PointQ2,
  SIN_45_STEP,
  crossQ2,
  distSqQ2,
  dotQ2,
  orientQ2,
  ptQ2,
  ptQ2Add,
  ptQ2Eq,
  ptQ2Key,
  ptQ2Sub,
  q2Add,
  q2Cmp,
  q2Div,
  q2Eq,
  q2FromRational,
  q2IsZero,
  q2Mul,
  q2Neg,
  q2Sign,
  q2Sub,
  q2ToNumber,
} from './qsqrt2';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface PiecePlacement {
  readonly pieceId: string;
  /** Translation in exact Q(sqrt(2)) or numeric board units (y down). */
  readonly x: number;
  readonly y: number;
  /** Exact translation when constructed via anchor matching. */
  readonly tx?: Q2;
  readonly ty?: Q2;
  /** Rotation in degrees, multiple of 45 (0..315). */
  readonly rotation: number;
  /** Horizontal flip (mirror across local Y axis) before rotation. */
  readonly flipped: boolean;
}

export interface PieceDef {
  readonly id: string;
  readonly label: string;
  /** Vertices in local board coordinates (y down). */
  readonly vertices: readonly Point2D[];
  readonly verticesQ2: readonly PointQ2[];
  /** Wood tone index (0..3) for subtle natural variation. */
  readonly toneIndex: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/** Normalize angle to 0..315 in 45° steps. */
export function normalizeAngle(deg: number): number {
  const m = ((Math.round(deg / 45) * 45) % 360 + 360) % 360;
  return m;
}

/** Rotate and flip a polygon around origin (0,0), then translate by (tx, ty). */
export function transformPolygonQ2(
  verts: readonly PointQ2[],
  rotationDeg: number,
  flipped: boolean,
  tx: Q2,
  ty: Q2
): PointQ2[] {
  const step = Math.round(normalizeAngle(rotationDeg) / 45) % 8;
  const c = COS_45_STEP[step];
  const s = SIN_45_STEP[step];
  const raw = verts.map((v) => {
    const px = flipped ? q2Neg(v.x) : v.x;
    const py = v.y;
    const rx = q2Sub(q2Mul(px, c), q2Mul(py, s));
    const ry = q2Add(q2Mul(px, s), q2Mul(py, c));
    return ptQ2(q2Add(rx, tx), q2Add(ry, ty));
  });
  return ensureCCWMathQ2(raw);
}

/**
 * Signed area in standard math coords (wait: in y-down screen coords,
 * positive shoelace sum means CLOCKWISE visually, negative means CCW visually).
 * We just keep a consistent positive shoelace orientation across all polygons
 * so opposing shared edges always cancel!
 */
export function signedAreaQ2(verts: readonly PointQ2[]): Q2 {
  let sum = Q2_ZERO;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % n];
    sum = q2Add(sum, crossQ2(p, q));
  }
  return q2Mul(sum, Q2_HALF);
}

export function signedAreaNum(verts: readonly Point2D[]): number {
  let sum = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % n];
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
}

export function ensureCCWMathQ2(verts: readonly PointQ2[]): PointQ2[] {
  const a = signedAreaQ2(verts);
  if (q2Sign(a) < 0) return [...verts].reverse();
  return [...verts];
}

export function polygonAreaQ2(verts: readonly PointQ2[]): Q2 {
  const a = signedAreaQ2(verts);
  return q2Sign(a) < 0 ? q2Neg(a) : a;
}

export function toNumberPoints(verts: readonly PointQ2[]): Point2D[] {
  return verts.map((p) => ({ x: q2ToNumber(p.x), y: q2ToNumber(p.y) }));
}

export function transformPolygonNum(
  verts: readonly Point2D[],
  cx: number,
  cy: number,
  rotationDeg: number,
  flipped: boolean
): Point2D[] {
  const rad = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return verts.map((v) => {
    const px = flipped ? -v.x : v.x;
    const py = v.y;
    return {
      x: cx + px * c - py * s,
      y: cy + px * s + py * c,
    };
  });
}

export function getLocalCentroid(verts: readonly Point2D[]): Point2D {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % n];
    const cr = p.x * q.y - q.x * p.y;
    area += cr;
    cx += (p.x + q.x) * cr;
    cy += (p.y + q.y) * cr;
  }
  if (Math.abs(area) < 1e-12) {
    return {
      x: verts.reduce((s, p) => s + p.x, 0) / n,
      y: verts.reduce((s, p) => s + p.y, 0) / n,
    };
  }
  return { x: cx / (3 * area), y: cy / (3 * area) };
}

export function getBoundingBox(verts: readonly Point2D[]): BoundingBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of verts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function getMultiBoundingBox(polys: readonly (readonly Point2D[])[]): BoundingBox {
  return getBoundingBox(polys.flat());
}

/** Check if point q lies on closed segment pr. */
export function pointOnSegmentQ2(p: PointQ2, q: PointQ2, r: PointQ2): boolean {
  if (orientQ2(p, q, r) !== 0) return false;
  const minX = q2Cmp(p.x, r.x) <= 0 ? p.x : r.x;
  const maxX = q2Cmp(p.x, r.x) >= 0 ? p.x : r.x;
  const minY = q2Cmp(p.y, r.y) <= 0 ? p.y : r.y;
  const maxY = q2Cmp(p.y, r.y) >= 0 ? p.y : r.y;
  return (
    q2Cmp(q.x, minX) >= 0 &&
    q2Cmp(q.x, maxX) <= 0 &&
    q2Cmp(q.y, minY) >= 0 &&
    q2Cmp(q.y, maxY) <= 0
  );
}

/** Exact point-in-polygon classification: 1 = strictly inside, 0 = on boundary, -1 = outside. */
export function classifyPointInPolygonQ2(pt: PointQ2, poly: readonly PointQ2[]): -1 | 0 | 1 {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    if (pointOnSegmentQ2(poly[i], pt, poly[(i + 1) % n])) {
      return 0;
    }
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = poly[j];
    const b = poly[i];
    // Horizontal ray to +infinity at y = pt.y
    const yaCmp = q2Cmp(a.y, pt.y);
    const ybCmp = q2Cmp(b.y, pt.y);
    if ((yaCmp > 0) !== (ybCmp > 0)) {
      // x_intersect = a.x + (pt.y - a.y) * (b.x - a.x) / (b.y - a.y)
      const dy = q2Sub(b.y, a.y);
      const lhs = q2Mul(q2Sub(pt.x, a.x), dy);
      const rhs = q2Mul(q2Sub(pt.y, a.y), q2Sub(b.x, a.x));
      const signDy = q2Sign(dy);
      const cmp = q2Cmp(lhs, rhs);
      if (signDy > 0 ? cmp < 0 : cmp > 0) {
        inside = !inside;
      }
    }
  }
  return inside ? 1 : -1;
}

/** Fast floating-point point-in-polygon for gameplay rasterization. */
export function isPointInPolygonNum(x: number, y: number, poly: readonly Point2D[]): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Exact proper segment intersection test (excludes shared endpoints & collinear overlap). */
function segmentsProperlyIntersectQ2(a: PointQ2, b: PointQ2, c: PointQ2, d: PointQ2): boolean {
  const o1 = orientQ2(a, b, c);
  const o2 = orientQ2(a, b, d);
  const o3 = orientQ2(c, d, a);
  const o4 = orientQ2(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

/** Collect intersection parameter t ∈ [0,1] if segment ab crosses segment cd strictly. */
function segmentIntersectionPointQ2(a: PointQ2, b: PointQ2, c: PointQ2, d: PointQ2): PointQ2 | null {
  const ab = ptQ2Sub(b, a);
  const cd = ptQ2Sub(d, c);
  const denom = crossQ2(ab, cd);
  if (q2IsZero(denom)) return null;
  const ac = ptQ2Sub(c, a);
  const t = q2Div(crossQ2(ac, cd), denom);
  const u = q2Div(crossQ2(ac, ab), denom);
  if (
    q2Cmp(t, Q2_ZERO) >= 0 &&
    q2Cmp(t, q2FromRational(1)) <= 0 &&
    q2Cmp(u, Q2_ZERO) >= 0 &&
    q2Cmp(u, q2FromRational(1)) <= 0
  ) {
    return ptQ2(q2Add(a.x, q2Mul(t, ab.x)), q2Add(a.y, q2Mul(t, ab.y)));
  }
  return null;
}

/**
 * Exact interior-overlap test for two simple polygons in Q(sqrt(2)).
 * Two polygons overlap iff:
 * - any pair of edges properly cross, OR
 * - a midpoint of any edge (or split sub-edge) of one lies strictly inside the other, OR
 * - a vertex of one lies strictly inside the other.
 */
export function polygonsOverlapExact(p1: readonly PointQ2[], p2: readonly PointQ2[]): boolean {
  const n1 = p1.length;
  const n2 = p2.length;
  for (let i = 0; i < n1; i++) {
    const a = p1[i];
    const b = p1[(i + 1) % n1];
    for (let j = 0; j < n2; j++) {
      const c = p2[j];
      const d = p2[(j + 1) % n2];
      if (segmentsProperlyIntersectQ2(a, b, c, d)) return true;
    }
  }
  for (const v of p1) {
    if (classifyPointInPolygonQ2(v, p2) === 1) return true;
  }
  for (const v of p2) {
    if (classifyPointInPolygonQ2(v, p1) === 1) return true;
  }
  // Subdivide edges at vertices of the other polygon and check midpoints
  const checkEdgeMidpoints = (src: readonly PointQ2[], dst: readonly PointQ2[]): boolean => {
    for (let i = 0; i < src.length; i++) {
      const a = src[i];
      const b = src[(i + 1) % src.length];
      const pts: PointQ2[] = [a, b];
      for (const v of dst) {
        if (pointOnSegmentQ2(a, v, b) && !ptQ2Eq(v, a) && !ptQ2Eq(v, b)) {
          pts.push(v);
        }
      }
      sortAlongSegment(pts, a, b);
      for (let k = 0; k < pts.length - 1; k++) {
        const mid = ptQ2(
          q2Mul(q2Add(pts[k].x, pts[k + 1].x), Q2_HALF),
          q2Mul(q2Add(pts[k].y, pts[k + 1].y), Q2_HALF)
        );
        if (classifyPointInPolygonQ2(mid, dst) === 1) return true;
      }
    }
    return false;
  };
  if (checkEdgeMidpoints(p1, p2)) return true;
  if (checkEdgeMidpoints(p2, p1)) return true;

  // Check if they are identical (or same interior via interior sample)
  const sample = getAnyInteriorPoint(p1);
  if (sample && classifyPointInPolygonQ2(sample, p2) === 1) return true;

  return false;
}

function getAnyInteriorPoint(poly: readonly PointQ2[]): PointQ2 | null {
  if (poly.length < 3) return null;
  let sx = Q2_ZERO;
  let sy = Q2_ZERO;
  for (const p of poly) {
    sx = q2Add(sx, p.x);
    sy = q2Add(sy, p.y);
  }
  const nInv = q2Div(q2FromRational(1), q2FromRational(poly.length));
  const avg = ptQ2(q2Mul(sx, nInv), q2Mul(sy, nInv));
  if (classifyPointInPolygonQ2(avg, poly) === 1) return avg;
  // Fallback for concave polygons: ear triangle midpoint
  for (let i = 0; i < poly.length; i++) {
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const mid = ptQ2(
      q2Mul(q2Add(prev.x, next.x), Q2_HALF),
      q2Mul(q2Add(prev.y, next.y), Q2_HALF)
    );
    const probe = ptQ2(
      q2Mul(q2Add(curr.x, mid.x), Q2_HALF),
      q2Mul(q2Add(curr.y, mid.y), Q2_HALF)
    );
    if (classifyPointInPolygonQ2(probe, poly) === 1) return probe;
  }
  return null;
}

function sortAlongSegment(pts: PointQ2[], a: PointQ2, b: PointQ2): void {
  const d = ptQ2Sub(b, a);
  pts.sort((p, q) => {
    const tp = dotQ2(ptQ2Sub(p, a), d);
    const tq = dotQ2(ptQ2Sub(q, a), d);
    return q2Cmp(tp, tq);
  });
}

function dedupeSorted(pts: PointQ2[]): PointQ2[] {
  const out: PointQ2[] = [];
  for (const p of pts) {
    if (out.length === 0 || !ptQ2Eq(out[out.length - 1], p)) {
      out.push(p);
    }
  }
  return out;
}

/** Exact sum of collinear overlapping boundary segment lengths between two polygons. */
export function sharedEdgeLengthNum(p1: readonly PointQ2[], p2: readonly PointQ2[]): number {
  let total = 0;
  for (let i = 0; i < p1.length; i++) {
    const a = p1[i];
    const b = p1[(i + 1) % p1.length];
    const ab = ptQ2Sub(b, a);
    const lenSqAB = distSqQ2(a, b);
    if (q2IsZero(lenSqAB)) continue;
    for (let j = 0; j < p2.length; j++) {
      const c = p2[j];
      const d = p2[(j + 1) % p2.length];
      if (orientQ2(a, b, c) !== 0 || orientQ2(a, b, d) !== 0) continue;
      // Project c and d onto line a->b using dot products
      const tc = q2Div(dotQ2(ptQ2Sub(c, a), ab), lenSqAB);
      const td = q2Div(dotQ2(ptQ2Sub(d, a), ab), lenSqAB);
      const lo = q2Cmp(tc, td) <= 0 ? tc : td;
      const hi = q2Cmp(tc, td) >= 0 ? tc : td;
      const clampedLo = q2Cmp(lo, Q2_ZERO) > 0 ? lo : Q2_ZERO;
      const clampedHi = q2Cmp(hi, q2FromRational(1)) < 0 ? hi : q2FromRational(1);
      const span = q2Sub(clampedHi, clampedLo);
      if (q2Sign(span) > 0) {
        total += q2ToNumber(span) * Math.sqrt(q2ToNumber(lenSqAB));
      }
    }
  }
  return total;
}

/** Verify all pieces form a single edge-sharing connected component (vertex-only does not count). */
export function arePolygonsEdgeConnected(polys: readonly (readonly PointQ2[])[]): boolean {
  const n = polys.length;
  if (n === 0) return false;
  if (n === 1) return true;
  const visited = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (let next = 0; next < n; next++) {
      if (visited.has(next)) continue;
      if (sharedEdgeLengthNum(polys[cur], polys[next]) > 1e-6) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited.size === n;
}

export interface ExactUnionResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly cyclesQ2: PointQ2[][];
  readonly outerQ2: PointQ2[];
  readonly outerNum: Point2D[];
  readonly area: number;
  readonly perimeter: number;
  readonly vertexCount: number;
  readonly reflexCount: number;
  readonly isConvex: boolean;
  readonly hasPinchVertex: boolean;
  readonly holeCount: number;
}

/**
 * Exact union of non-overlapping polygons in Q(sqrt(2)).
 * Subdivides all edges at intersections & vertices, cancels opposite directed edges
 * (shared interior seams), chains remaining boundary edges, and merges collinear runs.
 */
export function computeExactUnion(polys: readonly (readonly PointQ2[])[]): ExactUnionResult {
  const empty: ExactUnionResult = {
    ok: false,
    reason: 'empty',
    cyclesQ2: [],
    outerQ2: [],
    outerNum: [],
    area: 0,
    perimeter: 0,
    vertexCount: 0,
    reflexCount: 0,
    isConvex: false,
    hasPinchVertex: false,
    holeCount: 0,
  };
  if (polys.length === 0) return empty;

  // 1. Collect all directed edges (all polygons consistently oriented)
  const rawEdges: Array<{ a: PointQ2; b: PointQ2 }> = [];
  for (const poly of polys) {
    const oriented = ensureCCWMathQ2(poly);
    for (let i = 0; i < oriented.length; i++) {
      const a = oriented[i];
      const b = oriented[(i + 1) % oriented.length];
      if (!ptQ2Eq(a, b)) rawEdges.push({ a, b });
    }
  }

  // 2. Collect all vertices & intersection split points per edge
  const splitPts = rawEdges.map((e) => [e.a, e.b]);
  for (let i = 0; i < rawEdges.length; i++) {
    const e1 = rawEdges[i];
    for (let j = 0; j < rawEdges.length; j++) {
      if (i === j) continue;
      const e2 = rawEdges[j];
      if (pointOnSegmentQ2(e1.a, e2.a, e1.b)) splitPts[i].push(e2.a);
      if (pointOnSegmentQ2(e1.a, e2.b, e1.b)) splitPts[i].push(e2.b);
      const inter = segmentIntersectionPointQ2(e1.a, e1.b, e2.a, e2.b);
      if (inter) splitPts[i].push(inter);
    }
  }

  // 3. Build directed sub-edge multiset, cancelling opposite pairs
  const edgeCounts = new Map<string, { from: PointQ2; to: PointQ2; count: number }>();
  const makeDirKey = (u: PointQ2, v: PointQ2) => `${ptQ2Key(u)}->${ptQ2Key(v)}`;

  for (let i = 0; i < rawEdges.length; i++) {
    const e = rawEdges[i];
    sortAlongSegment(splitPts[i], e.a, e.b);
    const pts = dedupeSorted(splitPts[i]);
    for (let k = 0; k < pts.length - 1; k++) {
      const u = pts[k];
      const v = pts[k + 1];
      if (ptQ2Eq(u, v)) continue;
      const revKey = makeDirKey(v, u);
      const revEntry = edgeCounts.get(revKey);
      if (revEntry && revEntry.count > 0) {
        revEntry.count--;
        if (revEntry.count === 0) edgeCounts.delete(revKey);
      } else {
        const fwdKey = makeDirKey(u, v);
        const existing = edgeCounts.get(fwdKey);
        if (existing) existing.count++;
        else edgeCounts.set(fwdKey, { from: u, to: v, count: 1 });
      }
    }
  }

  // 4. Build adjacency list and detect pinch vertices
  const outMap = new Map<string, Array<{ to: PointQ2; key: string }>>();
  let hasPinchVertex = false;
  for (const [key, edge] of edgeCounts.entries()) {
    const fk = ptQ2Key(edge.from);
    if (!outMap.has(fk)) outMap.set(fk, []);
    const list = outMap.get(fk)!;
    for (let c = 0; c < edge.count; c++) {
      list.push({ to: edge.to, key });
    }
    if (list.length > 1) hasPinchVertex = true;
  }

  // 5. Trace all closed cycles
  const usedKeys = new Set<string>();
  const cyclesQ2: PointQ2[][] = [];
  for (const [edgeKey, edge] of edgeCounts.entries()) {
    if (usedKeys.has(edgeKey)) continue;
    const cycle: PointQ2[] = [edge.from];
    let currKey = edgeKey;
    let currTo = edge.to;
    usedKeys.add(currKey);
    let safety = 0;
    while (!ptQ2Eq(currTo, cycle[0]) && safety++ < 2000) {
      cycle.push(currTo);
      const nexts = (outMap.get(ptQ2Key(currTo)) || []).filter((n) => !usedKeys.has(n.key));
      if (nexts.length === 0) {
        return { ...empty, reason: 'open-boundary', hasPinchVertex };
      }
      // If pinch exists, pick rightmost turn to stay minimal (still flagged as hasPinchVertex)
      const chosen = nexts[0];
      usedKeys.add(chosen.key);
      currKey = chosen.key;
      currTo = chosen.to;
    }
    const merged = mergeCollinearQ2(cycle);
    if (merged.length >= 3) {
      cyclesQ2.push(merged);
    }
  }

  // Classify outer vs hole cycles by signed area (positive = outer, negative = hole)
  const outers = cyclesQ2.filter((c) => q2Sign(signedAreaQ2(c)) > 0);
  const holes = cyclesQ2.filter((c) => q2Sign(signedAreaQ2(c)) < 0);

  if (outers.length !== 1) {
    return {
      ...empty,
      reason: outers.length === 0 ? 'no-outer-cycle' : 'multiple-outer-components',
      cyclesQ2,
      holeCount: holes.length,
      hasPinchVertex,
    };
  }

  const outerQ2 = outers[0];
  const outerNum = toNumberPoints(outerQ2);
  const area = q2ToNumber(polygonAreaQ2(outerQ2));
  const perimeter = computePerimeterNum(outerNum);
  const reflexCount = countReflexVerticesQ2(outerQ2);
  const isConvex = reflexCount === 0;

  return {
    ok: holes.length === 0 && !hasPinchVertex,
    reason: holes.length > 0 ? 'has-holes' : hasPinchVertex ? 'has-pinch-vertex' : undefined,
    cyclesQ2,
    outerQ2,
    outerNum,
    area,
    perimeter,
    vertexCount: outerQ2.length,
    reflexCount,
    isConvex,
    hasPinchVertex,
    holeCount: holes.length,
  };
}

/** Remove collinear intermediate vertices from a closed polygon cycle. */
export function mergeCollinearQ2(cycle: readonly PointQ2[]): PointQ2[] {
  const pts = [...cycle];
  let changed = true;
  while (changed && pts.length >= 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i + pts.length - 1) % pts.length];
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      if (orientQ2(prev, curr, next) === 0) {
        pts.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return pts;
}

export function countReflexVerticesQ2(outerCCW: readonly PointQ2[]): number {
  const n = outerCCW.length;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const prev = outerCCW[(i + n - 1) % n];
    const curr = outerCCW[i];
    const next = outerCCW[(i + 1) % n];
    if (orientQ2(prev, curr, next) < 0) count++;
  }
  return count;
}

export function computePerimeterNum(poly: readonly Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    sum += Math.hypot(q.x - p.x, q.y - p.y);
  }
  return sum;
}

/** Check that every edge angle of a polygon is a multiple of 45 degrees (0, 45, 90, 135). */
export function checkCutAngles45(poly: readonly Point2D[], tolDeg = 0.05): boolean {
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    if (Math.hypot(dx, dy) < 1e-9) continue;
    const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 180;
    const nearest = Math.round(deg / 45) * 45;
    if (Math.abs(deg - nearest) > tolDeg && Math.abs(deg - 180) > tolDeg) {
      return false;
    }
  }
  return true;
}

/** Exact dihedral-invariant (rotation & reflection invariant) canonical silhouette string. */
export function canonicalSilhouetteSignature(poly: readonly Point2D[]): string {
  const n = poly.length;
  if (n < 3) return '';
  const buildFrom = (pts: readonly Point2D[]): string => {
    const lens: number[] = [];
    const turns: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n];
      const b = pts[i];
      const c = pts[(i + 1) % n];
      const v1x = b.x - a.x;
      const v1y = b.y - a.y;
      const v2x = c.x - b.x;
      const v2y = c.y - b.y;
      lens.push(Math.round(Math.hypot(v2x, v2y) * 10000));
      const dot = v1x * v2x + v1y * v2y;
      const cross = v1x * v2y - v1y * v2x;
      turns.push(Math.round(((Math.atan2(cross, dot) * 180) / Math.PI) * 100));
    }
    let best = '';
    for (let start = 0; start < n; start++) {
      const parts: string[] = [];
      for (let k = 0; k < n; k++) {
        const idx = (start + k) % n;
        parts.push(`${turns[idx]}:${lens[idx]}`);
      }
      const s = parts.join('|');
      if (best === '' || s < best) best = s;
    }
    return best;
  };
  const s1 = buildFrom(poly);
  const mirrored = [...poly].reverse().map((p) => ({ x: -p.x, y: p.y }));
  const s2 = buildFrom(mirrored);
  return s1 < s2 ? s1 : s2;
}

/** Compute exact number of reflection symmetry axes of a simple polygon. */
export function countSymmetryAxes(poly: readonly Point2D[], tol = 1e-5): number {
  const n = poly.length;
  if (n < 3) return 0;
  // Compute polygon centroid (area-weighted)
  const c = getLocalCentroid(poly);
  const centered = poly.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));

  // Candidate axis angles pass through centroid and either a vertex or an edge midpoint
  const candidateAngles: number[] = [];
  const addAngle = (ang: number) => {
    const norm = ((ang % Math.PI) + Math.PI) % Math.PI;
    if (!candidateAngles.some((a) => Math.abs(a - norm) < 1e-4 || Math.abs(a - norm - Math.PI) < 1e-4)) {
      candidateAngles.push(norm);
    }
  };
  for (let i = 0; i < n; i++) {
    const p = centered[i];
    if (Math.hypot(p.x, p.y) > tol) addAngle(Math.atan2(p.y, p.x));
    const q = centered[(i + 1) % n];
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    if (Math.hypot(mx, my) > tol) addAngle(Math.atan2(my, mx));
  }

  let axes = 0;
  for (const ang of candidateAngles) {
    const cos2 = Math.cos(2 * ang);
    const sin2 = Math.sin(2 * ang);
    let matches = true;
    for (let i = 0; i < n; i++) {
      const p = centered[i];
      const rx = p.x * cos2 + p.y * sin2;
      const ry = p.x * sin2 - p.y * cos2;
      // Reflected vertex must match some original vertex AND reflected edge must exist
      const foundIdx = centered.findIndex((q) => Math.hypot(q.x - rx, q.y - ry) < tol);
      if (foundIdx === -1) {
        matches = false;
        break;
      }
      // Also check that the edge from p to next maps to an edge in centered
      const next = centered[(i + 1) % n];
      const rnx = next.x * cos2 + next.y * sin2;
      const rny = next.x * sin2 - next.y * cos2;
      const nextIdx = centered.findIndex((q) => Math.hypot(q.x - rnx, q.y - rny) < tol);
      if (nextIdx === -1) {
        matches = false;
        break;
      }
      const isAdj = (nextIdx === (foundIdx + 1) % n) || (foundIdx === (nextIdx + 1) % n);
      if (!isAdj) {
        matches = false;
        break;
      }
    }
    if (matches) axes++;
  }
  return axes;
}

/** Return the actual symmetry axis line segments (for visual display on victory!). */
export function getSymmetryAxesSegments(
  poly: readonly Point2D[],
  tol = 1e-5
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const n = poly.length;
  if (n < 3) return [];
  const c = getLocalCentroid(poly);
  const bb = getBoundingBox(poly);
  const radius = Math.hypot(bb.width, bb.height) * 0.56;
  const centered = poly.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));

  const candidateAngles: number[] = [];
  const addAngle = (ang: number) => {
    const norm = ((ang % Math.PI) + Math.PI) % Math.PI;
    if (!candidateAngles.some((a) => Math.abs(a - norm) < 1e-4 || Math.abs(a - norm - Math.PI) < 1e-4)) {
      candidateAngles.push(norm);
    }
  };
  for (let i = 0; i < n; i++) {
    const p = centered[i];
    if (Math.hypot(p.x, p.y) > tol) addAngle(Math.atan2(p.y, p.x));
    const q = centered[(i + 1) % n];
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    if (Math.hypot(mx, my) > tol) addAngle(Math.atan2(my, mx));
  }

  const out: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (const ang of candidateAngles) {
    const cos2 = Math.cos(2 * ang);
    const sin2 = Math.sin(2 * ang);
    let matches = true;
    for (let i = 0; i < n; i++) {
      const p = centered[i];
      const rx = p.x * cos2 + p.y * sin2;
      const ry = p.x * sin2 - p.y * cos2;
      const foundIdx = centered.findIndex((q) => Math.hypot(q.x - rx, q.y - ry) < tol);
      if (foundIdx === -1) {
        matches = false;
        break;
      }
      const next = centered[(i + 1) % n];
      const rnx = next.x * cos2 + next.y * sin2;
      const rny = next.x * sin2 - next.y * cos2;
      const nextIdx = centered.findIndex((q) => Math.hypot(q.x - rnx, q.y - rny) < tol);
      if (nextIdx === -1 || !(nextIdx === (foundIdx + 1) % n || foundIdx === (nextIdx + 1) % n)) {
        matches = false;
        break;
      }
    }
    if (matches) {
      out.push({
        x1: c.x - Math.cos(ang) * radius,
        y1: c.y - Math.sin(ang) * radius,
        x2: c.x + Math.cos(ang) * radius,
        y2: c.y + Math.sin(ang) * radius,
      });
    }
  }
  return out;
}

/**
 * Helper to snap a piece placement precisely in Q(sqrt(2)) so vertex `vIdx` of the piece
 * lands EXACTLY on `targetPt` after flip & rotation.
 */
export function placePieceByVertexQ2(
  piece: PieceDef,
  vIdx: number,
  targetPt: PointQ2,
  rotation: number,
  flipped: boolean
): { tx: Q2; ty: Q2; poly: PointQ2[]; placement: PiecePlacement } {
  const step = Math.round(normalizeAngle(rotation) / 45) % 8;
  const c = COS_45_STEP[step];
  const s = SIN_45_STEP[step];
  const v = piece.verticesQ2[vIdx];
  const px = flipped ? q2Neg(v.x) : v.x;
  const py = v.y;
  const rx = q2Sub(q2Mul(px, c), q2Mul(py, s));
  const ry = q2Add(q2Mul(px, s), q2Mul(py, c));
  const tx = q2Sub(targetPt.x, rx);
  const ty = q2Sub(targetPt.y, ry);
  const poly = transformPolygonQ2(piece.verticesQ2, rotation, flipped, tx, ty);
  return {
    tx,
    ty,
    poly,
    placement: {
      pieceId: piece.id,
      x: q2ToNumber(tx),
      y: q2ToNumber(ty),
      tx,
      ty,
      rotation: normalizeAngle(rotation),
      flipped,
    },
  };
}

export function polygonToSvgPath(verts: readonly Point2D[]): string {
  if (verts.length === 0) return '';
  const fmt = (n: number) => Number(n.toFixed(4));
  return (
    verts.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p.x)} ${fmt(p.y)}`).join(' ') + ' Z'
  );
}

/**
 * Format perimeter cleanly in Turkish, recognizing exact multiples of √2 where helpful.
 */
export function formatTurkishPerimeter(perimeter: number): string {
  const s2 = Math.SQRT2;
  let bestErr = Infinity;
  let bestLabel = '';
  for (let b = 0; b <= 20; b++) {
    const rem = perimeter - b * s2;
    const a2 = Math.round(rem * 2);
    const err = Math.abs(rem - a2 / 2);
    if (err < 1e-4 && err < bestErr) {
      bestErr = err;
      const a = a2 / 2;
      const aStr = Number.isInteger(a) ? String(a) : a.toFixed(1).replace('.', ',');
      if (b === 0) bestLabel = `${aStr}`;
      else if (a === 0) bestLabel = `${b === 1 ? '' : b}√2`;
      else bestLabel = `${aStr} + ${b === 1 ? '' : b}√2`;
    }
  }
  const dec = perimeter.toFixed(2).replace('.', ',');
  if (bestLabel && bestLabel.includes('√2')) {
    return `${dec} (${bestLabel})`;
  }
  return bestLabel || dec;
}
