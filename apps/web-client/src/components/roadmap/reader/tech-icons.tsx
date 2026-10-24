import type { SVGProps } from 'react';

export type TechIconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

/**
 * Docker Official Logo (Whale with containers)
 */
export function DockerIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M2.5 13.2c.4 3.7 3.5 6.8 7.3 6.8 4.2 0 7.8-3.1 8.5-7.2.6.1 1.2.1 1.7 0 .8-.2 1.5-.7 1.9-1.3-.6-.3-1.4-.4-2.1-.2-.2-.8-.8-1.5-1.5-1.8-.4 1.2-1.2 2-2.3 2.5-1.5.7-3.3.4-4.5-.6-.2-.2-.5-.3-.8-.3-.4 0-.8.2-1 .5-.6.8-1.7 1.3-2.8 1.1-.9-.1-1.7-.6-2.2-1.3-.8.4-1.6 1-2.2 1.7z"
        fill="#2496ED"
      />
      {/* Container blocks */}
      <rect x="7" y="9.5" width="2" height="1.8" rx="0.3" fill="#2496ED" />
      <rect x="9.5" y="9.5" width="2" height="1.8" rx="0.3" fill="#2496ED" />
      <rect x="12" y="9.5" width="2" height="1.8" rx="0.3" fill="#2496ED" />
      <rect x="9.5" y="7.2" width="2" height="1.8" rx="0.3" fill="#2496ED" />
      <rect x="12" y="7.2" width="2" height="1.8" rx="0.3" fill="#2496ED" />
      <rect x="4.5" y="9.5" width="2" height="1.8" rx="0.3" fill="#2496ED" />
    </svg>
  );
}

/**
 * Java Official Logo (Coffee cup with steam)
 */
export function JavaIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Steam lines */}
      <path
        d="M9.5 3c.5 1.5-1 2.5-.5 4 .5 1.2 2 .8 1.8 2"
        stroke="#E76F00"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M13.5 2.5c.6 1.8-1.2 2.8-.6 4.5.5 1.2 2 .8 1.8 2"
        stroke="#E76F00"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Cup Base & Saucer */}
      <path
        d="M4.5 13c0 3.3 2.7 6 6 6h3c3.3 0 6-2.7 6-6v-1.5H4.5V13z"
        fill="#5382A1"
      />
      <path
        d="M19.5 12.5c1.4 0 2.5 1.1 2.5 2.5s-1.1 2.5-2.5 2.5v-1.5c.6 0 1-.4 1-1s-.4-1-1-1v-1.5z"
        fill="#5382A1"
      />
      <path
        d="M3 20.5c3 1 15 1 18 0"
        stroke="#E76F00"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Git Official Logo (Branching commit nodes)
 */
export function GitIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="12"
        y="1"
        width="15"
        height="15"
        rx="2.5"
        transform="rotate(45 12 1)"
        fill="#F05032"
      />
      {/* White branching diagram */}
      <circle cx="12" cy="7.5" r="1.5" fill="white" />
      <circle cx="12" cy="16.5" r="1.5" fill="white" />
      <circle cx="16.5" cy="12" r="1.5" fill="white" />
      <path
        d="M12 9v6M12 12l3 0"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * React Official Logo (Atom with orbiting electron rings)
 */
export function ReactIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="2.2" fill="#61DAFB" />
      <ellipse
        cx="12"
        cy="12"
        rx="9.5"
        ry="3.8"
        stroke="#61DAFB"
        strokeWidth="1.4"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9.5"
        ry="3.8"
        transform="rotate(60 12 12)"
        stroke="#61DAFB"
        strokeWidth="1.4"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9.5"
        ry="3.8"
        transform="rotate(120 12 12)"
        stroke="#61DAFB"
        strokeWidth="1.4"
      />
    </svg>
  );
}

/**
 * Python Official Logo (Dual interlocking snakes)
 */
export function PythonIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Blue Top Snake */}
      <path
        d="M11.9 2c-3.1 0-4.9.4-4.9 2.5v2.2h5v.8H5.6C3.5 7.5 2 9.2 2 12.2c0 2.8 1.6 4.3 3.8 4.3h1.8v-2.1c0-2.3 2-4.1 4.3-4.1h4.9V8c0-2.3-2-6-4.9-6zm-1.8 1.6a.9.9 0 110 1.8.9.9 0 010-1.8z"
        fill="#3776AB"
      />
      {/* Yellow Bottom Snake */}
      <path
        d="M12.1 22c3.1 0 4.9-.4 4.9-2.5v-2.2h-5v-.8h6.4c2.1 0 3.6-1.7 3.6-4.7 0-2.8-1.6-4.3-3.8-4.3h-1.8v2.1c0 2.3-2 4.1-4.3 4.1H7.2V16c0 2.3 2 6 4.9 6zm1.8-1.6a.9.9 0 110-1.8.9.9 0 010 1.8z"
        fill="#FFD43B"
      />
    </svg>
  );
}

