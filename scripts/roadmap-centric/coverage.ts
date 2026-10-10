import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ROADMAP_CENTRIC_DATASET as dataset, ROADMAP_OUTCOME_FAMILY_LEDGER } from './dataset.js';
const partial: Record<string, string> = {
  'programming-foundations': 'Có giá trị, điều khiển, invariant và hàm; chưa có ví dụ phân rã bài toán hoặc chuỗi truy vết thuật toán đủ để chấp nhận toàn family.',
  'data-pipeline-quality': 'Có hợp đồng dữ liệu, tín hiệu chất lượng và replay/backfill có kiểm soát; chưa dạy lập lịch, phụ thuộc và ngữ nghĩa lượt chạy của orchestrator.',
  'linux-foundations': 'Có tiến trình, signal, quyền và mạng host; chưa có bài shell và thao tác tệp đủ sâu.',
  'integration-contract-testing': 'Có ranh giới tích hợp và hợp đồng; chưa có bài E2E thực hành hoàn chỉnh.',
  'kubernetes-operations': 'Có desired state, workload và service; chưa bao phủ vận hành và security Kubernetes đầy đủ.',
  'infrastructure-as-code': 'Có configuration, plan và state Terraform; chưa có configuration management đa công cụ.',
  'data-ingestion': 'Có mô hình pipeline và bài nạp dữ liệu; chưa có đủ xử lý ingest lỗi/đổi schema theo nhiều nguồn.',
  'sql-operations': 'Có transaction và constraint; chưa có bài index và query plan đủ để chấp nhận cả family.',
  'statistics-experiments': 'Có biến thiên, lấy mẫu và thực nghiệm; chưa có nền xác suất riêng.',
  'ai-safety': 'Có ranh giới, đánh giá và kiểm soát ứng dụng LLM; chưa đủ qualification AI safety/monitoring tổng quát.',
};
async function main() {
  const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).filter(([, value]) => value !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => [key, canonical(value)])) : v;
  const contentHash = createHash('sha256').update(JSON.stringify(canonical(dataset))).digest('hex');
  const reviewedHash = process.argv.includes('--reviewed-hash') ? process.argv[process.argv.indexOf('--reviewed-hash') + 1] : undefined;
  if (reviewedHash && reviewedHash !== contentHash) throw new Error('Coverage review hash differs from current dataset');
  const accepted = reviewedHash ? 'ACCEPTED_BOUNDED' : 'CANDIDATE_BOUNDED_ACCEPTANCE';
  const families = ROADMAP_OUTCOME_FAMILY_LEDGER.map(([id, researchFamily, itemId]) => {
    const item = dataset.items.find(i => i.id === itemId);
    const sourceIds = [...new Set([...(item?.content.learningReferences?.map(r => r.sourceId) ?? []), ...(item?.content.sourceIds ?? [])])];
    return { id, researchFamily, itemId, disposition: !item ? 'DEFERRED' : partial[id] ? 'PARTIAL' : accepted,
      rationale: !item ? 'Ngoài corpus đợt này; không dùng outline để claim coverage.' : partial[id] ?? (reviewedHash ? 'Phạm vi nền tảng có nội dung, ví dụ, outcome và nguồn trực tiếp đã qua review độc lập; không chứng minh hiệu quả học tập của người thật.' : 'Phạm vi nền tảng có nội dung, ví dụ, outcome và nguồn trực tiếp; cần xác nhận review độc lập trước acceptance.'),
      scope: item?.content.scope, outcomes: item?.content.outcomes ?? [], ideas: item?.content.coreIdeas.map(i => ({ id: i.id, title: i.title })) ?? [],
      sources: dataset.sources.filter(s => sourceIds.includes(s.id)).map(s => ({ id: s.id, originalTitle: s.title, language: s.language, directSourceUrl: s.url })) };
  });
  const counts = Object.fromEntries([accepted,'PARTIAL','DEFERRED'].map(d => [d, families.filter(f => f.disposition === d).length]));
  await writeFile('tasks/audits/roadmap-centric/COVERAGE-REVIEW.json', JSON.stringify({ contentHash, independentlyReviewed: Boolean(reviewedHash), denominator: 40, methodology: 'Outcome families, not roadmap node counts; bounded acceptance never implies mastery, job readiness or human effectiveness', counts, families }, null, 2) + '\n');
  console.log(JSON.stringify(counts));
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Coverage export failed'); process.exitCode = 1; });
