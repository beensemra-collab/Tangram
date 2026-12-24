import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Moon, Play, Sun, Volume2, VolumeX } from 'lucide-react';
import { useFullscreen } from '../game/fullscreen';
import { polygonToSvgPath } from '../game/geometry';
import { T_PIECES } from '../game/pieces';
import {
  MaterialPaletteId,
  SoundProfileId,
  StudioTheme,
  WoodThemeId,
  getPieceOutlineColor,
  getPieceTonesForMaterial,
} from '../game/themes';
import { StudioBackdrop } from './StudioBackdrop';
import { StudioChassis } from './StudioChassis';
import { StudioBar } from './StudioBar';
import { WoodDefs } from './WoodDefs';
import { WoodenPiece } from './WoodenPiece';

interface HomeScreenProps {
  studioTheme: StudioTheme;
  woodTheme: WoodThemeId;
  materialPalette: MaterialPaletteId;
  soundProfile: SoundProfileId;
  soundEnabled: boolean;
  solvedCount: number;
  totalCount: number;
  totalStars: number;
  maxStars: number;
  recoveryToast?: boolean;
  onDismissRecovery?: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSelectTheme: (id: WoodThemeId) => void;
  onSelectMaterial: (id: MaterialPaletteId) => void;
  onSelectSound: (id: SoundProfileId) => void;
  onHarmony: () => void;
  onPlay: () => void;
  onOpenLetters: () => void;
}

const EXPLODE_OFFSETS = [
  { dx: -0.22, dy: -0.18, rot: -4 },
  { dx: 0.24, dy: -0.16, rot: 5 },
  { dx: 0.0, dy: 0.22, rot: -2 },
  { dx: 0.04, dy: -0.02, rot: 2 },
];

