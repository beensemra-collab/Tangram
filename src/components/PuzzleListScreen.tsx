import { ArrowLeft, Home, Lock, Moon, Star, Sun } from 'lucide-react';
import { DIFFICULTY_LABEL, Difficulty, LETTER_CURRICULUM } from '../game/pieces';
import { formatTurkishArea, getPuzzlesForId } from '../game/allPuzzles';
import { MaterialPaletteId, StudioTheme } from '../game/themes';
import { SaveState } from '../game/storage';
import { StudioBackdrop } from './StudioBackdrop';
import { SilhouettePreview } from './SilhouettePreview';

interface PuzzleListScreenProps {
  letterId: string;
  save: SaveState;
  studioTheme: StudioTheme;
  materialPalette: MaterialPaletteId;
  onToggleTheme: () => void;
  onBack: () => void;
  onHome?: () => void;
  onSelectPuzzle: (puzzleId: string) => void;
}

const GROUPS: { key: Difficulty; desc: string }[] = [
  { key: 'kolay', desc: 'Dışbükey veya az köşeli şekiller' },
  { key: 'orta', desc: 'Simetrik ve tanıdık siluetler' },
  { key: 'zor', desc: 'Girintili ve asimetrik biçimler' },
  { key: 'uzman', desc: 'Parça sınırları gizli, çok girintili' },
  { key: 'efsane', desc: 'En az ipuçlu ve en girintili final' },
];

export function PuzzleListScreen({
  letterId,
  save,
  studioTheme,
  materialPalette,
  onToggleTheme,
  onBack,
  onHome,
  onSelectPuzzle,
}: PuzzleListScreenProps) {
  const entry = LETTER_CURRICULUM.find((e) => e.id === letterId);
  const puzzles = getPuzzlesForId(letterId);
  const highestUnlocked = save.unlockedByLetter[letterId] ?? 1;
  const totalSolved = puzzles.filter((p) => (save.starsByPuzzle[p.id] ?? 0) > 0).length;
  const totalStars = puzzles.reduce((s, p) => s + (save.starsByPuzzle[p.id] ?? 0), 0);
  const pieceCount = puzzles[0]?.pieceIds.length ?? 4;
  const area = puzzles[0]?.area ?? 6;
  const isFinal = Boolean(entry?.isFinal);

  return (
    <div className="relative min-h-[100dvh] flex flex-col text-[var(--text-primary)]">
      <StudioBackdrop theme={studioTheme} mode="play" />

      <header
        className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 h-14 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--studio-panel-bg) 90%, transparent)',
          borderColor: 'var(--studio-panel-border)',
        }}
      >
        <div className="flex items-center gap-0.5 -ml-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Harf seçimine dön"
            title="Harf seçimine dön"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              aria-label="Ana sayfa"
              title="Ana sayfa"
              className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Home className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
        <h1 className="font-display text-lg font-bold tracking-tight whitespace-nowrap leading-tight">
          {entry?.title ?? `${letterId} Harfi`}
        </h1>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
          title={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
          className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {studioTheme.isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-5 flex flex-col gap-7 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)] text-xs sm:text-sm text-[var(--text-secondary)]">
          <span>
            {pieceCount} parça ·{' '}
            {isFinal && entry?.finalPair
              ? `${entry.finalPair[1]} seti parçalarıyla · `
              : ''}
            Alan <span className="font-mono-num">{formatTurkishArea(area)}</span> br²
          </span>
          <span className="flex items-center gap-2 font-mono-num font-medium text-[var(--text-primary)] shrink-0 whitespace-nowrap">
            <span>
              {totalSolved}/{puzzles.length}
            </span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span className="inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5" fill="var(--star-filled)" stroke="var(--star-filled)" />
              {totalStars}/{puzzles.length * 3}
            </span>
          </span>
        </div>

        {GROUPS.map((group) => {
          const items = puzzles.filter((p) => p.difficulty === group.key);
          if (items.length === 0) return null;
          return (
            <section key={group.key} className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {DIFFICULTY_LABEL[group.key]}
                </h2>
                <p className="text-xs text-[var(--text-muted)] text-right">{group.desc}</p>
              </div>

              <div className={`grid gap-3 ${items.length === 1 ? 'grid-cols-1 sm:grid-cols-2 max-w-xl' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {items.map((puzzle) => {
                  const stars = save.starsByPuzzle[puzzle.id] ?? 0;
                  const unlocked = puzzle.index <= highestUnlocked;
                  const solved = stars > 0;
                  return (
                    <button
                      key={puzzle.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectPuzzle(puzzle.id)}
                      aria-label={
                        unlocked
                          ? `${puzzle.index}. ${puzzle.name}, ${DIFFICULTY_LABEL[puzzle.difficulty]}, ${stars} yıldız`
                          : `${puzzle.index}. ${puzzle.name}, kilitli`
                      }
                      className={`group rounded-2xl border p-3 flex flex-col gap-2.5 text-left transition-transform glass-card ${
                        unlocked
                          ? 'hover:-translate-y-0.5 cursor-pointer shadow-sm'
                          : 'opacity-70 cursor-not-allowed'
                      }`}
                      style={
                        unlocked
                          ? solved
                            ? { borderColor: 'var(--success-border)' }
                            : { borderColor: studioTheme.chassisBorder }
                          : undefined
                      }
                    >
                      <div
                        className="relative h-28 sm:h-32 w-full rounded-xl p-2 flex items-center justify-center"
                        style={{
                          backgroundColor: studioTheme.cavityBg,
                          border: `1px solid ${studioTheme.cavityBorder}`,
                          boxShadow: 'var(--cavity-shadow)',
                        }}
                      >
                        <div className={`w-full h-full ${!unlocked ? 'opacity-30' : ''}`}>
                          <SilhouettePreview
                            puzzle={puzzle}
                            solved={solved}
                            materialPalette={materialPalette}
                            isDark={studioTheme.isDark}
                          />
                        </div>
                        {!unlocked && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="w-9 h-9 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-muted)]">
                              <Lock className="w-4 h-4" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
                            {String(puzzle.index).padStart(2, '0')}
                          </div>
                          <div className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)] truncate">
                            {puzzle.name}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className="w-3.5 h-3.5"
                              fill={s <= stars ? 'var(--star-filled)' : 'transparent'}
                              stroke={s <= stars ? 'var(--star-filled)' : 'var(--star-empty)'}
                              strokeWidth={2}
                            />
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
