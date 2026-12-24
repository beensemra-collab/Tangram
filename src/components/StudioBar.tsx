import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  MATERIAL_COLLECTIONS,
  MaterialPaletteId,
  SOUND_PROFILE_LABELS,
  STUDIO_THEMES,
  SoundProfileId,
  WoodThemeId,
} from '../game/themes';

interface StudioBarProps {
  woodTheme: WoodThemeId;
  materialPalette: MaterialPaletteId;
  soundProfile: SoundProfileId;
  soundEnabled: boolean;
  compact?: boolean;
  onSelectTheme: (id: WoodThemeId) => void;
  onSelectMaterial: (id: MaterialPaletteId) => void;
  onSelectSound: (id: SoundProfileId) => void;
  onToggleSound: () => void;
  onHarmony: () => void;
}

const SOUND_IDS: SoundProfileId[] = ['wood', 'marble', 'wind', 'crystal', 'bamboo', 'brass'];

/**
 * Compact Dokunsal Atölye selector strip:
 * 11 studio theme medallions · 10 material swatches · Ahenk harmony trigger · 6 sound profiles.
 */
export function StudioBar({
  woodTheme,
  materialPalette,
  soundProfile,
  soundEnabled,
  compact = false,
  onSelectTheme,
  onSelectMaterial,
  onSelectSound,
  onToggleSound,
  onHarmony,
}: StudioBarProps) {
  return (
    <div
      className={`glass-card ${compact ? 'rounded-2xl p-3 flex flex-col gap-3' : 'rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3'}`}
    >
      {/* 11 Studio Theme Medallions */}
      <div className="flex flex-col gap-1.5 min-w-0">
        {compact && (
          <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
            Atölye Teması (11)
          </div>
        )}
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Atölye temaları">
          {STUDIO_THEMES.map((t) => {
            const active = t.id === woodTheme;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={`${t.name} teması`}
                aria-pressed={active}
                title={`${t.name} · ${t.motif}`}
                onClick={() => onSelectTheme(t.id)}
                className={`w-7 h-7 rounded-full p-0.5 transition-transform cursor-pointer shrink-0 ${
                  active
                    ? 'scale-110 ring-2 ring-[var(--slider-from)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                    : 'hover:scale-105 opacity-85 hover:opacity-100'
                }`}
                style={{
                  background: `linear-gradient(135deg, ${t.swatchPrimary} 52%, ${t.swatchAccent} 52%)`,
                  border: `1px solid ${t.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(28,20,10,0.22)'}`,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Material Collections */}
      <div className="flex flex-col gap-1.5 min-w-0">
        {compact && (
          <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
            Parça Malzemesi (10)
          </div>
        )}
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Parça malzemeleri">
          {MATERIAL_COLLECTIONS.map((m) => {
            const active = m.id === materialPalette;
            return (
              <button
                key={m.id}
                type="button"
                aria-label={`${m.name} malzemesi`}
                aria-pressed={active}
                title={m.name}
                onClick={() => onSelectMaterial(m.id)}
                className={`w-6 h-6 rounded-md transition-transform cursor-pointer shrink-0 ${
                  active
                    ? 'scale-110 ring-2 ring-[var(--slider-from)] ring-offset-1 ring-offset-[var(--bg-canvas)]'
                    : 'hover:scale-105 opacity-80 hover:opacity-100'
                }`}
                style={{
                  background: `linear-gradient(135deg, ${m.swatchA} 50%, ${m.swatchB} 50%)`,
                  border: '1px solid rgba(20,14,8,0.26)',
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Sound Profile & Ahenk */}
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
            className="min-h-[34px] min-w-[34px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <select
            aria-label="Ses profili"
            value={soundProfile}
            onChange={(e) => onSelectSound(e.target.value as SoundProfileId)}
            className="h-[34px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--slider-from)]"
          >
            {SOUND_IDS.map((sid) => (
              <option key={sid} value={sid}>
                {SOUND_PROFILE_LABELS[sid]}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onHarmony}
          title="Uyumlu tema, malzeme ve ses eşleşmesi seç"
          className="h-[34px] px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
          style={{
            backgroundColor: 'var(--hint-bg)',
            borderColor: 'var(--hint-border)',
            color: 'var(--hint-text)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Ahenk</span>
        </button>
      </div>
    </div>
  );
}
