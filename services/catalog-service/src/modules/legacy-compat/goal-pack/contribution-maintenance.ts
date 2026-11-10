import type { CreatorContributionDraftMetadata, CreatorContributionMetadata } from '@lms/types';
import { parseCreatorContributionMetadata } from './contribution-metadata.js';

function sameCreatorRights(
  persisted: CreatorContributionMetadata['rights'],
  incoming: CreatorContributionDraftMetadata['rights'],
): boolean {
  return persisted.basis === incoming.basis
    && persisted.evidenceReference === incoming.evidenceReference
    && persisted.hostingGranted === incoming.hostingGranted
    && persisted.retainPublishedVersions === incoming.retainPublishedVersions
    && persisted.maintenanceAllowed === incoming.maintenanceAllowed
    && persisted.terms === incoming.terms;
}

/** Checks persisted Creator consent before an Admin write and prevents payload-supplied consent or rights changes. */
export function assertAdminCreatorMaintenanceAllowed(
  actorRole: string,
  actorId: string,
  ownerId: string,
  isFoundation: boolean,
  platformOwnerId: string,
  persistedValue: unknown,
  incoming: CreatorContributionDraftMetadata | null | undefined,
): void {
  const persisted = parseCreatorContributionMetadata(persistedValue);
  if (actorRole !== 'ADMIN' || isFoundation) return;
  const creatorOwned = persisted?.author.kind === 'CREATOR'
    || (ownerId !== actorId && ownerId !== platformOwnerId && persisted?.author.kind !== 'PLATFORM');
  if (!creatorOwned) return;

  if (!persisted || persisted.author.kind !== 'CREATOR' || persisted.author.id !== ownerId || persisted.rights.maintenanceAllowed !== true) {
    throw new Error('CONTRIBUTION_MAINTENANCE_CONSENT_REQUIRED');
  }
  if (incoming && !sameCreatorRights(persisted.rights, incoming.rights)) {
    throw new Error('CONTRIBUTION_RIGHTS_IMMUTABLE');
  }
}