/**
 * PostgreSQL / Relational SQL Logo
 */
export function PostgresIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="4" width="18" height="16" rx="4" fill="#336791" />
      <path
        d="M7 8h10M7 12h10M7 16h6"
        stroke="white"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="16.5" cy="16" r="1.5" fill="#61DAFB" />
    </svg>
  );
}

/**
 * Spring Boot Official Logo (Green leaf badge)
 */
export function SpringBootIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="10" fill="#6DB33F" />
      <path
        d="M12 5c3.5 2 6 5.5 6 9.5 0 2.5-1.5 4.5-4 4.5s-4-2-4-4.5c0-3.5 2-6 2-9.5z"
        fill="white"
      />
    </svg>
  );
}

/**
 * Linux Official Mascot / Shield Icon
 */
export function LinuxIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" fill="#FCC624" />
      <path
        d="M12 6c-2.5 0-4 2-4 5.5 0 2 .5 4 1 5.5h6c.5-1.5 1-3.5 1-5.5C16 8 14.5 6 12 6z"
        fill="#333333"
      />
      <circle cx="10.5" cy="10" r="0.8" fill="white" />
      <circle cx="13.5" cy="10" r="0.8" fill="white" />
      <polygon points="12,12 11,13.5 13,13.5" fill="#E95420" />
    </svg>
  );
}

/**
 * AI & Neural Machine Learning Icon
 */
export function AiBrainIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="9.5" fill="url(#ai-grad)" />
      {/* Neural network nodes */}
      <circle cx="7.5" cy="12" r="1.6" fill="white" />
      <circle cx="12" cy="7.5" r="1.6" fill="white" />
      <circle cx="12" cy="16.5" r="1.6" fill="white" />
      <circle cx="16.5" cy="12" r="1.6" fill="white" />
      <path
        d="M7.5 12L12 7.5M7.5 12L12 16.5M12 7.5L16.5 12M12 16.5L16.5 12M7.5 12H16.5"
        stroke="white"
        strokeWidth="1.2"
        strokeDasharray="2 1.5"
      />
      <defs>
        <linearGradient id="ai-grad" x1="2.5" y1="2.5" x2="21.5" y2="21.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * Backend Architecture Role Icon
 */
export function BackendRoleIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="3" width="18" height="6.5" rx="2" fill="#2563EB" />
      <rect x="3" y="14.5" width="18" height="6.5" rx="2" fill="#1D4ED8" />
      <circle cx="6.5" cy="6.2" r="1" fill="#93C5FD" />
      <circle cx="9.5" cy="6.2" r="1" fill="#93C5FD" />
      <circle cx="6.5" cy="17.7" r="1" fill="#93C5FD" />
      <circle cx="9.5" cy="17.7" r="1" fill="#93C5FD" />
      <path d="M12 9.5v5" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Frontend Web UI Role Icon
 */
export function FrontendRoleIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect x="2.5" y="3.5" width="19" height="17" rx="3" fill="#0D9488" />
      <rect x="2.5" y="3.5" width="19" height="4.5" rx="3" fill="#0F766E" />
      <circle cx="5.5" cy="5.8" r="0.8" fill="#5EEAD4" />
      <circle cx="8" cy="5.8" r="0.8" fill="#5EEAD4" />
      <circle cx="10.5" cy="5.8" r="0.8" fill="#5EEAD4" />
      <path
        d="M7 13.5l3-3M7 13.5l3 3M14 16.5l3-3M14 10.5l3 3"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * DevOps & Cloud Role Icon
 */
export function DevopsRoleIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#0284C7" />
      {/* Infinite loop loop path */}
      <path
        d="M8.5 9c-1.9 0-3.5 1.3-3.5 3s1.6 3 3.5 3c1.4 0 2.6-.7 3.5-2 .9 1.3 2.1 2 3.5 2 1.9 0 3.5-1.3 3.5-3s-1.6-3-3.5-3c-1.4 0-2.6.7-3.5 2-.9-1.3-2.1-2-3.5-2z"
        stroke="white"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Data Engineer Role Icon
 */
export function DataRoleIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#4F46E5" />
      <ellipse cx="12" cy="7" rx="6" ry="2.2" fill="white" />
      <path
        d="M6 7v5c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2V7"
        stroke="white"
        strokeWidth="1.5"
        fill="none"
      />
      <path
        d="M6 12v5c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v-5"
        stroke="white"
        strokeWidth="1.5"
        fill="none"
      />
    </svg>
  );
}

