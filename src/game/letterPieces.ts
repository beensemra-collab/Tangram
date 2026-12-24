import { PieceDef, Point2D } from './geometry';
import { ptQ2FromNumbers } from './qsqrt2';
import { LetterEntry, T_PIECES } from './pieces';

function makePiece(
  id: string,
  label: string,
  coords: readonly (readonly [number, number])[],
  toneIndex: number
): PieceDef {
  const vertices: Point2D[] = coords.map(([x, y]) => ({ x, y }));
  const verticesQ2 = coords.map(([x, y]) => ptQ2FromNumbers(x, y));
  return { id, label, vertices, verticesQ2, toneIndex };
}

/**
 * Exact 0°/45°/90°/135° gapless, overlap-free partitions for all 14 letters.
 * Each letter has 4–6 pieces. All coordinates lie in Z/2 (exact in Q(sqrt(2))).
 * T uses the exact user-specified coordinates.
 */
export const LETTER_PIECES: Readonly<Record<string, readonly PieceDef[]>> = {
  // T (4 pieces, area 6.0) — exact user spec
  T: T_PIECES,

  // L (4 pieces, area 6.0) — stem x=0..1 y=0..4, foot x=1..3 y=3..4
  L: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1, 1.5], [0, 2.5]], 0),
    makePiece('B', 'B', [[0, 2.5], [1, 1.5], [1, 3], [0, 4]], 1),
    makePiece('C', 'C', [[0, 4], [1, 3], [2, 3], [1, 4]], 2),
    makePiece('D', 'D', [[1, 4], [2, 3], [3, 3], [3, 4]], 3),
  ],

  // F (5 pieces, area 8.0) — stem x=0..1 y=0..5, top bar x=1..3 y=0..1, mid bar x=1..2 y=2..3
  F: [
    makePiece('A', 'A', [[0, 0], [1.5, 0], [0.5, 1], [0, 1]], 0),
    makePiece('B', 'B', [[1.5, 0], [3, 0], [3, 1], [0.5, 1]], 1),
    makePiece('C', 'C', [[0, 1], [1, 1], [1, 2], [0, 3]], 2),
    makePiece('D', 'D', [[0, 3], [1, 2], [2, 2], [2, 3]], 3),
    makePiece('E', 'E', [[0, 3], [1, 3], [1, 5], [0, 5]], 0),
  ],

  // E (5 pieces, area 10.0) — stem x=0..1 y=0..5, top x=1..3 y=0..1, mid x=1..2 y=2..3, bot x=1..3 y=4..5
  E: [
    makePiece('A', 'A', [[0, 0], [2, 0], [1, 1], [0, 1]], 0),
    makePiece('B', 'B', [[2, 0], [3, 0], [3, 1], [1, 1]], 1),
    makePiece('C', 'C', [[0, 1], [1, 1], [1, 2], [2, 2], [2, 3], [0, 3]], 2),
    makePiece('D', 'D', [[0, 3], [1, 3], [1, 4], [0, 5]], 3),
    makePiece('E', 'E', [[0, 5], [1, 4], [3, 4], [3, 5]], 0),
  ],

  // H (5 pieces, area 9.0) — left x=0..1 y=0..4, mid x=1..2 y=1.5..2.5, right x=2..3 y=0..4
  H: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1, 1.5], [0, 2.5]], 0),
    makePiece('B', 'B', [[0, 2.5], [1, 1.5], [1, 4], [0, 4]], 1),
    makePiece('C', 'C', [[1, 1.5], [2, 1.5], [2, 2.5], [1, 2.5]], 2),
    makePiece('D', 'D', [[2, 0], [3, 0], [3, 1.5], [2, 2.5]], 3),
    makePiece('E', 'E', [[2, 2.5], [3, 1.5], [3, 4], [2, 4]], 0),
  ],

  // N (5 pieces, area 8.0) — left x=0..1 y=0..3, 45° diagonal (1,0)(3,2)(3,3)(1,1), right x=3..4 y=0..3
  N: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1, 1], [0, 2]], 0),
    makePiece('B', 'B', [[0, 2], [1, 1], [1, 3], [0, 3]], 1),
    makePiece('C', 'C', [[1, 0], [3, 2], [3, 3], [1, 1]], 2),
    makePiece('D', 'D', [[3, 0], [4, 0], [4, 1], [3, 2]], 3),
    makePiece('E', 'E', [[3, 2], [4, 1], [4, 3], [3, 3]], 0),
  ],

  // Z (5 pieces, area 8.0) — top x=0..3 y=0..1, 45° diag (2,1)(3,1)(1,3)(0,3), bot x=0..3 y=3..4
  Z: [
    makePiece('A', 'A', [[0, 0], [1.5, 0], [0.5, 1], [0, 1]], 0),
    makePiece('B', 'B', [[1.5, 0], [3, 0], [3, 1], [0.5, 1]], 1),
    makePiece('C', 'C', [[2, 1], [3, 1], [1, 3], [0, 3]], 2),
    makePiece('D', 'D', [[0, 3], [2, 3], [1, 4], [0, 4]], 3),
    makePiece('E', 'E', [[2, 3], [3, 3], [3, 4], [1, 4]], 0),
  ],

  // A (5 pieces, area 9.0) — hole-free 45° architectural A with chevron crossbar
  A: [
    makePiece('A', 'A', [[2, 0], [0, 2], [1, 2], [2, 1]], 0),
    makePiece('B', 'B', [[2, 0], [4, 2], [3, 2], [2, 1]], 1),
    makePiece('C', 'C', [[0, 2], [1, 2], [1, 4], [0, 4]], 2),
    makePiece('D', 'D', [[3, 2], [4, 2], [4, 4], [3, 4]], 3),
    makePiece('E', 'E', [[2, 1], [3, 2], [3, 3], [2, 2], [1, 3], [1, 2]], 0),
  ],

  // K (5 pieces, area 8.0) — stem x=0..1 y=0..4, 1x1 junction, symmetric 45° arms
  K: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1, 1.5], [0, 2.5]], 0),
    makePiece('B', 'B', [[0, 2.5], [1, 1.5], [1, 4], [0, 4]], 1),
    makePiece('C', 'C', [[1, 1.5], [2.5, 0], [3.5, 0], [2, 1.5]], 2),
    makePiece('D', 'D', [[1, 2.5], [2, 2.5], [3.5, 4], [2.5, 4]], 3),
    makePiece('E', 'E', [[1, 1.5], [2, 1.5], [2, 2.5], [1, 2.5]], 0),
  ],

  // X (5 pieces, area 8.0) — exact 45° symmetric X
  X: [
    makePiece('A', 'A', [[0, 0], [1, 0], [2, 1], [1, 2], [0, 1]], 0),
    makePiece('B', 'B', [[3, 0], [4, 0], [4, 1], [3, 2], [2, 1]], 1),
    makePiece('C', 'C', [[2, 1], [3, 2], [2, 3], [1, 2]], 2),
    makePiece('D', 'D', [[1, 2], [2, 3], [1, 4], [0, 4], [0, 3]], 3),
    makePiece('E', 'E', [[3, 2], [4, 3], [4, 4], [3, 4], [2, 3]], 0),
  ],

  // M (6 pieces, area 10.0) — crisp 45° symmetric M
  M: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1, 1.5], [0, 2.5]], 0),
    makePiece('B', 'B', [[0, 2.5], [1, 1.5], [1, 4], [0, 4]], 1),
    makePiece('C', 'C', [[1, 0], [2, 1], [2, 2.5], [1, 1.5]], 2),
    makePiece('D', 'D', [[2, 1], [3, 0], [3, 1.5], [2, 2.5]], 3),
    makePiece('E', 'E', [[3, 0], [4, 0], [4, 2.5], [3, 1.5]], 0),
    makePiece('F', 'F', [[3, 1.5], [4, 2.5], [4, 4], [3, 4]], 1),
  ],

  // W (6 pieces, area 10.0) — distinct diagonal partition of 45° symmetric W
  W: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1, 2], [0, 3]], 0),
    makePiece('B', 'B', [[0, 3], [1, 2], [1, 4], [0, 4]], 1),
    makePiece('C', 'C', [[1, 2.5], [2, 1.5], [2, 3], [1, 4]], 2),
    makePiece('D', 'D', [[2, 1.5], [3, 2.5], [3, 4], [2, 3]], 3),
    makePiece('E', 'E', [[3, 0], [4, 0], [4, 3], [3, 2]], 0),
    makePiece('F', 'F', [[3, 2], [4, 3], [4, 4], [3, 4]], 1),
  ],

  // V (4 pieces, area 6.0) — sleek 45° chevron V
  V: [
    makePiece('A', 'A', [[0, 0], [1, 0], [1.5, 0.5], [0.5, 1.5], [0, 1]], 0),
    makePiece('B', 'B', [[0.5, 1.5], [1.5, 0.5], [2, 1], [2, 3]], 1),
    makePiece('C', 'C', [[2, 1], [2.5, 0.5], [3.5, 1.5], [2, 3]], 2),
    makePiece('D', 'D', [[2.5, 0.5], [3, 0], [4, 0], [4, 1], [3.5, 1.5]], 3),
  ],

  // Y (4 pieces, area 6.0) — crisp 45° symmetric Y
  Y: [
    makePiece('A', 'A', [[0, 0], [1, 0], [2, 1], [1.5, 1.5]], 0),
    makePiece('B', 'B', [[3, 0], [4, 0], [2.5, 1.5], [2, 1]], 1),
    makePiece('C', 'C', [[1.5, 1.5], [2, 1], [2.5, 1.5], [2.5, 2.5], [1.5, 3.5]], 2),
    makePiece('D', 'D', [[1.5, 3.5], [2.5, 2.5], [2.5, 4], [1.5, 4]], 3),
  ],
};

/** Build exact piece map for a letter or final (final uses second letter of pair). */
export function getPiecesForLetterOrFinal(entry: LetterEntry): readonly PieceDef[] {
  if (entry.isFinal && entry.finalPair) {
    return LETTER_PIECES[entry.finalPair[1]];
  }
  return LETTER_PIECES[entry.id];
}

export function getLetterPiecesById(letterOrFinalId: string): readonly PieceDef[] {
  if (letterOrFinalId.startsWith('FINAL_')) {
    const pair = letterOrFinalId.replace('FINAL_', '');
    const second = pair[1];
    return LETTER_PIECES[second] ?? T_PIECES;
  }
  return LETTER_PIECES[letterOrFinalId] ?? T_PIECES;
}
