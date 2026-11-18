'use client';

import { useEffect, useMemo, useState, useTransition, type FormEvent } from 'react';
import { RefreshCw, Save, X } from 'lucide-react';
import type {
  ApiResponse,
  KnowledgeCreatorResourceOption,
  KnowledgeResourceCoverage,
  KnowledgeResourceMappingDto,
  KnowledgeResourceSource,
} from '@lms/types';
import { knowledgeResourceCoverageLabel } from '@/components/knowledge/knowledge-resource-presentation';
import type { CourseDto } from '@/app/actions/instructor/types';
import {
  createCreatorKnowledgeMapping,
  getCreatorKnowledgeMappings,
  getCreatorKnowledgeResources,
  replaceCreatorKnowledgeMapping,
  withdrawCreatorKnowledgeMapping,
} from '@/app/actions/knowledge/knowledge-resource-mapping';
import type { KnowledgeGraphSnapshot } from '@/components/knowledge/knowledge-ui-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';
import { Select } from '@/components/ui/select';

type CourseResult = ApiResponse<CourseDto[]>;
type MappingResult = ApiResponse<KnowledgeResourceMappingDto[]>;
type GraphResult = ApiResponse<KnowledgeGraphSnapshot>;
type CreatorResourceState = { key: string; resources: KnowledgeCreatorResourceOption[]; error: string | null };

const sourceKey = (source: KnowledgeResourceSource) => source.kind === 'COURSE'
  ? `COURSE:${source.courseVersionId}`
  : source.kind === 'SECTION'
    ? `SECTION:${source.courseVersionId}:${source.sectionVersionId}`
    : source.kind === 'LESSON'
      ? `LESSON:${source.courseVersionId}:${source.lessonVersionId}`
      : `RESOURCE:${source.courseVersionId}:${source.resourceKey}`;

function sourceLabel(source: KnowledgeResourceSource): string {
  if (source.kind === 'COURSE') return 'Khóa học';
  if (source.kind === 'SECTION') return 'Phần';
  if (source.kind === 'LESSON') return 'Bài học';
  return 'Tài nguyên';
}

function sourceDescription(source: KnowledgeResourceSource): string {
  if (source.kind === 'COURSE') return `Course version ${source.courseVersionId}`;
  if (source.kind === 'SECTION') return `Section version ${source.sectionVersionId} · Course version ${source.courseVersionId}`;
  if (source.kind === 'LESSON') return `Lesson version ${source.lessonVersionId} · Course version ${source.courseVersionId}`;
  return `Resource ${source.resourceKey} · Course version ${source.courseVersionId}`;
}

function mappingMatchesCurrentPublishedVersion(mapping: KnowledgeResourceMappingDto, course?: CourseDto): boolean {
  return Boolean(course?.status === 'PUBLISHED' && course.activeVersionId
    && mapping.courseVersionId === course.activeVersionId
    && mapping.source.courseVersionId === course.activeVersionId);
}

function mappingCourseLifecycleMessage(mapping: KnowledgeResourceMappingDto, course?: CourseDto): string {
  const sourceVersionId = mapping.source.courseVersionId;
  if (!course) return `Course ${mapping.courseId} không còn trong danh sách Creator. Mapping vẫn giữ nguyên Course version ${sourceVersionId}.`;
  if (course.status === 'ARCHIVED') return `Course đã lưu trữ. Mapping vẫn gắn với Course version ${sourceVersionId}; có thể rút nhưng không thể sửa hoặc đề xuất lại.`;
  if (course.status === 'PUBLISHED' && course.activeVersionId === sourceVersionId) return `Course version ${sourceVersionId} đang được công bố.`;
  if (course.status === 'PUBLISHED' && course.activeVersionId) {
    return `Mapping vẫn gắn với Course version ${sourceVersionId}; version đang công bố là ${course.activeVersionNumber ?? course.activeVersionId}. Tạo mapping mới cho version hiện tại; không tự đổi version lịch sử.`;
  }
  return `Course hiện ở trạng thái ${course.status ?? 'chưa xác định'}. Mapping vẫn giữ nguyên Course version ${sourceVersionId}.`;
}

