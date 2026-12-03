import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

export async function uploadPathCover({ root, data, item, current, token, api, gateway }) {
  if (current.document.thumbnailMediaId) return current.document.thumbnailMediaId;
  const asset = data.assets.find(asset => asset.publicPath === item.thumbnailPath);
  assert(asset?.sourcePath.endsWith('.png'), 'Path cover must be a canonical PNG.');
  const bytes = fs.readFileSync(path.resolve(root, asset.sourcePath));
  const filename = path.basename(asset.sourcePath);
  const upload = await api(token, '/media/api/upload/presigned', 'POST', {
    filename, mimeType: 'image/png', size: bytes.length, type: 'IMAGE',
    accessClass: 'PUBLIC_CATALOG', creatorPathId: current.id,
  });
  const destination = new URL(upload.presignedUrl, gateway);
  assert(destination.protocol === 'https:' || destination.origin === gateway.origin, 'Unexpected media upload destination.');
  let body = bytes, method = 'PUT', headers = { 'content-type': 'image/png' };
  if (upload.uploadMethod === 'POST_FORM') {
    body = new FormData();
    for (const [name, value] of Object.entries(upload.uploadFields ?? {})) body.set(name, value);
    body.set('file', new Blob([bytes], { type: 'image/png' }), filename);
    method = 'POST'; headers = {};
  }
  const response = await fetch(destination, { method, headers, body, signal: AbortSignal.timeout(60000) });
  assert(response.ok, `Path cover upload failed (${response.status}); signed destination omitted.`);
  const media = await api(token, '/media/api/upload/complete', 'POST', { mediaId: upload.mediaId });
  assert(media.id && media.url, 'Path cover is not ready.');
  return media.id;
}
