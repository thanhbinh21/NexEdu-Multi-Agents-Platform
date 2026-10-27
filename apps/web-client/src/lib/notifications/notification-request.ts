export interface NotificationRequestToken {
  scope: string;
  generation: number;
}

export interface NotificationMutationOwner extends NotificationRequestToken {
  id: number;
  operation: string;
}

export interface NotificationListSnapshot<T> {
  items: T[];
  unreadCount: number;
}

let nextNotificationMutationId = 0;

export function isCurrentNotificationRequest(
  request: NotificationRequestToken,
  current: NotificationRequestToken,
): boolean {
  return request.scope === current.scope && request.generation === current.generation;
}

export function isNotificationLoadErrorCurrent(errorScope: string | null, currentScope: string): boolean {
  return errorScope === currentScope;
}

/** Synchronously reserves the owner-scoped notification mutation for this request generation. */
export function acquireNotificationMutation(
  owner: { current: NotificationMutationOwner | null },
  request: NotificationRequestToken,
  operation: string,
): NotificationMutationOwner | null {
  if (owner.current && isCurrentNotificationRequest(owner.current, request)) return null;
  const mutation = { ...request, id: ++nextNotificationMutationId, operation };
  owner.current = mutation;
  return mutation;
}

/** A stale completion cannot release a newer request's mutation reservation. */
export function releaseNotificationMutation(
  owner: { current: NotificationMutationOwner | null },
  mutation: NotificationMutationOwner,
): void {
  if (owner.current === mutation) owner.current = null;
}

/** A read-all receipt only confirms its count; refresh with the owner's current list before projecting state. */
export function reconcileNotificationSnapshot<T>(
  current: NotificationListSnapshot<T>,
  readback: { success: boolean; data?: NotificationListSnapshot<T> | null } | null | undefined,
): { snapshot: NotificationListSnapshot<T>; confirmed: boolean } {
  if (readback?.success && readback.data) return { snapshot: readback.data, confirmed: true };
  return { snapshot: current, confirmed: false };
}
