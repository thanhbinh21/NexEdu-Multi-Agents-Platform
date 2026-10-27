import type { CreatorGoalPackDto } from '@/app/actions/instructor';

export interface CreatorPackOverviewRow {
  id: string;
  packKey: string;
  title: string;
  status: 'PUBLISHED' | 'DRAFT';
  unitCount: number;
  updatedAt: string;
}

export function getCreatorPackOverview(packs: CreatorGoalPackDto[] | null) {
  if (packs === null) return { publishedPackCount: null, rows: [] as CreatorPackOverviewRow[] };

  const rows = packs.flatMap((pack) => pack.versions
    .filter((version): version is typeof version & { status: 'PUBLISHED' | 'DRAFT' } =>
      version.status === 'PUBLISHED' || version.status === 'DRAFT')
    .map((version) => ({
      id: version.id,
      packKey: pack.key,
      title: version.title,
      status: version.status,
      unitCount: version.unitCount,
      updatedAt: version.updatedAt,
    })))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 4);

  return {
    publishedPackCount: packs.filter((pack) => pack.versions.some((version) => version.status === 'PUBLISHED')).length,
    rows,
  };
}
