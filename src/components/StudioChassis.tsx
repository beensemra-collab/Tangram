import React from 'react';
import { StudioTheme, isDarkColor } from '../game/themes';

interface StudioChassisProps {
  theme: StudioTheme;
  children: React.ReactNode;
  variant?: 'showcase' | 'board';
  className?: string;
  cavityClassName?: string;
  shimmerActive?: boolean;
  /** Optional subtle engraving text centered along the top walnut bezel rail. */
  railLabel?: string;
}

/**
 * Heirloom monoblock solid-hardwood framed board chassis (zero screws/rivets):
 * - Continuous beveled American walnut / themed hardwood bezel with satin grain
 * - Whisper-quiet optional engraved top rail label
 * - Deeply recessed CNC-milled cavity well with soft top-left shadow and warm bottom lip
 */
export function StudioChassis({
  theme,
  children,
  variant = 'board',
  className = '',
  cavityClassName = '',
  shimmerActive = false,
  railLabel,
}: StudioChassisProps) {
  const outerRadius = variant === 'showcase' ? 'rounded-[26px]' : 'rounded-[22px] sm:rounded-[26px]';
  const innerRadius = variant === 'showcase' ? 'rounded-[15px]' : 'rounded-[14px] sm:rounded-[16px]';
  const padClass =
    variant === 'showcase'
      ? 'p-[18px] sm:p-[22px]'
      : railLabel
        ? 'pt-[24px] sm:pt-[26px] px-[12px] sm:px-[16px] pb-[12px] sm:pb-[16px]'
        : 'p-[14px] sm:p-[18px]';
  const darkFrame = isDarkColor(theme.chassisVia);
  const darkCavity = isDarkColor(theme.cavityBg);

  return (
    <div
      className={`relative ${outerRadius} ${padClass} ${className}`}
      style={{
        background: `linear-gradient(158deg, ${theme.chassisFrom} 0%, ${theme.chassisVia} 50%, ${theme.chassisTo} 100%)`,
        border: `1px solid ${theme.chassisBorder}`,
        boxShadow: 'var(--chassis-shadow)',
      }}
    >
      {/* Subtle satin wood grain across the monoblock hardwood bezel */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${outerRadius} overflow-hidden`}
        style={{
          backgroundImage: `
            repeating-linear-gradient(
              178.5deg,
              transparent 0px,
              transparent 11px,
              ${theme.grainStroke} 11px,
              ${theme.grainStroke} 12px,
              transparent 12px,
              transparent 22px,
              rgba(255, 232, 198, 0.045) 22px,
              rgba(255, 232, 198, 0.045) 23px
            ),
            linear-gradient(180deg, rgba(255, 248, 235, 0.14) 0%, transparent 14%, transparent 86%, rgba(12, 7, 3, 0.28) 100%)
          `,
        }}
      />

      {/* Crisp continuous top bevel catchlight (zero corner hardware) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${outerRadius}`}
        style={{
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 0 rgba(10, 5, 2, 0.45)',
        }}
      />

      {/* Subtle engraved label centered on the top bezel rail (matches reference gold-dot badge) */}
      {railLabel && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] sm:top-[7px] left-6 right-6 flex items-center justify-center gap-2"
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: theme.sliderFrom,
              boxShadow: '0 0 0 1px rgba(10, 14, 24, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
            }}
          />
          <span
            className="text-[11px] font-mono-num font-semibold tracking-[0.08em] truncate"
            style={{
              color: darkFrame ? 'rgba(244, 248, 255, 0.88)' : 'rgba(28, 34, 42, 0.82)',
              textShadow: darkFrame
                ? '0 -1px 0 rgba(6, 10, 20, 0.55)'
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
