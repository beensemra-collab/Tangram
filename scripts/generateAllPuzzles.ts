/**
 * Automated build-time generator & exact Q(sqrt(2)) verifier for all 14 letters + 7 Efsane finals.
 * Outputs verified static puzzle specs to src/game/generatedPuzzles.json.
 *
 * Run with: npx tsx scripts/generateAllPuzzles.ts
 */
import fs from 'node:fs';
import {
  PieceDef,
  arePolygonsEdgeConnected,
  canonicalSilhouetteSignature,
  checkCutAngles45,
  computeExactUnion,
  countSymmetryAxes,
  getBoundingBox,
  placePieceByVertexQ2,
  polygonAreaQ2,
  polygonsOverlapExact,
  sharedEdgeLengthNum,
  transformPolygonQ2,
} from '../src/game/geometry';
import { LETTER_PIECES } from '../src/game/letterPieces';
import { LETTER_CURRICULUM, T_PIECES } from '../src/game/pieces';
import { T_PUZZLES } from '../src/game/puzzlesT';
import { PointQ2, Q2, ptQ2, ptQ2FromNumbers, q2Add, q2Key, q2Sub, q2ToNumber } from '../src/game/qsqrt2';

const ZERO = ptQ2FromNumbers(0, 0);

type P2 = { x: number; y: number };

interface FastPose {
  rot: number;
  flip: boolean;
  qPoly: PointQ2[];
  nPoly: P2[];
  edges: { i: number; len: number; dir: number; a: P2; b: P2 }[];
  qEdges: { a: PointQ2; b: PointQ2 }[];
}

function getEdgesN(poly: P2[]) {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dir = Math.round((((Math.atan2(dy, dx) * 180) / Math.PI) + 360) % 360 / 45) % 8;
    return { i, len: Math.hypot(dx, dy), dir, a, b };
  });
}

function buildPoses(piece: PieceDef): FastPose[] {
  const out: FastPose[] = [];
  for (const flip of [false, true]) {
    for (let rot = 0; rot < 360; rot += 45) {
      const qPoly = transformPolygonQ2(piece.verticesQ2, rot, flip, ZERO.x, ZERO.y);
      const nPoly = qPoly.map((pt) => ({ x: q2ToNumber(pt.x), y: q2ToNumber(pt.y) }));
      const qEdges = qPoly.map((a, i) => ({ a, b: qPoly[(i + 1) % qPoly.length] }));
      out.push({ rot, flip, qPoly, nPoly, edges: getEdgesN(nPoly), qEdges });
    }
  }
  return out;
}

