/** Public demo namespaces are explicit; historical identifiers remain unchanged. */
export function isDevelopmentDemoCourse(slug: string, description?: string | null) {
  return slug.startsWith('pre-m6-demo-') || slug.startsWith('nexedu-') || Boolean(description?.startsWith('Dữ liệu demo phát triển NexEdu.'));
}
