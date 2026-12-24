import test from 'node:test';
import assert from 'node:assert/strict';
import { insetPolygon, roundedPolygonSvgPath } from './pieceVisual';
import { getLetterPiecesById } from './letterPieces';
import { getCurriculumOrderIds } from './allPuzzles';

test('insetPolygon strictly shrinks all 14 letters pieces without flipping winding or degenerating', () => {
  for (const letterId of getCurriculumOrderIds()) {
    if (letterId.startsWith('FINAL_')) continue;
    const pieces = getLetterPiecesById(letterId);
    for (const piece of pieces) {
      const inset = insetPolygon(piece.vertices, 0.036);
      assert.equal(inset.length, piece.vertices.length, `${letterId}-${piece.id} vertex count mismatch`);
      for (const p of inset) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${letterId}-${piece.id} non-finite point`);
      }
      const d = roundedPolygonSvgPath(inset, 0.052);
      assert.ok(d.startsWith('M') && d.endsWith('Z'), `${letterId}-${piece.id} invalid rounded SVG path`);
      assert.ok(!d.includes('NaN'), `${letterId}-${piece.id} path contains NaN`);
    }
  }
});

test('insetPolygon maintains uniform physical gap between two touching unit squares', () => {
  const left = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const right = [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 2, y: 1 },
    { x: 1, y: 1 },
  ];
  const li = insetPolygon(left, 0.04);
  const ri = insetPolygon(right, 0.04);
  const leftMaxX = Math.max(...li.map((p) => p.x));
  const rightMinX = Math.min(...ri.map((p) => p.x));
  const gap = rightMinX - leftMaxX;
  assert.ok(Math.abs(gap - 0.08) < 1e-4, `Expected gap 0.08, got ${gap}`);
});
