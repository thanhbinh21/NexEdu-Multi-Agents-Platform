'use client';

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Loader2,
  Paperclip,
  Route,
  Search,
  Square,
  X,
} from 'lucide-react';
import type {
  CompanionCapabilities,
  CompanionContextRef,
  OperatorTaskView,
  ResolvedCompanionContext,
  RoadmapCatalogSnapshot,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ComposerIntent, UnifiedWorkspaceFocusSourceKind, UnifiedWorkspaceFocusSources } from './agent-workspace-state';
import { contextProviderDisclosure } from './companion-context-picker';
import type { SelectedImageDraft } from './use-companion-session';
import { unifiedWorkspaceActions } from './unified-workspace-actions';

export interface SlashCommandOption {
  id: 'ask';
  label: string;
  description: string;
}

export const WORKSPACE_SLASH_COMMANDS: readonly SlashCommandOption[] = [
  {
    id: 'ask',
    label: '/ask',
    description: 'Chuyển về hỏi đáp kiến thức công nghệ bình thường',
  },
];

export function getNextCommandMenuIndex(currentIndex: number, key: 'ArrowDown' | 'ArrowUp', total: number): number {
  if (total <= 0) return 0;
  return key === 'ArrowDown' ? (currentIndex + 1) % total : (currentIndex - 1 + total) % total;
}

export function shouldSubmitComposerKey(params: {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
  keyCode?: number;
  commandMenuOpen: boolean;
  canSubmit?: boolean;
  hasPending?: boolean;
  value?: string;
  busy?: boolean;
  activeTurnPending?: boolean;
}): boolean {
  if (params.key !== 'Enter') return false;
  if (params.shiftKey || params.isComposing || params.keyCode === 229) return false;
  if (params.commandMenuOpen) return false;
  if (params.busy || params.activeTurnPending) return false;
  if (params.canSubmit === false && !params.hasPending) return false;
  if (params.value !== undefined && !params.value.trim() && !params.hasPending) return false;
  return true;
}

export interface AgentChatComposerProps {
  value: string;
  intentKind: ComposerIntent['kind'];
  actorId: string | null;
  busy: boolean;
  hasPending: boolean;
  activeTurn: { turnId: string } | null;
  activeTurnPending: boolean;
  canSubmit: boolean;
  submitBlockedMessage?: string | null;
  showLegacySkillPicker?: boolean;
  selectedImage: SelectedImageDraft | null;
  imageConsentAccepted: boolean;
  imagePolicy: CompanionCapabilities['imagePolicy'] | null;
  canAttachImages: boolean;
  selectedContexts: ResolvedCompanionContext[];
  selectedFocusSources?: UnifiedWorkspaceFocusSources | null;
  selectedSkillIds: string[];
  catalog?: RoadmapCatalogSnapshot | null;
  feedbackTask: OperatorTaskView | null;
  activeWorkflowTask?: OperatorTaskView | null;
  draftStatusNode: React.ReactNode;
  commandMenuOpen: boolean;
  commandMenuIndex: number;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  onChangeValue: (next: string) => void;
  onSelectCommand: (commandId: SlashCommandOption['id']) => void;
  onCloseCommandMenu: () => void;
  onMoveCommandMenu: (nextIndex: number) => void;
  onToggleIntent: (kind: ComposerIntent['kind']) => void;
  onToggleSkillId: (skillId: string) => void;
  onOpenContextPicker: () => void;
  onClearContext: (context: ResolvedCompanionContext) => void;
  onClearFocusSource?: (kind: UnifiedWorkspaceFocusSourceKind, id: string) => void;
  onSelectImageFile: (file: File) => void;
  onClearImage: () => void;
  onToggleImageConsent: (accepted: boolean) => void;
  onClearFeedbackTask: () => void;
  onCancelActiveTurn: () => void;
  onSubmit: () => void;
}

