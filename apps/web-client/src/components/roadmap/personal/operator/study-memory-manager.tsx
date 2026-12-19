'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { personalApi } from '../personal-client';
import { safeFocusErrorMessage } from './unified-workspace-focus';
import { parseStudyMemoryItems, studyMemoryDeletePath, type StudyMemoryItem } from './study-memory-manager-state';

export function StudyMemoryManager({ actorId }: { actorId: string }) {
  const [items, setItems] = useState<StudyMemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestGeneration = useRef(0);

  const applyListResult = useCallback((result: Awaited<ReturnType<typeof personalApi<unknown>>>) => {
    setLoading(false);
    if (!result.success) {
      setError(safeFocusErrorMessage(result));
      return;
    }
    const parsedItems = parseStudyMemoryItems(result.data);
    if (!parsedItems) {
      setError('Chưa thể đọc danh sách ghi nhớ học tập. Hãy tải lại trạng thái.');
      return;
    }
    setItems(parsedItems);
    setError('');
    setNotice('');
  }, []);

  const load = useCallback(async (showLoading = false) => {
    const generation = ++requestGeneration.current;
    if (showLoading) setLoading(true);
    setError('');
    try {
      const result = await personalApi<unknown>('/api/learning-companion/memories', { method: 'GET' }, actorId);
      if (generation !== requestGeneration.current) return;
      applyListResult(result);
    } catch {
      if (generation !== requestGeneration.current) return;
      setLoading(false);
      setError(safeFocusErrorMessage({ code: 0, message: '' }));
    }
  }, [actorId, applyListResult]);

  useEffect(() => {
    const generation = ++requestGeneration.current;
    let current = true;
    void personalApi<unknown>('/api/learning-companion/memories', { method: 'GET' }, actorId).then((result) => {
      if (!current || generation !== requestGeneration.current) return;
      applyListResult(result);
    }).catch(() => {
      if (!current || generation !== requestGeneration.current) return;
      setLoading(false);
      setError(safeFocusErrorMessage({ code: 0, message: '' }));
    });
    return () => { current = false; requestGeneration.current += 1; };
  }, [actorId, applyListResult]);

  const forget = async (memory: StudyMemoryItem) => {
    if (busyId) return;
    setBusyId(memory.id);
    setError('');
    setNotice('');
    try {
      const result = await personalApi<unknown>(studyMemoryDeletePath(memory), { method: 'DELETE' }, actorId);
      if (!result.success) {
        setError(safeFocusErrorMessage(result));
        return;
      }
      setItems((current) => current.filter((item) => item.id !== memory.id));
      setNotice('Đã quên tín hiệu này. Bản tổng kết trong lịch sử ôn tập vẫn được giữ.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Ghi nhớ từ các phiên ôn tập" className="space-y-3 rounded-xl border border-border/70 bg-secondary/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Ghi nhớ từ các phiên ôn tập</h3>
        <Button type="button" size="sm" variant="outline" disabled={loading || Boolean(busyId)} loading={loading} onClick={() => void load(true)}>
          Tải lại ghi nhớ
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Study Coach chỉ dùng các tín hiệu còn hiệu lực để gợi ý cách ôn. Quên tín hiệu sẽ không xóa phiên hay tổng kết trong lịch sử.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">Đang tải ghi nhớ học tập…</p>
      ) : !error && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có ghi nhớ học tập nào còn hiệu lực.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((memory) => (
            <li key={memory.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 bg-background p-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-words text-sm font-medium text-foreground">{memory.topic}</p>
                <p className="break-words text-sm leading-relaxed text-muted-foreground">{memory.observation}</p>
                <time className="block text-xs text-muted-foreground" dateTime={memory.observedAt}>
                  Ghi nhận {new Date(memory.observedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                </time>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={Boolean(busyId)}
                loading={busyId === memory.id}
                aria-label={`Quên ghi nhớ ${memory.topic}`}
                onClick={() => void forget(memory)}
              >
                Quên
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