function crossN(a: P2, b: P2, c: P2) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function onSegN(a: P2, p: P2, b: P2) {
  if (Math.abs(crossN(a, p, b)) > 1e-4) return false;
  return (
    p.x >= Math.min(a.x, b.x) - 1e-4 &&
    p.x <= Math.max(a.x, b.x) + 1e-4 &&
    p.y >= Math.min(a.y, b.y) - 1e-4 &&
    p.y <= Math.max(a.y, b.y) + 1e-4
  );
}
function pipN(x: number, y: number, p: P2[]) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i].x, yi = p[i].y, xj = p[j].x, yj = p[j].y;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function fastOverlap(p1: P2[], p2: P2[]) {
  let m1x = 1e9, m1y = 1e9, x1x = -1e9, x1y = -1e9;
  for (const p of p1) { if (p.x < m1x) m1x = p.x; if (p.y < m1y) m1y = p.y; if (p.x > x1x) x1x = p.x; if (p.y > x1y) x1y = p.y; }
  let m2x = 1e9, m2y = 1e9, x2x = -1e9, x2y = -1e9;
  for (const p of p2) { if (p.x < m2x) m2x = p.x; if (p.y < m2y) m2y = p.y; if (p.x > x2x) x2x = p.x; if (p.y > x2y) x2y = p.y; }
  if (x1x <= m2x + 1e-4 || x2x <= m1x + 1e-4 || x1y <= m2y + 1e-4 || x2y <= m1y + 1e-4) return false;
  for (let i = 0; i < p1.length; i++) {
    const a = p1[i], b = p1[(i + 1) % p1.length];
    for (let j = 0; j < p2.length; j++) {
      const c = p2[j], d = p2[(j + 1) % p2.length];
      if (crossN(a, b, c) * crossN(a, b, d) < -1e-6 && crossN(c, d, a) * crossN(c, d, b) < -1e-6) return true;
    }
  }
  const chk = (s: P2[], t: P2[]) => {
    for (const v of s) {
      if (pipN(v.x, v.y, t) && !t.some((a, i) => onSegN(a, v, t[(i + 1) % t.length]))) return true;
    }
    for (let i = 0; i < s.length; i++) {
      const mx = (s[i].x + s[(i + 1) % s.length].x) / 2;
      const my = (s[i].y + s[(i + 1) % s.length].y) / 2;
      if (pipN(mx, my, t) && !t.some((a, k) => onSegN(a, { x: mx, y: my }, t[(k + 1) % t.length]))) return true;
    }
    return false;
  };
  return chk(p1, p2) || chk(p2, p1);
}
function fastShared(p1: P2[], p2: P2[]) {
  let tot = 0;
  for (let i = 0; i < p1.length; i++) {
    const a = p1[i], b = p1[(i + 1) % p1.length];
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    if (l2 < 1e-9) continue;
    for (let j = 0; j < p2.length; j++) {
      const c = p2[j], d = p2[(j + 1) % p2.length];
      if (Math.abs(crossN(a, b, c)) > 1e-4 || Math.abs(crossN(a, b, d)) > 1e-4) continue;
      const tc = ((c.x - a.x) * dx + (c.y - a.y) * dy) / l2;
      const td = ((d.x - a.x) * dx + (d.y - a.y) * dy) / l2;
      const lo = Math.max(0, Math.min(tc, td));
      const hi = Math.min(1, Math.max(tc, td));
      if (hi > lo + 1e-4) tot += (hi - lo) * Math.sqrt(l2);
    }
  }
  return tot;
}

// Deterministic PRNG for reproducible builds
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlacedItem {
  pieceId: string;
  tx: Q2;
  ty: Q2;
  rot: number;
  flip: boolean;
  qPoly: PointQ2[];
  nPoly: P2[];
}

interface Candidate {
  sig: string;
  vertexCount: number;
  reflexCount: number;
  isConvex: boolean;
  symmetryAxes: number;
  perimeter: number;
  area: number;
  isOriginalLetter: boolean;
  aspect: number;
  placements: {
    pieceId: string;
    rot: number;
    flip: boolean;
    tx: [string, string, string];
    ty: [string, string, string];
  }[];
}

function makeCandidate(placed: PlacedItem[], targetArea: number, isOriginalLetter = false): Candidate | null {
  const polys = placed.map((p) => p.qPoly);
  // Fast pairwise check before full exact union
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (polygonsOverlapExact(polys[i], polys[j])) return null;
    }
  }
  if (!arePolygonsEdgeConnected(polys)) return null;
  const u = computeExactUnion(polys);
  if (!u.ok) return null;
  if (Math.abs(u.area - targetArea) > 1e-5) return null;
  if (!checkCutAngles45(u.outerNum)) return null;
  const bb = getBoundingBox(u.outerNum);
  const aspect = Math.max(bb.width / Math.max(bb.height, 0.1), bb.height / Math.max(bb.width, 0.1));
  // Center cleanly around (0,0) in half-unit steps
  const sx = Math.round(((bb.minX + bb.maxX) / 2) * 2) / 2;
  const sy = Math.round(((bb.minY + bb.maxY) / 2) * 2) / 2;
  const sxQ: Q2 = { a: BigInt(Math.round(sx * 2)), b: 0n, d: 2n };
  const syQ: Q2 = { a: BigInt(Math.round(sy * 2)), b: 0n, d: 2n };

  return {
    sig: canonicalSilhouetteSignature(u.outerNum),
    vertexCount: u.vertexCount,
    reflexCount: u.reflexCount,
    isConvex: u.isConvex,
    symmetryAxes: countSymmetryAxes(u.outerNum),
    perimeter: u.perimeter,
    area: u.area,
    isOriginalLetter,
    aspect,
    placements: placed.map((p) => {
      const ftx = q2Sub(p.tx, sxQ);
      const fty = q2Sub(p.ty, syQ);
      return {
        pieceId: p.pieceId,
        rot: p.rot,
        flip: p.flip,
        tx: [ftx.a.toString(), ftx.b.toString(), ftx.d.toString()],
        ty: [fty.a.toString(), fty.b.toString(), fty.d.toString()],
      };
    }),
  };
}

