import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv } = require('../lib/development-identities.cjs') as { loadDevelopmentIdentityEnv: () => void };

type Practice = {
  key: string;
  title: string;
  prompt: string;
  successCriteria: string[];
  hint: string;
  solution: string;
};
type SeedContent = {
  key: string;
  creatorKey?: string;
  coverKey?: string;
  idempotencyKey: string;
  title: string;
  description: string;
  priceVnd: number;
  lessonTitle: string;
  body: string;
  practice: Practice;
  outcomes: string[];
  targetLearners: string[];
  prerequisites: string[];
  workload: string;
  guidedLearningMinutes: number;
  optionalPracticeMinutes: number;
  completionSummary: string;
  accessibilitySummary: string;
};
type SeedBlueprint = {
  key: string;
  creatorKey?: string;
  coverKey?: string;
  document: {
    schemaVersion: 2;
    learningMode?: 'FREE' | 'SEQUENTIAL';
    title: string;
    description: string;
    goal: string;
    targetAudience: string;
    prerequisites: string[];
    estimatedHours: number | null;
    stages: Array<{
      id: string;
      title: string;
      description: string;
      entries: Array<{ id: string; contentKey: string; context: string }>;
    }>;
  };
};
type SeedManifest = {
  schemaVersion: 1;
  description: string;
  contents: SeedContent[];
  paths: SeedBlueprint[];
  assets?: Record<string, { mimeType: string; imageBase64: string }>;
};
type ApiEnvelope<T> = { success: boolean; data: T | null; message?: string };
type Identity = { id: string; token: string };
type CourseRecord = {
  id: string;
  title: string;
  slug: string;
  status: string;
  instructorId: string;
  creatorResourceKind: string;
  draftRevision: number;
  price: number;
  thumbnail?: string | null;
  activeVersionId?: string | null;
  authoringDraft?: Record<string, unknown> | null;
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifestFlag = process.argv.indexOf('--manifest');
const manifestPath = manifestFlag >= 0
  ? path.resolve(root, process.argv[manifestFlag + 1] ?? '')
  : path.join(root, 'data', 'demo', 'creator-catalog.json');

function fail(message: string): never {
  throw new Error(message);
}

function deterministicUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const args = process.argv.slice(2).filter((arg, index, values) => arg !== '--' && !['--manifest', '--creator'].includes(arg) && !['--manifest', '--creator'].includes(values[index - 1] ?? ''));
const creatorFlag = process.argv.indexOf('--creator');
const creatorKey = creatorFlag >= 0 ? process.argv[creatorFlag + 1] : undefined;
if (args.some((arg) => !['--apply', '--dry-run'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) {
  fail('Use either --dry-run or --apply.');
}
const apply = args.includes('--apply');
loadDevelopmentIdentityEnv();
if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') fail('Creator Course seed only runs with NODE_ENV=development.');
process.env.NODE_ENV = 'development';

const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
if (gateway.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname.toLowerCase())) {
  fail('Creator Course seed only accepts the local HTTP development Gateway (localhost:8000).');
}
const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const password = process.env.E2E_PASSWORD;
if (!password) fail('Set the development E2E_PASSWORD in the local root .env first.');

await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'platform']);
const sourceManifest = JSON.parse(await readFile(manifestPath, 'utf8')) as SeedManifest;
const contentsByKey = new Map(sourceManifest.contents.map((item) => [item.key, item]));
const blueprints = creatorKey
  ? sourceManifest.paths.filter((item) => item.creatorKey === creatorKey)
  : sourceManifest.paths;
const creatorContents = creatorKey
  ? sourceManifest.contents.filter((item) => item.creatorKey === creatorKey)
  : sourceManifest.contents;
if (!creatorContents.length || !blueprints.length) fail('No Content or Course blueprints match the selected Creator.');

