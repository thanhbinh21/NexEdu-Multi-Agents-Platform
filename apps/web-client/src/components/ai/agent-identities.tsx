import { FileSearch } from 'lucide-react';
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

/** CV/JD entry mark, grouped with the other learner AI identities. */
export function CareerRoadmapAvatar({ className }: AgentAvatarProps) {
  return <FileSearch aria-hidden="true" className={cn('size-8 shrink-0 text-info', className)} />;
}
