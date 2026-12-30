import { useId } from "react";
import { cn } from "@/lib/utils";

interface PrismaLogoProps {
  /** Height of the P isotipo in pixels */
  iconHeight?: number;
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
}

/**
 * Official PRISMA brand mark (Manual de Identidad PRISMA · SHA de Venezuela).
 * - Azul Abisal PRISMA: #02334C
 * - Cian Refracción: #00B4D8
 * - Destello Espectral: #F472B6
 *
 * Follows brand guidelines: intact aspect ratio, no drop shadows or strokes.
 */
export function PrismaLogo({
  iconHeight = 64,
  showWordmark = true,
  wordmarkClassName,
  className,
}: PrismaLogoProps) {
  const uid = useId().replace(/:/g, "");
  const baseGradId = `prisma-base-${uid}`;
  const cyanGlowId = `prisma-cyan-${uid}`;
  const pinkGlowId = `prisma-pink-${uid}`;
  const violetGlowId = `prisma-violet-${uid}`;
  const whiteCoreId = `prisma-core-${uid}`;
  const clipId = `prisma-clip-${uid}`;

  // Native viewBox is 120 x 164 (ratio ~0.7317)
  const iconWidth = Math.round((iconHeight * 120) / 164);

  return (
    <div className={cn("inline-flex items-center gap-4 select-none", className)}>
      <svg
        width={iconWidth}
        height={iconHeight}
        viewBox="0 0 120 164"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="PRISMA"
        className="shrink-0"
      >
        <defs>
          {/* Azul Abisal PRISMA base gradient */}
          <linearGradient
            id={baseGradId}
            x1="10"
            y1="8"
            x2="96"
            y2="156"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#054160" />
            <stop offset="55%" stopColor="#02334C" />
            <stop offset="100%" stopColor="#02283D" />
          </linearGradient>

          {/* Outer indigo/violet dispersion localized to the right outer curve */}
          <radialGradient
            id={violetGlowId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(100 66) rotate(102) scale(48 40)"
          >
            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#4F46E5" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#02334C" stopOpacity="0" />
          </radialGradient>

          {/* Cian Refracción (#00B4D8) upper/lower optical halo */}
          <radialGradient
            id={cyanGlowId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(102 54) rotate(68) scale(46 34)"
          >
            <stop offset="0%" stopColor="#00B4D8" stopOpacity="0.94" />
            <stop offset="52%" stopColor="#00B4D8" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#00B4D8" stopOpacity="0" />
          </radialGradient>

          {/* Destello Espectral (#F472B6) magenta refraction */}
          <radialGradient
            id={pinkGlowId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(106 62) rotate(90) scale(31 26)"
          >
            <stop offset="0%" stopColor="#F472B6" stopOpacity="0.98" />
            <stop offset="50%" stopColor="#F472B6" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#F472B6" stopOpacity="0" />
          </radialGradient>

          {/* Pure white optical refraction core */}
          <radialGradient
            id={whiteCoreId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(109 60) rotate(90) scale(18 13)"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="55%" stopColor="#FFF1F7" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>

          <clipPath id={clipId}>
            {/* PRISMA geometric 'P' monogram with faceted split */}
            <path d="M24 8H64C92.7188 8 114 29.2812 114 58C114 86.7188 92.7188 108 64 108H50C44.4772 108 40 112.477 40 118V122C40 140.778 24.7777 156 6 156H6V117C6 97.67 21.67 82 41 82H64C77.2548 82 88 71.2548 88 58C88 44.7452 77.2548 34 64 34H37V66.5C37 72.8 32.8 77.4 25.4 81.2C18.5 84.8 11.4 90.3 6 97.8V26C6 16.0589 14.0589 8 24 8Z" />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="120" height="164" fill={`url(#${baseGradId})`} />
          <rect x="0" y="0" width="120" height="164" fill={`url(#${violetGlowId})`} />
          <rect x="0" y="0" width="120" height="164" fill={`url(#${cyanGlowId})`} />
          <rect x="0" y="0" width="120" height="164" fill={`url(#${pinkGlowId})`} />
          <rect x="0" y="0" width="120" height="164" fill={`url(#${whiteCoreId})`} />
        </g>

        {/* Solid Azul Abisal eye dot for crisp contrast inside the counter */}
        <circle cx="62" cy="58" r="14.2" fill="#02334C" />
      </svg>

      {showWordmark ? (
        <span
          className={cn(
            "font-extrabold tracking-[0.06em] text-[#02334C] leading-none",
            wordmarkClassName
          )}
          style={{ fontSize: Math.round(iconHeight * 0.54) }}
        >
          PRISMA
        </span>
      ) : null}
    </div>
  );
}
