'use client';

import { useEffect, useState } from 'react';
import type { CreatorContentSnapshot } from '@lms/types';
import { getMediaDeliveryAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';

export function CreatorResourceFocus({ resourceKey }: { resourceKey: string | null }) {
  useCreatorResourceFocus(resourceKey);
  return null;
}

function useCreatorResourceFocus(resourceKey: string | null | undefined) {
  useEffect(() => {
    if (!resourceKey) return;
    const target = document.getElementById(`creator-resource-${resourceKey}`);
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
  }, [resourceKey]);
}

const resourceKindLabel: Record<CreatorContentSnapshot['resources'][number]['kind'], string> = {
  FILE: 'Tệp',
  CODE: 'Mã nguồn',
  LINK: 'Liên kết',
};

export function CreatorContentPanel({
  creatorContent,
  courseVersionNumber,
  focusedResourceKey,
}: {
  creatorContent: CreatorContentSnapshot;
  courseVersionNumber?: number;
  focusedResourceKey?: string | null;
}) {
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadErrorKey, setDownloadErrorKey] = useState<string | null>(null);

  useCreatorResourceFocus(creatorContent.resources.some((resource) => resource.key === focusedResourceKey) ? focusedResourceKey : null);

  const downloadPrivateResource = async (resourceKey: string, mediaAssetId: string) => {
    if (downloadingKey) return;
    setDownloadingKey(resourceKey);
    setDownloadErrorKey(null);
    try {
      const delivery = await getMediaDeliveryAction(mediaAssetId);
      const expectedPath = `/api/media/${encodeURIComponent(mediaAssetId)}/content`;
      if (!delivery.success || !delivery.data
        || delivery.data.deliveryPolicy !== 'AUTHENTICATED_REQUEST'
        || delivery.data.deliveryUrl !== expectedPath) {
        setDownloadErrorKey(resourceKey);
        return;
      }
      const response = await fetch(expectedPath, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) {
        setDownloadErrorKey(resourceKey);
        return;
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const extension = blob.type.includes('pdf') ? '.pdf'
        : blob.type.includes('wordprocessingml') ? '.docx'
          : blob.type.includes('msword') ? '.doc' : '';
      link.href = objectUrl;
      link.download = `${resourceKey}${extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
    } catch {
      setDownloadErrorKey(resourceKey);
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <section className="space-y-4" aria-labelledby="creator-content-panel-title">
      <div>
        <h2 id="creator-content-panel-title" className="text-base font-bold text-slate-800">Kinh nghiệm và tài liệu</h2>
        <p className="mt-1 text-xs text-slate-500">
          Nội dung được ghim theo phiên bản nội dung {courseVersionNumber ?? 'đang học'}.
        </p>
      </div>

      {creatorContent.tips.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800">Mẹo đi kèm video</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
            {creatorContent.tips.map((tip, index) => <li key={`${index}:${tip}`}>{tip}</li>)}
          </ul>
        </div>
      ) : null}

      {creatorContent.resources.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800">Tài liệu</h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {creatorContent.resources.map((resource) => (
              <li id={`creator-resource-${resource.key}`} key={resource.key} tabIndex={-1} className={`flex scroll-mt-24 flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0 ${focusedResourceKey === resource.key ? 'rounded-lg bg-primary/5 ring-2 ring-primary/30' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-semibold text-slate-800">{resource.title}</p>
                    <span className="text-xs text-slate-500">{resourceKindLabel[resource.kind]}</span>
                  </div>
                  {resource.description ? <p className="mt-1 text-sm text-slate-600">{resource.description}</p> : null}
                </div>
                {resource.uri ? (
                  <a href={resource.uri} target="_blank" rel="noreferrer" className="shrink-0 text-sm font-semibold text-primary underline-offset-4 hover:underline">
                    Mở tài liệu
                  </a>
                ) : resource.mediaAssetId ? (
                  <div className="shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={downloadingKey === resource.key}
                      disabled={downloadingKey !== null && downloadingKey !== resource.key}
                      onClick={() => void downloadPrivateResource(resource.key, resource.mediaAssetId!)}
                    >
                      Tải tệp
                    </Button>
                    {downloadErrorKey === resource.key ? (
                      <p role="alert" className="mt-2 max-w-48 text-xs text-destructive">Không mở được tệp theo phiên bản đang học. Hãy thử lại.</p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {creatorContent.sources.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800">Nguồn tham khảo</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {creatorContent.sources.map((source) => (
              <li key={`${source.uri}:${source.title}`}>
                <a href={source.uri} target="_blank" rel="noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">{source.title}</a>
                {[source.owner, source.version, source.locator].filter(Boolean).length > 0 ? (
                  <span className="ml-2 text-slate-500">{[source.owner, source.version, source.locator].filter(Boolean).join(' · ')}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {creatorContent.support.mode === 'NONE' ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Nội dung này không bao gồm hỏi đáp hoặc hỗ trợ riêng từ Creator.
        </p>
      ) : null}
    </section>
  );
}
