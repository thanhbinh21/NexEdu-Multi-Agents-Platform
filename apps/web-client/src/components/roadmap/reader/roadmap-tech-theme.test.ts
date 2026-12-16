import { describe, expect, it } from 'vitest';
import { BrainCircuit, Cloud, Code2, Compass, Database, Layers, Server, Sparkles } from 'lucide-react';
import { getRoadmapKindTheme, getTechTheme } from './roadmap-tech-theme';

describe('getTechTheme', () => {
  it('matches domain keywords at token boundaries', () => {
    expect(getTechTheme('backend-distributed-failures').domain).toBe('architecture');
  });

  it('gives networking terms precedence over a generic cache term', () => {
    expect(getTechTheme('dns-resolution-and-cache').domain).toBe('networking');
    expect(getTechTheme('redis-cache').domain).toBe('database');
  });
});

describe('getRoadmapKindTheme canonical icon & theme resolution', () => {
  it('resolves sql roadmap to Lucide Database icon, not PostgreSQL', () => {
    const sqlTheme = getRoadmapKindTheme('sql', 'SKILL_BASED');
    expect(sqlTheme.icon).toBe(Database);
  });

  it('provides distinct icons for postgresql and mysql', () => {
    const pgTheme = getRoadmapKindTheme('postgresql', 'SKILL_BASED');
    const mysqlTheme = getRoadmapKindTheme('mysql', 'SKILL_BASED');
    expect(pgTheme.icon).not.toBe(mysqlTheme.icon);
    expect(pgTheme.icon).not.toBe(Database);
    expect(mysqlTheme.icon).not.toBe(Database);
  });

  it('does not conflate tailwind with AI', () => {
    const tailwindTheme = getRoadmapKindTheme('tailwind', 'SKILL_BASED');
    expect(tailwindTheme.icon).not.toBe(Sparkles);
    expect(tailwindTheme.accentHex).not.toBe('#9333EA');
  });

  it('strictly distinguishes java and javascript', () => {
    const javaTheme = getRoadmapKindTheme('java', 'SKILL_BASED');
    const jsTheme = getRoadmapKindTheme('javascript', 'SKILL_BASED');
    expect(javaTheme.icon).not.toBe(jsTheme.icon);
  });

  it('resolves roles to their semantic Lucide icons', () => {
    const cloudTheme = getRoadmapKindTheme('cloud-engineer', 'ROLE_BASED');
    expect(cloudTheme.icon).toBe(Cloud);

    const aiTheme = getRoadmapKindTheme('ai-ml-engineer', 'ROLE_BASED');
    expect(aiTheme.icon).toBe(BrainCircuit);
  });

  it('shares framework icons with their skills while keeping the legacy Frontend icon', () => {
    for (const framework of ['react', 'vue']) {
      const role = getRoadmapKindTheme(`frontend-${framework}`, 'ROLE_BASED');
      expect(role.icon).toBe(getRoadmapKindTheme(framework, 'SKILL_BASED').icon);
    }
    expect(getRoadmapKindTheme('frontend', 'ROLE_BASED').icon).toBe(Code2);
  });

  it('distinguishes related roles and skills even in resume cards with a default kind', () => {
    for (const group of [
      ['cloud-engineer-aws', 'cloud-engineer-multicloud'],
      ['ai-ml-engineer', 'mlops-engineer', 'machine-learning'],
      ['data-engineer', 'database-administrator', 'data-warehousing', 'sql'],
      ['qa', 'security-engineer', 'devsecops'],
      ['microservices', 'networking', 'network-engineer', 'api-designer'],
    ]) {
      const icons = group.map((slug) => getRoadmapKindTheme(slug, 'SKILL_BASED').icon);
      expect(new Set(icons).size).toBe(group.length);
    }
  });

  it('resolves known role slug correctly even if caller passes SKILL_BASED', () => {
    const backendTheme = getRoadmapKindTheme('backend', 'SKILL_BASED');
    expect(backendTheme.icon).toBe(Server);
  });

  it('falls back to default icons for unknown slugs according to kind', () => {
    const unknownRole = getRoadmapKindTheme('unknown-role-slug', 'ROLE_BASED');
    expect(unknownRole.icon).toBe(Compass);

    const unknownSkill = getRoadmapKindTheme('unknown-skill-slug', 'SKILL_BASED');
    expect(unknownSkill.icon).toBe(Layers);
  });
});

