'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, GraduationCap, Loader2, MessageCircle, Newspaper, RefreshCw, Route } from 'lucide-react';
import { getPublicCourseDetailAction } from '@/app/actions/instructor/courses';
import type { GoalPlanDto, GoalLearningPackDto, GoalJourneyDto, LearningPathDto, KnowledgeStateDto } from '@/app/actions/learning';
import type { CourseCurriculumDto } from '@/app/actions/instructor/types';
import { getPublicGoalLearningPacksAction } from '@/app/actions/learning';
import { listTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { listCommunityThreadsAction } from '@/app/actions/community';
import { Button } from '@/components/ui/button';
import { buildLearningUnitHref, getGoalJourneyContextKey } from '@/lib/goal-journey';
import { withNestedReturnIntent } from '@/lib/return-intent';
import { groupRankedGoalResources, rankGoalResourceCandidates, type GoalResourceCandidate, type GoalResourceKind, type RankedGoalResource } from '@lms/types';

type RequirementSnapshotItem = { claimKey: string; skillKeys: string[] };
type CourseSeed = {
  courseId: string;
  mappedVersionId: string | null;
  claimKeys: Set<string>;
  unitKeys: Set<string>;
  conceptKeys: Set<string>;
  reasons: Set<string>;
};
type ResourceView = RankedGoalResource & {
  creatorName?: string;
  creatorHref?: string;
  coursePrice?: number;
  courseVersionNumber?: number;
};
type LoadState = {
  requestKey: string;
  status: 'idle' | 'loading' | 'ready';
  resources: ResourceView[];
  failedSources: number;
  communityChecked: boolean;
  communityHasMatches: boolean;
  unavailableCount: number;
};

const RESOURCE_LABELS: Record<GoalResourceKind, string> = {
  LEARNING_UNIT: 'Phần kiến thức',
  GOAL_PACK: 'Gói kiến thức',
  COURSE: 'Khóa học',
  TECHNOLOGY: 'Cập nhật công nghệ',
  DISCUSSION: 'Thảo luận',
};

const RESOURCE_ICONS = {
  LEARNING_UNIT: BookOpen,
  GOAL_PACK: Route,
  COURSE: GraduationCap,
  TECHNOLOGY: Newspaper,
  DISCUSSION: MessageCircle,
} as const;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function parseRequirementSkills(value: unknown): RequirementSnapshotItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const requirement = asRecord(entry);
    if (typeof requirement.claimKey !== 'string') return [];
    return [{ claimKey: requirement.claimKey, skillKeys: stringArray(requirement.skillKeys) }];
  });
}

function asCandidate(input: {
  id: string;
  kind: GoalResourceKind;
  title: string;
  href: string;
  reason: string;
  needKey?: string;
  versionKey?: string;
  versionLabel?: string;
  accessReason?: string;
  role?: GoalResourceCandidate['role'];
  claimKeys?: string[];
  unitKeys?: string[];
  conceptKeys?: string[];
  estimatedMinutes?: number | null;
  access?: GoalResourceCandidate['access'];
  freshness?: GoalResourceCandidate['freshness'];
}): GoalResourceCandidate {
  return {
    ...input,
    claimKeys: input.claimKeys ?? [],
    unitKeys: input.unitKeys ?? [],
    conceptKeys: input.conceptKeys ?? [],
    estimatedMinutes: input.estimatedMinutes ?? null,
    access: input.access ?? 'AVAILABLE',
    ...(input.freshness ? { freshness: input.freshness } : {}),
  };
}

function courseSeedFor(courseSeeds: Map<string, CourseSeed>, courseId: string, mappedVersion: unknown): CourseSeed {
  const mappedVersionId = typeof mappedVersion === 'string' && mappedVersion.trim().length > 0 ? mappedVersion : null;
  const seedKey = `${courseId}\u0000${mappedVersionId === null ? 'unversioned' : `version:${mappedVersionId}`}`;
  const existing = courseSeeds.get(seedKey);
  if (existing) return existing;
  const seed: CourseSeed = {
    courseId,
    mappedVersionId,
    claimKeys: new Set(),
    unitKeys: new Set(),
    conceptKeys: new Set(),
    reasons: new Set(),
  };
  courseSeeds.set(seedKey, seed);
  return seed;
}

