'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface PdfLessonViewerProps {
  mediaAssetId: string;
  courseVersionId: string;
  title: string;
  compact?: boolean;
}

type PdfDocument = import('pdfjs-dist').PDFDocumentProxy;

export function PdfLessonViewer({ mediaAssetId, courseVersionId, title, compact = false }: PdfLessonViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pageRegionRef = useRef<HTMLDivElement | null>(null);
  const [documentState, setDocumentState] = useState<{ loadKey: string; document: PdfDocument } | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [restoredPageKey, setRestoredPageKey] = useState<string | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [loadError, setLoadError] = useState<{ loadKey: string; message: string } | null>(null);
  const [pageError, setPageError] = useState<{ loadKey: string; pageNumber: number; message: string } | null>(null);
  const [retryRevision, setRetryRevision] = useState(0);
  const pageStorageKey = useMemo(() => `creator-content-pdf-page:${courseVersionId}:${mediaAssetId}`, [courseVersionId, mediaAssetId]);
  const loadKey = `${courseVersionId}:${mediaAssetId}:${retryRevision}`;
  const document = documentState?.loadKey === loadKey ? documentState.document : null;
  const currentLoadError = loadError?.loadKey === loadKey ? loadError.message : '';
  const currentPageError = pageError?.loadKey === loadKey && pageError.pageNumber === pageNumber ? pageError.message : '';
  const error = currentLoadError || currentPageError;
  const loading = !document && !currentLoadError;
  const deliveryUrl = `/api/media/${encodeURIComponent(mediaAssetId)}/content`;

  useEffect(() => {
    const savedPage = Number(window.localStorage.getItem(pageStorageKey));
    const restoreFrame = window.requestAnimationFrame(() => {
      setPageNumber(Number.isSafeInteger(savedPage) && savedPage > 0 ? savedPage : 1);
      setRestoredPageKey(pageStorageKey);
    });
    return () => window.cancelAnimationFrame(restoreFrame);
  }, [pageStorageKey]);

  useEffect(() => {
    if (restoredPageKey === pageStorageKey && pageNumber > 0) {
      window.localStorage.setItem(pageStorageKey, String(pageNumber));
    }
  }, [pageNumber, pageStorageKey, restoredPageKey]);

  useEffect(() => {
    const region = pageRegionRef.current;
    if (!region) return;
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    observer.observe(region);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let passwordRequired = false;
    let task: import('pdfjs-dist').PDFDocumentLoadingTask | null = null;
    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        task = pdfjs.getDocument({
          url: deliveryUrl,
          withCredentials: true,
          disableAutoFetch: true,
          disableStream: true,
          rangeChunkSize: 64 * 1024,
        });
        task.onPassword = () => {
          passwordRequired = true;
          if (active) setLoadError({ loadKey, message: 'Tệp PDF yêu cầu mật khẩu. Hãy thay bằng bản PDF không khóa để learner có thể đọc.' });
          void task?.destroy();
        };
        const loaded = await task.promise;
        if (!active) { await loaded.destroy(); return; }
        setDocumentState({ loadKey, document: loaded });
        setPageNumber((page) => Math.min(page, loaded.numPages));
      } catch {
        if (active && !passwordRequired) setLoadError({ loadKey, message: 'Không thể đọc PDF. Kiểm tra tệp hoặc quyền truy cập rồi thử tải lại.' });
      }
    })();
    return () => {
      active = false;
      void task?.destroy();
    };
  }, [deliveryUrl, loadKey]);

  useEffect(() => {
    if (!document || !canvasRef.current || containerWidth < 1) return;
    let active = true;
    let renderTask: import('pdfjs-dist').RenderTask | null = null;
    setPageLoading(true);
    void document.getPage(pageNumber).then((page) => {
      if (!active || !canvasRef.current) return;
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = fitWidth ? Math.min(2.5, Math.max(0.4, (containerWidth - 24) / baseViewport.width)) : zoom;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(viewport.width * pixelRatio);
      canvas.height = Math.ceil(viewport.height * pixelRatio);
      canvas.style.width = `${Math.ceil(viewport.width)}px`;
      canvas.style.height = `${Math.ceil(viewport.height)}px`;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Canvas is unavailable');
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      renderTask = page.render({ canvas, canvasContext: context, viewport, background: '#ffffff' });
      return renderTask.promise;
    }).catch(() => {
      if (active) setPageError({ loadKey, pageNumber, message: 'Trang PDF này không thể hiển thị. Thử lại hoặc chọn trang khác.' });
    }).finally(() => {
      if (active) setPageLoading(false);
    });
    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [document, loadKey, pageNumber, containerWidth, fitWidth, zoom]);

  const pageCount = document?.numPages ?? 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label={`PDF: ${title}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" aria-label="Trang PDF trước" disabled={loading || pageNumber <= 1} onClick={() => setPageNumber((page) => Math.max(1, page - 1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <label className="flex items-center gap-1 text-sm text-slate-700">
            <span className="sr-only">Trang PDF</span>
            <input className="h-9 w-14 rounded-lg border border-slate-200 bg-white text-center" type="number" min={1} max={pageCount || 1} value={pageNumber} disabled={!pageCount} onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isSafeInteger(next) && next >= 1 && next <= pageCount) setPageNumber(next);
            }} />
            <span>/ {pageCount || '–'}</span>
          </label>
          <Button type="button" variant="ghost" size="icon" aria-label="Trang PDF tiếp theo" disabled={loading || pageNumber >= pageCount} onClick={() => setPageNumber((page) => Math.min(pageCount, page + 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant={fitWidth ? 'secondary' : 'ghost'} size="sm" aria-pressed={fitWidth} onClick={() => setFitWidth(true)}>
            <ScanLine className="mr-1 size-4" /> Vừa chiều ngang
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Thu nhỏ PDF" disabled={zoom <= 0.6} onClick={() => { setFitWidth(false); setZoom((value) => Math.max(0.6, value - 0.2)); }}>
            <Minus className="size-4" />
          </Button>
          <span className="w-12 text-center text-xs tabular-nums text-slate-600" aria-live="polite">{Math.round(zoom * 100)}%</span>
          <Button type="button" variant="ghost" size="icon" aria-label="Phóng to PDF" disabled={zoom >= 2.4} onClick={() => { setFitWidth(false); setZoom((value) => Math.min(2.4, value + 0.2)); }}>
            <Plus className="size-4" />
          </Button>
        </div>
      </div>
      <div ref={pageRegionRef} className={`relative flex items-start justify-center overflow-auto bg-slate-100 p-3 sm:p-6 ${compact ? 'h-[min(60vh,36rem)] min-h-64' : 'min-h-[55vh]'}`} aria-busy={loading || pageLoading}>
        {loading && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center bg-white/80"><Loader2 className="size-7 animate-spin text-primary" /><span className="sr-only">Đang tải trang PDF</span></div>}
        {pageLoading && !loading && <span className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 shadow-sm" role="status"><Loader2 className="size-4 animate-spin text-primary" /><span className="sr-only">Đang hiển thị trang</span></span>}
        {error ? <div className="my-auto max-w-md text-center" role="alert"><p className="font-semibold text-slate-800">{error}</p><Button type="button" variant="outline" className="mt-3" onClick={() => setRetryRevision((revision) => revision + 1)}>Thử tải lại PDF</Button></div> : null}
        <canvas ref={canvasRef} aria-label={`Trang ${pageNumber} trên ${pageCount || 0}: ${title}`} className="max-w-none bg-white shadow-md" />
      </div>
    </section>
  );
}
