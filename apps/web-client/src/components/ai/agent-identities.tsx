import { useId } from 'react';
import { cn } from '@/lib/utils';

interface AgentAvatarProps {
  className?: string;
}

/**
 * Agent 1 visual emblem: NexEdu Learning Assistant.
 * Sky-to-royal-blue geometric roadmap compass & spark representing guided learning and My Roadmap actions.
 */
export function Agent1Avatar({ className }: AgentAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `nexedu-a1-bg-${uid}`;
  const accentId = `nexedu-a1-acc-${uid}`;

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn('size-8 shrink-0', className)}
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id={accentId} x1="12" y1="10" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${bgId})`} />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="11.25" stroke="white" strokeOpacity="0.28" strokeWidth="1.5" />
      {/* Connected roadmap path */}
      <path
        d="M12.5 27.5C12.5 22.5 16.5 22 20 20C23.5 18 27.5 17.5 27.5 12.5"
        stroke={`url(#${accentId})`}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Start & milestone nodes */}
      <circle cx="12.5" cy="27.5" r="3.2" fill="#FFFFFF" />
      <circle cx="20" cy="20" r="2.3" fill="#93C5FD" stroke="#FFFFFF" strokeWidth="1.5" />
      {/* Top-right learning star / spark */}
      <path
        d="M27.5 8.5L28.7 11.3L31.5 12.5L28.7 13.7L27.5 16.5L26.3 13.7L23.5 12.5L26.3 11.3L27.5 8.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Agent 2 visual emblem: NexEdu Deep Research Assistant.
 * Deep-indigo-to-cyan optical lens & orbital evidence nodes representing analytical synthesis and architecture research.
 */
export function Agent2Avatar({ className }: AgentAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `nexedu-a2-bg-${uid}`;
  const ringId = `nexedu-a2-ring-${uid}`;

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn('size-8 shrink-0', className)}
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#312E81" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>
        <linearGradient id={ringId} x1="10" y1="10" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${bgId})`} />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="11.25" stroke="white" strokeOpacity="0.28" strokeWidth="1.5" />
      {/* Orbital research ring */}
      <ellipse
        cx="20"
        cy="20"
        rx="11.5"
        ry="5.5"
        transform="rotate(-30 20 20)"
        stroke={`url(#${ringId})`}
        strokeWidth="1.75"
        strokeOpacity="0.85"
      />
      {/* Analytical prism core */}
      <path
        d="M20 11L27 23.5H13L20 11Z"
        fill="#FFFFFF"
        fillOpacity="0.16"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Evidence focal point */}
      <circle cx="20" cy="19.5" r="2.3" fill="#67E8F9" />
      <circle cx="30" cy="14.5" r="2" fill="#FFFFFF" />
    </svg>
  );
}
