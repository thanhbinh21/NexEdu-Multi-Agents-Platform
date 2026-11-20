'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Layers,
  Link as LinkIcon,
  Loader2,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  listCreatorRoadmapResourcesAction,
  listCreatorItemMappingsAction,
  proposeItemMappingAction,
  withdrawItemMappingProposalAction,
  updateItemMappingProposalAction,
} from '@/app/actions/creator-course';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import type { RoadmapItem } from '@lms/types';
import { Select } from '@/components/ui/select';

interface CreatorItemMappingPanelProps {
  courseId: string;
  courseTitle: string;
  courseVersionId: string;
  resourceLabel?: string;
}

interface RoadmapResourceItem {
  key: string;
  kind: 'SECTION' | 'LESSON' | 'RESOURCE';
  title: string;
  selector: Record<string, unknown>;
  suggestedOutcomes: string[];
  previewText?: string;
}

export function CreatorItemMappingPanel({
  courseId,
  courseVersionId,
  resourceLabel = 'khóa học',
}: CreatorItemMappingPanelProps) {
  const [loading, setLoading] = useState(true);
  const [catalogItems, setCatalogItems] = useState<RoadmapItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [resources, setResources] = useState<RoadmapResourceItem[]>([]);
  const [mappings, setMappings] = useState<Array<Record<string, unknown>>>([]);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // New proposal form state
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedResourceKey, setSelectedResourceKey] = useState('');
  const [targetItemId, setTargetItemId] = useState('');
  const [supportingOutcomesText, setSupportingOutcomesText] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [additionalValue, setAdditionalValue] = useState('');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  // Withdraw state
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const commandRef = useRef<{ key: string; id: string } | null>(null);
  function commandIdFor(payload: unknown) {
    const key = JSON.stringify(payload);
    if (commandRef.current?.key !== key) commandRef.current = { key, id: crypto.randomUUID() };
    return commandRef.current.id;
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    setActionError(null);
    try {
      if (!courseVersionId) return;
      const [resResources, resMappings, catalog] = await Promise.all([
        listCreatorRoadmapResourcesAction(courseId, courseVersionId),
        listCreatorItemMappingsAction(courseVersionId),
        getRoadmapCatalog(),
      ]);
      const failure = [resResources, resMappings, catalog].find(result => !result.success);
      if (failure) { setActionError(failure.message || 'Không tải được dữ liệu. Thử lại.'); return; }
      setCatalogItems(catalog.data?.dataset.items ?? []);

      if (resResources.success && resResources.data) {
        setResources(resResources.data.resources || []);
      }
      if (resMappings.success && resMappings.data) {
        setMappings(resMappings.data.mappings || []);
        setCatalogRevision(resMappings.data.catalogRevision || 0);
      }
    } catch {
      setActionError('Không thể tải dữ liệu liên kết Roadmap.');
    } finally {
      setLoading(false);
    }
  }, [courseId, courseVersionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    const selectedResource = resources.find((r) => r.key === selectedResourceKey);
    if (!selectedResource) {
      setActionError(`Vui lòng chọn tài nguyên/bài học trong ${resourceLabel}.`);
      return;
    }
    if (!targetItemId.trim()) {
      setActionError('Vui lòng nhập ID của Roadmap Item mục tiêu.');
      return;
    }
    if (!rightsConfirmed) {
      setActionError('Bạn phải xác nhận có quyền sở hữu trí tuệ hoặc quyền phân phối hợp pháp.');
      return;
    }

    setSubmitting(true);
    try {
      const outcomes = supportingOutcomesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const common = {
        expectedCatalogRevision: catalogRevision,
        outcomeIds: outcomes,
        context: contextNote.trim() || 'Tài nguyên bổ sung cho chủ đề này',
        additionalValue: additionalValue.trim() || undefined,
        rightsBasis: 'CREATOR_ORIGINAL',
      };
      const existing = mappings.find(mapping => mapping.id === editingId);
      const commandId = commandIdFor({ operation: existing ? 'UPDATE' : 'PROPOSE', id: editingId, common, source: selectedResource.selector, targetItemId });
      const result = existing
        ? await updateItemMappingProposalAction(String(existing.id), { ...common, commandId, expectedRevision: Number(existing.revision) })
        : await proposeItemMappingAction({ ...common, commandId, source: selectedResource.selector, targetItemId: targetItemId.trim() });

      if (!result.success) {
        setActionError(result.message || 'Không thể tạo đề xuất liên kết.');
        return;
      }

      setActionSuccess('Đề xuất liên kết Roadmap Item đã được gửi cho ban biên tập.');
      setShowForm(false);
      setEditingId(null);
      setSelectedResourceKey('');
      setTargetItemId('');
      setSupportingOutcomesText('');
      setContextNote('');
      setAdditionalValue('');
      setRightsConfirmed(false);
      await loadData();
    } catch {
      setActionError('Lỗi kết nối khi gửi đề xuất.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!withdrawingId) return;
    const mapping = mappings.find((m) => m.id === withdrawingId);
    if (!mapping) return;

    setWithdrawing(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const result = await withdrawItemMappingProposalAction(withdrawingId, {
        commandId: commandIdFor({ operation: 'WITHDRAW', id: withdrawingId, revision: mapping.revision, catalogRevision, reason: withdrawReason }),
        expectedRevision: Number(mapping.revision || 1),
        expectedCatalogRevision: catalogRevision,
        reason: withdrawReason.trim() || 'Creator rút đề xuất liên kết',
      });

      if (!result.success) {
        setActionError(result.message || 'Không thể rút đề xuất liên kết.');
        return;
      }

      setActionSuccess('Đã rút đề xuất liên kết thành công.');
      setWithdrawingId(null);
      setWithdrawReason('');
      await loadData();
    } catch {
      setActionError('Lỗi khi rút đề xuất liên kết.');
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 text-xs text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" /> Đang tải danh sách liên kết Roadmap…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionError && <StatusMessage type="error" message={actionError} />}
      {actionSuccess && <StatusMessage type="success" message={actionSuccess} />}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold">Liên kết Roadmap Items</CardTitle>
              <CardDescription className="text-xs">
                Đề xuất đưa tài nguyên hoặc bài học này vào các chủ đề tương ứng trên Roadmap chuẩn của NexEdu.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              className="rounded-xl text-xs font-bold shadow-xs"
              onClick={() => setShowForm(!showForm)}
            >
              <Plus className="mr-1.5 size-3.5" />
              {showForm ? 'Đóng biểu mẫu' : 'Đề xuất liên kết mới'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Biểu mẫu đề xuất */}
          {showForm && (
            <form onSubmit={handlePropose} className="space-y-4 rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs">
              <h4 className="font-semibold text-primary">Tạo đề xuất liên kết vào Roadmap</h4>

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">Chọn nội dung trong {resourceLabel}:</label>
                <Select
                  aria-label={`Chọn nội dung trong ${resourceLabel}`}
                  disabled={Boolean(editingId)}
                  value={selectedResourceKey}
                  onChange={(e) => setSelectedResourceKey(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">-- Chọn bài học hoặc tài nguyên --</option>
                  {resources.map((res) => (
                    <option key={res.key} value={res.key}>
                      [{res.kind}] {res.title}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="mapping-item" className="font-medium text-foreground">Chủ đề bổ trợ:</label>
                <Select
                  id="mapping-item"
                  value={targetItemId}
                  disabled={Boolean(editingId)}
                  onChange={(e) => { setTargetItemId(e.target.value); setSupportingOutcomesText(''); }}
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3"
                  required
                ><option value="">Chọn Roadmap Item</option>{catalogItems.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</Select>
              </div>

              <div className="space-y-1.5">
                <fieldset><legend>Mục tiêu học tập bổ trợ</legend>{catalogItems.find(item => item.id === targetItemId)?.content.outcomes.map(outcome => <label key={outcome.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={supportingOutcomesText.split('\n').includes(outcome.id)} onChange={event => { const selected = supportingOutcomesText.split('\n').filter(Boolean); setSupportingOutcomesText((event.target.checked ? [...selected, outcome.id] : selected.filter(id => id !== outcome.id)).join('\n')); }} />{outcome.description}</label>)}</fieldset>
              </div>
              <div><label htmlFor="mapping-context">Nội dung bổ trợ cho chủ đề</label><Textarea id="mapping-context" required value={contextNote} onChange={event => setContextNote(event.target.value)} /></div>

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">Giá trị bổ sung so với nội dung cốt lõi:</label>
                <Input
                  aria-label="Giá trị bổ sung"
                  placeholder="Ví dụ: Cung cấp mã nguồn dự án mẫu thực tế và bộ câu hỏi phỏng vấn nâng cao"
                  value={additionalValue}
                  onChange={(e) => setAdditionalValue(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="flex items-start gap-2 pt-1">
                <input
                  type="checkbox"
                  id="rightsConfirm"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-border"
                  required
                />
                <label htmlFor="rightsConfirm" className="text-[11px] text-muted-foreground">
                  Tôi xác nhận nội dung này do tôi tự biên soạn hoặc có quyền tác giả / phân phối hợp pháp trên NexEdu.
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="submit" size="sm" disabled={submitting || !rightsConfirmed} className="font-semibold text-xs">
                  {submitting ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <LinkIcon className="mr-1.5 size-3.5" />}
                  Gửi đề xuất biên tập
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)} className="text-xs">
                  Hủy
                </Button>
              </div>
            </form>
          )}

          {/* Danh sách liên kết hiện có */}
          {mappings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/80 p-6 text-center text-xs text-muted-foreground">
              <Layers className="mx-auto mb-2 size-6 text-muted-foreground/60" />
              Chưa có liên kết nào vào Roadmap Items cho phiên bản này.
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {mappings.map((m) => {
                const status = String(m.status || 'PROPOSED');
                return (
                  <div key={String(m.id)} className="py-3 text-xs first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">
                          Item: {String(m.targetItemId)}
                        </span>
                        <StatusBadge
                          status={status}
                          customLabel={
                            status === 'PROPOSED'
                              ? 'Đang chờ duyệt'
                              : status === 'APPROVED'
                              ? 'Đã duyệt'
                              : status === 'CHANGES_REQUESTED'
                              ? 'Cần sửa đổi'
                              : status === 'REJECTED'
                              ? 'Từ chối'
                              : status === 'WITHDRAWN'
                              ? 'Đã rút'
                              : status
                          }
                        />
                      </div>
                      {status === 'CHANGES_REQUESTED' && <Button type="button" variant="outline" onClick={() => {
                        setEditingId(String(m.id)); setTargetItemId(String(m.targetItemId)); setContextNote(String(m.context || '')); setAdditionalValue(String(m.additionalValue || '')); setSupportingOutcomesText(Array.isArray(m.outcomeIds) ? m.outcomeIds.join('\n') : '');
                        setSelectedResourceKey(resources.find(resource => JSON.stringify(resource.selector) === JSON.stringify(m.source))?.key || ''); setRightsConfirmed(false); setShowForm(true);
                      }}>Sửa đề xuất</Button>}
                      {status === 'APPROVED' && <p>Đã duyệt vào bản nháp catalog. Ban biên tập cần review và xuất bản catalog để hiển thị công khai.</p>}
                      {status === 'PROPOSED' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-destructive hover:bg-destructive/10"
                          onClick={() => setWithdrawingId(String(m.id))}
                        >
                          Rút đề xuất
                        </Button>
                      )}
                    </div>

                    {Boolean(m.additionalValue) && (
                      <p className="mt-1 text-muted-foreground">
                        Giá trị bổ sung: {String(m.additionalValue)}
                      </p>
                    )}

                    {Boolean(m.reviewReason) && (
                      <p className="mt-1.5 rounded-lg bg-amber-500/10 p-2 text-amber-700 dark:text-amber-400">
                        Nhận xét từ Admin: {String(m.reviewReason)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog xác nhận rút đề xuất mapping */}
      <ConfirmDialog
        isOpen={Boolean(withdrawingId)}
        title="Rút đề xuất liên kết Roadmap"
        message="Bạn có chắc chắn muốn rút đề xuất liên kết này khỏi quy trình kiểm duyệt?"
        confirmLabel={withdrawing ? 'Đang rút…' : 'Xác nhận rút'}
        variant="danger"
        loading={withdrawing}
        onConfirm={handleWithdraw}
        onClose={() => {
          setWithdrawingId(null);
          setWithdrawReason('');
        }}
        confirmationReason={{
          value: withdrawReason,
          onChange: setWithdrawReason,
          label: 'Lý do rút đề xuất',
          minLength: 0,
        }}
      />
    </div>
  );
}