function generateCandidatesForLetter(letterId: string, pieces: readonly PieceDef[], needCount: number, seed: number): Candidate[] {
  const rng = mulberry32(seed);
  const targetArea = pieces.reduce((s, p) => s + q2ToNumber(polygonAreaQ2(p.verticesQ2)), 0);
  const posesByPiece = pieces.map((p) => buildPoses(p));
  const seenSigs = new Set<string>();
  const results: Candidate[] = [];

  // 1. Always include the exact original letter partition first!
  const basePlaced: PlacedItem[] = pieces.map((p) => ({
    pieceId: p.id,
    tx: ZERO.x,
    ty: ZERO.y,
    rot: 0,
    flip: false,
    qPoly: transformPolygonQ2(p.verticesQ2, 0, false, ZERO.x, ZERO.y),
    nPoly: p.vertices.map((v) => ({ x: v.x, y: v.y })),
  }));
  const origCand = makeCandidate(basePlaced, targetArea, true);
  if (origCand) {
    seenSigs.add(origCand.sig);
    results.push(origCand);
  }

  // 2. Also include 1-piece / 2-piece exact swaps or clean permutations via guided random assembly
  const sumPerim = pieces.reduce(
    (s, p) =>
      s +
      p.vertices.reduce((ps, a, i) => {
        const b = p.vertices[(i + 1) % p.vertices.length];
        return ps + Math.hypot(b.x - a.x, b.y - a.y);
      }, 0),
    0
  );

  // Pick diverse candidate placements biasing towards HIGH shared edge length (compact shapes!)
  const maxAttempts = 2800;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Shuffle order except fix piece 0 at origin (or rotate piece order occasionally)
    const idxs = pieces.map((_, i) => i);
    for (let i = idxs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [idxs[i], idxs[j]] = [idxs[j], idxs[i]];
    }

    const first = idxs[0];
    const placed: PlacedItem[] = [
      {
        pieceId: pieces[first].id,
        tx: ZERO.x,
        ty: ZERO.y,
        rot: 0,
        flip: false,
        qPoly: transformPolygonQ2(pieces[first].verticesQ2, 0, false, ZERO.x, ZERO.y),
        nPoly: pieces[first].vertices.map((v) => ({ x: v.x, y: v.y })),
      },
    ];

    // Prefer orthogonal-first in early attempts to get super clean convex/symmetric shapes!
    const orthoBias = attempt < 900;
    let ok = true;
    for (let step = 1; step < idxs.length; step++) {
      const pi = idxs[step];
      const poses = posesByPiece[pi];
      // Collect valid non-overlapping placements touching existing pieces
      const options: { item: PlacedItem; score: number }[] = [];
      const seenKey = new Set<string>();

      for (const target of placed) {
        const tEdges = getEdgesN(target.nPoly);
        const tQEdges = target.qPoly.map((a, i) => ({ a, b: target.qPoly[(i + 1) % target.qPoly.length] }));
        for (let ti = 0; ti < tEdges.length; ti++) {
          const te = tEdges[ti];
          const tqe = tQEdges[ti];
          const wantDir = (te.dir + 4) % 8;
          for (const pose of poses) {
            if (orthoBias && pose.rot % 90 !== 0) continue;
            for (let ei = 0; ei < pose.edges.length; ei++) {
              const pe = pose.edges[ei];
              if (pe.dir !== wantDir) continue;
              const pqe = pose.qEdges[ei];
              const sameLen = Math.abs(pe.len - te.len) < 1e-4;
              const cands = sameLen
                ? [{ tx: q2Sub(tqe.b.x, pqe.a.x), ty: q2Sub(tqe.b.y, pqe.a.y) }]
                : [
                    { tx: q2Sub(tqe.b.x, pqe.a.x), ty: q2Sub(tqe.b.y, pqe.a.y) },
                    { tx: q2Sub(tqe.a.x, pqe.b.x), ty: q2Sub(tqe.a.y, pqe.b.y) },
                  ];
              for (const c of cands) {
                const key = `${pose.rot}:${pose.flip ? 1 : 0}:${q2Key(c.tx)}:${q2Key(c.ty)}`;
                if (seenKey.has(key)) continue;
                seenKey.add(key);
                const tnx = q2ToNumber(c.tx);
                const tny = q2ToNumber(c.ty);
                const nPoly = pose.nPoly.map((pt) => ({ x: pt.x + tnx, y: pt.y + tny }));
                let ov = false;
                let shared = 0;
                for (const other of placed) {
                  if (fastOverlap(nPoly, other.nPoly)) {
                    ov = true;
                    break;
                  }
                  shared += fastShared(nPoly, other.nPoly);
                }
                if (ov || shared < 0.45) continue;
                // Compactness bonus: prefer longer shared edges & full-edge match
                const score = shared * (sameLen ? 1.4 : 1.0) + rng() * 0.65;
                options.push({
                  item: {
                    pieceId: pieces[pi].id,
                    tx: c.tx,
                    ty: c.ty,
                    rot: pose.rot,
                    flip: pose.flip,
                    qPoly: pose.qPoly.map((pt) => ptQ2(q2Add(pt.x, c.tx), q2Add(pt.y, c.ty))),
                    nPoly,
                  },
                  score,
                });
              }
            }
          }
        }
      }

      if (options.length === 0) {
        ok = false;
        break;
      }
      options.sort((a, b) => b.score - a.score);
      // Pick from top-K compact options with mild randomness for huge variety
      const topK = Math.min(options.length, attempt % 3 === 0 ? 6 : 12);
      const chosen = options[Math.floor(rng() * topK)].item;
      placed.push(chosen);
    }

    if (!ok) continue;

    // Quick perimeter reject for super spindly shapes
    let totalShared = 0;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        totalShared += fastShared(placed[i].nPoly, placed[j].nPoly);
      }
    }
    const estPerim = sumPerim - 2 * totalShared;
    if (estPerim > sumPerim * 0.85) continue;

    const cand = makeCandidate(placed, targetArea, false);
    if (!cand) continue;
    if (cand.aspect > 3.2) continue;
    if (seenSigs.has(cand.sig)) continue;
    seenSigs.add(cand.sig);
    results.push(cand);

    // Stop early if we already have plenty of convex, symmetric, and concave shapes!
    const convexC = results.filter((r) => r.isConvex).length;
    const symC = results.filter((r) => r.symmetryAxes >= 1).length;
    const concC = results.filter((r) => r.reflexCount >= 2).length;
    if (results.length >= 260 && convexC >= 5 && symC >= 8 && concC >= 40 && needCount <= 12) {
      break;
    }
  }

  return results;
}

