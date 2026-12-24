import { useId } from 'react';
import { StudioTheme } from '../game/themes';

interface StudioBackdropProps {
  theme: StudioTheme;
  mode: 'showcase' | 'play';
}

function getMotifElements(theme: StudioTheme, stroke: string) {
  switch (theme.id) {
    case 'birch':
      // Minimal Nordic lattice & star diamond
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth="1" />
          <path d="M36 12 L48 36 L36 60 L24 36 Z" fill="none" stroke={stroke} strokeWidth="0.9" />
          <path d="M12 36 L36 24 L60 36 L36 48 Z" fill="none" stroke={stroke} strokeWidth="0.9" />
        </>
      );
    case 'olive':
      // Minimal stepped geometric cross (Chakana hint)
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth="0.9" />
          <path
            d="M28 18 H44 V28 H54 V44 H44 V54 H28 V44 H18 V28 H28 Z"
            fill="none"
            stroke={stroke}
            strokeWidth="0.9"
          />
        </>
      );
    case 'pomegranate':
      // Delicate arch grid
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth="0.9" />
          <path d="M12 72 V36 A24 24 0 0 1 60 36 V72" fill="none" stroke={stroke} strokeWidth="0.9" />
        </>
      );
    case 'carrara':
      // Architectural marble inlay diamond grid
      return (
        <>
          <path d="M36 0 L72 36 L36 72 L0 36 Z" fill="none" stroke={stroke} strokeWidth="0.9" />
          <circle cx="36" cy="36" r="4" fill="none" stroke={stroke} strokeWidth="0.8" />
        </>
      );
    case 'cedar':
      // Minimal woven band lines
      return (
        <>
          <path d="M72 0 H0 V72" fill="none" stroke={stroke} strokeWidth="0.9" />
          <path d="M0 36 H72 M36 0 V72" fill="none" stroke={stroke} strokeWidth="0.7" />
          <rect x="26" y="26" width="20" height="20" fill="none" stroke={stroke} strokeWidth="0.9" />
        </>
      );
    case 'night':
      // Soft Moroccan zellige 8-point geometric outline
      return (
        <>
          <rect x="20" y="20" width="32" height="32" fill="none" stroke={stroke} strokeWidth="0.9" />
          <rect
            x="20"
            y="20"
            width="32"
            height="32"
            transform="rotate(45 36 36)"
            fill="none"
            stroke={stroke}
            strokeWidth="0.9"
          />
        </>
      );
    case 'velvet':
      // Fine guilloche diamond oval
      return (
        <>
          <path d="M36 0 L72 36 L36 72 L0 36 Z" fill="none" stroke={stroke} strokeWidth="0.9" />
          <ellipse cx="36" cy="36" rx="14" ry="20" fill="none" stroke={stroke} strokeWidth="0.75" />
        </>
      );
    case 'slate':
      // Calm Japanese seigaiha concentric arcs
      return (
        <>
          <circle cx="36" cy="72" r="24" fill="none" stroke={stroke} strokeWidth="0.85" />
          <circle cx="36" cy="72" r="14" fill="none" stroke={stroke} strokeWidth="0.85" />
          <circle cx="0" cy="36" r="24" fill="none" stroke={stroke} strokeWidth="0.85" />
          <circle cx="72" cy="36" r="24" fill="none" stroke={stroke} strokeWidth="0.85" />
        </>
      );
    case 'obsidian':
      // Minimal angular fret frame
      return (
        <>
          <path d="M0 0 H72 V72 H0 Z" fill="none" stroke={stroke} strokeWidth="0.85" />
          <path d="M18 54 V18 H54 V46 H26 V30 H42" fill="none" stroke={stroke} strokeWidth="0.9" />
        </>
      );
    case 'sapphire':
      // Octagonal tile outline
      return (
        <>
          <path
            d="M24 6 H48 L66 24 V48 L48 66 H24 L6 48 V24 Z"
            fill="none"
            stroke={stroke}
            strokeWidth="0.9"
          />
          <circle cx="36" cy="36" r="8" fill="none" stroke={stroke} strokeWidth="0.75" />
        </>
      );
    case 'walnut':
    default:
      // Quiet-luxury Pentamus architectural drafting grid + chevron corner ticks
      return (
        <>
          <path d="M64 0 H0 V64" fill="none" stroke={stroke} strokeWidth="1" />
          <path d="M0 10 L10 0 M54 64 L64 54" fill="none" stroke={stroke} strokeWidth="0.85" />
          <path d="M28 32 H36 M32 28 V36" fill="none" stroke={stroke} strokeWidth="0.85" />
        </>
      );
  }
}

/**
 * Calm, grounded quiet-luxury architectural workshop backdrop:
 * - Warm studio wall tone with two soft directional radial lamps
 * - Center-masked pure vector geometric motif (opacity 0.13–0.22) so the center board breathes cleanly
 */
export function StudioBackdrop({ theme, mode }: StudioBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const patId = `studio-motif-${uid}`;
  const maskGradId = `studio-mask-grad-${uid}`;
  const maskId = `studio-mask-${uid}`;

  const strokeColor = theme.isDark ? 'rgba(255, 240, 214, 0.72)' : 'rgba(92, 68, 44, 0.72)';
  const tileSize = theme.id === 'walnut' ? 64 : 72;
  const motifOpacity = mode === 'showcase' ? 0.2 : 0.16;

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
      aria-hidden="true"
      style={{
        backgroundColor: theme.studioBg,
        backgroundImage: `
          radial-gradient(ellipse 72% 58% at 16% 6%, ${theme.glowFill} 0%, transparent 66%),
          radial-gradient(ellipse 68% 60% at 86% 90%, ${theme.glowWarm} 0%, transparent 72%)
        `,
      }}
    >
      <svg
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
        opacity={motifOpacity}
      >
        <defs>
          <pattern id={patId} width={tileSize} height={tileSize} patternUnits="userSpaceOnUse">
            {getMotifElements(theme, strokeColor)}
          </pattern>
          <radialGradient id={maskGradId} cx="50%" cy="50%" r="64%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.18" />
            <stop offset="42%" stopColor="#000000" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
          </radialGradient>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill={`url(#${maskGradId})`} />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patId})`} mask={`url(#${maskId})`} />
      </svg>
    </div>
  );
}