async function api<T>(token: string | undefined, endpoint: string, method = 'GET', body?: unknown, allow404 = false): Promise<T | null> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(new URL(endpoint, gateway), {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(60_000),
    });
    if (response.status === 429 && attempt < 3) {
      const retryAfter = Number(response.headers.get('retry-after') || response.headers.get('ratelimit-reset') || 10);
      await new Promise((resolve) => setTimeout(resolve, Math.max(1, Math.min(60, retryAfter)) * 1_000));
      continue;
    }
    if (allow404 && response.status === 404) return null;
    let envelope: ApiEnvelope<T>;
    try { envelope = await response.json() as ApiEnvelope<T>; }
    catch { fail(`${method} ${endpoint} returned a non-JSON response (${response.status}).`); }
    if (!response.ok || envelope.success !== true || envelope.data === null) {
      fail(`${method} ${endpoint} failed (${response.status}): ${envelope.message || 'request failed'}`);
    }
    return envelope.data;
  }
}

async function login(email: string): Promise<Identity> {
  const result = await api<{ accessToken: string; user: { id: string; role: string } }>(undefined, '/auth/login', 'POST', { email, password });
  if (!result?.accessToken || result.user?.role !== 'CREATOR' || !result.user.id) {
    fail(`Development account ${email} must have the CREATOR role.`);
  }
  return { id: result.user.id, token: result.accessToken };
}

function computeCoursePrice(seed: SeedBlueprint): number {
  const keys = seed.document.stages.flatMap((stage) => stage.entries.map((entry) => entry.contentKey));
  const total = keys.reduce((sum, key) => sum + (contentsByKey.get(key)?.priceVnd ?? 0), 0);
  if (total <= 0) return 0;
  if (total <= 49_000) return 49_000;
  if (total <= 79_000) return 79_000;
  if (total <= 99_000) return 99_000;
  return 129_000;
}

const creator = await login(creatorEmail);
const [categories, ownerCourses] = await Promise.all([
  api<Array<{ id: string; name: string }>>(creator.token, '/course/api/categories'),
  api<Array<Pick<CourseRecord, 'id' | 'title' | 'slug' | 'status' | 'creatorResourceKind' | 'draftRevision'>>>(creator.token, '/course/api/instructor/courses'),
]);
if (!categories?.length) fail('Course service has no category available for Creator Courses.');
const categoryName = ({ web: 'Frontend Web', backend: 'Backend', data: 'Database', platform: 'Developer Tools' } as Record<string, string>)[creatorKey ?? ''];
const category = categories.find((item) => item.name === categoryName)
  ?? categories.find((item) => !/uat|regression|test|recovery/i.test(item.name));
if (!category) fail('Seed the normal development categories before creating demo Courses.');

const ownedById = new Map(ownerCourses!.map((item) => [item.id, item]));
console.log(`Creator Course seed (${creatorEmail}): ${apply ? 'APPLY' : 'DRY RUN'}; ${creatorContents.length} library Contents, ${blueprints.length} Courses; category "${category.name}".`);

for (const seed of blueprints) {
  const courseId = deterministicUuid(`nexedu-demo-course-v1:${creatorKey ?? 'default'}:${seed.key}`);
  const existing = ownedById.get(courseId);
  const priceVnd = computeCoursePrice(seed);
  console.log(`- Course ${seed.key} (${courseId}): ${existing ? `${existing.status} (${existing.creatorResourceKind})` : 'new'}; ${priceVnd === 0 ? 'Miễn phí' : `${priceVnd.toLocaleString('vi-VN')}₫`}.`);
}

if (!apply) {
  console.log('No data changed. Run with --apply to create and publish Courses.');
  process.exit(0);
}

const ownerCourseDetail = (id: string) =>
  api<CourseRecord>(creator.token, `/course/api/instructor/courses/${encodeURIComponent(id)}`, 'GET', undefined, true);