const NAMES_KOLAY = ['Blok', 'Kama Taş', 'Prizma', 'Üçgen Kaya', 'Plaka', 'Tablet', 'Bina', 'Kalkan'];
const NAMES_ORTA = ['Sütun', 'Kule', 'Taç', 'Gemi', 'Köprü', 'Kürsü', 'Çatı', 'Anıt'];
const NAMES_ZOR = ['Çapa', 'Basamak', 'Burç', 'Kayaç', 'Kırlangıç', 'Kancalı', 'Kale', 'Dirsek'];
const NAMES_UZMAN = ['Labirent', 'Gölge', 'Bilmece', 'Sarmal', 'Düğüm', 'Şahin'];
const NAMES_EFSANE = ['Zirve', 'Mühür', 'Taht', 'Ustalık', 'Efsane'];

interface OutputPuzzle {
  id: string;
  letterId: string;
  index: number;
  name: string;
  difficulty: 'kolay' | 'orta' | 'zor' | 'uzman' | 'efsane';
  hideInnerGrid: boolean;
  note: string;
  placements: Candidate['placements'];
}

function selectPuzzlesForSet(
  letterId: string,
  candidates: Candidate[],
  includeEfsane: boolean,
  efsaneId?: string
): { letterPuzzles: OutputPuzzle[]; efsanePuzzle?: OutputPuzzle; stats: Record<string, number> } {
  const used = new Set<string>();
  const take = (pred: (c: Candidate) => boolean, sortFn: (a: Candidate, b: Candidate) => number): Candidate | undefined => {
    const match = candidates.filter((c) => !used.has(c.sig) && pred(c)).sort(sortFn)[0];
    if (match) used.add(match.sig);
    return match;
  };

  // Pick 3 KOLAY (prefer strictly convex, fewest vertices, lowest perimeter)
  const kolay: Candidate[] = [];
  for (let i = 0; i < 3; i++) {
    const pick =
      take(
        (c) => c.isConvex && !c.isOriginalLetter,
        (a, b) => a.vertexCount - b.vertexCount || a.perimeter - b.perimeter
      ) ??
      take(
        (c) => !c.isOriginalLetter && c.reflexCount <= 1,
        (a, b) => a.reflexCount - b.reflexCount || a.vertexCount - b.vertexCount || a.perimeter - b.perimeter
      ) ??
      take(
        (c) => !c.isOriginalLetter,
        (a, b) => a.reflexCount - b.reflexCount || a.vertexCount - b.vertexCount || a.perimeter - b.perimeter
      );
    if (pick) kolay.push(pick);
  }

  // Pick 3 ORTA (always include original letter first, then symmetric shapes, else balanced compact shapes)
  const orta: Candidate[] = [];
  const orig = take((c) => c.isOriginalLetter, (a, b) => a.perimeter - b.perimeter);
  if (orig) orta.push(orig);
  while (orta.length < 3) {
    const pick =
      take(
        (c) => c.symmetryAxes >= 1,
        (a, b) => b.symmetryAxes - a.symmetryAxes || a.vertexCount - b.vertexCount || a.perimeter - b.perimeter
      ) ??
      take(
        (c) => c.reflexCount >= 1 && c.reflexCount <= 3,
        (a, b) => Math.abs(a.vertexCount - 8) - Math.abs(b.vertexCount - 8) || a.perimeter - b.perimeter
      ) ??
      take(() => true, (a, b) => a.perimeter - b.perimeter);
    if (!pick) break;
    orta.push(pick);
  }

  // Pick 3 ZOR (concave / indented, mid-complexity)
  const zor: Candidate[] = [];
  for (let i = 0; i < 3; i++) {
    const pick =
      take(
        (c) => c.reflexCount >= 2 && c.vertexCount >= 7 && c.vertexCount <= 12,
        (a, b) => b.reflexCount - a.reflexCount || a.perimeter - b.perimeter
      ) ??
      take(
        (c) => c.reflexCount >= 1,
        (a, b) => b.reflexCount - a.reflexCount || b.vertexCount - a.vertexCount
      ) ??
      take(() => true, (a, b) => b.vertexCount - a.vertexCount);
    if (pick) zor.push(pick);
  }

  // Pick 2 UZMAN (most indented, highest vertex count, boundary-hiding)
  const uzman: Candidate[] = [];
  for (let i = 0; i < 2; i++) {
    const pick =
      take(
        (c) => c.reflexCount >= 3,
        (a, b) => b.reflexCount - a.reflexCount || b.vertexCount - a.vertexCount || b.perimeter - a.perimeter
      ) ??
      take(
        (c) => c.reflexCount >= 2,
        (a, b) => b.reflexCount - a.reflexCount || b.vertexCount - a.vertexCount
      ) ??
      take(() => true, (a, b) => b.vertexCount - a.vertexCount);
    if (pick) uzman.push(pick);
  }

  // Pick 1 EFSANE final (most complex, highest concavity + vertex count, strictly distinct!)
  let efsane: Candidate | undefined;
  if (includeEfsane) {
    efsane =
      take(
        (c) => c.reflexCount >= 3,
        (a, b) => (b.reflexCount * 2 + b.vertexCount) - (a.reflexCount * 2 + a.vertexCount)
      ) ??
      take(() => true, (a, b) => (b.reflexCount * 2 + b.vertexCount) - (a.reflexCount * 2 + a.vertexCount));
  }

  const hash = letterId.charCodeAt(0);
  const mkNote = (c: Candidate, diff: string) =>
    c.isOriginalLetter
      ? `Parçaların kesildiği özgün ${letterId} harfi silueti.`
      : diff === 'kolay'
        ? c.isConvex
          ? `${c.vertexCount} köşeli dışbükey siluet.`
          : `${c.vertexCount} köşeli, sade dış hatlı siluet.`
        : diff === 'orta'
          ? c.symmetryAxes > 0
            ? `${c.symmetryAxes} simetri eksenli dengeli biçim.`
            : `${c.vertexCount} köşeli dengeli siluet.`
          : diff === 'zor'
            ? `${c.reflexCount} girintili, ${c.vertexCount} köşeli biçim.`
            : `İç ızgarasız, ${c.reflexCount} girintili ve ${c.vertexCount} köşeli ustalık silueti.`;

  const letterPuzzles: OutputPuzzle[] = [];
  let idx = 1;
  kolay.forEach((c, i) => {
    letterPuzzles.push({
      id: `${letterId}-${String(idx).padStart(2, '0')}`,
      letterId,
      index: idx++,
      name: NAMES_KOLAY[(hash + i) % NAMES_KOLAY.length],
      difficulty: 'kolay',
      hideInnerGrid: false,
      note: mkNote(c, 'kolay'),
      placements: c.placements,
    });
  });
  orta.forEach((c, i) => {
    letterPuzzles.push({
      id: `${letterId}-${String(idx).padStart(2, '0')}`,
      letterId,
      index: idx++,
      name: c.isOriginalLetter ? `${letterId} Harfi` : NAMES_ORTA[(hash + i) % NAMES_ORTA.length],
      difficulty: 'orta',
      hideInnerGrid: false,
      note: mkNote(c, 'orta'),
      placements: c.placements,
    });
  });
  zor.forEach((c, i) => {
    letterPuzzles.push({
      id: `${letterId}-${String(idx).padStart(2, '0')}`,
      letterId,
      index: idx++,
      name: NAMES_ZOR[(hash + i) % NAMES_ZOR.length],
      difficulty: 'zor',
      hideInnerGrid: false,
      note: mkNote(c, 'zor'),
      placements: c.placements,
    });
  });
  uzman.forEach((c, i) => {
    letterPuzzles.push({
      id: `${letterId}-${String(idx).padStart(2, '0')}`,
      letterId,
      index: idx++,
      name: NAMES_UZMAN[(hash + i) % NAMES_UZMAN.length],
      difficulty: 'uzman',
      hideInnerGrid: true,
      note: mkNote(c, 'uzman'),
      placements: c.placements,
    });
  });

  const efsanePuzzle: OutputPuzzle | undefined =
    efsane && efsaneId
      ? {
          id: `${efsaneId}-01`,
          letterId: efsaneId,
          index: 1,
          name: `${efsaneId.replace('FINAL_', '').split('').join('–')} ${NAMES_EFSANE[hash % NAMES_EFSANE.length]}`,
          difficulty: 'efsane',
          hideInnerGrid: true,
          note: `${letterId} parçalarıyla oluşturulan ${efsane.reflexCount} girintili, ${efsane.vertexCount} köşeli Efsane final.`,
          placements: efsane.placements,
        }
      : undefined;

  return {
    letterPuzzles,
    efsanePuzzle,
    stats: {
      totalFound: candidates.length,
      convexFound: candidates.filter((c) => c.isConvex).length,
      symFound: candidates.filter((c) => c.symmetryAxes >= 1).length,
      kolay: kolay.length,
      kolayConvex: kolay.filter((c) => c.isConvex).length,
      orta: orta.length,
      ortaSym: orta.filter((c) => c.symmetryAxes >= 1).length,
      zor: zor.length,
      uzman: uzman.length,
      efsane: efsanePuzzle ? 1 : 0,
    },
  };
}

