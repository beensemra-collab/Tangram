import { type CSSProperties, useEffect, useState } from 'react';
import { Maximize2, Minimize2, Moon, Play, Sun, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { useFullscreen } from '../game/fullscreen';
import { polygonToSvgPath } from '../game/geometry';
import { buildPocketInnerWalls, outsetPolygon } from '../game/pieceVisual';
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
  onResetProgress?: () => void;
}

const EXPLODE_OFFSETS = [
  { dx: -0.22, dy: -0.18, rot: -4 },
  { dx: 0.24, dy: -0.16, rot: 5 },
  { dx: 0.0, dy: 0.22, rot: -2 },
  { dx: 0.04, dy: -0.02, rot: 2 },
];

const HERO_T_SILHOUETTE = [
  { x: 0, y: 0 },
  { x: 3, y: 0 },
  { x: 3, y: 1 },
  { x: 2, y: 1 },
  { x: 2, y: 4 },
  { x: 1, y: 4 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
] as const;

const HERO_POCKET_VERTS = outsetPolygon(HERO_T_SILHOUETTE, 0.044);
const HERO_POCKET_PATH = polygonToSvgPath(HERO_POCKET_VERTS);
const HERO_POCKET_RIM_PATH = polygonToSvgPath(outsetPolygon(HERO_T_SILHOUETTE, 0.048));
const HERO_POCKET_WALLS = buildPocketInnerWalls(HERO_POCKET_VERTS, 0.016, 0.048);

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
  onResetProgress,
}: HomeScreenProps) {
  const [assembled, setAssembled] = useState(true);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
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
          {onResetProgress && (
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              aria-label="Oyunu sıfırla"
              title="Oyunu sıfırla"
              className="min-h-[42px] min-w-[42px] rounded-xl glass-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--warn-icon)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-[18px] h-[18px]" />
            </button>
          )}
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

                {/* Carved recessed T pocket matching the GameBoard pit */}
                <defs>
                  <clipPath id="home-hero-pocket-clip">
                    <path d={HERO_POCKET_PATH} />
                  </clipPath>
                </defs>
                <path
                  d={HERO_POCKET_PATH}
                  fill="var(--silhouette-fill)"
                  shapeRendering="geometricPrecision"
                />
                <path
                  d={HERO_POCKET_PATH}
                  fill="url(#home-hero-pocket-floor-grad)"
                  pointerEvents="none"
                />
                <g clipPath="url(#home-hero-pocket-clip)" pointerEvents="none">
                  <path
                    d={HERO_POCKET_PATH}
                    fill="#000000"
                    filter="url(#home-hero-pocket-depth)"
                  />
                  {HERO_POCKET_WALLS.map((wall, idx) =>
                    wall.kind === 'drop' ? (
                      <path
                        key={idx}
                        d={wall.d}
                        fill="#080402"
                        fillOpacity={0.34 + (1 - wall.shade) * 0.28}
                        shapeRendering="geometricPrecision"
                      />
                    ) : (
                      <path
                        key={idx}
                        d={wall.d}
                        fill="#FFEED2"
                        fillOpacity={0.07 + wall.shade * 0.08}
                        shapeRendering="geometricPrecision"
                      />
                    )
                  )}
                </g>
                <path
                  d={HERO_POCKET_RIM_PATH}
                  fill="none"
                  stroke="url(#home-hero-pocket-rim)"
                  strokeWidth={0.042}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />

                {/* 3 global coplanar passes so no piece ever paints shadow/walls over a neighbor */}
                {(() => {
                  const heroPieces = T_PIECES.map((piece, idx) => {
                    const off = assembled ? { dx: 0, dy: 0, rot: 0 } : EXPLODE_OFFSETS[idx];
                    const toneIdx = piece.toneIndex % tones.length;
                    const tone = tones[toneIdx];
                    const outline = getPieceOutlineColor(tone, true);
                    const cx = piece.vertices.reduce((s, v) => s + v.x, 0) / piece.vertices.length;
                    const cy = piece.vertices.reduce((s, v) => s + v.y, 0) / piece.vertices.length;
                    const transformStyle: CSSProperties = {
                      transform: `translate(${off.dx}px, ${off.dy}px) rotate(${off.rot}deg)`,
                      transformOrigin: `${cx}px ${cy}px`,
                      transition: 'transform 380ms cubic-bezier(0.32, 0, 0.28, 1)',
                    };
                    return { piece, toneIdx, tone, outline, transformStyle };
                  });

                  const state = assembled ? 'seated' : 'selected';
                  const shadowFilter = assembled
                    ? 'url(#home-hero-shadow-seated)'
                    : 'url(#home-hero-shadow-rest)';

                  return (
                    <>
                      <g filter={shadowFilter} pointerEvents="none">
                        {heroPieces.map(({ piece, toneIdx, tone, outline, transformStyle }) => (
                          <g key={`sh-${piece.id}`} style={transformStyle}>
                            <WoodenPiece
                              id={piece.id}
                              clipId={`home-clip-${piece.id}`}
                              idPrefix="home-hero"
                              toneIdx={toneIdx}
                              tone={tone}
                              vertices={piece.vertices}
                              state={state}
                              layer="shadow"
                              omitShadowFilter
                              baseOutline={outline}
                              interactive={false}
                            />
                          </g>
                        ))}
                      </g>
                      <g pointerEvents="none">
                        {heroPieces.map(({ piece, toneIdx, tone, outline, transformStyle }) => (
                          <g key={`wl-${piece.id}`} style={transformStyle}>
                            <WoodenPiece
                              id={piece.id}
                              clipId={`home-clip-${piece.id}`}
                              idPrefix="home-hero"
                              toneIdx={toneIdx}
                              tone={tone}
                              vertices={piece.vertices}
                              state={state}
                              layer="walls"
                              baseOutline={outline}
                              interactive={false}
                            />
                          </g>
                        ))}
                      </g>
                      <g>
                        {heroPieces.map(({ piece, toneIdx, tone, outline, transformStyle }) => (
                          <g key={`tp-${piece.id}`} style={transformStyle}>
                            <WoodenPiece
                              id={piece.id}
                              clipId={`home-clip-${piece.id}`}
                              idPrefix="home-hero"
                              toneIdx={toneIdx}
                              tone={tone}
                              vertices={piece.vertices}
                              state={state}
                              layer="top"
                              baseOutline={outline}
                              interactive={false}
                            />
                          </g>
                        ))}
                      </g>
                    </>
                  );
                })()}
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

      {resetConfirmOpen && onResetProgress && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 8, 6, 0.58)', backdropFilter: 'blur(4px)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="home-reset-title"
          onClick={() => setResetConfirmOpen(false)}
        >
          <div
            className="animate-soft-pop w-full max-w-sm rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-2xl p-5 flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="home-reset-title" className="font-display text-lg font-bold">
                Oyunu Sıfırla
              </h2>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                aria-label="Kapat"
                className="min-h-[40px] min-w-[40px] -mr-2 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Tüm kazanılan yıldızlar ve açılan bulmacalar sıfırlanıp oyun en baştan başlayacak. Tema ve ses tercihlerin korunur.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="h-10 px-4 rounded-xl border border-[var(--border-hairline)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetConfirmOpen(false);
                  onResetProgress();
                }}
                className="h-10 px-4 rounded-xl text-sm font-semibold text-white cursor-pointer hover:brightness-95"
                style={{ backgroundColor: '#B84230' }}
              >
                Evet, Sıfırla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
