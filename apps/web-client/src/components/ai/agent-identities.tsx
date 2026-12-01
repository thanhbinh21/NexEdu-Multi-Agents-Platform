import { cn } from '@/lib/utils';

interface AgentAvatarProps {
  className?: string;
}

/**
 * Agent 1 visual emblem: NexEdu Learning Assistant.
 * Geometric roadmap compass & spark representing guided learning and My Roadmap actions.
 */
export function Agent1Avatar({ className }: AgentAvatarProps) {
  return (
    <svg
      viewBox="7 6 27 27"
      fill="none"
      aria-hidden="true"
      className={cn('size-8 shrink-0 text-primary', className)}
    >
      {/* Connected roadmap path */}
      <path
        d="M12.5 27.5C12.5 22.5 16.5 22 20 20C23.5 18 27.5 17.5 27.5 12.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Start & milestone nodes */}
      <circle cx="12.5" cy="27.5" r="3.2" fill="currentColor" />
      <circle cx="20" cy="20" r="2.3" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.5" />
      {/* Top-right learning star / spark */}
      <path
        d="M27.5 8.5L28.7 11.3L31.5 12.5L28.7 13.7L27.5 16.5L26.3 13.7L23.5 12.5L26.3 11.3L27.5 8.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Agent 2 visual emblem: NexEdu Deep Research Assistant.
 * Optical lens & orbital evidence nodes representing analytical synthesis and architecture research.
 */
export function Agent2Avatar({ className }: AgentAvatarProps) {
  return (
    <svg
      viewBox="7 6 28 28"
      fill="none"
      aria-hidden="true"
      className={cn('size-8 shrink-0 text-info', className)}
    >
      {/* Orbital research ring */}
      <ellipse
        cx="20"
        cy="20"
        rx="11.5"
        ry="5.5"
        transform="rotate(-30 20 20)"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeOpacity="0.75"
      />
      {/* Analytical prism core */}
      <path
        d="M20 11L27 23.5H13L20 11Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Evidence focal point */}
      <circle cx="20" cy="19.5" r="2.3" fill="currentColor" />
      <circle cx="30" cy="14.5" r="2" fill="currentColor" />
    </svg>
  );
}

/**
 * Career AI visual emblem: NexEdu CV/JD to My Roadmap.
 * Geometric folded profile sheet paired with a skill-matching node.
 */
export function CareerRoadmapAvatar({ className }: AgentAvatarProps) {
  return (
    <svg
      viewBox="7 6 27 27"
      fill="none"
      aria-hidden="true"
      className={cn('size-8 shrink-0 text-info', className)}
    >
      {/* Folded CV/JD sheet */}
      <path
        d="M12 11.5C12 10.4 12.9 9.5 14 9.5H21.5L26.5 14.5V27.5C26.5 28.6 25.6 29.5 24.5 29.5H14C12.9 29.5 12 28.6 12 27.5V11.5Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Folded corner */}
      <path d="M21 9.5V14.5H26.5" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      {/* Extracted skill lines */}
      <path d="M15.5 18H21.5M15.5 22H19.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      {/* Matched career target node */}
      <circle cx="25.5" cy="24.5" r="3.4" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
      <path d="M28 27L30.5 29.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
