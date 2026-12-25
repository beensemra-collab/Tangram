import {
  DEFAULT_MATERIAL_PALETTE,
  DEFAULT_SOUND_PROFILE,
  DEFAULT_WOOD_THEME,
  MATERIAL_COLLECTIONS,
  MaterialPaletteId,
  SOUND_PROFILE_LABELS,
  STUDIO_THEMES,
  SoundProfileId,
  WoodThemeId,
  getStudioTheme,
} from './themes';

export type ThemeMode = 'light' | 'dark';

export interface SaveState {
  /** Stars earned per puzzle ID (1..3). */
  starsByPuzzle: Record<string, number>;
  /** Highest unlocked index (1-based) per letter ID. Defaults to 1 for 'T'. */
  unlockedByLetter: Record<string, number>;
  theme: ThemeMode;
  soundEnabled: boolean;
  woodTheme: WoodThemeId;
  materialPalette: MaterialPaletteId;
  soundProfile: SoundProfileId;
}

const STORAGE_KEY = 'harf_tangrami_save_v1';
const BACKUP_KEY = 'harf_tangrami_save_corrupt_backup';

const DEFAULT_SAVE: SaveState = {
  starsByPuzzle: {},
  unlockedByLetter: { T: 1 },
  theme: 'light',
  soundEnabled: true,
  woodTheme: DEFAULT_WOOD_THEME,
  materialPalette: DEFAULT_MATERIAL_PALETTE,
  soundProfile: DEFAULT_SOUND_PROFILE,
};

function isValidWoodTheme(v: unknown): v is WoodThemeId {
  return typeof v === 'string' && STUDIO_THEMES.some((t) => t.id === v);
}

function isValidMaterial(v: unknown): v is MaterialPaletteId {
  return typeof v === 'string' && MATERIAL_COLLECTIONS.some((m) => m.id === v);
}

function isValidSound(v: unknown): v is SoundProfileId {
  return typeof v === 'string' && v in SOUND_PROFILE_LABELS;
}

export function loadSaveState(): SaveState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_SAVE };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Geçersiz kayıt biçimi');
    }
    const woodTheme: WoodThemeId = isValidWoodTheme(parsed.woodTheme)
      ? parsed.woodTheme
      : parsed.theme === 'dark'
        ? 'night'
        : DEFAULT_WOOD_THEME;
    const themeObj = getStudioTheme(woodTheme);
    return {
      starsByPuzzle:
        parsed.starsByPuzzle && typeof parsed.starsByPuzzle === 'object'
          ? parsed.starsByPuzzle
          : {},
      unlockedByLetter: {
        T: 1,
        ...(parsed.unlockedByLetter && typeof parsed.unlockedByLetter === 'object'
          ? parsed.unlockedByLetter
          : {}),
      },
      theme: themeObj.isDark ? 'dark' : 'light',
      soundEnabled: parsed.soundEnabled !== false,
      woodTheme,
      materialPalette: isValidMaterial(parsed.materialPalette)
        ? parsed.materialPalette
        : DEFAULT_MATERIAL_PALETTE,
      soundProfile: isValidSound(parsed.soundProfile)
        ? parsed.soundProfile
        : DEFAULT_SOUND_PROFILE,
    };
  } catch {
    try {
      const broken = window.localStorage.getItem(STORAGE_KEY);
      if (broken) {
        window.localStorage.setItem(BACKUP_KEY, broken);
        window.localStorage.setItem('harf_tangrami_recovery_notice', '1');
      }
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    return { ...DEFAULT_SAVE };
  }
}

export function consumeRecoveryNotice(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const flag = window.localStorage.getItem('harf_tangrami_recovery_notice');
    if (flag === '1') {
      window.localStorage.removeItem('harf_tangrami_recovery_notice');
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
}

export function persistSaveState(state: SaveState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function computeStarsForHints(hintsUsed: number): 1 | 2 | 3 {
  if (hintsUsed <= 0) return 3;
  if (hintsUsed === 1) return 2;
  return 1;
}

export function recordPuzzleSolved(
  prev: SaveState,
  letterId: string,
  puzzleId: string,
  puzzleIndex: number,
  maxPuzzlesInLetter: number,
  hintsUsed: number
): { next: SaveState; earnedStars: 1 | 2 | 3; isNewBest: boolean } {
  const earnedStars = computeStarsForHints(hintsUsed);
  const existing = prev.starsByPuzzle[puzzleId] ?? 0;
  const bestStars = Math.max(existing, earnedStars);
  const currentUnlocked = prev.unlockedByLetter[letterId] ?? 1;
  const nextUnlocked = Math.min(maxPuzzlesInLetter, Math.max(currentUnlocked, puzzleIndex + 1));

  const next: SaveState = {
    ...prev,
    starsByPuzzle: {
      ...prev.starsByPuzzle,
      [puzzleId]: bestStars,
    },
    unlockedByLetter: {
      ...prev.unlockedByLetter,
      [letterId]: nextUnlocked,
    },
  };
  return { next, earnedStars, isNewBest: earnedStars > existing };
}

/**
 * Clears all puzzle stars and level unlocks back to the starting state
 * while preserving the player's chosen theme, material, and audio settings.
 */
export function resetGameProgress(prev: SaveState): SaveState {
  return {
    ...prev,
    starsByPuzzle: {},
    unlockedByLetter: { T: 1 },
  };
}

/**
 * Sequential unlock rule for curriculum entries (letters & Efsane finals):
 * - First entry (T) is always unlocked.
 * - Any subsequent entry unlocks as soon as the previous entry has been completed
 *   (all puzzles in previous entry solved with >= 1 star).
 */
export function isCurriculumEntryUnlocked(
  index: number,
  orderedPuzzleIdsByEntry: readonly (readonly string[])[],
  save: SaveState
): boolean {
  if (index <= 0) return true;
  const prevIds = orderedPuzzleIdsByEntry[index - 1];
  if (!prevIds || prevIds.length === 0) return false;
  return prevIds.every((id) => (save.starsByPuzzle[id] ?? 0) > 0);
}