function canSeedCourseFromPathUnit(unit: NonNullable<GoalJourneyDto['path']>['units'][number]): boolean {
  if (!unit.lifecycleAllowed || unit.freshness === 'STALE') return false;
  if (unit.status === 'KEEP') return true;
  return unit.status === 'BLOCKED'
    && unit.reasonCodes.length > 0
    && unit.reasonCodes.every((code) => code === 'NOT_ENTITLED');
}

function outcomeReason(pack: GoalLearningPackDto, claimKeys: string[], claimLabels: Map<string, string>): string {
  const label = pack.outcomes?.find((outcome) => claimKeys.includes(outcome.claimKey))?.label
    ?? claimKeys.map((key) => claimLabels.get(key)).find(Boolean);
  return label
    ? `Gói này có outcome “${label}”, còn cần theo bằng chứng học tập hiện tại.`
    : 'Gói này được nối trực tiếp với kiến thức còn cần cho mục tiêu.';
}

function courseReason(unitTitles: string[], claimLabels: Map<string, string>, claimKeys: string[]): string {
  const title = unitTitles[0];
  const claim = claimKeys.map((key) => claimLabels.get(key)).find(Boolean);
  if (title && claim) return `Có Unit “${title}” gắn với outcome còn cần: ${claim}`;
  if (title) return `Có Unit “${title}” được nối trực tiếp với phần kiến thức đang cần.`;
  if (claim) return `Được nối với outcome còn cần: ${claim}`;
  return 'Được nối bằng mapping kiến thức đã công bố trong lộ trình.';
}

function packVersionLabel(pack: GoalLearningPackDto): string {
  if (pack.coverage?.support === 'SUPPORTED_LIVE') return `${pack.coverage.baseline} · bản ${pack.version} · supported-live`;
  if (pack.coverage?.support === 'EXPLORATION') return `${pack.key} · bản ${pack.version} · khám phá`;
  return `${pack.key} · bản ${pack.version} · chưa rõ coverage`;
}

function pinnedPackVersionLabel(journey: GoalJourneyDto, pack: GoalLearningPackDto | undefined): string {
  if (pack) return packVersionLabel(pack);
  if (journey.packLifecycle) return `${journey.packLifecycle.title} · v${journey.packLifecycle.version} · ${journey.packLifecycle.status}`;
  return journey.packVersionId ? `Phiên bản gói đã ghim · ${journey.packVersionId.slice(0, 8)}` : 'Phiên bản gói đang ghim';
}

function resourceRoleLabel(role: GoalResourceCandidate['role']): string {
  switch (role) {
    case 'SAME_SCOPE': return 'Cùng phạm vi đã chọn';
    case 'VERSION_CHANGE': return 'Phiên bản khác · cần xác nhận';
    case 'ADDITIONAL': return 'Course bổ sung';
    case 'EXPLORATION': return 'Nguồn tham khảo';
    default: return 'Tài nguyên liên quan';
  }
}

function resourceAccessLabel(access: GoalResourceCandidate['access']): string {
  if (access === 'DETAIL_PAGE') return 'Xem điều kiện truy cập';
  if (access === 'UNAVAILABLE') return 'Hiện không khả dụng';
  return 'Có thể mở';
}

function resourceGroupHeading(needKey: string, journey: GoalJourneyDto, knowledgeState: KnowledgeStateDto | null): string {
  if (needKey.startsWith('claims:')) {
    const claimKeys = needKey.slice('claims:'.length).split(',');
    const claimLabels = new Map((journey.claims ?? knowledgeState?.projections ?? []).map((claim) => [claim.claimKey, claim.description]));
    const labels = claimKeys.map((key) => claimLabels.get(key)).filter((label): label is string => Boolean(label));
    return labels.length > 0 ? `Cùng nhu cầu: ${labels.join(' · ')}` : 'Cùng nhu cầu kiến thức đã ánh xạ';
  }
  if (needKey.startsWith('units:')) {
    const unitKeys = needKey.slice('units:'.length).split(',');
    const labels = unitKeys.map((key) => journey.path?.units.find((unit) => unit.key === key)?.title).filter((label): label is string => Boolean(label));
    return labels.length > 0 ? `Phần kiến thức: ${labels.join(' · ')}` : 'Cùng phần kiến thức đã ánh xạ';
  }
  if (needKey.startsWith('concepts:')) return 'Cùng concept đã ánh xạ';
  return 'Tài nguyên liên quan';
}

