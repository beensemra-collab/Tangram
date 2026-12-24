import generatedData from './generatedPuzzles.json';
import {
  PieceDef,
  PiecePlacement,
  computeExactUnion,
  computePerimeterNum,
  countSymmetryAxes,
  getBoundingBox,
  transformPolygonQ2,
} from './geometry';
import { LETTER_PIECES, getLetterPiecesById } from './letterPieces';
import { Difficulty, LETTER_CURRICULUM } from './pieces';
import { PuzzleDef, T_PUZZLES } from './puzzlesT';
import { Q2, q2, q2ToNumber } from './qsqrt2';

interface RawPlacement {
  pieceId: string;
  rot: number;
  flip: boolean;
  tx: [string, string, string];
  ty: [string, string, string];
}

interface RawPuzzle {
  id: string;
  letterId: string;
  index: number;
  name: string;
  difficulty: Difficulty;
  hideInnerGrid: boolean;
  note: string;
  placements: RawPlacement[];
}

interface GeneratedPayload {
  generatedAt: string;
  letters: Record<string, RawPuzzle[]>;
  finals: Record<string, RawPuzzle>;
}

const data = generatedData as unknown as GeneratedPayload;

function hydratePuzzle(raw: RawPuzzle, pieces: readonly PieceDef[]): PuzzleDef {
  const pieceMap = Object.fromEntries(pieces.map((p) => [p.id, p]));
  const solution: PiecePlacement[] = raw.placements.map((rp) => {
    const tx: Q2 = q2(BigInt(rp.tx[0]), BigInt(rp.tx[1]), BigInt(rp.tx[2]));
    const ty: Q2 = q2(BigInt(rp.ty[0]), BigInt(rp.ty[1]), BigInt(rp.ty[2]));
    return {
      pieceId: rp.pieceId,
      x: q2ToNumber(tx),
      y: q2ToNumber(ty),
      tx,
      ty,
      rotation: rp.rot,
      flipped: rp.flip,
    };
  });

  const polysQ2 = solution.map((pl) =>
    transformPolygonQ2(pieceMap[pl.pieceId].verticesQ2, pl.rotation, pl.flipped, pl.tx!, pl.ty!)
  );
  const union = computeExactUnion(polysQ2);
  const silhouette = union.outerNum;
  const bbox = getBoundingBox(silhouette);

  return {
    id: raw.id,
    letterId: raw.letterId,
    index: raw.index,
    name: raw.name,
    difficulty: raw.difficulty,
    pieceIds: pieces.map((p) => p.id),
    solution,
    silhouetteQ2: union.outerQ2,
    silhouette,
    bbox,
    area: union.area,
    perimeter: computePerimeterNum(silhouette),
    symmetryAxes: countSymmetryAxes(silhouette),
    vertexCount: union.vertexCount,
    reflexCount: union.reflexCount,
    isConvex: union.isConvex,
    hideInnerGrid: raw.hideInnerGrid,
    note: raw.note,
  };
}

const cacheByLetter = new Map<string, PuzzleDef[]>();
const cacheFinals = new Map<string, PuzzleDef>();

export function getPuzzlesForId(letterOrFinalId: string): readonly PuzzleDef[] {
  if (letterOrFinalId === 'T') return T_PUZZLES;

  if (letterOrFinalId.startsWith('FINAL_')) {
    let fp = cacheFinals.get(letterOrFinalId);
    if (!fp) {
      const raw = data.finals[letterOrFinalId];
      if (!raw) return [];
      fp = hydratePuzzle(raw, getLetterPiecesById(letterOrFinalId));
      cacheFinals.set(letterOrFinalId, fp);
    }
    return [fp];
  }

  let list = cacheByLetter.get(letterOrFinalId);
  if (!list) {
    const raws = data.letters[letterOrFinalId] ?? [];
    const pieces = LETTER_PIECES[letterOrFinalId] ?? [];
    list = raws.map((r) => hydratePuzzle(r, pieces));
    cacheByLetter.set(letterOrFinalId, list);
  }
  return list;
}

export function getAllPuzzlesFlat(): PuzzleDef[] {
  const out: PuzzleDef[] = [];
  for (const entry of LETTER_CURRICULUM) {
    out.push(...getPuzzlesForId(entry.id));
  }
  return out;
}

export function getCurriculumOrderIds(): string[] {
  return LETTER_CURRICULUM.map((e) => e.id);
}

export const TOTAL_PUZZLE_COUNT = 161;

export function getPieceMapForPuzzle(letterOrFinalId: string): Readonly<Record<string, PieceDef>> {
  const pieces = getLetterPiecesById(letterOrFinalId);
  return Object.fromEntries(pieces.map((p) => [p.id, p]));
}

export function getLetterArea(letterOrFinalId: string): number {
  const puzzles = getPuzzlesForId(letterOrFinalId);
  return puzzles[0]?.area ?? 6;
}

/** Format Turkish decimal area cleanly (e.g. 6 -> "6", 5.25 -> "5,25"). */
export function formatTurkishArea(area: number): string {
  const rounded = Math.round(area * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded).replace('.', ',');
}