/**
 * TypeScript Official Logo (Blue square with TS)
 */
export function TypeScriptIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="24" height="24" rx="4" fill="#3178C6" />
      <path
        d="M11 9H5v2.2h2v7.8h2.3v-7.8h1.7V9zm3.5 6.2c.7.4 1.5.7 2.3.7.8 0 1.3-.3 1.3-.8 0-.5-.5-.7-1.4-1-1.3-.5-2.5-1.2-2.5-2.5 0-1.6 1.4-2.8 3.3-2.8 1.1 0 2 .3 2.6.7l-.6 1.8c-.6-.3-1.3-.6-2-.6-.7 0-1.2.3-1.2.7 0 .5.5.7 1.4 1 1.4.5 2.5 1.2 2.5 2.6 0 1.7-1.4 2.8-3.5 2.8-1.2 0-2.3-.3-3-.8l.7-1.8z"
        fill="white"
      />
    </svg>
  );
}

/**
 * JavaScript Official Logo (Yellow square with JS)
 */
export function JavaScriptIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="24" height="24" rx="4" fill="#F7DF1E" />
      <path
        d="M6 17.5c.6.9 1.4 1.4 2.5 1.4 1.5 0 2.4-.8 2.4-2.4v-7.5H8.7v7.5c0 .6-.3.9-.8.9-.4 0-.8-.2-1.1-.6l-.8.7zm7.5-1.1c.9.6 2 .9 3.1.9 1.4 0 2.2-.6 2.2-1.5 0-.9-.7-1.3-2-1.8-1.7-.6-3-1.4-3-3 0-1.8 1.5-3.1 3.8-3.1 1.3 0 2.4.3 3.2.9l-.7 1.8c-.7-.4-1.6-.7-2.5-.7-1 0-1.6.5-1.6 1.2 0 .7.6 1.1 1.9 1.6 1.8.7 3.2 1.5 3.2 3.2 0 2-1.6 3.3-4.2 3.3-1.5 0-2.9-.4-3.8-1.1l.6-1.7z"
        fill="#000000"
      />
    </svg>
  );
}

/**
 * Kubernetes Official Logo (Navy heptagon with helm wheel)
 */
export function KubernetesIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="10" fill="#326CE5" />
      <circle cx="12" cy="12" r="3" fill="white" />
      <path
        d="M12 4v4M12 16v4M4 12h4M16 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M6.3 17.7l2.8-2.8M14.9 9.1l2.8-2.8"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Node.js Official Logo (Green hexagon)
 */
export function NodeJsIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="24" height="24" rx="5" fill="#339933" />
      <path
        d="M12 3l8 4.6v9.2l-8 4.6-8-4.6V7.6L12 3z"
        stroke="white"
        strokeWidth="1.6"
        fill="none"
      />
      <circle cx="12" cy="12" r="2.5" fill="white" />
    </svg>
  );
}

/**
 * Full Stack Web Developer Role Icon (Layered tiers)
 */
export function FullStackRoleIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="24" height="24" rx="5" fill="#6366F1" />
      <rect x="4" y="4" width="16" height="4" rx="1.5" fill="white" />
      <rect x="4" y="10" width="16" height="4" rx="1.5" fill="#C7D2FE" />
      <rect x="4" y="16" width="16" height="4" rx="1.5" fill="#E0E7FF" />
      <circle cx="7" cy="6" r="0.8" fill="#4F46E5" />
      <circle cx="7" cy="12" r="0.8" fill="#4F46E5" />
      <circle cx="7" cy="18" r="0.8" fill="#4F46E5" />
    </svg>
  );
}

/**
 * QA & Automated Testing Role Icon (Shield with Checkmark)
 */
export function QaRoleIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="24" height="24" rx="5" fill="#10B981" />
      <path
        d="M12 4l7 3v5c0 4.5-3.5 8-7 9-3.5-1-7-4.5-7-9V7l7-3z"
        fill="#047857"
      />
      <path
        d="M9 12l2 2 4-4"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Computer Networking Icon
 */
export function NetworkingIcon({ size = 20, className, ...props }: TechIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="24" height="24" rx="5" fill="#0D9488" />
      <circle cx="12" cy="6" r="2.5" fill="white" />
      <circle cx="6" cy="18" r="2.5" fill="white" />
      <circle cx="18" cy="18" r="2.5" fill="white" />
      <path
        d="M12 8.5v4M12 12.5H6v3M12 12.5h6v3"
        stroke="white"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