export function AgentChatComposer({
  value,
  intentKind,
  actorId,
  busy,
  hasPending,
  activeTurn,
  activeTurnPending,
  canSubmit,
  submitBlockedMessage = null,
  showLegacySkillPicker = true,
  selectedImage,
  imageConsentAccepted,
  imagePolicy,
  canAttachImages,
  selectedContexts,
  selectedFocusSources,
  selectedSkillIds,
  catalog,
  feedbackTask,
  activeWorkflowTask,
  draftStatusNode,
  commandMenuOpen,
  commandMenuIndex,
  textareaRef,
  onChangeValue,
  onSelectCommand,
  onCloseCommandMenu,
  onMoveCommandMenu,
  onToggleIntent,
  onToggleSkillId,
  onOpenContextPicker,
  onClearContext,
  onClearFocusSource,
  onSelectImageFile,
  onClearImage,
  onToggleImageConsent,
  onClearFeedbackTask,
  onCancelActiveTurn,
  onSubmit,
}: AgentChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [skillPickerOpen, setSkillPickerOpen] = useState(false);
  const [skillQuery, setSkillQuery] = useState('');
  const supportedSkills = useMemo(
    () => (catalog?.dataset.roadmaps ?? []).filter(
      (roadmap) => roadmap.kind === 'SKILL_BASED' && (roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW'),
    ),
    [catalog?.dataset.roadmaps],
  );
  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return q ? supportedSkills.filter((skill) => skill.title.toLowerCase().includes(q)) : supportedSkills;
  }, [skillQuery, supportedSkills]);
  const inWorkflowReply = Boolean(
    activeWorkflowTask && activeWorkflowTask.kind === 'GOAL_TO_SKILLS'
    && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(activeWorkflowTask.status),
  );
  const isCreateMode = intentKind === 'create-roadmap' && !inWorkflowReply && !feedbackTask;
  const ChatIcon = unifiedWorkspaceActions.chat.Icon;
  const RoadmapIcon = unifiedWorkspaceActions.roadmap.Icon;

  return (
    <div className="z-20 w-full shrink-0 border-t border-border/60 bg-card/90 p-2.5 backdrop-blur-md sm:p-3.5">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2">
        {!actorId && (
          <p className="px-1 text-xs text-muted-foreground">
            Bạn cần{' '}
            <Link href="/login?returnTo=%2Fmy-roadmaps%2Foperator" className="font-semibold text-primary underline">đăng nhập</Link>{' '}
            để tiếp tục.
          </p>
        )}

        {/* Active Feedback / Workflow / Image / Context Chips */}
        {feedbackTask && (
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
            <span className="min-w-0 truncate">
              Đang góp ý điều chỉnh: <strong>{feedbackTask.proposal?.title || 'Đề xuất lộ trình'}</strong>
            </span>
            <button type="button" aria-label="Hủy góp ý" onClick={onClearFeedbackTask} className="shrink-0 rounded p-1.5 hover:bg-background/60">
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {selectedImage && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-secondary/80 px-3 py-2 text-xs shadow-2xs">
            <Image src={selectedImage.previewUrl} alt="Xem trước ảnh đã chọn" width={48} height={48} unoptimized className="size-12 rounded-md object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium text-foreground">{selectedImage.filename}</span>
              <span className="text-[11px] text-muted-foreground">{(selectedImage.size / 1024).toFixed(1)} KB · Ảnh riêng tư</span>
            </div>
            <button
              type="button"
              aria-label="Gỡ ảnh đính kèm"
              className="rounded-full p-1 text-muted-foreground hover:bg-background/80 hover:text-foreground"
              onClick={onClearImage}
            >
              <X className="size-3.5" />
            </button>
            <label className="flex w-full items-start gap-2 border-t border-border/40 pt-2 text-[11px] leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={imageConsentAccepted}
                onChange={(event) => onToggleImageConsent(event.target.checked)}
                className="mt-0.5 rounded border-border"
              />
              <span>
                Tôi đồng ý gửi ảnh này để phân tích mã nguồn, lỗi hoặc sơ đồ (lưu tối đa 24 giờ; tách biệt với đồng ý hội thoại).
              </span>
            </label>
          </div>
        )}

        {selectedContexts.length > 0 && (
          <div role="group" aria-label={`Nguồn học đã chọn (${selectedContexts.length}/5)`} className="flex flex-wrap gap-2">
            {selectedContexts.map((context) => (
              <div key={JSON.stringify(context.ref)} role="status" className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs sm:max-w-[48%]">
                <BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{context.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {contextProviderDisclosure(context)}
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs" onClick={onOpenContextPicker}>Đổi</Button>
                <button
                  type="button"
                  aria-label={`Bỏ ${context.title}`}
                  className="shrink-0 rounded p-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onClearContext(context)}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {selectedFocusSources && (selectedFocusSources.session || selectedFocusSources.artifact) && (
          <div role="group" aria-label="Nguồn ôn tập và phân tích đã chọn" className="flex flex-wrap gap-2">
            {selectedFocusSources.session && (
              <div role="status" className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs sm:max-w-[48%]">
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">Phiên ôn tập: {selectedFocusSources.session.label}</span>
                {onClearFocusSource && (
                  <button
                    type="button"
                    aria-label="Bỏ phiên ôn tập đã chọn"
                    className="shrink-0 rounded p-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onClearFocusSource('session', selectedFocusSources.session!.id)}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {selectedFocusSources.artifact && (
              <div role="status" className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs sm:max-w-[48%]">
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">Kết quả phân tích: {selectedFocusSources.artifact.label}</span>
                {onClearFocusSource && (
                  <button
                    type="button"
                    aria-label="Bỏ kết quả phân tích đã chọn"
                    className="shrink-0 rounded p-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onClearFocusSource('artifact', selectedFocusSources.artifact!.id)}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            <p className="basis-full px-1 text-[11px] text-muted-foreground">Các nguồn đã chọn sẽ được kiểm tra lại cùng yêu cầu tiếp theo.</p>
          </div>
        )}

        {isCreateMode && showLegacySkillPicker && supportedSkills.length > 0 && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="font-medium text-foreground">Skill ưu tiên (tùy chọn, {selectedSkillIds.length}/3):</span>
                {selectedSkillIds.map((skillId, index) => {
                  const skill = supportedSkills.find((item) => item.id === skillId);
                  if (!skill) return null;
                  return (
                    <span
                      key={skill.id}
                      className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground"
                    >
                      <span>{index + 1}. {skill.title}</span>
                      <button
                        type="button"
                        aria-label={`Bỏ ${skill.title}`}
                        onClick={() => onToggleSkillId(skill.id)}
                        className="rounded-full p-0.5 hover:bg-primary-foreground/20"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
              <button
                type="button"
                aria-expanded={skillPickerOpen}
                onClick={() => setSkillPickerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-primary hover:bg-primary/10"
              >
                <span>{skillPickerOpen ? 'Thu gọn' : 'Chọn Skill'}</span>
                <ChevronDown className={cn('size-3.5 transition-transform', skillPickerOpen && 'rotate-180')} aria-hidden="true" />
              </button>
            </div>

            <div className={cn('mt-2 grid gap-2', !skillPickerOpen && 'hidden')}>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="search"
                  value={skillQuery}
                  onChange={(event) => setSkillQuery(event.target.value)}
                  placeholder="Tìm Skill công khai..."
                  aria-label="Tìm Skill công khai"
                  className="h-8 rounded-lg bg-background/90 pl-8 text-xs"
                />
              </div>
              <ul role="listbox" aria-label="Danh sách Skill công khai" className="max-h-44 overflow-y-auto rounded-lg border border-border/60 bg-background/90 p-1">
                {filteredSkills.map((skill) => {
                  const checked = selectedSkillIds.includes(skill.id);
                  const disabled = !checked && selectedSkillIds.length >= 3;
                  return (
                    <li key={skill.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={checked}
                        disabled={disabled}
                        onClick={() => onToggleSkillId(skill.id)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors',
                          checked ? 'bg-primary/10 font-medium text-primary' : 'text-foreground hover:bg-muted/70 disabled:opacity-45',
                        )}
                      >
                        <span className="truncate">{skill.title}</span>
                        {checked && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
                {filteredSkills.length === 0 && (
                  <li className="px-2.5 py-2 text-center text-muted-foreground">Không tìm thấy Skill phù hợp.</li>
                )}
              </ul>
            </div>
          </div>
        )}

        {/* Composer Form + Slash Menu */}
        <div className="relative">
          {commandMenuOpen && (
            <div
              role="listbox"
              aria-label="Lệnh nhanh trong hội thoại"
              className="absolute bottom-full left-0 right-0 z-30 mb-2 overflow-hidden rounded-2xl border border-border bg-popover p-1.5 shadow-lg"
            >
              {WORKSPACE_SLASH_COMMANDS.map((cmd, index) => {
                const selected = index === commandMenuIndex;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => onSelectCommand(cmd.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors',
                      selected ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted/60',
                    )}
                  >
                    <span className="font-semibold">{cmd.label}</span>
                    <span className="truncate text-muted-foreground">{cmd.description}</span>
                  </button>
                );
              })}
            </div>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSubmit) return;
              onSubmit();
            }}
            className="rounded-2xl border border-border/80 bg-background/85 p-2.5 shadow-sm backdrop-blur-md transition-all focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15"
          >
            {/* Active Mode Badge inside Composer */}
            {(isCreateMode || inWorkflowReply) && (
              <div className="mb-1.5 flex items-center justify-between px-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  <RoadmapIcon className="size-3" aria-hidden="true" />
                  {inWorkflowReply ? 'Đang trao đổi về đề xuất My Roadmap' : 'Yêu cầu lộ trình'}
                </span>
                {isCreateMode && (
                  <button
                    type="button"
                    onClick={() => onToggleIntent('chat')}
                    className="text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Về hỏi đáp
                  </button>
                )}
              </div>
            )}

            <label htmlFor="workspace-composer" className="sr-only">
              {isCreateMode ? 'Mục tiêu lập lộ trình học' : 'Câu hỏi cho trợ lý AI'}
            </label>
            <Textarea
              ref={textareaRef}
              id="workspace-composer"
              value={value}
              maxLength={4000}
              disabled={busy || !actorId}
              placeholder={
                inWorkflowReply
                  ? 'Trả lời hoặc yêu cầu điều chỉnh đề xuất My Roadmap...'
                  : isCreateMode
                    ? 'Mô tả mục tiêu học tập (ví dụ: Học Java Spring Boot từ đầu)...'
                    : 'Hỏi về công nghệ, yêu cầu phân tích, ôn tập hoặc lập lộ trình...'
              }
              onChange={(event) => onChangeValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && commandMenuOpen) {
                  event.preventDefault();
                  onCloseCommandMenu();
                  return;
                }
                if (commandMenuOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                  event.preventDefault();
                  onMoveCommandMenu(getNextCommandMenuIndex(commandMenuIndex, event.key, WORKSPACE_SLASH_COMMANDS.length));
                  return;
                }
                if (commandMenuOpen && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  const chosen = WORKSPACE_SLASH_COMMANDS[commandMenuIndex] ?? WORKSPACE_SLASH_COMMANDS[0]!;
                  onSelectCommand(chosen.id);
                  return;
                }
                if (shouldSubmitComposerKey({
                  key: event.key,
                  shiftKey: event.shiftKey,
                  isComposing: event.nativeEvent.isComposing,
                  keyCode: event.keyCode,
                  commandMenuOpen,
                  canSubmit,
                  hasPending,
                  value,
                  busy,
                  activeTurnPending,
                })) {
                  event.preventDefault();
                  onSubmit();
                }
              }}
              className="min-h-[44px] max-h-36 resize-none border-0 bg-transparent px-1.5 py-1 text-base sm:text-sm shadow-none focus-visible:ring-0"
            />

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2">
              <div className="flex flex-wrap items-center gap-1">
                {actorId && !feedbackTask && !inWorkflowReply && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Chọn nguồn học"
                    title="Chọn nguồn học"
                    className="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                    disabled={busy || Boolean(selectedImage)}
                    onClick={onOpenContextPicker}
                  >
                    <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
                    <span className="hidden sm:inline">Chọn nguồn học</span>
                  </Button>
                )}

                {showLegacySkillPicker && !inWorkflowReply && !feedbackTask && (
                  <div role="group" aria-label="Chế độ trợ lý" className="flex max-w-full flex-wrap gap-1">
                    <Button type="button" size="sm" variant={isCreateMode ? 'ghost' : 'secondary'}
                      aria-pressed={!isCreateMode} className="h-8 px-2 text-xs" disabled={busy || !actorId}
                      onClick={() => onToggleIntent('chat')}><ChatIcon className="mr-1.5 size-3.5" aria-hidden="true" />Hỏi đáp</Button>
                    <Button type="button" size="sm" variant={isCreateMode ? 'secondary' : 'ghost'}
                      aria-pressed={isCreateMode} className="h-8 px-2 text-xs" disabled={busy || !actorId}
                      onClick={() => onToggleIntent('create-roadmap')}><RoadmapIcon className="mr-1.5 size-3.5" aria-hidden="true" />Tạo &amp; Sửa lộ trình</Button>
                  </div>
                )}

                {imagePolicy && canAttachImages && !feedbackTask && !inWorkflowReply && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) onSelectImageFile(file);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Đính kèm ảnh"
                      title="Đính kèm ảnh (mã nguồn, lỗi, sơ đồ)"
                      disabled={busy || activeTurnPending || hasPending}
                      onClick={() => fileInputRef.current?.click()}
                      className="size-8 text-muted-foreground hover:text-foreground"
                    >
                      <Paperclip className="size-4" />
                    </Button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                {value.length > 3200 && (
                  <span className="text-[11px] text-muted-foreground">{value.length}/4.000</span>
                )}
                {activeTurn ? (
                  <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={onCancelActiveTurn}>
                    <Square className="size-3.5 fill-current" aria-hidden="true" /> Dừng
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    size="sm"
                    className="h-8 gap-1.5 rounded-lg px-3 text-xs font-semibold"
                    disabled={!canSubmit || (!value.trim() && !hasPending) || busy || activeTurnPending}
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                    {hasPending ? 'Thử lại' : isCreateMode ? 'Tạo bản xem trước' : 'Gửi'}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>

        {!canSubmit && submitBlockedMessage && actorId && !busy && !activeTurnPending && (
          <p role="status" className="px-1 text-xs font-medium text-amber-700 dark:text-amber-300">
            {submitBlockedMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
          <div>{actorId ? draftStatusNode : null}</div>
          <span>AI có thể mắc lỗi; không chia sẻ mật khẩu hoặc dữ liệu nhạy cảm.</span>
        </div>
      </div>
    </div>
  );
}
