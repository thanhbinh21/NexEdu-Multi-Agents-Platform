import { isMainThread } from 'node:worker_threads';
if(isMainThread) {
  await import('./observe.mjs');
  await import('../../services/learning-service/scripts/.wp09-stabilize-quota.mjs');
}