async function uploadCover(key: string): Promise<string> {
  const asset = sourceManifest.assets?.[key];
  if (!asset || asset.mimeType !== 'image/png') {
    return `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
  }
  const bytes = Buffer.from(asset.imageBase64, 'base64');
  const upload = await api<{ mediaId: string; presignedUrl: string; uploadMethod?: string; uploadFields?: Record<string, string> }>(
    creator.token,
    '/media/api/upload/presigned',
    'POST',
    { filename: `${key}-course.png`, mimeType: asset.mimeType, size: bytes.length, type: 'IMAGE', accessClass: 'PUBLIC_CATALOG' },
  );
  if (!upload) fail('Could not prepare demo Course cover upload.');
  const url = new URL(upload.presignedUrl, gateway);
  let body: BodyInit = new Uint8Array(bytes);
  let method = 'PUT';
  let headers: Record<string, string> = { 'content-type': asset.mimeType };
  if (upload.uploadMethod === 'POST_FORM') {
    const form = new FormData();
    for (const [name, value] of Object.entries(upload.uploadFields ?? {})) form.set(name, value);
    form.set('file', new Blob([new Uint8Array(bytes)], { type: asset.mimeType }), `${key}-course.png`);
    body = form;
    method = 'POST';
    headers = {};
  }
  const response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) fail(`Demo cover upload failed (${response.status}).`);
  const media = await api<{ id: string; url: string }>(creator.token, '/media/api/upload/complete', 'POST', { mediaId: upload.mediaId });
  if (!media?.url) fail('Demo cover confirmation did not return a public URL.');
  return media.url;
}

async function ensurePrivateContent(seed: SeedContent): Promise<{ id: string; draftRevision: number }> {
  let current = await ownerCourseDetail(seed.idempotencyKey);
  if (!current) {
    await api(creator.token, '/course/api/courses', 'POST', {
      title: seed.title,
      description: seed.description,
      price: 0,
      level: 'BEGINNER',
      categoryId: category!.id,
      creatorResourceKind: 'CONTENT',
      contentFormat: 'ARTICLE',
      idempotencyKey: seed.idempotencyKey,
    });
    current = await ownerCourseDetail(seed.idempotencyKey);
    if (!current) fail(`Failed to create private Content "${seed.key}".`);
    const curriculum = await api<{ chapters: Array<{ lessons: Array<{ id: string }> }> }>(
      creator.token,
      `/course/api/courses/${encodeURIComponent(current.id)}/curriculum`,
    );
    const lesson = curriculum!.chapters.flatMap((c) => c.lessons)[0]!;
    const document = {
      title: seed.title,
      description: seed.description,
      priceVnd: 0,
      lesson: {
        stableLessonKey: `lesson:${lesson.id}`,
        title: seed.lessonTitle,
        format: 'ARTICLE',
        source: { kind: 'TEXT', body: seed.body },
      },
      practice: [{ ...seed.practice, starterMaterials: [], order: 0 }],
    };
    await api(creator.token, `/course/api/instructor/courses/${encodeURIComponent(current.id)}/draft-save`, 'POST', {
      expectedRevision: current.draftRevision,
      creatorContentFormat: 'ARTICLE',
      creatorContentDocument: document,
    });
    current = await ownerCourseDetail(seed.idempotencyKey);
  }
  if (!current || current.creatorResourceKind !== 'CONTENT' || current.status === 'ARCHIVED') {
    fail(`Private Content "${seed.key}" is unavailable or archived.`);
  }
  return { id: current.id, draftRevision: current.draftRevision };
}

async function ensurePublishedCourseAssessment(
  courseId: string,
  courseTitle: string,
  goal: string,
): Promise<{ assessmentVersionId: string; itemKeys: string[] }> {
  const existing = await api<Array<{
    id: string;
    versions: Array<{ id: string; status: string; purpose: string; updatedAt: string; items?: Array<{ itemKey: string }> }>;
  }>>(creator.token, `/learning/api/assessments/authoring?courseId=${encodeURIComponent(courseId)}`);

  for (const assessment of existing ?? []) {
    const published = assessment.versions.find((v) => v.status === 'PUBLISHED' && v.purpose === 'COURSE_COMPLETION');
    if (published) {
      return {
        assessmentVersionId: published.id,
        itemKeys: (published.items ?? []).map((item) => item.itemKey).filter(Boolean),
      };
    }
  }

  const itemKeys = ['q1', 'q2'];
  const created = await api<{
    id: string;
    versions: Array<{ id: string; status: string; updatedAt: string }>;
  }>(creator.token, '/learning/api/assessments', 'POST', {
    courseId,
    scope: 'FINAL_COURSE',
    purpose: 'COURSE_COMPLETION',
    title: `Kiểm tra tổng kết: ${courseTitle}`.slice(0, 120),
    description: 'Đánh giá mức độ nắm vững kiến thức trọng tâm sau khi hoàn thành các bài học.',
    passScore: 80,
    attemptLimit: 3,
    retryDelaySec: 0,
    feedbackPolicy: 'ON_SUBMIT',
    conceptKeys: ['core-concepts'],
    skillKeys: ['practical-application'],
    definitionVersion: '1',
    sourceReferences: [{ title: courseTitle, uri: 'https://nexedu.local/course', version: '1' }],
    items: [
      {
        itemKey: 'q1',
        prompt: `Mục tiêu chính của khóa học "${courseTitle}" là gì?`,
        choices: [
          { key: 'a', text: goal },
          { key: 'b', text: 'Chỉ ghi nhớ lý thuyết mà không cần kiểm chứng thực hành' },
        ],
        correctKey: 'a',
        rationale: 'Khóa học tập trung vào nắm vững kiến thức và áp dụng thực tế theo mục tiêu đã công bố.',
        points: 1,
      },
      {
        itemKey: 'q2',
        prompt: 'Khi phát hiện lỗi trong quá trình thực hành theo khóa học, bước nào cần ưu tiên trước?',
        choices: [
          { key: 'a', text: 'Kiểm tra dữ liệu đầu vào, thông báo lỗi và ranh giới xử lý' },
          { key: 'b', text: 'Bỏ qua kiểm tra và thử lại ngẫu nhiên nhiều lần' },
        ],
        correctKey: 'a',
        rationale: 'Chẩn đoán đúng lớp lỗi giúp khắc phục an toàn và tránh lỗi lặp lại.',
        points: 1,
      },
    ],
  });
  if (!created?.id || !created.versions?.[0]) fail(`Failed to create assessment for Course "${courseId}".`);
  const draftVersion = created.versions[0];
  const published = await api<{ id: string }>(
    creator.token,
    `/learning/api/assessments/${encodeURIComponent(created.id)}/publish`,
    'POST',
    { expectedUpdatedAt: draftVersion.updatedAt },
  );
  if (!published?.id) fail(`Failed to publish assessment for Course "${courseId}".`);
  return { assessmentVersionId: published.id, itemKeys };
}

for (const seed of blueprints) {
  const courseId = deterministicUuid(`nexedu-demo-course-v1:${creatorKey ?? 'default'}:${seed.key}`);
  let course = await ownerCourseDetail(courseId);
  if (course && course.status === 'PUBLISHED' && course.creatorResourceKind === 'COURSE') {
    console.log(`  [SKIP] Course "${seed.document.title}" already PUBLISHED.`);
    continue;
  }

  const priceVnd = computeCoursePrice(seed);
  const level = priceVnd === 0 ? 'BEGINNER' : 'INTERMEDIATE';
  if (!course) {
    await api(creator.token, '/course/api/courses', 'POST', {
      title: seed.document.title,
      description: seed.document.description,
      price: priceVnd,
      level,
      categoryId: category.id,
      creatorResourceKind: 'COURSE',
      idempotencyKey: courseId,
    });
    course = await ownerCourseDetail(courseId);
    if (!course) fail(`Failed to load created Course "${seed.key}".`);
  }

  if (!course.thumbnail) {
    const thumbnailUrl = await uploadCover(seed.coverKey ?? seed.key);
    await api(creator.token, `/course/api/courses/${encodeURIComponent(course.id)}`, 'PUT', {
      thumbnail: thumbnailUrl,
      price: priceVnd,
      level,
      categoryId: category.id,
    });
    course = (await ownerCourseDetail(courseId))!;
  }

  const entryKeys = seed.document.stages.flatMap((stage) => stage.entries.map((entry) => entry.contentKey));
  const importedIds = new Set<string>(
    Array.isArray((course.authoringDraft as any)?.creatorComposition?.imports)
      ? (course.authoringDraft as any).creatorComposition.imports.map((imp: any) => String(imp.sourceSkillId ?? imp.sourceContentId ?? ''))
      : [],
  );

  for (const contentKey of entryKeys) {
    const contentSeed = contentsByKey.get(contentKey);
    if (!contentSeed) fail(`Missing Content "${contentKey}" in manifest.`);
    const source = await ensurePrivateContent(contentSeed);
    if (importedIds.has(source.id)) continue;
    const commandId = deterministicUuid(`nexedu-demo-import-v1:${courseId}:${source.id}`);
    await api(creator.token, `/course/api/instructor/courses/${encodeURIComponent(course.id)}/skill-imports`, 'POST', {
      commandId,
      expectedRevision: course.draftRevision,
      sourceKind: 'CONTENT',
      sourceContentId: source.id,
      expectedSourceRevision: source.draftRevision,
    });
    course = (await ownerCourseDetail(courseId))!;
  }

  const curriculum = await api<{ chapters: Array<{ id: string; title: string; lessons: Array<{ id: string; title: string }> }> }>(
    creator.token,
    `/course/api/courses/${encodeURIComponent(course.id)}/curriculum`,
  );
  const lessonKeys = curriculum!.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => `lesson:${lesson.id}`));
  if (lessonKeys.length === 0) fail(`Course "${seed.key}" has no lessons after importing Contents.`);

  const outcomes = [
    seed.document.goal,
    ...entryKeys.slice(0, 2).map((key) => contentsByKey.get(key)?.outcomes[0]).filter((v): v is string => Boolean(v)),
  ].slice(0, 4);
  const totalMinutes = entryKeys.reduce((sum, key) => sum + (contentsByKey.get(key)?.guidedLearningMinutes ?? 25), 0);

  const promise = {
    outcomes,
    targetLearners: [seed.document.targetAudience],
    prerequisites: seed.document.prerequisites.length > 0 ? seed.document.prerequisites : ['Không yêu cầu kinh nghiệm trước đó'],
    workload: `${seed.document.estimatedHours ?? Math.max(1, Math.ceil(totalMinutes / 60))} giờ học & thực hành`,
    guidedLearningMinutes: totalMinutes,
    optionalPracticeMinutes: Math.round(totalMinutes * 0.5),
    language: 'vi',
    completionSummary: `Hoàn thành toàn bộ ${lessonKeys.length} bài học và bài thực hành trong khóa học.`,
    accessibilitySummary: 'Bài đọc tiếng Việt có cấu trúc rõ ràng và ví dụ mã nguồn.',
    supportPromise: priceVnd > 0
      ? { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'], supportTermsSummary: 'Hỏi đáp về nội dung và bài tập trong phạm vi khóa học.' }
      : { hasDirectSupport: false, exclusions: ['Khóa học miễn phí không bao gồm hỗ trợ cá nhân 1-1.'] },
  };
  const assessment = priceVnd > 0
    ? await ensurePublishedCourseAssessment(course.id, seed.document.title, seed.document.goal)
    : null;
  const completionMode = priceVnd > 0 ? 'ASSESSED' : 'CONTENT_ONLY';
  const requiredAssessmentKeys = assessment ? [assessment.assessmentVersionId] : [];
  const outcomeMappings = outcomes.map((outcome) => ({
    outcome,
    lessonKeys,
    assessmentVersionIds: assessment ? [assessment.assessmentVersionId] : [],
    assessmentEvidence: assessment ? [{ assessmentVersionId: assessment.assessmentVersionId, itemKeys: assessment.itemKeys }] : [],
  }));

  const preflight = await api<{ ready: boolean; sourceFingerprint?: string; draftRevision?: number; blockers?: Array<{ code: string; message: string }> }>(
    creator.token,
    `/course/api/instructor/courses/${encodeURIComponent(course.id)}/publish-preflight`,
    'POST',
    {
      promise,
      completionMode,
      requiredAssessmentKeys,
      ...(priceVnd > 0 ? { minPassScore: 80 } : {}),
      outcomeMappings,
    },
  );
  if (!preflight?.ready || !preflight.sourceFingerprint) {
    fail(`Course "${seed.key}" preflight not ready: ${JSON.stringify(preflight?.blockers ?? [])}`);
  }

  await api(creator.token, `/course/api/courses/${encodeURIComponent(course.id)}/publish`, 'POST', {
    promise,
    completionMode,
    requiredAssessmentKeys,
    ...(priceVnd > 0 ? { minPassScore: 80 } : {}),
    outcomeMappings,
    expectedSourceFingerprint: preflight.sourceFingerprint,
    expectedDraftRevision: preflight.draftRevision ?? course.draftRevision,
  });
  console.log(`  [PUBLISHED] Course "${seed.document.title}" (${priceVnd === 0 ? 'Miễn phí' : `${priceVnd.toLocaleString('vi-VN')}₫`}, ${lessonKeys.length} bài).`);
}
