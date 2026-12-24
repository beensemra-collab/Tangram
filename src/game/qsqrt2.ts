/**
 * Exact arithmetic in the quadratic field Q(sqrt(2)):
 *   value = (a + b * sqrt(2)) / d, with d > 0 and gcd(|a|, |b|, d) = 1.
 *
 * Because all T-tangram base vertices lie in Z/2 and rotations are multiples of 45 deg
 * (cos/sin = ±1, 0, ±sqrt(2)/2), every transformed vertex, edge length squared,
 * cross product, and intersection point is represented EXACTLY without floating-point error.
 */

export interface Q2 {
  readonly a: bigint;
  readonly b: bigint;
  readonly d: bigint;
}

const SQRT2 = Math.SQRT2;

function absBig(x: bigint): bigint {
  return x < 0n ? -x : x;
}

function gcdBig(x: bigint, y: bigint): bigint {
  let a = absBig(x);
  let b = absBig(y);
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export function q2(a: bigint | number, b: bigint | number = 0n, d: bigint | number = 1n): Q2 {
  let na = BigInt(a);
  let nb = BigInt(b);
  let nd = BigInt(d);
  if (nd === 0n) {
    throw new Error('Division by zero in Q2');
  }
  if (nd < 0n) {
    na = -na;
    nb = -nb;
    nd = -nd;
  }
  if (na === 0n && nb === 0n) {
    return Q2_ZERO;
  }
  const g = gcdBig(gcdBig(na, nb), nd);
  return { a: na / g, b: nb / g, d: nd / g };
}

export const Q2_ZERO: Q2 = { a: 0n, b: 0n, d: 1n };
export const Q2_ONE: Q2 = { a: 1n, b: 0n, d: 1n };
export const Q2_HALF: Q2 = { a: 1n, b: 0n, d: 2n };
export const Q2_SQRT2_OVER_2: Q2 = { a: 0n, b: 1n, d: 2n };

/** Converts a terminating rational number (like 0, 0.5, 1.5, -2.5) to exact Q2. */
export function q2FromRational(x: number, maxDenom = 1000): Q2 {
  if (Number.isInteger(x)) return q2(BigInt(x), 0n, 1n);
  const scaled = Math.round(x * 2);
  if (Math.abs(x * 2 - scaled) < 1e-12) {
    return q2(BigInt(scaled), 0n, 2n);
  }
  const d = BigInt(maxDenom);
  const n = BigInt(Math.round(x * maxDenom));
  return q2(n, 0n, d);
}

export function q2Add(x: Q2, y: Q2): Q2 {
  if (x.a === 0n && x.b === 0n) return y;
  if (y.a === 0n && y.b === 0n) return x;
  if (x.d === y.d) return q2(x.a + y.a, x.b + y.b, x.d);
  return q2(x.a * y.d + y.a * x.d, x.b * y.d + y.b * x.d, x.d * y.d);
}

export function q2Sub(x: Q2, y: Q2): Q2 {
  if (y.a === 0n && y.b === 0n) return x;
  if (x.d === y.d) return q2(x.a - y.a, x.b - y.b, x.d);
  return q2(x.a * y.d - y.a * x.d, x.b * y.d - y.b * x.d, x.d * y.d);
}

export function q2Neg(x: Q2): Q2 {
  if (x.a === 0n && x.b === 0n) return Q2_ZERO;
  return { a: -x.a, b: -x.b, d: x.d };
}

export function q2Mul(x: Q2, y: Q2): Q2 {
  if ((x.a === 0n && x.b === 0n) || (y.a === 0n && y.b === 0n)) return Q2_ZERO;
  // (a1 + b1√2)(a2 + b2√2) = (a1*a2 + 2*b1*b2) + (a1*b2 + b1*a2)√2
  return q2(x.a * y.a + 2n * x.b * y.b, x.a * y.b + x.b * y.a, x.d * y.d);
}

export function q2Div(x: Q2, y: Q2): Q2 {
  if (y.a === 0n && y.b === 0n) {
    throw new Error('Division by zero in Q2');
  }
  // 1 / (a2 + b2√2) = (a2 - b2√2) / (a2^2 - 2*b2^2)
  const norm = y.a * y.a - 2n * y.b * y.b;
  const numA = x.a * y.a - 2n * x.b * y.b;
  const numB = x.b * y.a - x.a * y.b;
  return q2(numA * y.d, numB * y.d, x.d * norm);
}

export function q2Sign(x: Q2): -1 | 0 | 1 {
  const { a, b } = x;
  if (a === 0n && b === 0n) return 0;
  if (b === 0n) return a > 0n ? 1 : -1;
  if (a === 0n) return b > 0n ? 1 : -1;
  if (a > 0n && b > 0n) return 1;
  if (a < 0n && b < 0n) return -1;
  // Compare a^2 and 2*b^2 exactly
  const a2 = a * a;
  const twoB2 = 2n * b * b;
  if (a > 0n && b < 0n) {
    return a2 > twoB2 ? 1 : a2 < twoB2 ? -1 : 0;
  }
  // a < 0 && b > 0
  return twoB2 > a2 ? 1 : twoB2 < a2 ? -1 : 0;
}

export function q2Eq(x: Q2, y: Q2): boolean {
  return x.a === y.a && x.b === y.b && x.d === y.d;
}

export function q2Cmp(x: Q2, y: Q2): -1 | 0 | 1 {
  if (q2Eq(x, y)) return 0;
  return q2Sign(q2Sub(x, y));
}

export function q2IsZero(x: Q2): boolean {
  return x.a === 0n && x.b === 0n;
}

export function q2ToNumber(x: Q2): number {
  return (Number(x.a) + Number(x.b) * SQRT2) / Number(x.d);
}

export function q2Key(x: Q2): string {
  return `${x.a.toString()},${x.b.toString()}/${x.d.toString()}`;
}

export function q2Format(x: Q2): string {
  if (x.b === 0n) {
    if (x.d === 1n) return x.a.toString();
    return `${x.a}/${x.d}`;
  }
  const num = Number(x.a) / Number(x.d);
  const coeff = Number(x.b) / Number(x.d);
  const coeffStr = Math.abs(coeff) === 1 ? (coeff < 0 ? '-' : '') : coeff.toString();
  if (num === 0) return `${coeffStr}√2`;
  const sign = coeff > 0 ? '+' : '';
  return `${num}${sign}${coeffStr}√2`;
}

export interface PointQ2 {
  readonly x: Q2;
  readonly y: Q2;
}

export function ptQ2(x: Q2, y: Q2): PointQ2 {
  return { x, y };
}

export function ptQ2FromNumbers(x: number, y: number): PointQ2 {
  return { x: q2FromRational(x), y: q2FromRational(y) };
}

export function ptQ2Eq(p: PointQ2, q: PointQ2): boolean {
  return q2Eq(p.x, q.x) && q2Eq(p.y, q.y);
}

export function ptQ2Key(p: PointQ2): string {
  return `${q2Key(p.x)};${q2Key(p.y)}`;
}

export function ptQ2Sub(p: PointQ2, q: PointQ2): PointQ2 {
  return { x: q2Sub(p.x, q.x), y: q2Sub(p.y, q.y) };
}

export function ptQ2Add(p: PointQ2, q: PointQ2): PointQ2 {
  return { x: q2Add(p.x, q.x), y: q2Add(p.y, q.y) };
}

export function crossQ2(u: PointQ2, v: PointQ2): Q2 {
  return q2Sub(q2Mul(u.x, v.y), q2Mul(u.y, v.x));
}

export function dotQ2(u: PointQ2, v: PointQ2): Q2 {
  return q2Add(q2Mul(u.x, v.x), q2Mul(u.y, v.y));
}

export function orientQ2(a: PointQ2, b: PointQ2, c: PointQ2): -1 | 0 | 1 {
  return q2Sign(crossQ2(ptQ2Sub(b, a), ptQ2Sub(c, a)));
}

export function distSqQ2(p: PointQ2, q: PointQ2): Q2 {
  const dx = q2Sub(q.x, p.x);
  const dy = q2Sub(q.y, p.y);
  return q2Add(q2Mul(dx, dx), q2Mul(dy, dy));
}

export const COS_45_STEP: readonly Q2[] = [
  Q2_ONE,
  Q2_SQRT2_OVER_2,
  Q2_ZERO,
  q2Neg(Q2_SQRT2_OVER_2),
  q2Neg(Q2_ONE),
  q2Neg(Q2_SQRT2_OVER_2),
  Q2_ZERO,
  Q2_SQRT2_OVER_2,
];

export const SIN_45_STEP: readonly Q2[] = [
  Q2_ZERO,
  Q2_SQRT2_OVER_2,
  Q2_ONE,
  Q2_SQRT2_OVER_2,
  Q2_ZERO,
  q2Neg(Q2_SQRT2_OVER_2),
  q2Neg(Q2_ONE),
  q2Neg(Q2_SQRT2_OVER_2),
];
