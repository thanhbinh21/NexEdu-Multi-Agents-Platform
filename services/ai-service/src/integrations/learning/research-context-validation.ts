import { companionContextRefSchema, type ResearchContextPacketV1 } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import type { RemoteOwnerClient } from './remote-owner.client.js';

export async function validateResearchContext(
  packet: ResearchContextPacketV1, owner: RemoteOwnerClient | undefined, actorId: string, traceId: string,
): Promise<void> {
  try {
    const { packetHash, estimatedTokens: _estimatedTokens, ...payload } = packet;
    if (serviceBodyHash(payload) !== packetHash) throw new Error('PACKET_CHANGED');
    if (!packet.selectedContext.length) return;

    const ownerBacked: Array<{
      selected: ResearchContextPacketV1['selectedContext'][number];
      ref: ReturnType<typeof companionContextRefSchema.parse>;
    }> = [];

    for (const selected of packet.selectedContext) {
      if (selected.type === 'USER_CLARIFICATION') {
        if (
          selected.exportClass !== 'USER_INPUT' ||
          !selected.id.trim() ||
          !selected.title.trim() ||
          !selected.excerpt.trim() ||
          !selected.rightsRef.trim()
        ) {
          throw new Error('INVALID_USER_CLARIFICATION');
        }
        continue;
      }
      const prefix = `ctx-${selected.type.toLowerCase()}-`;
      if (!selected.id.startsWith(prefix)) throw new Error('INVALID_REF');
      const ref = companionContextRefSchema.parse({ kind: selected.type, id: selected.id.slice(prefix.length) });
      ownerBacked.push({ selected, ref });
    }

    if (!ownerBacked.length) return;
    if (!owner) throw new Error('OWNER_UNAVAILABLE');
    const result = await owner.resolveContext(
      { actorId, refs: ownerBacked.map((entry) => entry.ref) },
      { traceId },
      AbortSignal.timeout(3_000),
    );
    for (const { selected, ref } of ownerBacked) {
      const current = result.contexts.find((item) => JSON.stringify(item.ref) === JSON.stringify(ref));
      const owned = selected.type === 'MY_ROADMAP';
      if (!current?.readable || current.providerDisposition !== 'ELIGIBLE'
        || (current.freshness.roadmapRevision ?? current.freshness.contentHash) !== selected.revisionOrFingerprint
        || selected.rightsRef !== (owned ? 'owner-scoped-v1' : 'nexedu-public-v1')
        || selected.exportClass !== (owned ? 'OWNER_SCOPED_EXPORTABLE' : 'PUBLIC_CATALOG')
        || current.title !== selected.title || !current.scope.startsWith(selected.excerpt)) {
        throw new Error('SOURCE_CHANGED');
      }
    }
  } catch {
    throw new AgentRuntimeError('CONSENT_STALE', 409);
  }
}

export function researchContextAdditionalText(packet: ResearchContextPacketV1): string | undefined {
  const additionalContextParts: string[] = [];
  if (packet.focusQuestions.length > 0) {
    additionalContextParts.push(`Câu hỏi trọng tâm:\n${packet.focusQuestions.map((q) => `- ${q}`).join('\n')}`);
  }
  if (packet.constraints.length > 0) {
    additionalContextParts.push(
      `Ràng buộc:\n${packet.constraints.map((c) => `- [${c.basis}] ${c.text}`).join('\n')}`,
    );
  }
  if (packet.selectedContext.length > 0) {
    additionalContextParts.push(
      `Ngữ cảnh đã chọn:\n${packet.selectedContext.map((r) => `- ${r.title} (${r.sourceLocator}): ${r.excerpt}`).join('\n')}`,
    );
  }
  return additionalContextParts.join('\n\n').slice(0, 2_000) || undefined;

}
