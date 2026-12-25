import React, { useId } from 'react';
import { StudioTheme, isDarkColor, mulberry32 } from '../game/themes';

interface StudioChassisProps {
  theme: StudioTheme;
  children: React.ReactNode;
  variant?: 'showcase' | 'board';
  className?: string;
  cavityClassName?: string;
  style?: React.CSSProperties;
  shimmerActive?: boolean;
  /** Optional subtle engraving text centered along the top bezel rail. */
  railLabel?: string;
}

/**
 * Heirloom monoblock solid-hardwood framed board chassis (zero screws/rivets):
 * - Organic deterministic SVG bezier hardwood grain (`grainStroke`, `1.4px`)
 *   replacing flat linear-gradient stripes.
 * - Continuous top bevel catchlight (`inset 0 1px 0 rgba(255,255,255,0.22)`).
 * - Deeply recessed CNC-milled cavity well with soft top-left shadow and warm bottom lip.
 */
export function StudioChassis({
  theme,
  children,
  variant = 'board',
  className = '',
  cavityClassName = '',
  style,
  shimmerActive = false,
  railLabel,
}: StudioChassisProps) {
  const uid = useId().replace(/:/g, '');
  const grainPatId = `chassis-grain-${uid}`;
  const outerRadius = variant === 'showcase' ? 'rounded-[26px]' : 'rounded-[22px] sm:rounded-[26px]';
  const innerRadius = variant === 'showcase' ? 'rounded-[15px]' : 'rounded-[14px] sm:rounded-[16px]';
  const padClass =
    variant === 'showcase'
      ? 'p-[18px] sm:p-[22px]'
      : railLabel
        ? 'pt-[24px] sm:pt-[26px] px-[12px] sm:px-[16px] pb-[12px] sm:pb-[16px]'
        : 'p-[12px] sm:p-[16px]';
  const darkFrame = isDarkColor(theme.chassisVia);
  const darkCavity = isDarkColor(theme.cavityBg);

  const seed = theme.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17);
  const rng = mulberry32(seed);
  const y1 = 14 + rng() * 10;
  const y2 = 42 + rng() * 12;
  const y3 = 72 + rng() * 12;
  const y4 = 104 + rng() * 10;
  const y5 = 134 + rng() * 8;
  const kx = 110 + rng() * 100;
  const ky = 68 + rng() * 24;

  return (
    <div
      className={`relative ${outerRadius} ${padClass} ${className}`}
      style={{
        background: `linear-gradient(158deg, ${theme.chassisFrom} 0%, ${theme.chassisVia} 50%, ${theme.chassisTo} 100%)`,
        border: `1px solid ${theme.chassisBorder}`,
        boxShadow: 'var(--chassis-shadow)',
        ...style,
      }}
    >
      {/* Organic deterministic SVG bezier hardwood grain across the monoblock bezel */}
      <svg
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full ${outerRadius} overflow-hidden`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={grainPatId} width="320" height="160" patternUnits="userSpaceOnUse">
            <path
              d={`M0 ${y1} C72 ${y1 - 8}, 160 ${y1 + 9}, 240 ${y1 - 5} C280 ${y1 - 10}, 304 ${y1 - 3}, 320 ${y1}`}
              fill="none"
              stroke={theme.grainStroke}
              strokeWidth="1.4"
            />
            <path
              d={`M0 ${y2} C64 ${y2 + 9}, ${kx - 36} ${ky - 20}, ${kx} ${ky - 16} C${kx + 42} ${ky - 12}, 256 ${y2 + 7}, 320 ${y2}`}
              fill="none"
              stroke={theme.grainStroke}
              strokeWidth="1.4"
            />
            <ellipse
              cx={kx}
              cy={ky}
              rx="22"
              ry="7.5"
              fill="none"
              stroke={theme.grainStroke}
              strokeWidth="1.2"
              opacity="0.7"
            />
            <path
              d={`M0 ${y3} C80 ${y3 - 7}, ${kx - 30} ${ky + 14}, ${kx + 4} ${ky + 11} C${kx + 50} ${ky + 7}, 268 ${y3 - 8}, 320 ${y3}`}
              fill="none"
              stroke={theme.grainStroke}
              strokeWidth="1.4"
            />
            <path
              d={`M0 ${y4} C92 ${y4 + 8}, 182 ${y4 - 9}, 260 ${y4 + 6} C288 ${y4 + 9}, 306 ${y4 + 4}, 320 ${y4}`}
              fill="none"
              stroke={theme.grainStroke}
              strokeWidth="1.35"
            />
            <path
              d={`M0 ${y5} C68 ${y5 - 6}, 178 ${y5 + 7}, 252 ${y5 - 4} C282 ${y5 - 6}, 302 ${y5 - 2}, 320 ${y5}`}
              fill="none"
              stroke="rgba(255, 232, 198, 0.05)"
              strokeWidth="1.2"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${grainPatId})`} />
      </svg>

      {/* Soft top-down satin finish glaze across bezel */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${outerRadius}`}
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 248, 235, 0.14) 0%, transparent 14%, transparent 86%, rgba(12, 7, 3, 0.28) 100%)',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 0 rgba(10, 5, 2, 0.45)',
        }}
      />

      {/* Quiet engraved label centered on the top bezel rail */}
      {railLabel && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] sm:top-[7px] left-6 right-6 flex items-center justify-center"
        >
          <span
            className="text-[10.5px] font-mono-num tracking-[0.08em] truncate"
            style={{
              color: darkFrame ? 'rgba(255, 244, 224, 0.78)' : 'rgba(28, 34, 42, 0.78)',
              textShadow: darkFrame
                ? '0 -1px 0 rgba(12, 6, 2, 0.5)'
                : '0 1px 0 rgba(255, 255, 255, 0.55)',
            }}
          >
            {railLabel.toLocaleUpperCase('tr-TR')}
          </span>
        </div>
      )}

      {/* Recessed milled cavity well */}
      <div
        className={`relative w-full h-full ${innerRadius} overflow-hidden ${cavityClassName}`}
        style={{
          backgroundColor: theme.cavityBg,
          border: `1.5px solid ${theme.cavityBorder}`,
          boxShadow: 'var(--cavity-shadow)',
        }}
      >
        {children}

        {/* Soft recessed cavity wall depth + warm lower edge reflection */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${innerRadius}`}
          style={{
            boxShadow: darkCavity
              ? 'inset 0 8px 24px rgba(0, 0, 0, 0.72), inset 0 1px 3px rgba(0, 0, 0, 0.58), inset 0 -1px 0 rgba(255, 232, 196, 0.14)'
              : 'inset 0 6px 16px rgba(18, 28, 42, 0.22), inset 0 1px 2px rgba(18, 28, 42, 0.18), inset 0 -1px 0 rgba(255, 255, 255, 0.55)',
          }}
        />

        {/* Victory board shimmer sweep */}
        {shimmerActive && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-board-shimmer"
            style={{
              background:
                'linear-gradient(105deg, transparent 0%, rgba(255, 245, 210, 0.05) 38%, rgba(255, 244, 198, 0.45) 50%, rgba(255, 245, 210, 0.05) 62%, transparent 100%)',
            }}
          />
        )}
      </div>
    </div>
  );
}
