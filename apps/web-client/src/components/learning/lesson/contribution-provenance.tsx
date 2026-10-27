import type { PublicContributionEditorialReview, ContributionFoundationRelationKind, ContributionRightsBasis, CreatorContributionMetadata } from '@lms/types';
import Link from 'next/link';
import { withNestedReturnIntent } from '@/lib/return-intent';

const relationLabels: Record<ContributionFoundationRelationKind, string> = {
  ALTERNATIVE_EXPLANATION: 'Cách giải thích thay thế',
  ADDITIONAL_PRACTICE: 'Luyện tập bổ sung',
  DEEPER_SCOPE: 'Phạm vi chuyên sâu hơn',
  OUTSIDE_SUPPORTED_SCOPE: 'Ngoài phạm vi Foundation được hỗ trợ',
  CORRECTION_PROPOSAL: 'Đề xuất sửa Foundation',
};
const rightsLabels: Record<ContributionRightsBasis, string> = {
  ORIGINAL_CREATOR_CONTENT: 'Nội dung nguyên gốc của Creator',
  ORIGINAL_PLATFORM_CONTENT: 'Nội dung thuộc NEXEDU',
  LICENSED_REUSE: 'Tái sử dụng theo giấy phép',
  WRITTEN_PERMISSION: 'Chấp thuận bằng văn bản',
  UNKNOWN: 'Quyền sử dụng chưa xác minh',
};
const decisionLabels = {
  ACCEPTED: 'Quan hệ được chấp nhận cho revision này',
  PENDING: 'Quan hệ đang chờ xét',
  DISPUTED: 'Quan hệ đang có tranh chấp',
  REJECTED: 'Quan hệ không được chấp nhận',
} as const;

/** Displays the owner-service snapshot; reading it never changes a Goal or knowledge state. */
export function ContributionProvenance({ metadata, review, version, versionId, returnTo }: {
  metadata: CreatorContributionMetadata;
  review?: PublicContributionEditorialReview | null;
  version: number;
  versionId?: string | null;
  returnTo?: string | null;
}) {
  return (
    <section aria-label="Tác giả và phạm vi đóng góp" className="rounded-2xl border border-border bg-card p-5 text-sm text-foreground">
      <h2 className="font-bold">Đóng góp của {metadata.author.displayName} · bản {version}</h2>
      <p className="mt-2 whitespace-pre-wrap leading-6 text-muted-foreground">{metadata.scopeSummary}</p>
      <p className="mt-2 text-muted-foreground">Đây là nội dung bổ sung. Foundation được hỗ trợ vẫn do NEXEDU chịu trách nhiệm và miễn phí; đọc đóng góp không tự tạo mastery, evidence hoặc đổi Goal.</p>
      <p className="mt-3 font-medium">{review ? 'Đã ghi nhận editorial review cho revision này.' : 'Chưa có editorial review được xác minh cho revision này.'}</p>
      <p className="mt-1 text-xs text-muted-foreground">Editorial review không xác nhận chuyên môn mọi lĩnh vực hoặc independent review.</p>
      {!metadata.relations.some((relation, index) => ['ALTERNATIVE_EXPLANATION', 'ADDITIONAL_PRACTICE', 'DEEPER_SCOPE'].includes(relation.kind) && review?.relationDecisions.some((decision) => decision.relationIndex === index && decision.status === 'ACCEPTED')) && <p className="mt-2 text-muted-foreground">Chưa có quan hệ phù hợp được chấp nhận để gợi ý nội dung này trong Goal.</p>}
      {metadata.relations.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {metadata.relations.map((relation, index) => {
            const decision = review?.relationDecisions.find((item) => item.relationIndex === index);
            return (
              <li key={index} className="border-l-2 border-border pl-3">
                <p className="font-semibold">{relationLabels[relation.kind]}</p>
                {relation.knowledgeTarget ? <div className="mt-1 text-sm">
                  <Link href={withNestedReturnIntent(`/knowledge/${encodeURIComponent(relation.knowledgeTarget.nodeId)}`, returnTo)} className="font-semibold text-primary underline underline-offset-2">
                    Knowledge {relation.knowledgeTarget.nodeKind} · {relation.knowledgeTarget.nodeId}
                  </Link>
                  <p className="mt-1 text-xs text-muted-foreground">Knowledge Graph revision r{relation.knowledgeTarget.graphRevision}</p>
                </div> : null}
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{relation.rationale}</p>
                <p className="mt-1 text-xs text-muted-foreground">{decision ? decisionLabels[decision.status] : 'Quan hệ chưa được xét cho revision này.'}</p>
                {relation.foundationUnitId && <Link href={withNestedReturnIntent(`/learn/unit/${encodeURIComponent(relation.foundationUnitId)}`, returnTo)} className="mt-1 inline-block font-semibold text-primary underline underline-offset-2">Đối chiếu phần Foundation đã ghim</Link>}
                {relation.foundationPackVersionId && <details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">Revision Foundation được đối chiếu</summary><p className="mt-1 break-all">{relation.foundationPackVersionId}</p></details>}
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-3 text-muted-foreground">Nội dung khám phá chưa có quan hệ Foundation được khai báo; không được dùng để grounding Goal.</p>}
      <details className="mt-4 text-muted-foreground">
        <summary className="cursor-pointer font-semibold">Quyền sử dụng và revision</summary>
        <p className="mt-2">{rightsLabels[metadata.rights.basis]}</p>
        <p className="mt-1 whitespace-pre-wrap">{metadata.rights.terms}</p>
        {metadata.rights.evidenceReference && <p className="mt-1 break-words">Tham chiếu quyền: {metadata.rights.evidenceReference}</p>}
        <p className="mt-2">Quyền do chủ sở hữu ghi nhận: lưu các bản đã publish {metadata.rights.retainPublishedVersions ? 'được cho phép' : 'chưa được cho phép'}; bảo trì {metadata.rights.maintenanceAllowed ? 'được cho phép' : 'chưa được cho phép'}.</p>
        {versionId && <p className="mt-2 break-all">Revision: {versionId}</p>}
      </details>
    </section>
  );
}
