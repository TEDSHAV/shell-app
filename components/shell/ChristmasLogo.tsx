import Image from "next/image";
import logo from "@/app/logo.png";

interface ChristmasLogoProps {
  height: number;
  className?: string;
  hatClassName?: string;
}

/**
 * Temporary seasonal wrapper around the SHA logo for internal shell UI.
 * Places a subtle Santa hat on the top-right corner of the logo frame.
 */
export function ChristmasLogo({
  height,
  className,
  hatClassName = "-top-2.5 -right-2.5 w-7 h-7",
}: ChristmasLogoProps) {
  return (
    <span className="relative inline-flex items-center">
      <Image
        src={logo}
        alt="SHA de Venezuela, C.A."
        height={height}
        className={className}
        priority
      />
      <svg
        viewBox="0 0 64 56"
        aria-hidden="true"
        className={`pointer-events-none select-none absolute rotate-[14deg] drop-shadow-[0_1px_2px_rgba(15,23,42,0.22)] ${hatClassName}`}
      >
        {/* Red hat body */}
        <path
          d="M12 38 C14 18, 28 6, 44 10 C54 12, 57 22, 56 32 C50 32, 47 26, 43 24 C41 30, 40 35, 39 40 Z"
          fill="#DC2626"
          stroke="#991B1B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Subtle highlight on left curve */}
        <path
          d="M17 34 C19 20, 29 12, 40 13"
          fill="none"
          stroke="#FCA5A5"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        {/* Fluffy white pom-pom */}
        <circle
          cx="55"
          cy="32"
          r="6"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
        {/* Fluffy white fur brim */}
        <rect
          x="7"
          y="35"
          width="36"
          height="11"
          rx="5.5"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
      </svg>
    </span>
  );
}
