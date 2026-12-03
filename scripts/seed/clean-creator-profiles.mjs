import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { synchronizeDevelopmentUser } = require('../lib/development-identities.cjs');
const fail = message => { throw new Error(message); };

export async function ensureCreatorIdentity(db, creator, ids, password, avatar, profileUrl) {
  await db.$transaction(async tx => {
    const existing = await tx.user.findUnique({ where: { id: ids.creatorUserId } });
    const owner = await tx.user.findUnique({ where: { email: creator.email } });
    if (existing && (existing.email !== creator.email || existing.name !== creator.name || existing.role !== 'CREATOR' || existing.status !== 'ACTIVE')) fail('Seed Creator ownership/access differs; retained.');
    if (owner && owner.id !== ids.creatorUserId) fail('Seed Creator email collision; retained.');
    const credential = await tx.creatorCredential.findUnique({ where: { userId: ids.creatorUserId } });
    if (credential && credential.status !== 'ACTIVE') fail('Creator credential decision differs; retained.');
    const access = await tx.creatorAccessRequest.findUnique({ where: { email: creator.email } });
    if (access && (access.userId !== ids.creatorUserId || access.status !== 'APPROVED')) fail('Creator access decision differs; retained.');
    const applicationId = `nexedu-clean-application-${creator.key}`;
    const application = await tx.instructorRequest.findUnique({ where: { id: applicationId } });
    if (application && (application.userId !== ids.creatorUserId || application.status !== 'approved')) fail('Creator application ownership differs; retained.');
    await synchronizeDevelopmentUser(tx, { id: ids.creatorUserId, email: creator.email, name: creator.name, username: creator.username, role: 'CREATOR', status: 'ACTIVE', avatar }, password);
    await tx.creatorCredential.upsert({ where: { userId: ids.creatorUserId }, update: {}, create: { userId: ids.creatorUserId, status: 'ACTIVE', reason: `Fictional Development identity: ${ids.datasetId}; not a real applicant.` } });
    await tx.creatorAccessRequest.upsert({ where: { email: creator.email }, update: {}, create: { email: creator.email, userId: ids.creatorUserId, status: 'APPROVED', reviewedAt: new Date(), invitationUsedAt: new Date() } });
    const profile = { fullName: creator.name, email: creator.email, bio: creator.bio, avatar, ...creator.professionalProfile };
    await tx.instructorRequest.upsert({ where: { id: applicationId }, update: profile, create: { ...profile, id: applicationId, userId: ids.creatorUserId, phone: '', status: 'approved', requestType: 'APPLICATION', reviewedAt: new Date(), professionalEvidence: [{ kind: 'PROJECT', url: profileUrl, description: 'Hồ sơ hư cấu phục vụ Development; không phải xác nhận chuyên môn từ người thật.' }] } });
  }, { timeout: 30000 });
}

