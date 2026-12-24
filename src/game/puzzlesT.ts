import {
  BoundingBox,
  PiecePlacement,
  Point2D,
  computePerimeterNum,
  countSymmetryAxes,
  getBoundingBox,
  placePieceByVertexQ2,
  transformPolygonQ2,
} from './geometry';
import { Difficulty, T_PIECES_MAP } from './pieces';
import { COS_45_STEP, PointQ2, Q2, SIN_45_STEP, ptQ2, ptQ2FromNumbers, q2, q2Add, q2Mul, q2Sub, q2ToNumber } from './qsqrt2';
import { computeExactUnion } from './geometry';

export interface PuzzleDef {
  readonly id: string;
  readonly letterId: string;
  readonly index: number; // 1..11
  readonly name: string;
  readonly difficulty: Difficulty;
  readonly pieceIds: readonly string[];
  /** Exact stored solution placements in local board coordinates (y down). */
  readonly solution: readonly PiecePlacement[];
  /** Exact union silhouette polygons in Q(sqrt(2)) and numeric coords. */
  readonly silhouetteQ2: readonly PointQ2[];
  readonly silhouette: readonly Point2D[];
  readonly bbox: BoundingBox;
  /** Pre-verified mathematical facts (also asserted by puzzlesT.test.ts). */
  readonly area: number;
  readonly perimeter: number;
  readonly symmetryAxes: number;
  readonly vertexCount: number;
  readonly reflexCount: number;
  readonly isConvex: boolean;
  /** Whether to hide grid guidelines inside the silhouette for extra challenge. */
  readonly hideInnerGrid: boolean;
  /** Optional short Turkish description/hint note shown after completion. */
  readonly note: string;
}

const ZERO_PT = ptQ2FromNumbers(0, 0);

type SpecTuple = readonly [
  pieceId: string,
  rot: number,
  flip: boolean,
  tx: readonly [number, number, number], // (a, b, d) => (a + b√2)/d
  ty: readonly [number, number, number],
];

interface PuzzleAuthorSpec {
  readonly id: string;
  readonly index: number;
  readonly name: string;
  readonly difficulty: Difficulty;
  readonly globalRot?: number;
  readonly specs: readonly SpecTuple[];
  readonly hideInnerGrid: boolean;
  readonly note: string;
}

/**
 * Rotate a Q2 point by k*45 degrees around origin (0,0).
 */
function rotatePtQ2(p: PointQ2, deg: number): PointQ2 {
  const step = ((Math.round(deg / 45) % 8) + 8) % 8;
  const c = COS_45_STEP[step];
  const s = SIN_45_STEP[step];
  return ptQ2(q2Sub(q2Mul(p.x, c), q2Mul(p.y, s)), q2Add(q2Mul(p.x, s), q2Mul(p.y, c)));
}

function buildTPuzzle(author: PuzzleAuthorSpec): PuzzleDef {
  const globalRot = ((author.globalRot ?? 0) % 360 + 360) % 360;

  // Build exact piece placements in raw frame first, then apply optional globalRot
  const rawPlacements = author.specs.map(([id, rot, flip, txTuple, tyTuple], idx) => {
    const piece = T_PIECES_MAP[id];
    const txRaw = q2(txTuple[0], txTuple[1], txTuple[2]);
    const tyRaw = q2(tyTuple[0], tyTuple[1], tyTuple[2]);
    let ftx: Q2;
    let fty: Q2;
    if (idx === 0) {
      ftx = txRaw;
      fty = tyRaw;
    } else {
      const base = placePieceByVertexQ2(piece, 0, ZERO_PT, rot, flip);
      ftx = q2Add(base.tx, txRaw);
      fty = q2Add(base.ty, tyRaw);
    }
    const rotPt = rotatePtQ2(ptQ2(ftx, fty), globalRot);
    const totalRot = (rot + globalRot) % 360;
    const polyQ2 = transformPolygonQ2(piece.verticesQ2, totalRot, flip, rotPt.x, rotPt.y);
    return {
      id,
      tx: rotPt.x,
      ty: rotPt.y,
      rotation: totalRot,
      flipped: flip,
      polyQ2,
    };
  });

  // Compute raw union & center it cleanly around (0, 0) in Q(sqrt(2)) using integer/half-unit shift
  const unionRaw = computeExactUnion(rawPlacements.map((p) => p.polyQ2));
  const rawBB = getBoundingBox(unionRaw.outerNum);
  const shiftX = Math.round(((rawBB.minX + rawBB.maxX) / 2) * 2) / 2;
  const shiftY = Math.round(((rawBB.minY + rawBB.maxY) / 2) * 2) / 2;
  const shiftXQ2 = q2(Math.round(shiftX * 2), 0, 2);
  const shiftYQ2 = q2(Math.round(shiftY * 2), 0, 2);

  const finalPlacements: PiecePlacement[] = rawPlacements.map((p) => {
    const tx = q2Sub(p.tx, shiftXQ2);
    const ty = q2Sub(p.ty, shiftYQ2);
    return {
      pieceId: p.id,
      x: q2ToNumber(tx),
      y: q2ToNumber(ty),
      tx,
      ty,
      rotation: p.rotation,
      flipped: p.flipped,
    };
  });

  const finalPolysQ2 = finalPlacements.map((pl) =>
    transformPolygonQ2(T_PIECES_MAP[pl.pieceId].verticesQ2, pl.rotation, pl.flipped, pl.tx!, pl.ty!)
  );
  const union = computeExactUnion(finalPolysQ2);
  const silhouette = union.outerNum;
  const bbox = getBoundingBox(silhouette);

  return {
    id: author.id,
    letterId: 'T',
    index: author.index,
    name: author.name,
    difficulty: author.difficulty,
    pieceIds: ['A', 'B', 'C', 'D'],
    solution: finalPlacements,
    silhouetteQ2: union.outerQ2,
    silhouette,
    bbox,
    area: union.area,
    perimeter: computePerimeterNum(silhouette),
    symmetryAxes: countSymmetryAxes(silhouette),
    vertexCount: union.vertexCount,
    reflexCount: union.reflexCount,
    isConvex: union.isConvex,
    hideInnerGrid: author.hideInnerGrid,
    note: author.note,
  };
}

