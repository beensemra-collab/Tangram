import { useMemo, useState } from 'react';
import { ArrowLeft, Lock, Moon, Star, Sun } from 'lucide-react';
import { LETTER_CURRICULUM, LetterEntry } from '../game/pieces';
import { getPuzzlesForId } from '../game/allPuzzles';
import { StudioTheme } from '../game/themes';
import { SaveState, isCurriculumEntryUnlocked } from '../game/storage';
import { StudioBackdrop } from './StudioBackdrop';

interface LetterSelectScreenProps {
  save: SaveState;
  studioTheme: StudioTheme;
  onToggleTheme: () => void;
  onBack: () => void;
  onSelectLetter: (letterId: string) => void;
}

export function LetterSelectScreen({
  save,
  studioTheme,
  onToggleTheme,
  onBack,
  onSelectLetter,
}: LetterSelectScreenProps) {
  const [notice, setNotice] = useState<string | null>(null);

  const entryPuzzleIds = useMemo(
    () => LETTER_CURRICULUM.map((e) => getPuzzlesForId(e.id).map((p) => p.id)),
    []
  );

  const totalSolvedAll = useMemo(() => {
    let s = 0;
    for (const ids of entryPuzzleIds) {
      for (const id of ids) {
        if ((save.starsByPuzzle[id] ?? 0) > 0) s++;
      }
    }
    return s;
  }, [entryPuzzleIds, save.starsByPuzzle]);

  const handleTap = (entry: LetterEntry, index: number, unlocked: boolean) => {
    if (unlocked) {
      setNotice(null);
      onSelectLetter(entry.id);
    } else {
      const prev = LETTER_CURRICULUM[index - 1];
      setNotice(
        prev
          ? `${entry.title} açmak için önce ${prev.title} bölümünü tamamla.`
          : `${entry.title} henüz kilitli.`
      );
    }
  };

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
        <button
          type="button"
          onClick={onBack}
          aria-label="Ana menüye dön"
          title="Ana menüye dön"
          className="min-h-[44px] min-w-[44px] -ml-2 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
          Harf Seçimi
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

      <main className="relative z-10 flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5 pb-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <p className="text-sm text-[var(--text-secondary)]">
            14 harf ve her iki harften sonra 1 Efsane final · Kademeler sırayla açılır.
          </p>
          <div className="font-mono-num text-[11px] font-medium text-[var(--text-primary)] shrink-0 whitespace-nowrap">
            {totalSolvedAll}/161 tamamlandı
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-xl px-4 py-3 text-sm animate-soft-pop border"
            style={{
              backgroundColor: 'var(--hint-bg)',
              borderColor: 'var(--hint-border)',
              color: 'var(--hint-text)',
            }}
          >
            {notice}
          </div>
        )}

        <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5 sm:gap-3">
          {LETTER_CURRICULUM.map((entry, idx) => {
            const ids = entryPuzzleIds[idx];
            const solvedCount = ids.filter((id) => (save.starsByPuzzle[id] ?? 0) > 0).length;
            const stars = ids.reduce((s, id) => s + (save.starsByPuzzle[id] ?? 0), 0);
            const unlocked = isCurriculumEntryUnlocked(idx, entryPuzzleIds, save);
            const completed = solvedCount === ids.length && ids.length > 0;

            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => handleTap(entry, idx, unlocked)}
                aria-label={
                  unlocked
                    ? `${entry.title}, ${solvedCount}/${ids.length} çözüldü`
                    : `${entry.title}, kilitli`
                }
                className={`min-h-[112px] rounded-2xl p-3 flex flex-col items-center justify-between border transition-transform hover:-translate-y-0.5 cursor-pointer text-center glass-card ${
                  unlocked
                    ? completed
                      ? 'shadow-sm'
                      : 'shadow-md'
                    : entry.isFinal
                      ? 'border-dashed opacity-75'
                      : 'opacity-70'
                }`}
                style={
                  unlocked
                    ? completed
                      ? {
                          backgroundColor: 'var(--success-bg)',
                          borderColor: 'var(--success-border)',
                        }
                      : {
                          borderColor: studioTheme.sliderVia,
                          boxShadow: `0 0 0 1px ${studioTheme.sliderFrom}`,
                        }
                    : undefined
                }
              >
                <div className="w-full flex items-center justify-between text-[10px] font-mono-num text-[var(--text-muted)]">
                  <span>{entry.isFinal ? 'FİNAL' : `${entry.pieceCount}P`}</span>
                  {!unlocked && <Lock className="w-3.5 h-3.5 opacity-70" />}
                </div>

                <div
                  className={`font-display leading-none font-bold ${
                    entry.isFinal ? 'text-xl' : 'text-3xl'
                  } ${unlocked ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
                >
                  {entry.isFinal && entry.finalPair
                    ? `${entry.finalPair[0]}–${entry.finalPair[1]}`
                    : entry.letter}
                </div>

                {unlocked ? (
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-num font-medium text-[var(--text-secondary)]">
                    <span>
                      {solvedCount}/{ids.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Star
                        className="w-3 h-3"
                        fill={stars > 0 ? 'var(--star-filled)' : 'transparent'}
                        stroke={stars > 0 ? 'var(--star-filled)' : 'var(--star-empty)'}
                        strokeWidth={2}
                      />
                      {stars}
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-[var(--text-muted)]">Kilitli</div>
                )}
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
