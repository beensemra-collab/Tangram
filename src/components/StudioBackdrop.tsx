import { useId } from 'react';
import { StudioTheme } from '../game/themes';

interface StudioBackdropProps {
  theme: StudioTheme;
  mode: 'showcase' | 'play';
}

function getMotifElements(theme: StudioTheme, stroke: string, strokeScale = 1) {
  const sw = (n: number) => +(n * strokeScale).toFixed(2);
  switch (theme.id) {
    case 'birch':
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth={sw(1)} />
          <path d="M36 12 L48 36 L36 60 L24 36 Z" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <path d="M12 36 L36 24 L60 36 L36 48 Z" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
        </>
      );
    case 'olive':
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <path
            d="M28 18 H44 V28 H54 V44 H44 V54 H28 V44 H18 V28 H28 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw(0.9)}
          />
        </>
      );
    case 'pomegranate':
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <path d="M12 72 V36 A24 24 0 0 1 60 36 V72" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
        </>
      );
    case 'carrara':
      return (
        <>
          <path d="M36 0 L72 36 L36 72 L0 36 Z" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <circle cx="36" cy="36" r="4" fill="none" stroke={stroke} strokeWidth={sw(0.8)} />
        </>
      );
    case 'cedar':
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <path d="M0 36 H72 M36 0 V72" fill="none" stroke={stroke} strokeWidth={sw(0.7)} />
          <rect x="26" y="26" width="20" height="20" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
        </>
      );
    case 'night':
      return (
        <>
          <rect x="20" y="20" width="32" height="32" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <rect
            x="20"
            y="20"
            width="32"
            height="32"
            transform="rotate(45 36 36)"
            fill="none"
            stroke={stroke}
            strokeWidth={sw(0.9)}
          />
        </>
      );
    case 'velvet':
      return (
        <>
          <path d="M36 0 L72 36 L36 72 L0 36 Z" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
          <ellipse cx="36" cy="36" rx="14" ry="20" fill="none" stroke={stroke} strokeWidth={sw(0.75)} />
        </>
      );
    case 'slate':
      return (
        <>
          <circle cx="36" cy="72" r="24" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
          <circle cx="36" cy="72" r="14" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
          <circle cx="0" cy="36" r="24" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
          <circle cx="72" cy="36" r="24" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
        </>
      );
    case 'obsidian':
      return (
        <>
          <path d="M0 0 H72 V72 H0 Z" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
          <path d="M18 54 V18 H54 V46 H26 V30 H42" fill="none" stroke={stroke} strokeWidth={sw(0.9)} />
        </>
      );
    case 'sapphire':
      return (
        <>
          <path
            d="M24 6 H48 L66 24 V48 L48 66 H24 L6 48 V24 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw(0.9)}
          />
          <circle cx="36" cy="36" r="8" fill="none" stroke={stroke} strokeWidth={sw(0.75)} />
        </>
      );
    case 'walnut':
    default:
      return (
        <>
          <path d="M64 0 H0 V64" fill="none" stroke={stroke} strokeWidth={sw(1)} />
          <path d="M0 10 L10 0 M54 64 L64 54" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
          <path d="M28 32 H36 M32 28 V36" fill="none" stroke={stroke} strokeWidth={sw(0.85)} />
        </>
      );
  }
}

/**
 * Dual-layer world-heritage architectural workshop backdrop:
 * - 4-edge radial wall washes tinted by theme `sliderFrom` / `swatchAccent`
 * - Pass 1 (blurred glow halo): `strokeWidth * 2.4`, blur(3.6px dark / 2.8px light)
 * - Pass 2 (crisp engraved motif): clean architectural line work
 * - Center readability mask: smooth radial ramp `0.06 -> 0.48 -> 0.92`
 */
export function StudioBackdrop({ theme, mode }: StudioBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const glowPatId = `studio-glow-${uid}`;
  const linePatId = `studio-line-${uid}`;
  const maskGradId = `studio-mask-grad-${uid}`;
  const maskId = `studio-mask-${uid}`;

  const strokeColor = theme.isDark ? 'rgba(255, 240, 214, 0.85)' : 'rgba(92, 68, 44, 0.85)';
  const haloColor = theme.isDark ? theme.sliderFrom : theme.swatchAccent;
  const tileSize = theme.id === 'walnut' ? 64 : 72;

  const haloOpacity =
    mode === 'showcase' ? (theme.isDark ? 0.3 : 0.18) : theme.isDark ? 0.22 : 0.13;
  const lineOpacity =
    mode === 'showcase' ? (theme.isDark ? 0.22 : 0.19) : theme.isDark ? 0.17 : 0.13;
  const haloBlur = theme.isDark ? 'blur(3.6px)' : 'blur(2.8px)';

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
      aria-hidden="true"
      style={{
        backgroundColor: theme.studioBg,
        backgroundImage: `
          radial-gradient(ellipse 68% 48% at 14% 4%, color-mix(in srgb, ${theme.sliderFrom} ${theme.isDark ? '14%' : '20%'}, transparent) 0%, transparent 68%),
          radial-gradient(ellipse 66% 48% at 88% 8%, color-mix(in srgb, ${theme.swatchAccent} ${theme.isDark ? '12%' : '14%'}, transparent) 0%, transparent 66%),
          radial-gradient(ellipse 64% 52% at 10% 94%, color-mix(in srgb, ${theme.swatchAccent} ${theme.isDark ? '11%' : '12%'}, transparent) 0%, transparent 68%),
          radial-gradient(ellipse 70% 54% at 90% 92%, color-mix(in srgb, ${theme.sliderFrom} ${theme.isDark ? '15%' : '18%'}, transparent) 0%, transparent 70%)
        `,
      }}
    >
      <svg
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id={glowPatId} width={tileSize} height={tileSize} patternUnits="userSpaceOnUse">
            {getMotifElements(theme, haloColor, 2.4)}
          </pattern>
          <pattern id={linePatId} width={tileSize} height={tileSize} patternUnits="userSpaceOnUse">
            {getMotifElements(theme, strokeColor, 1)}
          </pattern>
          <radialGradient id={maskGradId} cx="50%" cy="50%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.92" />
          </radialGradient>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill={`url(#${maskGradId})`} />
          </mask>
        </defs>

        <g mask={`url(#${maskId})`}>
          {/* Pass 1: Blurred glowing motif halo */}
          <rect
            width="100%"
            height="100%"
            fill={`url(#${glowPatId})`}
            opacity={haloOpacity}
            style={{ filter: haloBlur }}
          />
          {/* Pass 2: Crisp engraved architectural motif */}
          <rect width="100%" height="100%" fill={`url(#${linePatId})`} opacity={lineOpacity} />
        </g>
      </svg>
    </div>
  );
}