export function HomeScreen({
  studioTheme,
  woodTheme,
  materialPalette,
  soundProfile,
  soundEnabled,
  solvedCount,
  totalCount,
  totalStars,
  maxStars,
  recoveryToast = false,
  onDismissRecovery,
  onToggleTheme,
  onToggleSound,
  onSelectTheme,
  onSelectMaterial,
  onSelectSound,
  onHarmony,
  onPlay,
  onOpenLetters,
}: HomeScreenProps) {
  const [assembled, setAssembled] = useState(true);
  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const tones = getPieceTonesForMaterial(materialPalette);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SELECT') return;
        e.preventDefault();
        onPlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPlay, toggleFullscreen]);

  return (
    <div className="relative min-h-[100dvh] flex flex-col text-[var(--text-primary)] overflow-x-hidden">
      <StudioBackdrop theme={studioTheme} mode="showcase" />

      {/* Single-row 3-zone top bar */}
      <header className="relative z-10 w-full max-w-[1680px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center font-display font-bold text-base"
            style={{
              background: `linear-gradient(145deg, ${studioTheme.sliderFrom}, ${studioTheme.sliderTo})`,
              color: '#1C140C',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
            }}
            aria-hidden="true"
          >
            T
          </div>
          <span className="font-display font-bold text-base tracking-tight truncate">
            Harf Tangramı
          </span>
        </div>

        <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={onOpenLetters}
            className="hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Harfler (14)
          </button>
          <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0 whitespace-nowrap">
            {studioTheme.name} · {studioTheme.motif}
          </span>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            aria-pressed={isFullscreen}
            title={isFullscreen ? 'Tam ekrandan çık (F11)' : 'Tam ekran (F11)'}
            className="min-h-[42px] min-w-[42px] rounded-xl glass-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            className="min-h-[42px] min-w-[42px] rounded-xl glass-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            title={studioTheme.isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            className="min-h-[42px] min-w-[42px] rounded-xl glass-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {studioTheme.isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {recoveryToast && (
        <div className="relative z-10 max-w-md mx-auto px-4 mt-1">
          <div
            role="status"
            className="rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-3 border"
            style={{
              backgroundColor: 'var(--warn-bg)',
              borderColor: 'var(--warn-border)',
              color: 'var(--warn-text)',
            }}
          >
            <span>Önceki kayıt dosyası onarılamadı; temiz bir kayıt başlatıldı.</span>
            {onDismissRecovery && (
              <button type="button" onClick={onDismissRecovery} className="font-semibold underline cursor-pointer shrink-0">
                Tamam
              </button>
            )}
          </div>
        </div>
      )}

      {/* 12-column balanced workshop hero showcase */}
      <main className="relative z-10 flex-1 w-full max-w-[1680px] mx-auto px-5 sm:px-8 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12">
        {/* Left 7 columns — Editorial Title & Terracotta Primary Action */}
        <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left gap-6 max-w-2xl mx-auto lg:mx-0">
          <div className="flex flex-col gap-3">
            <h1
              className="font-display font-bold tracking-tight text-[var(--text-primary)] leading-[0.98]"
              style={{ fontSize: 'clamp(2.75rem, 5.2vw, 4.5rem)', textWrap: 'balance' }}
            >
              Harf Tangramı
            </h1>
            <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Ahşap, mermer ve çini parçaları döndür, çevir ve matematiksel olarak doğrulanmış 161 silueti tamamla.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              data-start="true"
              onClick={onPlay}
              className="btn-terracotta h-14 px-9 rounded-2xl font-display font-semibold text-lg flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Oyna</span>
            </button>
            <button
              type="button"
              onClick={onOpenLetters}
              className="h-14 px-7 rounded-2xl glass-card hover:opacity-90 text-[var(--text-primary)] font-display font-semibold text-base flex items-center justify-center transition-opacity cursor-pointer whitespace-nowrap"
            >
              Harfler
            </button>
          </div>

          {/* Monospace summary counters */}
          <div className="font-mono-num text-[11px] sm:text-xs text-[var(--text-muted)] flex items-center gap-x-2.5 gap-y-1 flex-wrap justify-center lg:justify-start">
            <span className="shrink-0 whitespace-nowrap">
              {solvedCount}/{totalCount} bulmaca
            </span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0 whitespace-nowrap">
              ★ {totalStars}/{maxStars} yıldız
            </span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="shrink-0 whitespace-nowrap basis-full sm:basis-auto text-center lg:text-left">
              14 harf ve 7 final
            </span>
          </div>
        </div>

        {/* Right 5 columns — Tactile T showcase inside carved 6-layer StudioChassis */}
        <div className="lg:col-span-5 flex items-center justify-center">
          <StudioChassis
            theme={studioTheme}
            variant="showcase"
            className="w-full max-w-[360px] sm:max-w-[400px] aspect-[4/4.35]"
          >
            <button
              type="button"
              onClick={() => setAssembled((v) => !v)}
              onMouseEnter={() => setAssembled(false)}
              onMouseLeave={() => setAssembled(true)}
              aria-label="Ahşap T parçalarını birleştir veya ayır"
              className="w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--slider-from)] rounded-xl"
            >
              <svg
                viewBox="-0.85 -0.7 4.7 5.4"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                <WoodDefs idPrefix="home-hero" material={materialPalette} />

                {/* Subtle recessed espresso T pocket underneath */}
                <path
                  d="M0 0 H3 V1 H2 V4 H1 V1 H0 Z"
                  fill="var(--silhouette-fill)"
                  stroke="var(--silhouette-stroke)"
                  strokeWidth={0.055}
                  strokeLinejoin="round"
                  strokeOpacity={0.72}
                />
                <path
                  d="M0 0 H3 V1 H2 V4 H1 V1 H0 Z"
                  fill="#000000"
                  filter="url(#home-hero-pocket-depth)"
                  pointerEvents="none"
                />

                {T_PIECES.map((piece, idx) => {
                  const off = assembled ? { dx: 0, dy: 0, rot: 0 } : EXPLODE_OFFSETS[idx];
                  const toneIdx = piece.toneIndex % tones.length;
                  const tone = tones[toneIdx];
                  const outline = getPieceOutlineColor(tone, true);
                  const cx = piece.vertices.reduce((s, v) => s + v.x, 0) / piece.vertices.length;
                  const cy = piece.vertices.reduce((s, v) => s + v.y, 0) / piece.vertices.length;
                  return (
                    <g
                      key={piece.id}
                      style={{
                        transform: `translate(${off.dx}px, ${off.dy}px) rotate(${off.rot}deg)`,
                        transformOrigin: `${cx}px ${cy}px`,
                        transition: 'transform 380ms cubic-bezier(0.32, 0, 0.28, 1)',
                      }}
                    >
                      <WoodenPiece
                        id={piece.id}
                        clipId={`home-clip-${piece.id}`}
                        idPrefix="home-hero"
                        toneIdx={toneIdx}
                        tone={tone}
                        vertices={piece.vertices}
                        state={assembled ? 'seated' : 'selected'}
                        baseOutline={outline}
                        interactive={false}
                      />
                    </g>
                  );
                })}
              </svg>
            </button>
          </StudioChassis>
        </div>
      </main>

      {/* Bottom Studio Strip */}
      <footer className="relative z-10 w-full max-w-[1680px] mx-auto px-4 sm:px-8 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <StudioBar
          woodTheme={woodTheme}
          materialPalette={materialPalette}
          soundProfile={soundProfile}
          soundEnabled={soundEnabled}
          onSelectTheme={onSelectTheme}
          onSelectMaterial={onSelectMaterial}
          onSelectSound={onSelectSound}
          onToggleSound={onToggleSound}
          onHarmony={onHarmony}
        />
      </footer>
    </div>
  );
}