const coverageOptions: Array<{ value: KnowledgeResourceCoverage; label: string }> = [
  { value: 'FULL', label: 'Bao phủ toàn diện' },
  { value: 'PARTIAL', label: 'Bao phủ một phần' },
  { value: 'CONTEXT', label: 'Bổ sung ngữ cảnh' },
];

export function CreatorKnowledgeMappingsWorkspace({ coursesResult, mappingsResult, graphResult }: {
  coursesResult: CourseResult;
  mappingsResult: MappingResult;
  graphResult: GraphResult;
}) {
  const allCourses = useMemo(() => coursesResult.success ? coursesResult.data ?? [] : [], [coursesResult]);
  const courses = useMemo(() => allCourses
    .filter((course) => course.status === 'PUBLISHED' && course.activeVersionId), [allCourses]);
  const allCoursesById = useMemo(() => new Map(allCourses.map((course) => [course.id, course])), [allCourses]);
  const graphNodes = useMemo(() => (graphResult.success ? graphResult.data?.nodes ?? [] : [])
    .filter((node): node is KnowledgeGraphSnapshot['nodes'][number] & { kind: 'MODULE' | 'UNIT' } =>
      node.status === 'PUBLISHED' && (node.kind === 'MODULE' || node.kind === 'UNIT')),
  [graphResult]);

  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? '');
  const [selectedCourseVersionId, setSelectedCourseVersionId] = useState<string | null>(null);
  const [resourceState, setResourceState] = useState<CreatorResourceState | null>(null);
  const [resourceRequestRevision, setResourceRequestRevision] = useState(0);
  const [sourceSelection, setSourceSelection] = useState('');
  const [targetNodeIds, setTargetNodeIds] = useState<string[]>([]);
  const [coverage, setCoverage] = useState<KnowledgeResourceCoverage>('PARTIAL');
  const [context, setContext] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mappings, setMappings] = useState(mappingsResult.success ? mappingsResult.data ?? [] : []);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    mappingsResult.success ? null : { type: 'error', text: mappingsResult.message },
  );
  const [pending, startTransition] = useTransition();

  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const resourceCourseVersionId = selectedCourseVersionId ?? selectedCourse?.activeVersionId ?? null;
  const resourceQueryKey = selectedCourse && resourceCourseVersionId
    ? `${selectedCourse.id}:${resourceCourseVersionId}`
    : null;
  const resourceRequestKey = resourceQueryKey ? `${resourceQueryKey}:${resourceRequestRevision}` : null;
  const resources = resourceRequestKey && resourceState?.key === resourceRequestKey ? resourceState.resources : [];
  const resourceError = resourceRequestKey && resourceState?.key === resourceRequestKey ? resourceState.error : null;
  const resourcesLoading = Boolean(resourceRequestKey && resourceState?.key !== resourceRequestKey);
  const selectedResource = resources.find((resource) => sourceKey(resource.source) === sourceSelection);
  const selectedTargets = targetNodeIds.flatMap((id) => {
    const node = graphNodes.find((candidate) => candidate.id === id);
    return node ? [node] : [];
  });
  const courseMappings = mappings;

  useEffect(() => {
    let current = true;
    if (!selectedCourse || !resourceCourseVersionId) return () => { current = false; };

    const key = `${selectedCourse.id}:${resourceCourseVersionId}:${resourceRequestRevision}`;
    void getCreatorKnowledgeResources(selectedCourse.id, resourceCourseVersionId).then((result) => {
      if (!current) return;
      const loadedResources = result.data;
      if (!result.success || !loadedResources) {
        setResourceState({ key, resources: [], error: result.message || 'Không tải được nguồn Creator. Hãy thử tải lại.' });
        return;
      }
      setResourceState({ key, resources: loadedResources, error: null });
      setSourceSelection((previous) => loadedResources.some((resource) => sourceKey(resource.source) === previous)
        ? previous
        : loadedResources[0] ? sourceKey(loadedResources[0].source) : '');
    }).catch(() => {
      if (current) setResourceState({ key, resources: [], error: 'Không tải được nguồn Creator. Hãy thử tải lại.' });
    });

    return () => { current = false; };
  }, [selectedCourse, resourceCourseVersionId, resourceRequestRevision]);

  async function reloadMappings(): Promise<boolean> {
    const result = await getCreatorKnowledgeMappings();
    if (!result.success || !result.data) {
      setMessage({ type: 'error', text: result.message || 'Không tải được đề xuất mapping.' });
      return false;
    }
    setMappings(result.data);
    setMessage(null);
    return true;
  }

  function resetEditor() {
    setEditingId(null);
    setSelectedCourseVersionId(null);
    setSourceSelection('');
    setTargetNodeIds([]);
    setCoverage('PARTIAL');
    setContext('');
  }

  function beginEdit(mapping: KnowledgeResourceMappingDto) {
    const course = allCoursesById.get(mapping.courseId);
    if (!mappingMatchesCurrentPublishedVersion(mapping, course)) {
      setMessage({ type: 'error', text: 'Mapping vẫn gắn với Course version lịch sử. Tạo mapping mới cho version đang công bố; không tự đổi version của mapping này.' });
      return;
    }
    setSelectedCourseId(mapping.courseId);
    setSelectedCourseVersionId(mapping.source.courseVersionId);
    setSourceSelection(sourceKey(mapping.source));
    setTargetNodeIds([mapping.targetNodeId]);
    setCoverage(mapping.coverage === 'COMPREHENSIVE' ? 'FULL' : mapping.coverage);
    setContext(mapping.context);
    setEditingId(mapping.id);
    setMessage(null);
  }

  function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedResource || !selectedTargets.length || !context.trim()) {
      setMessage({ type: 'error', text: 'Chọn nguồn, ít nhất một Knowledge Module/Unit và nhập ngữ cảnh liên kết.' });
      return;
    }
    if (editingId && selectedTargets.length !== 1) {
      setMessage({ type: 'error', text: 'Mỗi đề xuất đã lưu liên kết với đúng một Knowledge Module hoặc Unit.' });
      return;
    }

    startTransition(async () => {
      if (editingId) {
        const current = mappings.find((mapping) => mapping.id === editingId);
        if (!current) {
          setMessage({ type: 'error', text: 'Đề xuất đã thay đổi hoặc không còn khả dụng. Tải lại danh sách trước khi sửa.' });
          return;
        }
        const target = selectedTargets[0]!;
        const result = await replaceCreatorKnowledgeMapping(editingId, {
          source: selectedResource.source,
          targetNodeId: target.id,
          targetKind: target.kind,
          coverage,
          context: context.trim(),
          expectedRevision: current.revision,
        });
        if (!result.success) {
          setMessage({ type: 'error', text: result.message });
          return;
        }
        const reloaded = await reloadMappings();
        if (reloaded) {
          resetEditor();
          setMessage({ type: 'success', text: 'Đã cập nhật đề xuất. Đề xuất quay lại trạng thái chờ duyệt.' });
        }
        return;
      }

      let createdCount = 0;
      for (const target of selectedTargets) {
        const result = await createCreatorKnowledgeMapping({
          source: selectedResource.source,
          targetNodeId: target.id,
          targetKind: target.kind,
          coverage,
          context: context.trim(),
        });
        if (!result.success) {
          await reloadMappings();
          if (createdCount > 0) {
            setTargetNodeIds(selectedTargets.slice(createdCount).map((target) => target.id));
          }
          setMessage({
            type: 'error',
            text: createdCount > 0
              ? `Đã gửi ${createdCount}/${selectedTargets.length} đề xuất. Không gửi được phần còn lại: ${result.message}`
              : result.message,
          });
          return;
        }
        createdCount += 1;
      }
      const reloaded = await reloadMappings();
      if (reloaded) {
        setTargetNodeIds([]);
        setMessage({ type: 'success', text: 'Đã gửi đề xuất liên kết để NexEdu review.' });
      }
    });
  }

  function withdraw(mapping: KnowledgeResourceMappingDto) {
    startTransition(async () => {
      const result = await withdrawCreatorKnowledgeMapping(mapping.id, mapping.revision);
      if (!result.success) {
        setMessage({ type: 'error', text: result.message });
        return;
      }
      const reloaded = await reloadMappings();
      if (reloaded) setMessage({ type: 'success', text: 'Đã rút đề xuất.' });
    });
  }

  return <div className="space-y-6">
    <PageHeader
      title="Liên kết tài nguyên với kiến thức"
      description="Gửi tài nguyên từ Course version đang công bố để NexEdu review. Mapping chỉ công khai metadata đã duyệt; quyền truy cập vẫn theo Course và entitlement hiện hành."
      actions={<Button type="button" variant="outline" onClick={() => startTransition(async () => { await reloadMappings(); })} disabled={pending}>
        <RefreshCw className="mr-2 size-4" />Tải lại
      </Button>}
    />
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    {!coursesResult.success ? <p role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm">Không tải được Course của Creator: {coursesResult.message}</p> : null}
    {!graphResult.success ? <p role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm">Không tải được Knowledge Graph: {graphResult.message}</p> : null}

    <div className="grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <Card>
        <CardHeader><CardTitle>{editingId ? 'Sửa đề xuất' : 'Đề xuất liên kết'}</CardTitle></CardHeader>
        <CardContent>
          {courses.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Chưa có Course đang công bố để liên kết tài nguyên.</p> : (
            <form className="space-y-4" onSubmit={submitProposal}>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Khóa học Creator</span>
                <Select aria-label="Khóa học Creator" value={selectedCourseId} onChange={(event) => {
                  setSelectedCourseId(event.target.value);
                  setSelectedCourseVersionId(null);
                  setSourceSelection('');
                  setTargetNodeIds([]);
                  setEditingId(null);
                }} disabled={pending} className="h-10 w-full rounded-md border border-input bg-background px-3">
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.title} · version {course.activeVersionNumber ?? 'đang công bố'}</option>)}
                </Select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Nguồn Creator</span>
                <Select aria-label="Nguồn Creator" value={sourceSelection} onChange={(event) => setSourceSelection(event.target.value)} disabled={pending || resourcesLoading || resources.length === 0} className="h-10 w-full rounded-md border border-input bg-background px-3">
                  {resources.map((resource) => <option key={sourceKey(resource.source)} value={sourceKey(resource.source)}>
                    {sourceLabel(resource.source)} · {resource.source.courseVersionId} · {resource.title}
                  </option>)}
                </Select>
                {resourcesLoading ? <span role="status" className="block text-xs font-normal text-muted-foreground">Đang tải nguồn của Course version…</span> : null}
                {!resourcesLoading && !resourceError && resources.length === 0 ? <span className="block text-xs font-normal text-muted-foreground">Course version này chưa có nguồn có thể liên kết.</span> : null}
              </label>
              {resourceError ? <p role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 p-3 text-xs text-destructive">{resourceError} <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setResourceRequestRevision((revision) => revision + 1)} disabled={pending || resourcesLoading}><RefreshCw className="mr-1 size-3.5" />Thử tải lại</Button></p> : null}
              {selectedResource ? <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {selectedResource.access === 'FREE' ? 'Miễn phí' : 'Cần ghi danh'} · {selectedResource.title}
              </p> : null}
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Knowledge Module hoặc Unit</span>
                <select aria-label="Knowledge Module hoặc Unit" multiple value={targetNodeIds} onChange={(event) => setTargetNodeIds(Array.from(event.currentTarget.selectedOptions, (option) => option.value))} disabled={pending || graphNodes.length === 0} className="min-h-36 w-full rounded-md border border-input bg-background px-3 py-2">
                  {graphNodes.map((node) => <option key={node.id} value={node.id}>{node.kind} · {node.title}</option>)}
                </select>
                <span className="block text-xs font-normal text-muted-foreground">Chọn một hoặc nhiều Module/Unit. Mỗi target tạo một đề xuất riêng.</span>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Mức độ liên kết</span>
                <Select aria-label="Mức độ liên kết" value={coverage} onChange={(event) => setCoverage(event.target.value as KnowledgeResourceCoverage)} disabled={pending} className="h-10 w-full rounded-md border border-input bg-background px-3">
                  {coverageOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </Select>
                <span className="block text-xs font-normal text-muted-foreground">Mô tả phạm vi nội dung; không thay đổi Course, giá, outcome hoặc quyền truy cập.</span>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Ngữ cảnh liên kết</span>
                <textarea aria-label="Ngữ cảnh liên kết" value={context} onChange={(event) => setContext(event.target.value)} maxLength={1000} rows={4} disabled={pending} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-relaxed" placeholder="Nêu phần liên quan và giới hạn nội dung của nguồn." />
                <span className="block text-right text-xs font-normal text-muted-foreground">{context.length}/1000</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={pending || resourcesLoading || !selectedResource || selectedTargets.length === 0 || !context.trim()}>
                  <Save className="mr-2 size-4" />{pending ? 'Đang gửi…' : editingId ? 'Cập nhật đề xuất' : 'Gửi review'}
                </Button>
                {editingId ? <Button type="button" variant="outline" onClick={() => { resetEditor(); setMessage(null); }} disabled={pending}><X className="mr-2 size-4" />Hủy sửa</Button> : null}
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Lịch sử mapping</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {courseMappings.length ? courseMappings.map((mapping) => {
            const target = graphNodes.find((node) => node.id === mapping.targetNodeId);
            const targetLabel = target?.title ?? mapping.targetNodeId;
            const course = allCoursesById.get(mapping.courseId);
            const courseLabel = course?.title ?? mapping.courseId;
            const canEdit = mappingMatchesCurrentPublishedVersion(mapping, course);
            const editLabel = mapping.status === 'WITHDRAWN' ? 'Đề xuất lại' : 'Sửa đề xuất';
            const versionLabel = mapping.courseVersionId;
            return <article key={mapping.id} aria-label={`Mapping ${courseLabel} · Course version ${versionLabel} · ${mapping.context}`} className="space-y-3 rounded-lg border border-border/70 bg-background/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold">Liên kết → {targetLabel}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{courseLabel} · Course version {versionLabel}</p>
                  <p className="mt-1 break-all text-xs text-muted-foreground">{mapping.targetKind} · {mapping.targetNodeId}</p>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{mapping.status} · r{mapping.revision}</span>
              </div>
              <p className="text-sm text-muted-foreground">{mappingCourseLifecycleMessage(mapping, course)}</p>
              <div className="rounded-md bg-muted/35 p-3">
                <p className="text-sm font-medium">{sourceDescription(mapping.source)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{knowledgeResourceCoverageLabel(mapping.coverage)} · {mapping.source.kind}</p>
                <p className="mt-2 text-sm leading-relaxed">{mapping.context}</p>
              </div>
              {mapping.reviewReason ? <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">Phản hồi review: {mapping.reviewReason}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => beginEdit(mapping)} disabled={pending || !canEdit}>
                  {editLabel}
                </Button>
                {mapping.status !== 'WITHDRAWN' ? <Button type="button" size="sm" variant="outline" onClick={() => withdraw(mapping)} disabled={pending}>Rút đề xuất</Button> : null}
              </div>
            </article>;
          }) : <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Chưa có đề xuất mapping nào.</p>}
        </CardContent>
      </Card>
    </div>
  </div>;
}
