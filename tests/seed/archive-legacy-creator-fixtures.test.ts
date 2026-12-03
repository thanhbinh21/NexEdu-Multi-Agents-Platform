import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { isLegacyCreatorFixture, isOwnedLegacyResource, legacyArchiveCommandId } from '../../scripts/seed/archive-legacy-creator-fixtures.mjs';

const email = 'creator-regression-91bcd702-33f9-4c93-8af6-79c78b072283@nexedu.test';
const actor = { id: `nexedu-scenario-${createHash('sha256').update(email).digest('hex').slice(0, 32)}`, email, name: 'Creator regression 12ab34cd', role: 'CREATOR' };

describe('legacy Creator fixture provenance', () => {
  it('uses deterministic UUID commands accepted by the Path moderation owner', () => {
    const command = legacyArchiveCommandId('path', '3babe753-e630-4346-94bc-b67a6362647c');
    expect(command).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(command).toBe(legacyArchiveCommandId('path', '3babe753-e630-4346-94bc-b67a6362647c'));
    expect(command).not.toBe(legacyArchiveCommandId('course', '3babe753-e630-4346-94bc-b67a6362647c'));
  });
  it('requires the exact source identity convention, not a test-looking name', () => {
    expect(isLegacyCreatorFixture(actor)).toBe(true);
    expect(isLegacyCreatorFixture({ ...actor, email: 'real@example.com' })).toBe(false);
    expect(isLegacyCreatorFixture({ ...actor, id: 'real-user' })).toBe(false);
    expect(isLegacyCreatorFixture({ ...actor, name: 'Test User' })).toBe(false);
    expect(isLegacyCreatorFixture({ ...actor, role: 'ADMIN' })).toBe(false);
  });

  it('requires both exact owner and source title marker', () => {
    expect(isOwnedLegacyResource(actor, { ownerId: actor.id, title: `${actor.name} COURSE` })).toBe(true);
    expect(isOwnedLegacyResource(actor, { ownerId: 'other-owner', title: `${actor.name} COURSE` })).toBe(false);
    expect(isOwnedLegacyResource(actor, { ownerId: actor.id, title: 'Khóa học thực tế' })).toBe(false);
    expect(isOwnedLegacyResource(actor, { ownerId: actor.id, title: 'Creator regression 12ab34cdx COURSE' })).toBe(false);
  });
});
