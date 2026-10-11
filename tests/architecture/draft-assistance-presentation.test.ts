import { describe, expect, it } from 'vitest';
import { parseSourceDigestAbstention, resolveCreatorCitationSource, resolveUncoveredCreatorSources, shouldRotateDraftAssistanceRequestId } from '../../apps/web-client/src/lib/draft-assistance-presentation';

describe('Creator draft-assistance evidence presentation', () => {
  it('rotates the id after a definitive rejection but preserves pending and uncertain outcomes', () => {
    expect(shouldRotateDraftAssistanceRequestId({ success: false, code: 422, message: 'Source checks failed.', trace_id: 'trace-422' })).toBe(true);
    expect(shouldRotateDraftAssistanceRequestId({ success: false, code: 409, message: 'This request failed; start a new request.', trace_id: 'trace-409' })).toBe(true);
    expect(shouldRotateDraftAssistanceRequestId({ success: false, code: 502, message: 'Provider attempt failed.', trace_id: 'trace-502' })).toBe(true);
    expect(shouldRotateDraftAssistanceRequestId({ success: false, code: 422, message: 'Source checks failed.' })).toBe(false);
    expect(shouldRotateDraftAssistanceRequestId({ success: false, code: 409, message: 'Request is already in progress; no duplicate provider call.', trace_id: 'trace-progress' })).toBe(false);
    expect(shouldRotateDraftAssistanceRequestId({ success: false, code: 503, message: 'Service temporarily unavailable.' })).toBe(false);
    expect(shouldRotateDraftAssistanceRequestId({ success: true, code: 200 })).toBe(false);
  });

  it('resolves citation metadata by source ID and accepts only credential-free HTTP(S) links', () => {
    const sources = [
      { sourceId: 'other-source', title: 'Other', uri: 'https://docs.example/other', version: 'v1' },
      { sourceId: 'source-a', title: 'Approved guide', uri: 'https://docs.example/guide', version: 'v3', locator: 'Section 2' },
    ];

    expect(resolveCreatorCitationSource({ sourceId: 'source-a', version: 'v3', locator: 'Section 2' }, sources)).toEqual({
      title: 'Approved guide',
      uri: 'https://docs.example/guide',
      version: 'v3',
      locator: 'Section 2',
    });
    expect(resolveCreatorCitationSource({ sourceId: 'source-a', version: 'v2' }, sources)).toBeNull();
    expect(resolveCreatorCitationSource({ sourceId: 'source-a' }, [
      { sourceId: 'source-a', title: 'Unsafe', uri: 'javascript:alert(1)', version: 'v3' },
    ])).toBeNull();
    expect(resolveCreatorCitationSource({ sourceId: 'source-a' }, [
      { sourceId: 'source-a', title: 'Credential URL', uri: 'https://user:pass@docs.example/guide', version: 'v3' },
    ])).toBeNull();
  });

  it('parses only explicit, internally consistent source-digest abstentions', () => {
    expect(parseSourceDigestAbstention({ abstention: {
      status: 'INSUFFICIENT_SOURCE',
      missingTopics: ['request cancellation'],
      conflicts: [],
    } })).toEqual({ status: 'INSUFFICIENT_SOURCE', missingTopics: ['request cancellation'], conflicts: [] });

    expect(parseSourceDigestAbstention({ abstention: {
      status: 'SOURCE_CONFLICT',
      missingTopics: [],
      conflicts: [{ topic: 'retry limit', supports: [
        { sourceId: 'a'.repeat(64), version: 'v3', quote: 'One retry is allowed.' },
        { sourceId: 'b'.repeat(64), version: 'v1', locator: '§ 4', quote: 'Retries are disabled.' },
      ] }],
    } })).toMatchObject({ status: 'SOURCE_CONFLICT', conflicts: [{ topic: 'retry limit', supports: [{ sourceId: 'a'.repeat(64) }, { sourceId: 'b'.repeat(64) }] }] });

    expect(parseSourceDigestAbstention({ failureCode: 'S2_OUTPUT_INVALID' })).toBeNull();
    expect(parseSourceDigestAbstention({ abstention: {
      status: 'SOURCE_CONFLICT', missingTopics: [], conflicts: [{ topic: 'retry limit', supports: [] }],
    } })).toBeNull();
  });

  it('maps uncovered digest source IDs to visible source labels and ignores malformed IDs', () => {
    const sourceId = 'a'.repeat(64);
    expect(resolveUncoveredCreatorSources([sourceId, 'invalid', sourceId], [
      { referenceId: sourceId, title: 'Approved guide', version: 'v3' },
    ])).toEqual([{ id: sourceId, label: 'Approved guide · v3' }]);
    expect(resolveUncoveredCreatorSources(['b'.repeat(64)], [])).toEqual([
      { id: 'b'.repeat(64), label: 'Nguồn bbbbbbbbbbbb' },
    ]);
  });
});
