import {it,expect} from 'vitest';
import {publicSourceReferences} from '../../src/draft-assistance/public-source-references.js';
it('returns allowlisted citation metadata without grant, approved excerpt or identity',()=>{expect(publicSourceReferences([{title:'Public',uri:'https://example.org',version:'v1',reviewedAt:'2026-10-04T00:00:00Z',locator:'Section 1',aiProcessing:{excerpt:'PRIVATE',reviewerId:'admin',ownerId:'owner'},unexpected:'SECRET'}])).toEqual([{title:'Public',uri:'https://example.org',version:'v1',reviewedAt:'2026-10-04T00:00:00Z',locator:'Section 1'}]);});
