import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePolygonsEdgeConnected,
  canonicalSilhouetteSignature,
  checkCutAngles45,
  computeExactUnion,
  countSymmetryAxes,
  polygonsOverlapExact,
  transformPolygonQ2,
} from './geometry';
import { T_PIECES, T_PIECES_MAP, T_TOTAL_AREA } from './pieces';
import { T_PUZZLES } from './puzzlesT';
import { evaluateCoverage } from './coverage';
import { polygonAreaQ2 } from './geometry';
import { q2ToNumber } from './qsqrt2';
import { computeStarsForHints, recordPuzzleSolved } from './storage';

test('T pieces A, B, C, D match exact requested coordinates, angles, and area 6.0', () => {
  assert.equal(T_PIECES.length, 4);
  const expected: Record<string, [number, number][]> = {
    A: [[0, 0], [1.5, 0], [0.5, 1], [0, 1]],
    B: [[3, 0], [3, 1], [2, 1]],
    C: [[1, 2], [2, 1], [2, 4], [1, 4]],
    D: [[1.5, 0], [3, 0], [1, 2], [1, 1], [0.5, 1]],
  };

  let totalArea = 0;
  for (const p of T_PIECES) {
    assert.deepEqual(
      p.vertices.map((v) => [v.x, v.y]),
      expected[p.id],
      `Piece ${p.id} vertices mismatch`
    );
    assert.equal(checkCutAngles45(p.vertices), true, `Piece ${p.id} must only use 0°/45°/90°/135° edges`);
    totalArea += q2ToNumber(polygonAreaQ2(p.verticesQ2));
  }
  assert.ok(Math.abs(totalArea - T_TOTAL_AREA) < 1e-9, `Expected total area 6.0, got ${totalArea}`);

  // Original T partition itself must be overlap-free, connected, hole-free
  const basePolys = T_PIECES.map((p) => p.verticesQ2);
  for (let i = 0; i < basePolys.length; i++) {
    for (let j = i + 1; j < basePolys.length; j++) {
      assert.equal(polygonsOverlapExact(basePolys[i], basePolys[j]), false, `Base T overlap ${i}-${j}`);
    }
  }
  assert.equal(arePolygonsEdgeConnected(basePolys), true, 'Base T must be edge-connected');
  const union = computeExactUnion(basePolys);
  assert.equal(union.ok, true, `Base T union failed: ${union.reason}`);
  assert.equal(union.holeCount, 0);
  assert.ok(Math.abs(union.area - 6) < 1e-9);
});

