'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { thumbnailCrop, THUMBNAIL_WIDTH } from '@/lib/creator/thumbnail-crop';

interface Props {
  disabled?: boolean;
  aspectRatio?: number;
  outputWidth?: number;
  filename?: string;
  showUploadFailure?: boolean;
  onConfirm: (file: File) => Promise<boolean>;
}

export function CreatorThumbnailPicker({ disabled, aspectRatio = 16 / 9, outputWidth = THUMBNAIL_WIDTH, filename = 'course-thumbnail.webp', showUploadFailure = true, onConfirm }: Props) {
  const outputHeight = Math.round(outputWidth / aspectRatio);
  const minimumHeight = Math.ceil(640 / aspectRatio);
  const frameLabel = aspectRatio === 15 / 4 ? '15:4' : '16:9';
  const id = useId();
  const inputId = `${id}-file`;
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [position, setPosition] = useState({ x: 50, y: 50, zoom: 1 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const crop = source ? thumbnailCrop(source.naturalWidth, source.naturalHeight, position.zoom, position.x, position.y, aspectRatio) : null;

  useEffect(() => {
    if (!source || !canvas.current) return;
    const area = thumbnailCrop(source.naturalWidth, source.naturalHeight, position.zoom, position.x, position.y, aspectRatio);
    const context = canvas.current.getContext('2d');
    context?.clearRect(0, 0, outputWidth, outputHeight);
    context?.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, outputWidth, outputHeight);
  }, [source, position, aspectRatio, outputWidth, outputHeight]);

  async function selectFile(file?: File) {
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Chọn ảnh JPG, PNG, WebP hoặc GIF không quá 10 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new window.Image();
      image.src = url;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 40_000_000) throw new Error('Ảnh vượt quá 40 megapixel. Hãy giảm kích thước rồi thử lại.');
      setPosition({ x: 50, y: 50, zoom: 1 });
      setSource(image);
    } catch (cause) {
      setError(cause instanceof Error && cause.message.includes('megapixel') ? cause.message : 'Không đọc được ảnh. Hãy chọn một tệp ảnh hợp lệ.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function confirm() {
    if (!canvas.current || !crop?.sufficient) return;
    setBusy(true);
    setError('');
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.current!.toBlob((value) => value ? resolve(value) : reject(new Error('Không xuất được ảnh.')), 'image/webp', 0.92);
      });
      const saved = await onConfirm(new File([blob], filename, { type: 'image/webp' }));
      if (saved) setSource(null);
      else if (showUploadFailure) setError('Ảnh chưa tải lên được. Hãy kiểm tra thông báo lỗi rồi thử lại.');
    } catch {
      setError('Không hoàn tất được ảnh bìa. Vùng cắt vẫn được giữ để thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input id={inputId} ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Upload ảnh bìa" aria-hidden="true" tabIndex={-1} className="sr-only" disabled={disabled || busy}
        onChange={(event) => { void selectFile(event.target.files?.[0]); event.currentTarget.value = ''; }} />
      <label
        htmlFor={inputId}
        role="button"
        tabIndex={disabled || busy ? -1 : 0}
        aria-disabled={disabled || busy}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!disabled && !busy) input.current?.click();
          }
        }}
        className={cn(
          buttonVariants({ variant: 'outline' }),
          'self-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          (disabled || busy) && 'pointer-events-none cursor-not-allowed opacity-50',
        )}
      >
        <UploadCloud className="size-4" /> Chọn ảnh bìa
      </label>
      {!source && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">Khung ảnh {frameLabel}, khuyên dùng {outputWidth} × {outputHeight} px. Bạn xem và chọn vùng cắt trước khi thay ảnh hiện tại.</p>
      <Dialog open={Boolean(source)} onOpenChange={(open) => { if (!open && !busy) { setSource(null); setError(''); } }} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} contentClassName="max-w-2xl">
        <DialogContent>
          <DialogHeader>
            <DialogTitle id={`${id}-title`}>Chọn khung hình ảnh bìa</DialogTitle>
            <DialogDescription id={`${id}-description`}>Điều chỉnh vùng cắt {frameLabel}. Ảnh hiện tại chỉ thay đổi khi bạn bấm “Dùng ảnh này”. GIF được chuyển thành ảnh tĩnh.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <canvas ref={canvas} width={outputWidth} height={outputHeight} role="img" aria-label={`Xem trước vùng cắt ảnh bìa ${frameLabel}`} style={{ aspectRatio }} className="w-full rounded-xl border border-border bg-muted" />
            {(['x', 'y', 'zoom'] as const).map((axis) => (
              <label key={axis} className="flex flex-col gap-1 text-sm" htmlFor={`${id}-${axis}`}>
                {axis === 'x' ? 'Vị trí ngang' : axis === 'y' ? 'Vị trí dọc' : 'Phóng to'}
                <input id={`${id}-${axis}`} type="range" min={axis === 'zoom' ? 1 : 0} max={axis === 'zoom' ? 3 : 100} step={axis === 'zoom' ? 0.05 : 1} value={position[axis]} disabled={busy}
                  onChange={(event) => setPosition((current) => ({ ...current, [axis]: Number(event.target.value) }))} className="w-full accent-primary" />
              </label>
            ))}
            {!crop?.sufficient && <p role="alert" className="text-sm text-destructive">Vùng cắt quá nhỏ. Cần ít nhất 640 × {minimumHeight} pixel từ ảnh gốc; giảm phóng to hoặc chọn ảnh lớn hơn.</p>}
            {crop?.sufficient && crop.width < outputWidth && <p className="text-sm text-muted-foreground">Ảnh có thể hơi mềm khi xem lớn. Dùng vùng cắt từ {outputWidth} × {outputHeight} pixel để có chất lượng tốt hơn.</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setSource(null); setError(''); }}>Hủy</Button>
            <Button type="button" loading={busy} disabled={busy || !crop?.sufficient} onClick={() => void confirm()}>Dùng ảnh này</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
