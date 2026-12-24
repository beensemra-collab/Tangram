import { PieceDef, Point2D } from './geometry';
import { ptQ2FromNumbers } from './qsqrt2';

export type Difficulty = 'kolay' | 'orta' | 'zor' | 'uzman' | 'efsane';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  kolay: 'Kolay',
  orta: 'Orta',
  zor: 'Zor',
  uzman: 'Uzman',
  efsane: 'Efsane',
};

export interface LetterEntry {
  readonly id: string;
  readonly letter: string;
  readonly order: number;
  readonly available: boolean;
  readonly isFinal?: boolean;
  readonly finalPair?: readonly [string, string];
  readonly title: string;
  readonly pieceCount: number;
}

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
 * Exact pieces for the letter T as specified (y down):
 *   A: (0,0) (1.5,0) (0.5,1) (0,1)       — area 1.0
 *   B: (3,0) (3,1) (2,1)                 — area 0.5
 *   C: (1,2) (2,1) (2,4) (1,4)           — area 2.5
 *   D: (1.5,0) (3,0) (1,2) (1,1) (0.5,1) — area 2.0
 * Total area = 6.0
 */
export const T_PIECES: readonly PieceDef[] = [
  makePiece('A', 'A', [[0, 0], [1.5, 0], [0.5, 1], [0, 1]], 0),
  makePiece('B', 'B', [[3, 0], [3, 1], [2, 1]], 1),
  makePiece('C', 'C', [[1, 2], [2, 1], [2, 4], [1, 4]], 2),
  makePiece('D', 'D', [[1.5, 0], [3, 0], [1, 2], [1, 1], [0.5, 1]], 3),
];

export const T_PIECES_MAP: Readonly<Record<string, PieceDef>> = Object.fromEntries(
  T_PIECES.map((p) => [p.id, p])
);

export const T_TOTAL_AREA = 6;

/**
 * Full planned curriculum: 14 letters + 7 Efsane finals (every two letters).
 * Stage 1 (active): T (11 puzzles). Remaining letters open in Stage 2 after user approval.
 */
export const LETTER_CURRICULUM: readonly LetterEntry[] = [
  { id: 'T', letter: 'T', order: 1, available: true, title: 'T Harfi', pieceCount: 4 },
  { id: 'L', letter: 'L', order: 2, available: true, title: 'L Harfi', pieceCount: 4 },
  { id: 'FINAL_TL', letter: '★', order: 3, available: true, isFinal: true, finalPair: ['T', 'L'], title: 'T–L Efsane', pieceCount: 4 },
  { id: 'F', letter: 'F', order: 4, available: true, title: 'F Harfi', pieceCount: 5 },
  { id: 'E', letter: 'E', order: 5, available: true, title: 'E Harfi', pieceCount: 5 },
  { id: 'FINAL_FE', letter: '★', order: 6, available: true, isFinal: true, finalPair: ['F', 'E'], title: 'F–E Efsane', pieceCount: 5 },
  { id: 'H', letter: 'H', order: 7, available: true, title: 'H Harfi', pieceCount: 5 },
  { id: 'N', letter: 'N', order: 8, available: true, title: 'N Harfi', pieceCount: 5 },
  { id: 'FINAL_HN', letter: '★', order: 9, available: true, isFinal: true, finalPair: ['H', 'N'], title: 'H–N Efsane', pieceCount: 5 },
  { id: 'Z', letter: 'Z', order: 10, available: true, title: 'Z Harfi', pieceCount: 5 },
  { id: 'A', letter: 'A', order: 11, available: true, title: 'A Harfi', pieceCount: 5 },
  { id: 'FINAL_ZA', letter: '★', order: 12, available: true, isFinal: true, finalPair: ['Z', 'A'], title: 'Z–A Efsane', pieceCount: 5 },
  { id: 'K', letter: 'K', order: 13, available: true, title: 'K Harfi', pieceCount: 5 },
  { id: 'X', letter: 'X', order: 14, available: true, title: 'X Harfi', pieceCount: 5 },
  { id: 'FINAL_KX', letter: '★', order: 15, available: true, isFinal: true, finalPair: ['K', 'X'], title: 'K–X Efsane', pieceCount: 5 },
  { id: 'M', letter: 'M', order: 16, available: true, title: 'M Harfi', pieceCount: 6 },
  { id: 'W', letter: 'W', order: 17, available: true, title: 'W Harfi', pieceCount: 6 },
  { id: 'FINAL_MW', letter: '★', order: 18, available: true, isFinal: true, finalPair: ['M', 'W'], title: 'M–W Efsane', pieceCount: 6 },
  { id: 'V', letter: 'V', order: 19, available: true, title: 'V Harfi', pieceCount: 4 },
  { id: 'Y', letter: 'Y', order: 20, available: true, title: 'Y Harfi', pieceCount: 4 },
  { id: 'FINAL_VY', letter: '★', order: 21, available: true, isFinal: true, finalPair: ['V', 'Y'], title: 'V–Y Efsane', pieceCount: 4 },
];

export const NATURAL_WOOD_TONES = [
  { name: 'Huş', light: '#EFE0C4', mid: '#E3CAA2', dark: '#C8A878', edge: '#9F7E4E', grain: '#C9A977' },
  { name: 'Akçaağaç', light: '#E9D3B0', mid: '#D9BA8A', dark: '#BA9462', edge: '#8E6C3E', grain: '#B9925F' },
  { name: 'Kayın', light: '#E4C89E', mid: '#D3AE79', dark: '#B0854F', edge: '#825E30', grain: '#AF844C' },
  { name: 'Dişbudak', light: '#EBDCB8', mid: '#DAC394', dark: '#B89B67', edge: '#8D7242', grain: '#B89B67' },
  { name: 'Meşe', light: '#DEC49C', mid: '#C8A677', dark: '#A57F4F', edge: '#7A5B33', grain: '#A47E4E' },
  { name: 'Gürgen', light: '#ECE1CB', mid: '#DCCAAC', dark: '#BEA47E', edge: '#927955', grain: '#BCA27A' },
] as const;