test('T puzzle set has exact counts: 3 Kolay, 3 Orta, 3 Zor, 2 Uzman (11 total)', () => {
  assert.equal(T_PUZZLES.length, 11);
  const byDiff = T_PUZZLES.reduce<Record<string, number>>((acc, p) => {
    acc[p.difficulty] = (acc[p.difficulty] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(byDiff, { kolay: 3, orta: 3, zor: 3, uzman: 2 });
});

test('Every T puzzle is mathematically solvable, non-overlapping, edge-connected, hole-free, and angle-clean', () => {
  for (const puzzle of T_PUZZLES) {
    assert.equal(puzzle.solution.length, 4, `${puzzle.id}: must place all 4 pieces`);
    const ids = puzzle.solution.map((s) => s.pieceId).sort();
    assert.deepEqual(ids, ['A', 'B', 'C', 'D'], `${puzzle.id}: must use A,B,C,D exactly once`);

    const placedPolys = puzzle.solution.map((s) => {
      assert.equal(s.rotation % 45, 0, `${puzzle.id}/${s.pieceId}: rotation must be multiple of 45°`);
      assert.ok(s.tx && s.ty, `${puzzle.id}/${s.pieceId}: exact Q(sqrt(2)) coordinates required`);
      return transformPolygonQ2(
        T_PIECES_MAP[s.pieceId].verticesQ2,
        s.rotation,
        s.flipped,
        s.tx!,
        s.ty!
      );
    });

    // 1. Pairwise zero overlap (exact Q(sqrt(2)))
    for (let i = 0; i < placedPolys.length; i++) {
      for (let j = i + 1; j < placedPolys.length; j++) {
        assert.equal(
          polygonsOverlapExact(placedPolys[i], placedPolys[j]),
          false,
          `${puzzle.id}: pieces ${puzzle.solution[i].pieceId} and ${puzzle.solution[j].pieceId} overlap!`
        );
      }
    }

    // 2. Single edge-sharing connected component
    assert.equal(
      arePolygonsEdgeConnected(placedPolys),
      true,
      `${puzzle.id}: pieces are not edge-connected as a single component`
    );

    // 3. Exact union: single outer ring, zero holes, no pinch vertex
    const union = computeExactUnion(placedPolys);
    assert.equal(union.ok, true, `${puzzle.id}: union invalid (${union.reason})`);
    assert.equal(union.holeCount, 0, `${puzzle.id}: silhouette has holes`);
    assert.equal(union.hasPinchVertex, false, `${puzzle.id}: silhouette has pinch vertex`);

    // 4. Area invariant (always 6.0)
    assert.ok(Math.abs(union.area - T_TOTAL_AREA) < 1e-6, `${puzzle.id}: area ${union.area} !== 6.0`);
    assert.ok(Math.abs(puzzle.area - T_TOTAL_AREA) < 1e-6, `${puzzle.id}: stored area !== 6.0`);

    // 5. All outer edges strictly 0°/45°/90°/135°
    assert.equal(checkCutAngles45(union.outerNum), true, `${puzzle.id}: invalid edge angle`);

    // 6. Mathematical metadata matches exact recomputed geometry
    assert.equal(puzzle.symmetryAxes, countSymmetryAxes(union.outerNum), `${puzzle.id}: symmetry axes mismatch`);
    assert.ok(Math.abs(puzzle.perimeter - union.perimeter) < 1e-5, `${puzzle.id}: perimeter mismatch`);

    // 7. Difficulty criteria match geometry
    if (puzzle.difficulty === 'kolay') {
      assert.equal(union.isConvex, true, `${puzzle.id} (Kolay) must be convex`);
      assert.ok(union.vertexCount <= 6, `${puzzle.id} (Kolay) should have few vertices`);
    } else if (puzzle.difficulty === 'orta') {
      assert.ok(puzzle.symmetryAxes >= 1, `${puzzle.id} (Orta) must be symmetric`);
    } else if (puzzle.difficulty === 'zor') {
      assert.ok(union.reflexCount >= 1, `${puzzle.id} (Zor) must be concave/indented`);
    } else if (puzzle.difficulty === 'uzman') {
      assert.ok(union.reflexCount >= 2, `${puzzle.id} (Uzman) must be strongly indented`);
      assert.equal(puzzle.hideInnerGrid, true, `${puzzle.id} (Uzman) should hide inner grid`);
    }
  }
});

test('No two T puzzles are rotations or mirror reflections of each other', () => {
  const seen = new Map<string, string>();
  for (const puzzle of T_PUZZLES) {
    const sig = canonicalSilhouetteSignature(puzzle.silhouette);
    assert.ok(sig.length > 0, `${puzzle.id}: empty signature`);
    const prev = seen.get(sig);
    assert.equal(
      prev,
      undefined,
      `${puzzle.id} is congruent (rotation/reflection) to ${prev}`
    );
    seen.set(sig, puzzle.id);
  }
});

test('Area-based win checker accepts exact solution (>=98% fill, <2% overflow) and rejects invalid states', () => {
  for (const puzzle of T_PUZZLES) {
    const exactReport = evaluateCoverage(puzzle.silhouette, puzzle.solution, 120);
    assert.equal(
      exactReport.solved,
      true,
      `${puzzle.id}: exact solution failed coverage check (cov=${exactReport.coverage.toFixed(4)}, ovf=${exactReport.overflow.toFixed(4)})`
    );
    assert.ok(exactReport.coverage >= 0.98);
    assert.ok(exactReport.overflow < 0.02);

    // Slight shift (~1% of area) should still be accepted
    const shifted = puzzle.solution.map((s) => ({ ...s, x: s.x + 0.008, y: s.y - 0.006 }));
    const shiftedReport = evaluateCoverage(puzzle.silhouette, shifted, 120);
    assert.equal(shiftedReport.solved, true, `${puzzle.id}: tiny shift should still pass 98%/2% tolerance (cov=${shiftedReport.coverage.toFixed(4)}, ovf=${shiftedReport.overflow.toFixed(4)})`);

    // Missing one piece must FAIL
    const partial = puzzle.solution.slice(0, 3);
    const partialReport = evaluateCoverage(puzzle.silhouette, partial, 100);
    assert.equal(partialReport.solved, false, `${puzzle.id}: missing piece must not solve`);

    // Large displacement must FAIL
    const displaced = puzzle.solution.map((s, idx) => (idx === 0 ? { ...s, x: s.x + 2.5 } : s));
    const displacedReport = evaluateCoverage(puzzle.silhouette, displaced, 100);
    assert.equal(displacedReport.solved, false, `${puzzle.id}: displaced piece must not solve`);
  }

  // Symmetric puzzles (e.g. T-04 T Harfi) must also accept a mirrored alternative solution!
  const t04 = T_PUZZLES.find((p) => p.id === 'T-04')!;
  const mirroredSolution = t04.solution.map((s) => ({
    ...s,
    x: -s.x,
    rotation: (360 - s.rotation) % 360,
    flipped: !s.flipped,
  }));
  const mirrorReport = evaluateCoverage(t04.silhouette, mirroredSolution, 120);
  assert.equal(mirrorReport.solved, true, `T-04 mirrored solution must be accepted (cov=${mirrorReport.coverage.toFixed(4)}, ovf=${mirrorReport.overflow.toFixed(4)})`);
});

test('Star scoring and sequential unlocking work correctly', () => {
  assert.equal(computeStarsForHints(0), 3);
  assert.equal(computeStarsForHints(1), 2);
  assert.equal(computeStarsForHints(2), 1);
  assert.equal(computeStarsForHints(4), 1);

  const init = {
    starsByPuzzle: {},
    unlockedByLetter: { T: 1 },
    theme: 'light' as const,
    soundEnabled: true,
    woodTheme: 'walnut' as const,
    materialPalette: 'natural' as const,
    soundProfile: 'wood' as const,
  };
  const r1 = recordPuzzleSolved(init, 'T', 'T-01', 1, 11, 0);
  assert.equal(r1.earnedStars, 3);
  assert.equal(r1.next.starsByPuzzle['T-01'], 3);
  assert.equal(r1.next.unlockedByLetter['T'], 2);

  // Re-solving with worse hints keeps best star count
  const r2 = recordPuzzleSolved(r1.next, 'T', 'T-01', 1, 11, 2);
  assert.equal(r2.earnedStars, 1);
  assert.equal(r2.next.starsByPuzzle['T-01'], 3);
  assert.equal(r2.isNewBest, false);
});
