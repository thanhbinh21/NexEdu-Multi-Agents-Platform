import { describe, expect, it } from 'vitest';
import {
  CANONICAL_TECHNOLOGY_ICONS,
  ROLE_ROADMAP_ICONS,
  SEMANTIC_SKILL_ICONS,
  getCanonicalTechnologyKey,
  getRoadmapSemanticIcon,
  getTechnologyIconId,
  getTechnologyIconUrl,
} from './technology-icons';

describe('technology-icons canonical mapping', () => {
  it('maps Auth and Roadmap Java aliases to the exact same canonical Iconify ID', () => {
    expect(getCanonicalTechnologyKey('java')).toBe('java');
    expect(getCanonicalTechnologyKey('java 21')).toBe('java');
    expect(getCanonicalTechnologyKey('java-21')).toBe('java');

    const javaId = getTechnologyIconId('java');
    expect(javaId).toBe('logos:java');
    expect(getTechnologyIconId('java 21')).toBe(javaId);
    expect(getTechnologyIconUrl('java')).toBe('https://api.iconify.design/logos/java.svg');
    expect(getTechnologyIconUrl('java 21')).toBe('https://api.iconify.design/logos/java.svg');
  });

  it('maps React and Next.js aliases consistently', () => {
    expect(getCanonicalTechnologyKey('react 19')).toBe('react');
    expect(getTechnologyIconId('react 19')).toBe('logos:react');

    expect(getCanonicalTechnologyKey('next.js 16')).toBe('nextjs');
    expect(getTechnologyIconId('nextjs')).toBe('logos:nextjs-icon');
  });

  it('maps monochrome simple-icons with explicit canonical brand colors', () => {
    expect(getTechnologyIconId('apache-kafka')).toBe('simple-icons:apachekafka');
    expect(getTechnologyIconUrl('apache-kafka')).toBe('https://api.iconify.design/simple-icons/apachekafka.svg?color=%23231F20');
    expect(getTechnologyIconUrl('kafka')).toBe('https://api.iconify.design/simple-icons/apachekafka.svg?color=%23231F20');

    expect(getTechnologyIconId('spring-boot')).toBe('simple-icons:springboot');
    expect(getTechnologyIconUrl('spring-boot')).toBe('https://api.iconify.design/simple-icons/springboot.svg?color=%236DB33F');
    expect(getTechnologyIconUrl('spring')).toBe('https://api.iconify.design/simple-icons/springboot.svg?color=%236DB33F');
  });

  it('strictly distinguishes SQL from PostgreSQL and MySQL', () => {
    // SQL is a semantic field, not a technology brand ID
    expect(getTechnologyIconId('sql')).toBeUndefined();
    expect(getTechnologyIconUrl('sql')).toBeUndefined();

    // PostgreSQL and MySQL have distinct brand logos
    expect(getTechnologyIconId('postgresql')).toBe('logos:postgresql');
    expect(getTechnologyIconId('mysql')).toBe('logos:mysql');
    expect(getTechnologyIconId('postgresql')).not.toBe(getTechnologyIconId('mysql'));
  });

  it('returns undefined URL for unknown keys without creating arbitrary remote URLs', () => {
    expect(getTechnologyIconId('unknown-tech-key-123')).toBeUndefined();
    expect(getTechnologyIconUrl('unknown-tech-key-123')).toBeUndefined();
  });

  it('covers all 37 technology skill roadmaps', () => {
    expect(Object.keys(CANONICAL_TECHNOLOGY_ICONS).length).toBe(37);
  });

  it('covers all 8 semantic skill roadmaps with Lucide icons', () => {
    const semanticSlugs = [
      'cicd',
      'data-warehousing',
      'machine-learning',
      'microservices',
      'networking',
      'rag-systems',
      'sql',
      'system-design',
    ];
    for (const slug of semanticSlugs) {
      expect(SEMANTIC_SKILL_ICONS[slug]).toBeDefined();
      expect(getRoadmapSemanticIcon(slug)).toBe(SEMANTIC_SKILL_ICONS[slug]);
    }
  });

  it('covers all 29 role roadmap keys with Lucide icons', () => {
    expect(Object.keys(ROLE_ROADMAP_ICONS).length).toBe(29);
    const sampleRoles = ['backend', 'frontend-react', 'frontend-vue', 'full-stack', 'devops', 'cloud-engineer-aws', 'cloud-engineer-multicloud', 'ai-ml-engineer'];
    for (const role of sampleRoles) {
      expect(ROLE_ROADMAP_ICONS[role]).toBeDefined();
      expect(getRoadmapSemanticIcon(role)).toBe(ROLE_ROADMAP_ICONS[role]);
    }
  });
});