// Execute generation for all 13 remaining letters + 7 Efsane finals!
const finalBySecondLetter = new Map<string, string>();
for (const entry of LETTER_CURRICULUM) {
  if (entry.isFinal && entry.finalPair) {
    finalBySecondLetter.set(entry.finalPair[1], entry.id);
  }
}

const outLetters: Record<string, OutputPuzzle[]> = {};
const outFinals: Record<string, OutputPuzzle> = {};
const summaryTable: Record<string, unknown>[] = [];

const tStart = Date.now();
for (const lid of ['L', 'F', 'E', 'H', 'N', 'Z', 'A', 'K', 'X', 'M', 'W', 'V', 'Y']) {
  const pieces = LETTER_PIECES[lid];
  const efsaneId = finalBySecondLetter.get(lid);
  const seed = lid.charCodeAt(0) * 1009 + 77;
  const s0 = Date.now();
  const cands = generateCandidatesForLetter(lid, pieces, efsaneId ? 12 : 11, seed);
  const picked = selectPuzzlesForSet(lid, cands, Boolean(efsaneId), efsaneId);
  outLetters[lid] = picked.letterPuzzles;
  if (picked.efsanePuzzle && efsaneId) {
    outFinals[efsaneId] = picked.efsanePuzzle;
  }
  summaryTable.push({
    Harf: lid,
    Sure_ms: Date.now() - s0,
    Bulunan: picked.stats.totalFound,
    Disbukey: picked.stats.convexFound,
    Simetrik: picked.stats.symFound,
    K: `${picked.stats.kolay} (${picked.stats.kolayConvex}d)`,
    O: `${picked.stats.orta} (${picked.stats.ortaSym}s)`,
    Z: picked.stats.zor,
    U: picked.stats.uzman,
    Final: efsaneId ? picked.stats.efsane : '-',
  });
}

// Keep verified T_PUZZLES exported cleanly via puzzlesT.ts (not duplicated here)
void T_PIECES;
void T_PUZZLES;

const payload = {
  generatedAt: new Date().toISOString(),
  letters: outLetters,
  finals: outFinals,
};

fs.writeFileSync('src/game/generatedPuzzles.json', JSON.stringify(payload, null, 2), 'utf8');
console.log(`Generated in ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
console.table(summaryTable);
const totalOther = Object.values(outLetters).reduce((s, arr) => s + arr.length, 0);
const totalFinals = Object.keys(outFinals).length;
console.log(`TOTAL: T(11) + other(${totalOther}) + finals(${totalFinals}) = ${11 + totalOther + totalFinals}`);