function unavailableUnitReason(unit: NonNullable<GoalJourneyDto['path']>['units'][number]): string {
  if (unit.reasonCodes.includes('NOT_ENTITLED')) return 'Phần này thuộc khóa học; xem thông tin truy cập trên trang khóa học.';
  if (unit.reasonCodes.includes('FRESHNESS_BLOCKED')) return 'Phần này đang chờ nội dung được rà soát lại.';
  if (unit.reasonCodes.some((code) => code.startsWith('PREREQUISITE_BLOCKED'))) return 'Cần xử lý phần kiến thức tiên quyết trước.';
  return 'Phần này hiện chưa khả dụng; NexEdu không tự chọn một tài nguyên thay thế chưa được nối mapping.';
}

function resultData<T>(result: PromiseSettledResult<{ success: boolean; data: T | null }>): T | null {
  if (result.status !== 'fulfilled' || !result.value.success) return null;
  return result.value.data;
}

export function GoalResourceDiscovery({
  journey,
  knowledgeState,
  goalPlan,
  learningPaths,
}: {
  journey: GoalJourneyDto;
  knowledgeState: KnowledgeStateDto | null;
  goalPlan: GoalPlanDto | null;
  learningPaths: LearningPathDto[];
}) {
  const [retryKey, setRetryKey] = useState(0);
  const [load, setLoad] = useState<LoadState>({ requestKey: '', status: 'idle', resources: [], failedSources: 0, communityChecked: false, communityHasMatches: false, unavailableCount: 0 });
  const contextKey = getGoalJourneyContextKey(journey);
  const requestKey = `${contextKey}:${retryKey}`;

  useEffect(() => {
    let active = true;
    void (async () => {
      const pathUnits = journey.path?.units ?? [];
      const neededUnits = pathUnits.filter((unit) => unit.status !== 'SKIP');
      const unresolvedClaimKeys = [...new Set(neededUnits.flatMap((unit) => unit.coveredClaimKeys))];
      if (journey.status !== 'READY' || unresolvedClaimKeys.length === 0) {
        if (active) setLoad({ requestKey, status: 'ready', resources: [], failedSources: 0, communityChecked: false, communityHasMatches: false, unavailableCount: 0 });
        return;
      }

      const focusUnit = pathUnits.find((unit) => unit.key === journey.placement?.focus.matchedUnitKey);
      const neededConceptKeys = [...new Set(neededUnits.map((unit) => unit.conceptKey).filter((key): key is string => Boolean(key)))];
      const topicKeys = [...new Set([...neededConceptKeys, ...(journey.placement?.focus.requestedKey ? [journey.placement.focus.requestedKey] : [])])]
        .filter((key) => key.length > 0 && key.length <= 80);
      const communityPromises = topicKeys.map((topic) => listCommunityThreadsAction({ topic, sort: 'active', limit: 10 }));
      const [packsResult, technologyResult, ...communityResults] = await Promise.allSettled([
        getPublicGoalLearningPacksAction(),
        listTechnologyOpportunitiesAction({ goalKey: journey.goalId, tab: 'trending', limit: 50 }),
        ...communityPromises,
      ]);

      let failedSources = 0;
      const publicPacks = resultData(packsResult);
      const technologyData = resultData(technologyResult);
      if (!publicPacks) failedSources += 1;
      if (!technologyData) failedSources += 1;
      const communityResponses = communityResults.map((result) => resultData(result));
      failedSources += communityResponses.filter((result) => !result).length;

      const claimLabels = new Map((journey.claims ?? knowledgeState?.projections ?? []).map((claim) => [claim.claimKey, claim.description]));
      const pinnedPack = (publicPacks ?? []).find((pack) => pack.versionId === journey.packVersionId);
      const journeyReturnTo = '/dashboard?resume=goal';
      const unresolved = new Set(unresolvedClaimKeys);
      const prerequisiteUnitKeys = new Set(neededUnits.flatMap((unit) => unit.prerequisiteKeys ?? []));
      const focusUnitKey = focusUnit?.key ?? journey.placement?.focus.matchedUnitKey ?? undefined;
      const focusConceptKey = focusUnit?.conceptKey ?? (journey.placement?.focus.status === 'SUPPORTED' ? journey.placement.focus.requestedKey : undefined);
      const candidates: GoalResourceCandidate[] = [];
      const courseSeeds = new Map<string, CourseSeed>();
      let unavailableCount = 0;

      for (const unit of pathUnits) {
        const claimKeys = unit.coveredClaimKeys.filter((key) => unresolved.has(key));
        if (unit.status === 'KEEP' && unit.entitled && unit.lifecycleAllowed && unit.freshness !== 'STALE'
          && !(journey.nextAction.action === 'LEARN_UNIT' && journey.nextAction.targetId === unit.id)) {
          candidates.push(asCandidate({
            id: `unit:${unit.id}`,
            kind: 'LEARNING_UNIT',
            title: unit.title,
            href: buildLearningUnitHref(unit.id, journeyReturnTo, journey.goalPlanId),
            reason: courseReason([unit.title], claimLabels, claimKeys),
            versionKey: journey.packVersionId ?? undefined,
            versionLabel: pinnedPackVersionLabel(journey, pinnedPack),
            role: 'SAME_SCOPE',
            claimKeys,
            unitKeys: [unit.key],
            conceptKeys: unit.conceptKey ? [unit.conceptKey] : [],
            estimatedMinutes: unit.estimatedMinutes ?? null,
            freshness: unit.freshness,
          }));
        }
        if (unit.courseId && claimKeys.length > 0 && canSeedCourseFromPathUnit(unit)) {
          const mappedCourseVersionId = (unit as typeof unit & { courseVersionId?: unknown }).courseVersionId;
          const seed = courseSeedFor(courseSeeds, unit.courseId, mappedCourseVersionId);
          claimKeys.forEach((key) => seed.claimKeys.add(key));
          seed.unitKeys.add(unit.key);
          if (unit.conceptKey) seed.conceptKeys.add(unit.conceptKey);
          seed.reasons.add(courseReason([unit.title], claimLabels, claimKeys));
        }
      }

      const publicPackCandidates = (publicPacks ?? []).filter((pack) => pack.versionId !== journey.packVersionId);
      for (const pack of publicPackCandidates) {
        const matchedClaims = pack.targetClaims.filter((claimKey) => unresolved.has(claimKey));
        const units = pack.units ?? [];
        const mappedConceptUnits = units.filter((unit) => unit.conceptKey && neededConceptKeys.includes(unit.conceptKey));
        const prerequisiteUnits = units.filter((unit) => prerequisiteUnitKeys.has(unit.key));
        const conceptClaimKeys = mappedConceptUnits.flatMap((unit) => neededUnits
          .filter((needed) => needed.conceptKey === unit.conceptKey)
          .flatMap((needed) => needed.coveredClaimKeys.filter((key) => unresolved.has(key))));

        if (matchedClaims.length > 0) {
          candidates.push(asCandidate({
            id: `pack:${pack.versionId}`,
            kind: 'GOAL_PACK',
            title: pack.title,
            href: withNestedReturnIntent(`/learning-packs/${encodeURIComponent(pack.key)}?versionId=${encodeURIComponent(pack.versionId)}`, journeyReturnTo),
            reason: `${outcomeReason(pack, matchedClaims, claimLabels)} Khác phiên bản đang ghim; chưa xác nhận tương đương bằng chứng. Chỉ đổi goal/version sau xác nhận.`,
            versionKey: pack.versionId,
            versionLabel: packVersionLabel(pack),
            role: 'VERSION_CHANGE',
            claimKeys: matchedClaims,
            unitKeys: units.map((unit) => unit.key),
            conceptKeys: units.map((unit) => unit.conceptKey).filter(Boolean),
            estimatedMinutes: units.reduce((total, unit) => total + (unit.estimatedMinutes || 0), 0) || null,
          }));
        }

        const relatedUnits = [...new Map([...mappedConceptUnits, ...prerequisiteUnits].map((unit) => [unit.id, unit])).values()];
        for (const unit of relatedUnits) {
          const matchingNeeds = neededUnits.filter((needed) =>
            (unit.conceptKey && needed.conceptKey === unit.conceptKey)
            || needed.prerequisiteKeys?.includes(unit.key));
          const claimKeys = [...new Set(matchingNeeds.flatMap((needed) => needed.coveredClaimKeys.filter((key) => unresolved.has(key))))];
          const isPrerequisite = prerequisiteUnitKeys.has(unit.key);
          const reason = isPrerequisite
            ? `Đây là phần tiên quyết của ${matchingNeeds[0]?.title ?? 'một phần còn cần trong lộ trình'}.`
            : courseReason([unit.title], claimLabels, claimKeys.length > 0 ? claimKeys : conceptClaimKeys);

          if (unit.courseId) {
            const seed = courseSeedFor(courseSeeds, unit.courseId, unit.courseVersionId);
            claimKeys.forEach((key) => seed.claimKeys.add(key));
            seed.unitKeys.add(unit.key);
            if (unit.conceptKey) seed.conceptKeys.add(unit.conceptKey);
            seed.reasons.add(reason);
          } else if (unit.access === undefined || unit.access === 'AVAILABLE') {
            candidates.push(asCandidate({
              id: `unit:${unit.id}`,
              kind: 'LEARNING_UNIT',
              title: unit.title,
              href: buildLearningUnitHref(unit.id, withNestedReturnIntent(`/learning-packs/${encodeURIComponent(pack.key)}?versionId=${encodeURIComponent(pack.versionId)}`, journeyReturnTo)),
              reason: `${reason} Không chuyển lượt tự luyện hoặc bằng chứng từ phiên bản đang ghim.`,
              versionKey: pack.versionId,
              versionLabel: packVersionLabel(pack),
              role: 'VERSION_CHANGE',
              claimKeys: isPrerequisite ? [] : claimKeys.length > 0 ? claimKeys : conceptClaimKeys,
              unitKeys: [unit.key],
              conceptKeys: unit.conceptKey ? [unit.conceptKey] : [],
              estimatedMinutes: unit.estimatedMinutes,
            }));
          } else {
            unavailableCount += 1;
          }
        }
      }

      const technologyItems = technologyData?.items ?? [];
      for (const item of technologyItems) {
        // Only reviewed editorial resources with an exact Unit or concept mapping
        // enter learner discovery. Goal category and keywords alone are too broad.
        if (item.contentType !== 'EDITORIAL') continue;
        const mappedUnits = neededUnits.filter((unit) =>
          item.learningUnitIds.includes(unit.id)
          || Boolean(unit.conceptKey && item.conceptKeys.includes(unit.conceptKey)));
        if (mappedUnits.length === 0) continue;
        const claimKeys = [...new Set(mappedUnits.flatMap((unit) => unit.coveredClaimKeys.filter((key) => unresolved.has(key))))];
        const mappedTitles = mappedUnits.map((unit) => unit.title).slice(0, 2).join(', ');
        candidates.push(asCandidate({
          id: `technology:${item.id}`,
          kind: 'TECHNOLOGY',
          title: item.displayTitle || item.title,
          href: withNestedReturnIntent(`/technology/${encodeURIComponent(item.slug)}`, journeyReturnTo),
          reason: `Bản cập nhật được biên tập và nối trực tiếp với ${mappedTitles}${mappedUnits.length > 2 ? ' và phần liên quan khác' : ''}. ${item.learningNeed || item.impactSummary || ''} Đây là nguồn hiện tại, không có snapshot phiên bản.`.trim(),
          versionLabel: 'Nguồn hiện tại · không có phiên bản snapshot',
          role: 'EXPLORATION',
          claimKeys,
          unitKeys: mappedUnits.map((unit) => unit.key),
          conceptKeys: mappedUnits.flatMap((unit) => unit.conceptKey ? [unit.conceptKey] : []),
        }));
      }

      const communityThreads = communityResponses.flatMap((response) => response?.items ?? []);
      const uniqueThreads = [...new Map(communityThreads.map((thread) => [thread.id, thread])).values()];
      for (const thread of uniqueThreads) {
        if (!thread.topicKey || !topicKeys.includes(thread.topicKey)) continue;
        const linkedEditorial = thread.contextType === 'NEWS'
          ? technologyItems.find((item) => item.id === thread.contextId
            && item.contentType === 'EDITORIAL'
            && item.conceptKeys.includes(thread.topicKey!))
          : undefined;
        if (!linkedEditorial) continue;
        const mappedUnits = neededUnits.filter((unit) => unit.conceptKey === thread.topicKey);
        const claimKeys = [...new Set(mappedUnits.flatMap((unit) => unit.coveredClaimKeys.filter((key) => unresolved.has(key))))];
        candidates.push(asCandidate({
          id: `discussion:${thread.id}`,
          kind: 'DISCUSSION',
          title: thread.title,
          href: withNestedReturnIntent(`/community/threads/${encodeURIComponent(thread.id)}`, journeyReturnTo),
          reason: `Thảo luận gắn với bản cập nhật đã biên tập và có topic key khớp chính xác với ${mappedUnits[0]?.title ?? thread.topicKey}. Đọc thảo luận không tự cập nhật bằng chứng học tập. Đây là nguồn hiện tại, không có snapshot phiên bản.`,
          versionLabel: 'Nguồn hiện tại · không có phiên bản snapshot',
          role: 'EXPLORATION',
          claimKeys,
          unitKeys: mappedUnits.map((unit) => unit.key),
          conceptKeys: [thread.topicKey],
        }));
      }

      const requirementSkills = parseRequirementSkills(goalPlan?.requirementSnapshot)
        .filter((requirement) => unresolved.has(requirement.claimKey));
      const skillToClaims = new Map<string, Set<string>>();
      for (const requirement of requirementSkills) {
        for (const skillKey of requirement.skillKeys) {
          const claims = skillToClaims.get(skillKey) ?? new Set<string>();
          claims.add(requirement.claimKey);
          skillToClaims.set(skillKey, claims);
        }
      }
      const requiredSkills = new Set(skillToClaims.keys());
      for (const path of learningPaths.filter((entry) => entry.goalId === journey.goalId)) {
        for (const item of path.items) {
          if (item.course.freshness && ['STALE', 'NEEDS_REVIEW'].includes(item.course.freshness.status)) {
            unavailableCount += 1;
            continue;
          }
          const mappedSkills = item.skillKeys.filter((skillKey) =>
            requiredSkills.has(skillKey)
            && item.course.skills.some((mapping) => mapping.key === skillKey && mapping.relationType === 'OUTCOME'));
          if (mappedSkills.length === 0) continue;
          // The current path DTO omits CourseVersion identity. Preserve one if
          // the owner response supplies it; unversioned paths remain isolated
          // from exact-version mappings for this same Course.
          const mappedCourseVersionId = (item as typeof item & { courseVersionId?: unknown }).courseVersionId;
          const seed = courseSeedFor(courseSeeds, item.course.id, mappedCourseVersionId);
          for (const skillKey of mappedSkills) {
            for (const claimKey of skillToClaims.get(skillKey) ?? []) seed.claimKeys.add(claimKey);
          }
          seed.reasons.add(`Lộ trình “${path.title}” nối khóa học với outcome còn thiếu qua mapping kỹ năng đã công bố.`);
        }
      }

      const courseIdsToFetch = [...new Set([...courseSeeds.values()].map((seed) => seed.courseId))].slice(0, 8);
      const courseResults = await Promise.allSettled(courseIdsToFetch.map((courseId) => getPublicCourseDetailAction(courseId)));
      const courseDetails = new Map<string, CourseCurriculumDto>();
      courseResults.forEach((result, index) => {
        const data = resultData(result);
        if (!data || data.status !== 'PUBLISHED' || !data.slug || !data.activeVersionId) {
          unavailableCount += 1;
          return;
        }
        courseDetails.set(courseIdsToFetch[index]!, data);
      });

      for (const seed of courseSeeds.values()) {
        const course = courseDetails.get(seed.courseId);
        if (!course?.activeVersionId) continue;
        if (!seed.mappedVersionId || seed.mappedVersionId !== course.activeVersionId) {
          unavailableCount += 1;
          continue;
        }
        candidates.push(asCandidate({
          id: `course:${seed.courseId}`,
          kind: 'COURSE',
          title: course.title,
          href: withNestedReturnIntent(`/courses/${encodeURIComponent(course.slug!)}?resourceVersionId=${encodeURIComponent(course.activeVersionId)}`, journeyReturnTo),
          reason: `${[...seed.reasons].slice(0, 2).join(' ')} CourseVersion v${course.activeVersionNumber ?? 'hiện hành'} khớp phiên bản trong mapping. Course có curriculum và entitlement riêng; mapping không xác nhận tương đương Foundation hay chuyển bằng chứng.`,
          versionKey: course.activeVersionId,
          versionLabel: course.activeVersionNumber ? `CourseVersion v${course.activeVersionNumber}` : 'CourseVersion · số phiên bản chưa được cung cấp',
          accessReason: 'Trang khóa học công khai sẽ hiển thị phiên bản, giá và yêu cầu ghi danh trước khi bạn chọn tiếp tục.',
          role: 'ADDITIONAL',
          claimKeys: [...seed.claimKeys],
          unitKeys: [...seed.unitKeys],
          conceptKeys: [...seed.conceptKeys],
          access: 'DETAIL_PAGE',
        }));
      }

      const prerequisiteKeys = neededUnits.flatMap((unit) => unit.prerequisiteKeys ?? []);
      const ranked = rankGoalResourceCandidates(candidates, {
        focusUnitKey,
        focusConceptKey,
        unresolvedClaimKeys,
        prerequisiteUnitKeys: prerequisiteKeys,
        weeklyBudgetMinutes: journey.placement?.schedule.weeklyBudgetMinutes ?? goalPlan?.weeklyBudgetMinutes ?? 120,
      });
      const resources: ResourceView[] = ranked.slice(0, 6).map((resource) => {
        if (resource.kind !== 'COURSE') return resource;
        const courseId = resource.id.slice('course:'.length);
        const course = courseDetails.get(courseId);
        return {
          ...resource,
          creatorName: course?.instructor?.displayName || undefined,
          creatorHref: course?.instructor?.slug ? `/instructors/${encodeURIComponent(course.instructor.slug)}` : undefined,
          coursePrice: course?.price,
          courseVersionNumber: course?.activeVersionNumber,
        };
      });

      if (active) setLoad({
        requestKey,
        status: 'ready',
        resources,
        failedSources,
        communityChecked: topicKeys.length > 0 && communityResponses.every(Boolean),
        communityHasMatches: uniqueThreads.some((thread) => topicKeys.includes(thread.topicKey ?? '')),
        unavailableCount,
      });
    })().catch(() => {
      if (active) setLoad({ requestKey, status: 'ready', resources: [], failedSources: 1, communityChecked: false, communityHasMatches: false, unavailableCount: 0 });
    });
    return () => { active = false; };
  }, [contextKey, goalPlan?.id, goalPlan?.requirementSnapshot, goalPlan?.weeklyBudgetMinutes, journey, knowledgeState, learningPaths, requestKey]);

  const visibleLoad = load.requestKey === requestKey ? load : {
    requestKey,
    status: 'loading' as const,
    resources: [],
    failedSources: 0,
    communityChecked: false,
    communityHasMatches: false,
    unavailableCount: 0,
  };
  if (visibleLoad.status === 'idle') return null;
  if (journey.nextAction.action === 'GOAL_ACHIEVED') return null;
  const skippedUnits = journey.path?.units.filter((unit) => unit.status === 'SKIP') ?? [];
  const blockedUnits = journey.path?.units.filter((unit) => unit.status === 'BLOCKED') ?? [];
  const resourceGroups = groupRankedGoalResources(visibleLoad.resources);

  return <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4" data-testid="goal-resource-discovery" aria-labelledby="goal-resource-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 id="goal-resource-title" className="text-sm font-bold text-slate-800">Lựa chọn tài nguyên theo nhu cầu</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">Nhóm theo mapping nhu cầu và phiên bản nguồn. Bước học chính vẫn là bước đang hiển thị phía trên; effort chỉ xếp hạng các lựa chọn cùng mức liên quan.</p>
        {journey.coverage?.support === 'SUPPORTED_LIVE' && <p className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">Foundation supported-live · {journey.coverage.baseline}</p>}
      </div>
      <Button type="button" size="sm" variant="outline" className="rounded-lg" onClick={() => setRetryKey((current) => current + 1)} disabled={visibleLoad.status === 'loading'}>
        {visibleLoad.status === 'loading' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
        Tải lại tài nguyên
      </Button>
    </div>

    {(skippedUnits.length > 0 || blockedUnits.length > 0) && <div className="mt-3 flex flex-wrap gap-2" aria-label="Trạng thái các phần kiến thức">
      {skippedUnits.map((unit) => <span key={unit.key} className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs leading-5 text-emerald-900">{unit.title}: có thể bỏ qua theo bằng chứng học tập</span>)}
      {blockedUnits.map((unit) => <span key={unit.key} className="rounded-full bg-amber-50 px-3 py-1.5 text-xs leading-5 text-amber-900">{unit.title}: {unavailableUnitReason(unit)}</span>)}
    </div>}

    {visibleLoad.status === 'loading' ? <p className="mt-4 flex items-center gap-2 text-sm text-slate-600" role="status"><Loader2 className="size-4 animate-spin" />Đang tìm tài nguyên có mapping với mục tiêu và phần kiến thức còn thiếu.</p>
      : visibleLoad.resources.length > 0 ? <div className="mt-4 space-y-5">
        {resourceGroups.map((group) => <section key={group.key} className="space-y-3" aria-label={resourceGroupHeading(group.needKey, journey, knowledgeState)}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h4 className="text-xs font-bold text-slate-700">{resourceGroupHeading(group.needKey, journey, knowledgeState)}</h4>
            <span className="text-[11px] font-semibold text-slate-500">{group.versionLabel || 'Chưa có dữ liệu phiên bản nguồn'}</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
        {group.resources.map((resource) => {
          const Icon = RESOURCE_ICONS[resource.kind];
          return <article key={resource.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2">
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-primary">{RESOURCE_LABELS[resource.kind]}</p>
                  <h4 className="mt-1 break-words text-sm font-bold text-slate-800">{resource.title}</h4>
                </div>
              </div>
              {resource.estimatedMinutes && <span className="shrink-0 text-right text-[11px] font-medium text-slate-600">~{resource.estimatedMinutes} phút</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700">{resourceRoleLabel(resource.role)}</span>
              <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800">{resourceAccessLabel(resource.access)}</span>
              {resource.kind === 'COURSE' && typeof resource.coursePrice === 'number' && <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900">{resource.coursePrice === 0 ? 'Course miễn phí' : `Course ${new Intl.NumberFormat('vi-VN').format(resource.coursePrice)} ₫`}</span>}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{resource.reason}</p>
            {resource.accessReason && <p className="mt-1 text-xs leading-relaxed text-slate-600">{resource.accessReason}</p>}
            {resource.kind === 'COURSE' && <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              {resource.creatorName && <span>Creator: {resource.creatorHref ? <Link className="font-semibold text-primary hover:underline" href={resource.creatorHref}>{resource.creatorName}</Link> : resource.creatorName}</span>}
              {typeof resource.coursePrice === 'number' && <span>{resource.coursePrice === 0 ? 'Miễn phí' : `${new Intl.NumberFormat('vi-VN').format(resource.coursePrice)} ₫`}</span>}
              <span>Trang khóa học sẽ hiển thị quyền truy cập và nội dung hiện có.</span>
            </div>}
            {resource.estimatedWeeksAtBudget && resource.estimatedWeeksAtBudget > 1 && <p className="mt-2 text-xs text-slate-600">Ước tính phần này trải qua khoảng {resource.estimatedWeeksAtBudget} tuần ở ngân sách hiện tại.</p>}
            <Link href={resource.href} className="mt-auto inline-flex w-fit items-center gap-1 pt-3 text-xs font-bold text-primary hover:underline">
              {resource.kind === 'LEARNING_UNIT' ? 'Mở phần học' : resource.kind === 'GOAL_PACK' ? 'Xem gói kiến thức' : resource.kind === 'COURSE' ? 'Xem khóa học' : resource.kind === 'TECHNOLOGY' ? 'Đọc cập nhật' : 'Mở thảo luận'}
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </article>;
        })}
          </div>
        </section>)}
      </div> : <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-700" role="status">
        {visibleLoad.failedSources > 0
          ? 'Không thể tải đầy đủ tài nguyên lúc này. Bước học đang đề xuất vẫn dùng được; hãy thử tải lại.'
          : journey.nextAction.action === 'BLOCKED'
            ? 'Chưa có tài nguyên thay thế được nối chính xác. Các phần đang bị chặn đã được giải thích phía trên; NexEdu không suy ra mức phù hợp chỉ từ từ khóa.'
            : 'Chưa có tài nguyên khác được nối chính xác với phần kiến thức còn thiếu. NexEdu không suy ra mức phù hợp chỉ từ từ khóa; bạn vẫn có thể tiếp tục bước học đang đề xuất phía trên.'}
      </p>}

    {visibleLoad.failedSources > 0 && visibleLoad.resources.length > 0 && <p className="mt-3 text-xs text-amber-800" role="status">Một số nguồn tài nguyên chưa tải được; các gợi ý đang hiển thị dựa trên mapping đã xác minh.</p>}
    {load.unavailableCount > 0 && <p className="mt-2 text-xs text-amber-800" role="status">{load.unavailableCount} tài nguyên được mapping hiện không khả dụng hoặc đang chờ rà soát; đã bỏ khỏi gợi ý và không tự chọn nội dung thay thế.</p>}
    {load.communityChecked && !load.communityHasMatches && <p className="mt-2 text-xs text-slate-600">Chưa có thảo luận công khai gắn đúng concept hiện tại. Đọc thảo luận cũng không tự tạo bằng chứng mastery.</p>}
  </section>;
}
