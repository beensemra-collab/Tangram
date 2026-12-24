/**
 * Dokunsal mikro titreşim modülü — navigator.vibrate desteklemeyen cihazlarda sessizce yoksayılır.
 */

export type HapticKind = 'pickup' | 'place' | 'rotate' | 'slider' | 'invalid' | 'victory';

const PATTERNS: Record<HapticKind, number | number[]> = {
  pickup: 6,
  place: 11,
  rotate: 5,
  slider: 7,
  invalid: [14, 28, 14],
  victory: [14, 32, 18, 32, 28],
};

export function triggerHaptic(kind: HapticKind): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[kind]);
    }
  } catch {
    // Ignore on unsupported devices
  }
}
