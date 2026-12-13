export const videoTypes: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo',
};
export const documentTypes: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function creatorFileMimeType(file: File, types: Record<string, string>): string {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const expected = Object.hasOwn(types, extension) ? types[extension] : '';
  return file.type && file.type !== expected ? '' : expected;
}

export function uploadFile(url: string, file: File, mimeType: string, fields?: Record<string, string>, progress?: (value: number) => void) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(fields ? 'POST' : 'PUT', url);
    if (!fields) xhr.setRequestHeader('Content-Type', mimeType);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress?.(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onabort = xhr.onerror = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.timeout = 10 * 60 * 1000;
    if (fields) {
      const body = new FormData();
      Object.entries(fields).forEach(([key, value]) => body.append(key, value));
      body.append('file', file);
      xhr.send(body);
    } else xhr.send(file);
  });
}
