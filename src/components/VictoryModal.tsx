import { useEffect } from 'react';
import { ArrowRight, Eye, List, RotateCcw, Star } from 'lucide-react';
import { formatTurkishPerimeter } from '../game/geometry';
import { formatTurkishArea } from '../game/allPuzzles';
import { DIFFICULTY_LABEL } from '../game/pieces';
import { PuzzleDef } from '../game/puzzlesT';
import { MaterialPaletteId, StudioTheme } from '../game/themes';
import { SilhouettePreview } from './SilhouettePreview';

interface VictoryModalProps {
  puzzle: PuzzleDef;
  studioTheme: StudioTheme;
  materialPalette: MaterialPaletteId;
  earnedStars: 1 | 2 | 3;
  hintsUsed: number;
  hasNext: boolean;
  nextLabel?: string;
  onNext: () => void;
  onReplay: () => void;
  onBackToList: () => void;
  onInspectBoard: () => void;
}

export function VictoryModal({
  puzzle,
  studioTheme,
  materialPalette,
  earnedStars,
  hintsUsed,
  hasNext,
  nextLabel = 'Sonraki Bulmaca',
  onNext,
  onReplay,
  onBackToList,
  onInspectBoard,
}: VictoryModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (hasNext) onNext();
        else onBackToList();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onInspectBoard();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, onNext, onBackToList, onInspectBoard]);

  const hintSummary =
    hintsUsed === 0
      ? 'İpucusuz çözüldü'
      : hintsUsed === 1
        ? '1 ipucu kullanıldı'
        : `${hintsUsed} ipucu kullanıldı`;

  const kicker = puzzle.letterId.startsWith('FINAL_')
    ? `${puzzle.letterId.replace('FINAL_', '').split('').join('–')} Efsane Final`
    : `${puzzle.letterId} Harfi · ${DIFFICULTY_LABEL[puzzle.difficulty]} ${puzzle.index}`;

  const rawPerim = formatTurkishPerimeter(puzzle.perimeter);
  const perimMatch = rawPerim.match(/^([^(]+?)(?:\s*\((.+)\))?$/);
  const perimMain = perimMatch ? perimMatch[1] : rawPerim;
  const perimExact = perimMatch?.[2] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 8, 6, 0.64)', backdropFilter: 'blur(4px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div
        className="animate-soft-pop w-full max-w-md rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-6 flex flex-col gap-5"
        style={{ boxShadow: '0 28px 64px -18px rgba(0, 0, 0, 0.55)' }}
      >
        <div className="text-center flex flex-col items-center gap-2">
          <p className="text-[11px] font-mono-num font-medium text-[var(--text-muted)]">
            {kicker}
          </p>
          <h2 id="victory-title" className="font-display text-2xl font-bold text-[var(--text-primary)]">
            {puzzle.name} Tamamlandı
          </h2>

          {/* Stamped brass star rating */}
          <div className="flex items-center gap-2 pt-1" aria-label={`${earnedStars} yıldız kazanıldı`}>
            {[1, 2, 3].map((s) => {
              const filled = s <= earnedStars;
              return (
                <Star
                  key={s}
                  className={`w-8 h-8 ${filled ? 'animate-star-stamp' : ''}`}
                  style={{ animationDelay: `${(s - 1) * 110}ms` }}
                  fill={filled ? 'var(--star-filled)' : 'transparent'}
                  stroke={filled ? 'var(--star-filled)' : 'var(--star-empty)'}
                  strokeWidth={1.75}
                />
              );
            })}
          </div>
          <p className="text-sm text-[var(--text-secondary)]">{hintSummary}</p>
        </div>

        {/* Recessed preview cavity with kintsugi symmetry axis */}
        <div
          className="h-44 w-full rounded-xl p-3 flex items-center justify-center"
          style={{
            backgroundColor: studioTheme.cavityBg,
            border: `1.5px solid ${studioTheme.cavityBorder}`,
            boxShadow: 'var(--cavity-shadow)',
          }}
        >
          <SilhouettePreview
            puzzle={puzzle}
            solved
            showSymmetryAxes={puzzle.symmetryAxes > 0}
            materialPalette={materialPalette}
            isDark={studioTheme.isDark}
            className="w-full h-full"
          />
        </div>

        {/* Math info strip */}
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2 py-3 border-y border-[var(--border-hairline)] text-center">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Alan</div>
              <div className="font-mono-num text-lg font-semibold text-[var(--text-primary)]">
                {formatTurkishArea(puzzle.area)} br²
              </div>
            </div>
            <div className="border-x border-[var(--border-hairline)] px-1">
              <div className="text-[11px] text-[var(--text-muted)]">Çevre</div>
              <div className="font-mono-num text-lg font-semibold text-[var(--text-primary)] whitespace-nowrap">
                {perimMain}
              </div>
              {perimExact && (
                <div className="font-mono-num text-[11px] leading-tight text-[var(--text-muted)] whitespace-nowrap">
                  {perimExact}
                </div>
              )}
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Simetri</div>
              <div className="font-mono-num text-lg font-semibold text-[var(--text-primary)]">
                {puzzle.symmetryAxes} eksen
              </div>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)] text-center leading-relaxed">
            {puzzle.note}
          </p>
        </div>

        {/* Action buttons — single dominant Terracotta CTA */}
        <div className="flex flex-col gap-2.5">
          {hasNext ? (
            <button
              type="button"
              data-start="true"
              onClick={onNext}
              className="btn-terracotta h-14 w-full rounded-2xl font-display font-semibold text-base flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>{nextLabel}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onBackToList}
              className="btn-terracotta h-14 w-full rounded-2xl font-display font-semibold text-base flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <List className="w-5 h-5" />
              <span>Listeye Dön</span>
            </button>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onInspectBoard}
              className="min-h-[44px] rounded-xl bg-[var(--bg-subtle)] hover:opacity-90 border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>İncele</span>
            </button>
            <button
              type="button"
              onClick={onReplay}
              className="min-h-[44px] rounded-xl bg-[var(--bg-subtle)] hover:opacity-90 border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Tekrar</span>
            </button>
            <button
              type="button"
              onClick={onBackToList}
              className="min-h-[44px] rounded-xl bg-[var(--bg-subtle)] hover:opacity-90 border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <List className="w-4 h-4" />
              <span>Liste</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