/**
 * 11 mathematically verified T-tangram puzzles (3 Kolay, 3 Orta, 3 Zor, 2 Uzman).
 * Every silhouette is generated directly from exact Q(sqrt(2)) placements of A, B, C, D.
 */
const T_PUZZLE_SPECS: readonly PuzzleAuthorSpec[] = [
  // === KOLAY (3): Dışbükey, az köşeli ===
  {
    id: 'T-01',
    index: 1,
    name: 'Paralelkenar',
    difficulty: 'kolay',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 270, true, [-5, 0, 2], [1, 0, 1]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 0, false, [-3, 0, 2], [0, 0, 1]],
    ],
    hideInnerGrid: false,
    note: '4 köşeli dışbükey paralelkenar; karşılıklı kenarlar eşit ve paraleldir.',
  },
  {
    id: 'T-02',
    index: 2,
    name: 'Ev',
    difficulty: 'kolay',
    globalRot: 180,
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 90, false, [1, 0, 2], [-1, 0, 1]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 270, false, [-3, 0, 2], [1, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Tek simetri eksenli dışbükey beşgen; çatı eğimi tam 45°.',
  },
  {
    id: 'T-03',
    index: 3,
    name: 'Altıgen',
    difficulty: 'kolay',
    globalRot: 180,
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 270, true, [-1, 0, 2], [-1, 0, 1]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 270, false, [-3, 0, 2], [1, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Tüm iç açıları 180°’den küçük, 6 köşeli kompakt dışbükey çokgen.',
  },

  // === ORTA (3): Simetrik ve tanıdık şekiller ===
  {
    id: 'T-04',
    index: 4,
    name: 'T Harfi',
    difficulty: 'orta',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 0, false, [-1, 0, 2], [2, 0, 1]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 0, false, [3, 0, 2], [0, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Parçaların çıktığı klasik T harfi; düşey eksende tam simetrik.',
  },
  {
    id: 'T-05',
    index: 5,
    name: 'Ok',
    difficulty: 'orta',
    globalRot: 270,
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 90, false, [1, 0, 2], [-1, 0, 1]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 90, false, [1, 0, 2], [-1, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Klasik T tangramının en ünlü simetrik ok biçimi.',
  },
  {
    id: 'T-06',
    index: 6,
    name: 'Çatı',
    difficulty: 'orta',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 270, true, [1, 0, 2], [1, 0, 1]],
      ['A', 180, false, [2, 0, 1], [1, 0, 1]],
      ['B', 90, false, [3, 0, 1], [1, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Simetrik kubbe biçimli 8 köşeli şekil; çevresi 8 + 2√2 birim.',
  },

  // === ZOR (3): Girintili şekiller ===
  {
    id: 'T-07',
    index: 7,
    name: 'Kama',
    difficulty: 'zor',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 45, true, [-1, 3, 2], [4, -1, 2]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 270, false, [-3, 0, 2], [1, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Tek bir keskin iç girintiye sahip, tam 10 birim çevreli asimetrik şekil.',
  },
  {
    id: 'T-08',
    index: 8,
    name: 'Dalga',
    difficulty: 'zor',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 225, false, [-1, 2, 2], [2, 0, 1]],
      ['A', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['B', 270, false, [-3, 0, 2], [1, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'Çapraz yerleşen C parçası dış hattı 10 birimlik kompakt bir girintiye taşır.',
  },
  {
    id: 'T-09',
    index: 9,
    name: 'Kuş',
    difficulty: 'zor',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 225, false, [3, -1, 2], [0, 3, 2]],
      ['A', 180, false, [-1, 0, 2], [2, 0, 1]],
      ['B', 45, false, [-1, 0, 2], [2, 0, 1]],
    ],
    hideInnerGrid: false,
    note: 'İki içbükey köşeli, 45° eğimli kanat formuna sahip çokgen.',
  },

  // === UZMAN (2): Parça sınırları hiç belli olmayan ===
  {
    id: 'T-10',
    index: 10,
    name: 'Şahin',
    difficulty: 'uzman',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 45, true, [-1, 3, 2], [4, -1, 2]],
      ['A', 315, true, [6, -1, 4], [0, -3, 4]],
      ['B', 270, false, [-3, 0, 2], [1, 0, 1]],
    ],
    hideInnerGrid: true,
    note: 'Üç iç girinti ve çapraz eklemler parça sınırlarını tamamen gizler.',
  },
  {
    id: 'T-11',
    index: 11,
    name: 'Kaya',
    difficulty: 'uzman',
    specs: [
      ['D', 0, false, [-3, 0, 2], [0, 0, 1]],
      ['C', 225, false, [-1, 2, 2], [2, 0, 1]],
      ['A', 315, true, [6, -1, 4], [0, -3, 4]],
      ['B', 270, false, [-3, 0, 2], [1, 0, 1]],
    ],
    hideInnerGrid: true,
    note: '10 köşeli ve 3 girintili bu siluet, T setinin en aldatıcı yerleşimlerinden biridir.',
  },
];

export const T_PUZZLES: readonly PuzzleDef[] = T_PUZZLE_SPECS.map(buildTPuzzle);
