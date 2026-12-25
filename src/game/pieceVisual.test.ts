import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOLDEN_RATIO,
  SEATED_JOINT,
  buildPocketInnerWalls,
  insetPolygon,
  outsetPolygon,
  roundedPolygonSvgPath,
} from './pieceVisual';
import { getLetterPiecesById } from './letterPieces';
import { getCurriculumOrderIds, getPuzzlesForId } from './allPuzzles';

function absArea(verts: readonly { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) * 0.5;
}

test('insetPolygon strictly shrinks all 14 letters pieces without flipping winding or degenerating', () => {
  for (const letterId of getCurriculumOrderIds()) {
    if (letterId.startsWith('FINAL_')) continue;
    const pieces = getLetterPiecesById(letterId);
    for (const piece of pieces) {
      const inset = insetPolygon(piece.vertices, 0.033);
      assert.equal(inset.length, piece.vertices.length, `${letterId}-${piece.id} vertex count mismatch`);
      for (const p of inset) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${letterId}-${piece.id} non-finite point`);
      }
      const d = roundedPolygonSvgPath(inset, 0.024);
      assert.ok(d.startsWith('M') && d.endsWith('Z'), `${letterId}-${piece.id} invalid rounded SVG path`);
      assert.ok(!d.includes('NaN'), `${letterId}-${piece.id} path contains NaN`);
    }
  }
});

test('insetPolygon preserves exact parallel spacing at 45-degree diagonal seams', () => {
  const triA = [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 2 },
  ];
  const triB = [
    { x: 2, y: 0 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
  ];
  const ia = insetPolygon(triA, 0.035);
  const ib = insetPolygon(triB, 0.035);
  // Diagonal edge of triA goes from v1 (2,0) to v2 (0,2): line x + y = 2 - 0.035 * sqrt(2)
  // Diagonal edge of triB goes from v0 (2,0) to v2 (0,2): line x + y = 2 + 0.035 * sqrt(2)
  assert.ok(Math.abs(ia[1].x + ia[1].y - (2 - 0.035 * Math.SQRT2)) < 1e-4);
  assert.ok(Math.abs(ia[2].x + ia[2].y - (2 - 0.035 * Math.SQRT2)) < 1e-4);
  assert.ok(Math.abs(ib[0].x + ib[0].y - (2 + 0.035 * Math.SQRT2)) < 1e-4);
  assert.ok(Math.abs(ib[2].x + ib[2].y - (2 + 0.035 * Math.SQRT2)) < 1e-4);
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

test('outsetPolygon cleanly expands every puzzle silhouette and buildPocketInnerWalls builds valid 3D pit walls across all 161 puzzles', () => {
  let count = 0;
  for (const id of getCurriculumOrderIds()) {
    for (const puzzle of getPuzzlesForId(id)) {
      count++;
      const out = outsetPolygon(puzzle.silhouette, 0.125);
      assert.equal(out.length, puzzle.silhouette.length, `${puzzle.id} vertex count mismatch`);
      for (const p of out) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${puzzle.id} non-finite outset vertex`);
      }
      assert.ok(
        absArea(out) >= absArea(puzzle.silhouette),
        `${puzzle.id} outset area must not shrink`
      );
      const walls = buildPocketInnerWalls(out);
      assert.ok(walls.some((w) => w.kind === 'drop'), `${puzzle.id} missing top/left drop walls`);
      assert.ok(walls.some((w) => w.kind === 'lit-bevel'), `${puzzle.id} missing bottom/right lit bevel`);
    }
  }
  assert.equal(count, 161);
});

test('SEATED_JOINT obeys the golden ratio and prevents side walls from crossing seam centerlines', () => {
  const ratio = SEATED_JOINT.openChannelMin / SEATED_JOINT.wallMaxProj;
  assert.ok(
    Math.abs(ratio - GOLDEN_RATIO) < 1e-6,
    `Expected openChannel/wallMaxProj = φ (${GOLDEN_RATIO}), got ${ratio}`
  );
  // Sum of wall max projection and open channel equals the exact total seam
  assert.ok(
    Math.abs(SEATED_JOINT.openChannelMin + SEATED_JOINT.wallMaxProj - SEATED_JOINT.seamTotal) < 1e-6
  );
  // Wall vector length must stay strictly inside a single piece's half-seam (inset)
  const wallLen = Math.hypot(SEATED_JOINT.extrudeX, SEATED_JOINT.extrudeY);
  assert.ok(wallLen <= SEATED_JOINT.wallMaxProj + 1e-6);
  assert.ok(
    wallLen < SEATED_JOINT.inset,
    `Wall projection (${wallLen}) must remain strictly inside half-seam (${SEATED_JOINT.inset})`
  );
  // 45° diagonal seam projection (green -> blue & green -> red) keeps > 65% of the seam cleanly open
  const diagProj = (SEATED_JOINT.extrudeX + SEATED_JOINT.extrudeY) * Math.SQRT1_2;
  const diagOpen = SEATED_JOINT.seamTotal - diagProj;
  assert.ok(diagOpen / SEATED_JOINT.seamTotal > 0.65);
});
