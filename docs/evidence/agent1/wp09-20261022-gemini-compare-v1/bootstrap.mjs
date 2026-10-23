import {isMainThread} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
if(isMainThread){
  await import('./observe.mjs');
  await import(pathToFileURL(path.join(process.env.WP09_REPO_ROOT,'services/learning-service/scripts/.wp09-gemini-quota.mjs')).href);
}
