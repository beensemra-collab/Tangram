import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePolygonsEdgeConnected,
  canonicalSilhouetteSignature,
  checkCutAngles45,
  computeExactUnion,
  countSymmetryAxes,
  polygonAreaQ2,
  polygonsOverlapExact,
  transformPolygonQ2,
} from './geometry';
import { LETTER_PIECES, getLetterPiecesById } from './letterPieces';
import { LETTER_CURRICULUM } from './pieces';
import { getAllPuzzlesFlat, getPieceMapForPuzzle, getPuzzlesForId, TOTAL_PUZZLE_COUNT } from './allPuzzles';
import { evaluateCoverage } from './coverage';
import { q2ToNumber } from './qsqrt2';

test('All 14 letters have exact 0/45/90/135 degree gapless, overlap-free, hole-free base partitions', () => {
  const letters = LETTER_CURRICULUM.filter((e) => !e.isFinal);
  assert.equal(letters.length, 14);
  for (const entry of letters) {
    const pieces = LETTER_PIECES[entry.id];
    assert.ok(pieces && pieces.length >= 4 && pieces.length <= 6, `${entry.id}: piece count must be 4..6`);
    const polys = pieces.map((p) => p.verticesQ2);
    for (const p of pieces) {
      assert.equal(checkCutAngles45(p.vertices), true, `${entry.id}/${p.id}: invalid edge angle`);
    }
    for (let i = 0; i < polys.length; i++) {
      for (let j = i + 1; j < polys.length; j++) {
        assert.equal(polygonsOverlapExact(polys[i], polys[j]), false, `${entry.id}: base overlap ${i}-${j}`);
      }
    }
    assert.equal(arePolygonsEdgeConnected(polys), true, `${entry.id}: base not connected`);
    const u = computeExactUnion(polys);
    assert.equal(u.ok, true, `${entry.id}: base union failed (${u.reason})`);
    assert.equal(u.holeCount, 0, `${entry.id}: base has holes`);
  }
});

test('Total curriculum contains 14×11 = 154 letter puzzles + 7 Efsane finals = 161 verified puzzles', () => {
  const all = getAllPuzzlesFlat();
  assert.equal(all.length, TOTAL_PUZZLE_COUNT);
  assert.equal(all.length, 161);

  for (const entry of LETTER_CURRICULUM) {
    const list = getPuzzlesForId(entry.id);
    if (entry.isFinal) {
      assert.equal(list.length, 1, `${entry.id}: must have 1 Efsane final`);
      assert.equal(list[0].difficulty, 'efsane');
      // Verify final uses the second letter's pieces of its pair!
      const second = entry.finalPair![1];
      const expectedPieces = LETTER_PIECES[second].map((p) => p.id).sort();
      assert.deepEqual([...list[0].pieceIds].sort(), expectedPieces, `${entry.id}: must use ${second} pieces`);
    } else {
      assert.equal(list.length, 11, `${entry.id}: must have 11 puzzles`);
      const byDiff = list.reduce<Record<string, number>>((acc, p) => {
        acc[p.difficulty] = (acc[p.difficulty] ?? 0) + 1;
        return acc;
      }, {});
      assert.deepEqual(byDiff, { kolay: 3, orta: 3, zor: 3, uzman: 2 }, `${entry.id}: bad difficulty split`);
    }
  }
});

test('All 161 puzzles pass exact Q(sqrt(2)) solvability, connectivity, hole-free, angle, and area invariants', () => {
  const all = getAllPuzzlesFlat();
  for (const puzzle of all) {
    const pieceMap = getPieceMapForPuzzle(puzzle.letterId);
    const expectedArea = getLetterPiecesById(puzzle.letterId).reduce(
      (s, p) => s + q2ToNumber(polygonAreaQ2(p.verticesQ2)),
      0
    );

    assert.equal(puzzle.solution.length, Object.keys(pieceMap).length, `${puzzle.id}: piece count mismatch`);
    const placedPolys = puzzle.solution.map((s) => {
      assert.equal(s.rotation % 45, 0, `${puzzle.id}/${s.pieceId}: rotation must be multiple of 45°`);
      assert.ok(s.tx && s.ty, `${puzzle.id}/${s.pieceId}: exact Q(sqrt(2)) coords required`);
      return transformPolygonQ2(
        pieceMap[s.pieceId].verticesQ2,
        s.rotation,
        s.flipped,
        s.tx!,
        s.ty!
      );
    });

    for (let i = 0; i < placedPolys.length; i++) {
      for (let j = i + 1; j < placedPolys.length; j++) {
        assert.equal(
          polygonsOverlapExact(placedPolys[i], placedPolys[j]),
          false,
          `${puzzle.id}: pieces overlap (${puzzle.solution[i].pieceId}-${puzzle.solution[j].pieceId})`
        );
      }
    }

    assert.equal(arePolygonsEdgeConnected(placedPolys), true, `${puzzle.id}: disconnected`);
    const union = computeExactUnion(placedPolys);
    assert.equal(union.ok, true, `${puzzle.id}: union invalid (${union.reason})`);
    assert.equal(union.holeCount, 0, `${puzzle.id}: has holes`);
    assert.equal(union.hasPinchVertex, false, `${puzzle.id}: has pinch vertex`);
    assert.ok(Math.abs(union.area - expectedArea) < 1e-5, `${puzzle.id}: area ${union.area} !== ${expectedArea}`);
    assert.equal(checkCutAngles45(union.outerNum), true, `${puzzle.id}: invalid edge angle`);
    assert.equal(puzzle.symmetryAxes, countSymmetryAxes(union.outerNum), `${puzzle.id}: symmetry mismatch`);
  }
});

test('No two puzzles sharing the same letter piece set (including Efsane finals) are rotations or reflections', () => {
  const letters = LETTER_CURRICULUM.filter((e) => !e.isFinal);
  for (const letterEntry of letters) {
    const puzzles = [...getPuzzlesForId(letterEntry.id)];
    // Also include Efsane final that uses this letter's pieces!
    const finalEntry = LETTER_CURRICULUM.find(
      (e) => e.isFinal && e.finalPair && e.finalPair[1] === letterEntry.id
    );
    if (finalEntry) {
      puzzles.push(...getPuzzlesForId(finalEntry.id));
    }
    const seen = new Map<string, string>();
    for (const p of puzzles) {
      const sig = canonicalSilhouetteSignature(p.silhouette);
      const prev = seen.get(sig);
      assert.equal(prev, undefined, `${p.id} is congruent (rotation/reflection) to ${prev}`);
      seen.set(sig, p.id);
    }
  }
});

test('Area-based win checker accepts exact solution on all 161 puzzles (>=98% fill, <2% overflow)', () => {
  const all = getAllPuzzlesFlat();
  for (const puzzle of all) {
    const pieceMap = getPieceMapForPuzzle(puzzle.letterId);
    const exact = evaluateCoverage(puzzle.silhouette, puzzle.solution, 96, pieceMap);
    assert.equal(
      exact.solved,
      true,
      `${puzzle.id}: exact solution failed coverage check (cov=${exact.coverage.toFixed(4)}, ovf=${exact.overflow.toFixed(4)})`
    );
    const partial = evaluateCoverage(puzzle.silhouette, puzzle.solution.slice(0, -1), 72, pieceMap);
    assert.equal(partial.solved, false, `${puzzle.id}: missing piece must not solve`);
  }
});
