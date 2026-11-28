'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { TechIcon } from '@/components/ui/tech-icon';

const LEFT_ORBIT_SKILLS = [
  { name: 'Docker', tech: 'docker', delay: 0 },
  { name: 'Kubernetes', tech: 'kubernetes', delay: -4 },
  { name: 'Apache Kafka', tech: 'apache-kafka', delay: -8 },
  { name: 'PostgreSQL', tech: 'postgresql', delay: -12 },
  { name: 'Redis Cache', tech: 'redis', delay: -16 },
  { name: 'AWS Cloud', tech: 'aws', delay: -20 },
];

const RIGHT_ORBIT_SKILLS = [
  { name: 'React 19', tech: 'react', delay: -2 },
  { name: 'Next.js 16', tech: 'nextjs', delay: -6 },
  { name: 'TypeScript', tech: 'typescript', delay: -10 },
  { name: 'Spring Boot', tech: 'spring-boot', delay: -14 },
  { name: 'Java 21', tech: 'java', delay: -18 },
  { name: 'Python', tech: 'python', delay: -22 },
];

export function TechSkillBackdrop() {
  const shouldReduceMotion = useReducedMotion();
  const [viewportHeight, setViewportHeight] = useState(800);

  useEffect(() => {
    const updateHeight = () => {
      setViewportHeight(window.innerHeight || 800);
    };
    updateHeight();
    window.addEventListener('resize', updateHeight, { passive: true });
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  const h = viewportHeight;
  // Left arc: sweeps from x: 15 to deep inward apex x: 94, then curves back to x: 15
  const leftPath = `M 15 65 C 120 ${h * 0.32}, 120 ${h * 0.68}, 15 ${h - 55}`;
  // Right arc: inside 140px container, sweeps from x: 125 to deep inward apex x: 46 (94px from right screen edge)
  const rightPath = `M 125 65 C 20 ${h * 0.32}, 20 ${h * 0.68}, 125 ${h - 55}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none" aria-hidden="true">
      {/* Ambient Radial Glass Glows */}
      <div className="absolute -left-[10%] -top-[10%] size-[550px] rounded-full bg-blue-400/20 blur-[130px]" />
      <div className="absolute -right-[10%] -bottom-[10%] size-[600px] rounded-full bg-indigo-300/20 blur-[140px]" />
      <div className="absolute left-[38%] top-[35%] size-[400px] rounded-full bg-sky-200/15 blur-[110px]" />

      {/* Shared SVG Gradients */}
      <svg className="absolute size-0" aria-hidden="true">
        <defs>
          <linearGradient id="orbit-rail-fade-left" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="12%" stopColor="#3b82f6" stopOpacity="0.6" />
            <stop offset="50%" stopColor="#6366f1" stopOpacity="0.8" />
            <stop offset="88%" stopColor="#3b82f6" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="orbit-rail-fade-right" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0" />
            <stop offset="12%" stopColor="#6366f1" stopOpacity="0.6" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.8" />
            <stop offset="88%" stopColor="#6366f1" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="orbit-pulse-light" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0" />
            <stop offset="50%" stopColor="#2563eb" stopOpacity="1" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* ─── LEFT SKILL ORBIT RAIL ────────────────────────────────────────── */}
      <div className="hidden xl:block fixed left-0 top-0 bottom-0 w-[140px] overflow-visible">
        {/* SVG Curved Track */}
        <svg
          className="absolute inset-0 size-full overflow-visible"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Base rail track */}
          <path
            d={leftPath}
            fill="none"
            stroke="url(#orbit-rail-fade-left)"
            strokeWidth="2"
            strokeDasharray="4 6"
          />
          {/* Moving light pulse along rail */}
          {!shouldReduceMotion && (
            <path
              d={leftPath}
              fill="none"
              stroke="url(#orbit-pulse-light)"
              strokeWidth="3.5"
              strokeDasharray="90 360"
              className="animate-orbit-glow"
            />
          )}
        </svg>

        {/* Orbiting Skill Badges on Left Rail */}
        {LEFT_ORBIT_SKILLS.map((skill) => {
          return (
            <div
              key={`left-orbit-${skill.name}`}
              className={shouldReduceMotion ? 'absolute' : 'animate-skill-orbit'}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                offsetPath: `path("${leftPath}")`,
                offsetRotate: '0deg',
                animationDelay: `${skill.delay}s`,
                ...(shouldReduceMotion
                  ? {
                      offsetDistance: `${Math.abs(skill.delay) * 4.16}%`,
                      opacity: 0.95,
                    }
                  : {}),
              }}
            >
              <div
                title={skill.name}
                className="group relative flex size-10 xl:size-10.5 items-center justify-center rounded-full border-2 border-white bg-white/95 p-1.5 shadow-[0_6px_22px_rgba(29,78,216,0.18),0_2px_6px_rgba(0,0,0,0.08)] backdrop-blur-xl transition-all hover:scale-115 hover:shadow-blue-500/25"
              >
                <TechIcon technology={skill.tech} className="size-5 xl:size-5.5 shrink-0" />
                <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-blue-600 shadow-2xs" />
                <span className="pointer-events-none absolute left-full ml-2 hidden 2xl:inline-block rounded-md border border-blue-100 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity">
                  {skill.name}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── RIGHT SKILL ORBIT RAIL ───────────────────────────────────────── */}
      <div className="hidden xl:block fixed right-0 top-0 bottom-0 w-[140px] overflow-visible">
        {/* SVG Curved Track */}
        <svg
          className="absolute inset-0 size-full overflow-visible"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Base rail track */}
          <path
            d={rightPath}
            fill="none"
            stroke="url(#orbit-rail-fade-right)"
            strokeWidth="2"
            strokeDasharray="4 6"
          />
          {/* Moving light pulse along rail */}
          {!shouldReduceMotion && (
            <path
              d={rightPath}
              fill="none"
              stroke="url(#orbit-pulse-light)"
              strokeWidth="3.5"
              strokeDasharray="90 360"
              className="animate-orbit-glow"
            />
          )}
        </svg>

        {/* Orbiting Skill Badges on Right Rail */}
        {RIGHT_ORBIT_SKILLS.map((skill) => {
          return (
            <div
              key={`right-orbit-${skill.name}`}
              className={shouldReduceMotion ? 'absolute' : 'animate-skill-orbit'}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                offsetPath: `path("${rightPath}")`,
                offsetRotate: '0deg',
                animationDelay: `${skill.delay}s`,
                ...(shouldReduceMotion
                  ? {
                      offsetDistance: `${Math.abs(skill.delay) * 4.16}%`,
                      opacity: 0.95,
                    }
                  : {}),
              }}
            >
              <div
                title={skill.name}
                className="group relative flex size-10 xl:size-10.5 items-center justify-center rounded-full border-2 border-white bg-white/95 p-1.5 shadow-[0_6px_22px_rgba(99,102,241,0.18),0_2px_6px_rgba(0,0,0,0.08)] backdrop-blur-xl transition-all hover:scale-115 hover:shadow-indigo-500/25"
              >
                <TechIcon technology={skill.tech} className="size-5 xl:size-5.5 shrink-0" />
                <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-indigo-600 shadow-2xs" />
                <span className="pointer-events-none absolute right-full mr-2 hidden 2xl:inline-block rounded-md border border-indigo-100 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity">
                  {skill.name}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Center Readability Vignette Scrim */}
      <div className="absolute inset-0 bg-radial-[circle_at_center,transparent_0%,rgba(240,246,255,0.2)_100%]" />
    </div>
  );
}
