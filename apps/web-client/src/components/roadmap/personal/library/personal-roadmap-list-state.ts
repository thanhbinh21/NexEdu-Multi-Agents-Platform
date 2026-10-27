export type PersonalRoadmapListStatus = 'ACTIVE' | 'ARCHIVED';

export function parsePersonalRoadmapListState(params: Record<string, string | string[] | undefined>) {
  const scalar = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const status = scalar(params.status);
  const page = scalar(params.page);
  const parsedPage = page && /^\d+$/.test(page) ? Number(page) : 1;
  return {
    status: status === 'ARCHIVED' ? 'ARCHIVED' as const : 'ACTIVE' as const,
    page: Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1,
  };
}

export function personalRoadmapListHref(status: PersonalRoadmapListStatus, page: number, pathname = '/my-roadmaps') {
  const query = new URLSearchParams({ status, page: String(page) });
  return `${pathname}?${query.toString()}`;
}
