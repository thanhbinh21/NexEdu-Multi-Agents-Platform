#!/usr/bin/env node

/**
 * Seed a small Creator Article Course demonstration through the owning APIs.
 * Dry-run is the default. Apply publishes bounded free and premium Article examples.
 */
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require('../lib/development-identities.cjs');
const CREATOR_AVATAR = 'http://localhost:3000/demo/avatars/creator.svg';
const ROADMAP_COLLECTIONS = ['roadmaps', 'items', 'sources', 'resources', 'itemResourceMappings'];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const receiptPath = path.join(root, 'tmp', 'uat-development-demo', 'receipt.json');

const freeArticle = `# HTTP và API: đọc một request từ trình duyệt

## Theo một request từ đầu đến cuối

Mỗi request bắt đầu từ một ý định như mở danh sách, tìm kiếm hoặc lưu biểu mẫu. URL và tham số chọn tài nguyên; method mô tả thao tác. \`GET\` thường đọc representation. Header chuyển định dạng, ngôn ngữ, danh tính và cache policy; body mang input cho thao tác ghi. Các phần này phải khớp contract của endpoint.

Request đi qua DNS, kết nối, TLS khi dùng HTTPS, proxy và server handler. Mỗi ranh giới có thể từ chối hoặc làm chậm request. Lỗi DNS khác lỗi validation; timeout proxy không cho biết database đã commit hay chưa. Chẩn đoán đúng lớp giúp chọn bước phục hồi an toàn.

Server xác thực danh tính, kiểm tra quyền trên tài nguyên, xác thực input rồi mới ghi dữ liệu. Role mở capability chung nhưng không chứng minh người gọi sở hữu mọi Course. Dù giao diện ẩn nút sửa, service vẫn phải kiểm tra owner vì request có thể được gửi trực tiếp.

## Đọc response theo contract

Status mô tả kết quả HTTP; \`Content-Type\` giúp đọc representation. Body có thể là JSON, nhưng proxy lỗi cũng có thể trả HTML. Parse JSON thành công không chứng minh request thành công hoặc payload đúng shape.

\`200\` có thể trả danh sách rỗng: đó là success-empty. \`201\` thường xác nhận tạo tài nguyên; \`204\` hoàn tất mà không có body, nên không parse JSON vô điều kiện. Hãy theo contract cụ thể của endpoint.

\`400\` báo input sai; \`401\` cần đăng nhập; \`403\` thiếu quyền; \`404\` không có tài nguyên khả kiến; \`409\` xung đột state; \`422\` từ chối theo quy tắc nghiệp vụ. Message nên nêu hành động người dùng có thể làm.

\`5xx\` có thể tạm thời nhưng không nói giao dịch đã commit hay chưa. POST timeout có thể xảy ra sau khi server lưu dữ liệu; gửi lại mù có thể lặp side effect. Mutation nên có idempotency key hoặc operation ID để client đối chiếu trước khi retry.

## Giữ trạng thái giao diện trung thực

Tách loading, success, empty và error. Mảng rỗng khởi tạo không phân biệt request chưa chạy, thành công không có kết quả hay thất bại. Giữ query và input khi lỗi để người dùng sửa hoặc thử lại; đừng biến lỗi parse, mạng hoặc quyền thành empty state.

Response có thể về sai thứ tự. Nếu tìm “Java” rồi “Spring”, response Java về muộn không được ghi đè ý định mới. Gắn response với query key hoặc sequence hiện hành. \`AbortController\` giảm việc thừa nhưng hủy ở browser không chứng minh server chưa xử lý; vẫn cần kiểm tra identity trước khi commit.

Retry có giới hạn phù hợp với lỗi tạm thời. Validation cần sửa input; \`401\` cần đăng nhập rồi quay lại context; mutation timeout cần reconcile trước khi gửi lại. Hành động thử lại nên giữ dữ liệu và tránh side effect thứ hai.

## Một ví dụ nhỏ và cách kiểm tra

\`\`\`js
const response = await fetch('/api/courses?level=beginner', {
  headers: { Accept: 'application/json' },
});

if (response.status === 204) return [];
if (!response.ok) throw new Error(\`HTTP \${response.status}\`);

const payload = await response.json();
if (!Array.isArray(payload.data)) throw new Error('Invalid response shape');
return payload.data;
\`\`\`

Ví dụ này xử lý 204 trước khi parse, kiểm tra status rồi kiểm tra shape. Ứng dụng thật cần ánh xạ từng lỗi thành state và message có thể phục hồi. Không hiện stack trace, raw token hay nội dung nội bộ cho người học. Log phía server nên có trace ID để nối request qua gateway và service mà không đưa bí mật vào output.

Kiểm tra 200 có dữ liệu hoặc empty, 204, 401, 403, 422, 503, HTML thay JSON và timeout. Đảo thứ tự hoàn tất hai request; mô phỏng mất kết nối sau mutation để kiểm tra idempotency hoặc reconcile. Test nên xác nhận state và hành động tiếp theo, không chỉ xác nhận fetch đã chạy.

Chẩn đoán theo tầng: kiểm tra URL và method, status cùng header, body theo contract, rồi quyền và trace ID ở service. Người dùng cần biết điều gì đã lưu, điều gì cần sửa và cách tiếp tục an toàn.

## Nguồn học thêm

- MDN Fetch API: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API
- MDN HTTP overview: https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview
- RFC 9110 HTTP Semantics: https://www.rfc-editor.org/rfc/rfc9110
- MDN AbortController: https://developer.mozilla.org/en-US/docs/Web/API/AbortController
`;

const premiumArticle = `# Thiết kế API có kiểm tra quyền và xử lý lỗi

## Bắt đầu từ ranh giới tin cậy

API an toàn giả định mọi input đều có thể sai, kể cả từ giao diện chính thức. Browser validation giúp sửa sớm; service vẫn xác thực lại trước khi đọc dữ liệu nhạy cảm hoặc ghi thay đổi.

Authentication trả lời ai gọi; authorization trả lời người đó được làm gì với tài nguyên. JWT hợp lệ không chứng minh ID trong URL thuộc người dùng. Gateway chuyển identity đã xác minh; owner service vẫn truy vấn Course và owner trước khi cập nhật.

Ví dụ, \`GET\` đọc bài viết công khai; \`POST\` gửi một thay đổi cần kiểm tra quyền và revision.

Role mở capability như Creator hoặc Admin; resource ownership giới hạn quyền vào đúng bản ghi. Creator sửa Course của mình, reviewer xem submission được giao, learner đọc version đã publish. Owner service thực thi policy vì nó sở hữu dữ liệu và state.

## Validate input trước side effect

Schema kiểm tra cú pháp như title, giá, URL và enum. Domain policy kiểm tra quyền, trạng thái Course, revision và quan hệ field. Request đúng kiểu vẫn có thể yêu cầu chuyển ARCHIVED sang PUBLISHED trái policy.

Giới hạn body, độ dài, số phần tử và thời gian xử lý. Chỉ nhận field đã định nghĩa; schema strict phát hiện client dùng contract cũ. Chuẩn hóa ở boundary rồi truyền kiểu đã xác thực vào domain code. Không nối raw input thành SQL hoặc command.

Kiểm tra owner và revision cùng transaction với mutation. Compare-and-swap trên expectedRevision chỉ lưu nếu draft còn ở state Creator vừa đọc. Xung đột trả 409 để tải lại và đối chiếu, không ghi đè im lặng.

## Thiết kế status và lỗi an toàn

Status nên dẫn tới hành động: 400 payload sai; 401 thiếu danh tính; 403 thiếu quyền; 404 không có tài nguyên khả kiến; 409 xung đột; 422 lỗi nghiệp vụ; 429 giới hạn lưu lượng; 5xx lỗi server. Envelope nhất quán giúp client xử lý dự đoán được.

Message cần hướng phục hồi nhưng không tiết lộ token, stack trace, SQL, path nội bộ hoặc cấu hình. “Bản nháp đã đổi; tải lại để tiếp tục” hữu ích hơn lỗi database. Log có thể giữ error code và trace ID đã lọc; không ghi Authorization hoặc password.

404 chung cho Course không tồn tại và Course của người khác có thể giảm dò đoán. Chọn 403 hay 404 theo dữ liệu cần bảo vệ và threat model, đồng thời đưa hành động phù hợp cho người dùng.

## Retry, idempotency và giao dịch

Read thường an toàn để retry có giới hạn; mutation thì khác. Mất kết nối không chứng minh server chưa commit. Idempotency key định danh ý định duy nhất: cùng key và payload trả lại receipt; cùng key với payload khác bị từ chối.

Nếu database commit nhưng process dừng trước khi gửi event, service khác lệch state. Transactional outbox ghi ý định gửi cùng transaction; worker retry và consumer idempotent xử lý giao lại. Command receipt cũng bảo vệ mutation không phát event.

Retry lỗi tạm thời với giới hạn, timeout tổng và backoff. Không retry lỗi quyền, validation hoặc conflict nếu input chưa đổi. Operation ID giúp client reconcile thay vì đoán từ timeout.

## Kiểm thử theo threat và recovery

Test actor thiếu login, role sai, owner khác, account khóa, field thiếu/lạ, body lớn và revision cũ. Kiểm tra status, envelope và khẳng định database không đổi khi bị từ chối. 403 vẫn ghi row là lỗi, dù message đúng.

Gửi hai request cùng revision và idempotency key: chỉ một mutation áp dụng; replay cùng payload ổn định; replay payload khác bị từ chối. Khi đối chiếu một event sau gián đoạn, kiểm tra receipt trước khi retry để tránh nhân đôi side effect.

Trace qua Gateway và owner service để tìm ranh giới lỗi. Che credential; phân loại input, policy, conflict, timeout và 5xx. API an toàn vừa chặn hành động sai vừa nêu cách tiếp tục hợp lệ.

## Kết luận thực hành

Trước khi gửi thay đổi, kiểm tra danh tính, owner, revision và trạng thái nguồn; sau timeout, đối chiếu command receipt rồi mới retry.

## Nguồn học thêm

- OWASP API Security Top 10: https://owasp.org/API-Security/editions/2023/en/0x00-header/
- RFC 9110 HTTP Semantics: https://www.rfc-editor.org/rfc/rfc9110
- OWASP Input Validation Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- MDN HTTP overview: https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview
`;

export const DEMO_COURSES = Object.freeze([
  Object.freeze({
    key: 'http-api-fundamentals',
    title: 'HTTP và API: đọc một request từ trình duyệt',
    slugBase: 'http-va-api-thuc-hanh',
    price: 0,
    level: 'BEGINNER',
    description: 'Bài đọc thực hành về cách theo dõi request, đọc response và giữ trạng thái giao diện trung thực.',
    lessonTitle: 'Theo dõi một request HTTP',
    article: freeArticle.trim(),
    outcomes: [
      'Theo dõi request HTTP từ trình duyệt đến response và xác định lớp phát sinh lỗi.',
      'Chọn cách giao diện xử lý success, kết quả rỗng, lỗi validation, timeout và retry an toàn.',
    ],
    thumbnailPath: '/demo/courses/http-api-thuc-hanh.svg',
  }),
  Object.freeze({
    key: 'backend-api-security',
    title: 'Thiết kế API có kiểm tra quyền và xử lý lỗi',
    slugBase: 'thiet-ke-api-an-toan',
    price: 149000,
    level: 'INTERMEDIATE',
    description: 'Bài đọc về kiểm tra quyền theo tài nguyên, validation, lỗi an toàn và recovery cho API.',
    lessonTitle: 'Đặt ranh giới tin cậy cho API',
    article: premiumArticle.trim(),
    outcomes: [
      'Phân biệt xác thực danh tính với kiểm tra vai trò và quyền sở hữu tài nguyên.',
      'Thiết kế mutation API có validation, xử lý xung đột và retry có thể phục hồi.',
    ],
    thumbnailPath: '/demo/courses/api-co-kiem-soat.svg',
  }),
]);

const DEVELOPMENT_RECEIPT_VERSION = 1;
const DEMO_CHAPTER_TITLE = 'Đọc và phân tích request';

export function loadDemoReceipt(filePath = receiptPath) {
  if (!fs.existsSync(filePath)) return undefined;
  let receipt;
  try { receipt = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch {
    throw new Error('Development demo receipt is unreadable; refusing to adopt or mutate existing Courses.');
  }
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)
    || receipt.schemaVersion !== DEVELOPMENT_RECEIPT_VERSION) {
    throw new Error('Development demo receipt has an unsupported schema; refusing to continue.');
  }
  return receipt;
}

export function saveDemoReceipt(receipt, filePath = receiptPath) {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)
    || receipt.schemaVersion !== DEVELOPMENT_RECEIPT_VERSION) {
    throw new Error('Development demo receipt must use the supported schema version.');
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempPath, `${JSON.stringify(receipt, null, 2)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    fs.renameSync(tempPath, filePath);
  } finally {
    try { fs.rmSync(tempPath, { force: true }); } catch { /* Preserve the primary receipt result. */ }
  }
  return receipt;
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

function stableJson(value) {
  return JSON.stringify(canonicalize(value));
}

function isHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function assertLocalGatewayUrl(value) {
  let target;
  try { target = new URL(value); } catch { throw new Error('development-demo.mjs can only use the local Kong Gateway.'); }
  if (target.protocol !== 'http:'
    || !['localhost', '127.0.0.1'].includes(target.hostname)
    || target.port !== '8000'
    || target.username || target.password
    || target.search || target.hash
    || target.pathname !== '/') {
    throw new Error('development-demo.mjs can only use the local Kong Gateway at http://localhost:8000 or http://127.0.0.1:8000.');
  }
  return target.origin;
}

export function verifyDemoDevelopmentTargets(resolveTargets = resolveAndVerifyDevelopmentTargets) {
  return resolveTargets(['auth', 'course', 'learning'], {
    includeGenericOverrides: false,
    includeServiceOverride: false,
  });
}

export function responseData(response) {
  const status = response?.status;
  const body = response?.body;
  if (!Number.isInteger(status) || status < 200 || status >= 300) {
    throw new Error(`Owner API returned HTTP ${status ?? 'unknown'}.`);
  }
  if (!body || body.success !== true || body.code !== status || !Object.hasOwn(body, 'data')) {
    throw new Error('Owner API response did not match the ApiResponse envelope.');
  }
  return body.data;
}

export function assertLoginIdentity(data, identity) {
  if (typeof data?.accessToken !== 'string' || !data.accessToken) {
    throw new Error(`Development ${identity.role} login returned no access token.`);
  }
  if (data.user?.id !== identity.id) {
    throw new Error(`Development ${identity.role} login returned an unexpected identity.`);
  }
  if (typeof data.user?.role !== 'string' || data.user.role.toUpperCase() !== identity.role.toUpperCase()) {
    throw new Error(`Development ${identity.role} login returned an unexpected role.`);
  }
  return data.accessToken;
}

export async function ensureFreeEnrollment(api, learnerToken, course) {
  if (!course?.courseId || !course.versionId || Number(course.price) !== 0) {
    throw new Error('Free enrollment requires an exact published free CourseVersion.');
  }
  const statusPath = `/learning/api/courses/${encodeURIComponent(course.courseId)}/enrollment-status`;
  const existing = responseData(await api(statusPath, { token: learnerToken }));
  if (existing.status === 'REVOKED') throw new Error('Learner enrollment is revoked; refusing to restore it automatically.');
  if (existing.status === 'ACTIVE') {
    if (existing.courseVersionId !== course.versionId) {
      throw new Error(`Learner is already pinned to CourseVersion ${existing.courseVersionId}; refusing to overwrite the existing pin.`);
    }
    return existing;
  }
  if (existing.status !== 'NOT_ENROLLED' || existing.enrolled || existing.courseVersionId) {
    throw new Error('Learner enrollment state is ambiguous; refusing to create or replace a pin.');
  }
  responseData(await api(`/learning/api/courses/${encodeURIComponent(course.courseId)}/enroll`, {
    method: 'POST', token: learnerToken, body: { expectedCourseVersionId: course.versionId },
  }));
  const pinned = responseData(await api(statusPath, { token: learnerToken }));
  if (pinned.status !== 'ACTIVE' || pinned.courseVersionId !== course.versionId) {
    throw new Error('Learning API did not confirm the exact free CourseVersion pin.');
  }
  return pinned;
}

export function findOwnedDemoCourse(candidates, fixture, checkpoint) {
  const likelyMatches = candidates.filter((course) => course.title === fixture.title
    || (typeof checkpoint?.slug === 'string' && course.slug === checkpoint.slug));
  if (!checkpoint) {
    if (likelyMatches.length) throw new Error(`Course ${likelyMatches[0].id} exists without a task receipt; refusing adoption by title.`);
    return undefined;
  }
  if (!checkpoint.courseId || !checkpoint.creatorId || !checkpoint.slug) {
    throw new Error('Course checkpoint is missing its owner, ID, or API-returned slug provenance.');
  }
  if (checkpoint.fixtureKey !== fixture.key
    || candidates.some((course) => course.title === fixture.title && course.id !== checkpoint.courseId)) {
    throw new Error(`Ambiguous Course provenance for ${fixture.slugBase}; inspect the Creator-owned records before continuing.`);
  }
  const owned = candidates.filter((course) => course.id === checkpoint.courseId);
  if (owned.length !== 1) throw new Error(`Checkpoint Course ${checkpoint.courseId} is missing or ambiguous in the Creator-owned list.`);
  const course = owned[0];
  if (course.title !== fixture.title || course.slug !== checkpoint.slug
    || (course.instructorId && course.instructorId !== checkpoint.creatorId)) {
    throw new Error(`Checkpoint Course ${checkpoint.courseId} no longer matches its recorded owner, title, or API-returned slug.`);
  }
  return course;
}

const DRAFT_PHASES = ['COURSE_CREATED', 'THUMBNAIL_UPDATED', 'CHAPTER_CREATED', 'LESSON_CREATED', 'SUBMISSION_PENDING', 'SUBMITTED', 'REVIEW_PENDING', 'APPROVED', 'PUBLISH_PENDING'];

export function assertResumableDraft(course, curriculum, checkpoint, fixture, creatorId) {
  const mismatches = [];
  if (!checkpoint || checkpoint.fixtureKey !== fixture.key) mismatches.push('fixture provenance');
  if (checkpoint?.creatorId !== creatorId) mismatches.push('owner provenance');
  if (!checkpoint?.courseId || course?.id !== checkpoint.courseId || curriculum?.id !== checkpoint.courseId) mismatches.push('Course ID provenance');
  if (!checkpoint?.slug || course?.slug !== checkpoint.slug || curriculum?.slug !== checkpoint.slug) mismatches.push('API-returned slug provenance');
  if (course?.title !== fixture.title || curriculum?.title !== fixture.title) mismatches.push('Course title');
  if (course?.instructorId !== creatorId || curriculum?.instructorId !== creatorId) mismatches.push('Course owner');
  if (Number(course?.price) !== fixture.price || Number(curriculum?.price) !== fixture.price) mismatches.push('Course price');
  if (course?.description !== fixture.description || curriculum?.description !== fixture.description) mismatches.push('Course description');
  if (course?.level !== fixture.level || curriculum?.level !== fixture.level) mismatches.push('Course level');
  if (checkpoint?.categoryId && (course?.categoryId !== checkpoint.categoryId || curriculum?.categoryId !== checkpoint.categoryId)) mismatches.push('category checkpoint');
  if (checkpoint?.thumbnail && (course?.thumbnail !== checkpoint.thumbnail || curriculum?.thumbnail !== checkpoint.thumbnail)) mismatches.push('thumbnail checkpoint');
  if (course?.status !== 'DRAFT' || curriculum?.status !== 'DRAFT') mismatches.push('draft status');
  if (!DRAFT_PHASES.includes(checkpoint?.phase)) mismatches.push('resumable phase');
  if (!Number.isInteger(checkpoint?.draftRevision)
    || course?.draftRevision !== checkpoint.draftRevision
    || curriculum?.draftRevision !== checkpoint.draftRevision) mismatches.push('draft revision checkpoint');

  const chapters = Array.isArray(curriculum?.chapters) ? curriculum.chapters : [];
  const chapter = checkpoint?.chapterId ? chapters.find((item) => item.id === checkpoint.chapterId) : undefined;
  if (['CHAPTER_CREATED', 'LESSON_CREATED', 'SUBMISSION_PENDING', 'SUBMITTED', 'REVIEW_PENDING', 'APPROVED', 'PUBLISH_PENDING'].includes(checkpoint?.phase)) {
    if (!chapter || chapter.title !== DEMO_CHAPTER_TITLE) mismatches.push('chapter checkpoint');
  } else if (chapters.length) mismatches.push('unexpected chapters before checkpoint');

  if (['LESSON_CREATED', 'SUBMISSION_PENDING', 'SUBMITTED', 'REVIEW_PENDING', 'APPROVED', 'PUBLISH_PENDING'].includes(checkpoint?.phase)) {
    const lessons = chapter?.lessons ?? [];
    const lesson = checkpoint.lessonId ? lessons.find((item) => item.id === checkpoint.lessonId) : undefined;
    if (!lesson || lesson.title !== fixture.lessonTitle || lesson.content !== fixture.article
      || lesson.isFree !== true || lesson.sourceType !== 'UPLOAD' || lessons.length !== 1) {
      mismatches.push('lesson checkpoint');
    }
  } else if ((chapter?.lessons?.length ?? 0) > 0) mismatches.push('unexpected lessons before checkpoint');

  if (mismatches.length) throw new Error(`Course draft no longer matches its task receipt; refusing resume: ${mismatches.join(', ')}.`);
  return true;
}

export async function resolveDemoCategory(api, creatorToken) {
  const data = responseData(await api('/course/api/categories', { token: creatorToken }));
  if (!Array.isArray(data)) throw new Error('Course category API did not return an array.');
  const matches = data.filter((category) => category?.id
    && (category.slug === 'nexedu-backend' || category.slug === 'backend')
    && typeof category.name === 'string' && category.name.trim().toLowerCase() === 'backend');
  if (matches.length !== 1) throw new Error('Could not resolve one existing Backend category from the Course owner API.');
  return { id: matches[0].id, slug: matches[0].slug };
}

function exactBackendCategory(data) {
  if (!Array.isArray(data)) throw new Error('Course category API did not return an array.');
  const matches = data.filter((category) => category?.name === 'Backend' && category?.slug === 'backend');
  if (matches.length > 1) throw new Error('Multiple exact Backend categories exist; refusing to choose one.');
  const conflict = data.find((category) => category?.slug === 'backend' || category?.name === 'Backend');
  if (conflict && !matches.length) {
    throw new Error('Backend category name or slug is occupied by a different category; refusing the collision.');
  }
  if (matches.length && (!matches[0]?.id || typeof matches[0].id !== 'string')) {
    throw new Error('Exact Backend category omitted its ID.');
  }
  return matches[0];
}

function persistBackendCategory(receipt, category, persist) {
  const backendCategory = { id: category.id, name: 'Backend', slug: 'backend' };
  if (receipt?.backendCategory !== undefined) {
    if (receipt.backendCategory?.id !== backendCategory.id
      || receipt.backendCategory?.name !== backendCategory.name
      || receipt.backendCategory?.slug !== backendCategory.slug) {
      throw new Error('Recorded Backend category provenance no longer matches the exact live Backend/backend category.');
    }
    return receipt.backendCategory;
  }
  persistReceiptUpdate(receipt, { schemaVersion: DEVELOPMENT_RECEIPT_VERSION, backendCategory }, persist);
  return backendCategory;
}

export async function ensureDemoCategory(api, creatorToken, adminToken, receipt, { persist = saveDemoReceipt } = {}) {
  const readCategories = async () => exactBackendCategory(responseData(await api(
    '/course/api/categories', { token: creatorToken },
  )));

  let category = await readCategories();
  if (!category) {
    const createdResponse = await api('/course/api/admin/categories', {
      method: 'POST', token: adminToken,
      body: { name: 'Backend', slug: 'backend', order: 0 },
    });
    if (createdResponse?.status === 409) {
      category = await readCategories();
      if (!category) throw new Error('Backend category create conflicted, but exact Backend/backend readback is absent.');
    } else {
      const created = responseData(createdResponse);
      if (!created?.id || created.name !== 'Backend' || created.slug !== 'backend') {
        throw new Error('Admin category create response did not confirm exact Backend/backend identity.');
      }
      category = await readCategories();
      if (!category || category.id !== created.id) {
        throw new Error('Admin-created Backend category did not match the exact category readback.');
      }
    }
  }

  const recorded = persistBackendCategory(receipt, category, persist);
  return { id: recorded.id, slug: recorded.slug };
}

export function assertCourseCheckpoint(checkpoint, fixture) {
  const mismatches = [];
  if (!checkpoint?.id) mismatches.push('version id');
  if (!checkpoint?.lessonVersionId) mismatches.push('lesson version id');
  if (checkpoint?.versionNumber !== 1) mismatches.push('version number');
  if (checkpoint?.status !== 'PUBLISHED') mismatches.push('published status');
  if (Number(checkpoint?.price) !== fixture.price) mismatches.push('price');
  if (checkpoint?.title !== fixture.title) mismatches.push('title');
  const expectedSlug = fixture.ownerSlug || fixture.slugBase;
  if (checkpoint?.slug !== expectedSlug && !checkpoint?.slug?.startsWith(`${expectedSlug}-`)) mismatches.push('slug');
  if (checkpoint?.lessonTitle !== fixture.lessonTitle) mismatches.push('lesson title');
  if (checkpoint?.lessonContent !== fixture.article) mismatches.push('immutable lesson content');
  if (mismatches.length) throw new Error(`Published Course checkpoint mismatch: ${mismatches.join(', ')}.`);
  return true;
}

export function compareRoadmapSnapshots(draft, published) {
  const draftDataset = draft?.dataset ?? draft;
  const publishedDataset = published?.dataset ?? published;
  const draftProjection = stableJson(draftDataset);
  const publishedProjection = stableJson(publishedDataset);
  return {
    matches: draftProjection === publishedProjection,
    revision: draft?.revision ?? null,
    draftStatus: draft?.status ?? null,
    publishedStatus: published?.status ?? null,
    draftHash: createHash('sha256').update(draftProjection).digest('hex'),
    publishedHash: createHash('sha256').update(publishedProjection).digest('hex'),
  };
}

function roadmapDiffCounts(draftDataset, publishedDataset) {
  return Object.fromEntries(ROADMAP_COLLECTIONS.map((key) => [key, {
    draft: Array.isArray(draftDataset?.[key]) ? draftDataset[key].length : 0,
    published: Array.isArray(publishedDataset?.[key]) ? publishedDataset[key].length : 0,
  }]));
}

export async function assertRoadmapSnapshot(api, adminToken, baseline) {
  const [draftResponse, publicResponse] = await Promise.all([
    api('/course/api/admin/roadmaps/state', { token: adminToken }),
    api('/course/api/public/roadmaps'),
  ]);
  const draft = responseData(draftResponse);
  const published = responseData(publicResponse);
  const comparison = compareRoadmapSnapshots(draft, published);
  const draftDataset = draft?.dataset ?? draft;
  const publishedDataset = published?.dataset ?? published;
  const diffCounts = roadmapDiffCounts(draftDataset, publishedDataset);
  const publicStatuses = Array.isArray(publishedDataset?.roadmaps)
    ? publishedDataset.roadmaps.map((roadmap) => ({ id: roadmap.id, slug: roadmap.slug, status: roadmap.status }))
    : [];
  const snapshot = { ...comparison, diffCounts, publicStatuses, draftDataset, publishedDataset };
  if (baseline) {
    const changed = baseline.draftHash !== snapshot.draftHash
      || baseline.publishedHash !== snapshot.publishedHash
      || baseline.revision !== snapshot.revision
      || baseline.draftStatus !== snapshot.draftStatus
      || stableJson(baseline.publicStatuses) !== stableJson(snapshot.publicStatuses);
    if (changed) {
      throw new Error(`Roadmap catalog changed since the pre-apply snapshot; refusing catalog-dependent work. Hashes ${baseline.draftHash}/${baseline.publishedHash} -> ${snapshot.draftHash}/${snapshot.publishedHash}; count-only delta ${JSON.stringify(diffCounts)}.`);
    }
  }
  return snapshot;
}

const gateway = () => process.env.KONG_BASE_URL || process.env.GATEWAY_URL || 'http://localhost:8000';

async function ownerApi(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${assertLocalGatewayUrl(gateway())}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  let parsed;
  try { parsed = await response.json(); } catch { parsed = null; }
  return { status: response.status, body: parsed };
}

async function login(identity) {
  const data = responseData(await ownerApi('/auth/login', {
    method: 'POST',
    body: { email: identity.email, password: identity.password },
  }));
  return assertLoginIdentity(data, identity);
}

async function readCourseDraftState(courseId, creatorToken) {
  const encodedId = encodeURIComponent(courseId);
  const [course, curriculum] = await Promise.all([
    ownerApi(`/course/api/instructor/courses/${encodedId}`, { token: creatorToken }),
    ownerApi(`/course/api/courses/${encodedId}/curriculum`, { token: creatorToken }),
  ]);
  return { course: responseData(course), curriculum: responseData(curriculum) };
}

function persistFreeCourseCheckpoint(receipt, checkpoint) {
  return persistReceiptUpdate(receipt, { schemaVersion: DEVELOPMENT_RECEIPT_VERSION, freeCourse: checkpoint });
}

function persistReceiptUpdate(receipt, updates, persist = saveDemoReceipt) {
  const next = { ...receipt, ...updates };
  persist(next);
  Object.assign(receipt, next);
  return receipt;
}

async function assertRevisionAdvanced(courseId, creatorToken, expectedRevision) {
  const state = await readCourseDraftState(courseId, creatorToken);
  const actualRevision = state.course?.draftRevision;
  if (!Number.isInteger(actualRevision) || actualRevision !== expectedRevision + 1
    || state.curriculum?.draftRevision !== actualRevision) {
    throw new Error(`Course mutation did not advance exactly one draft revision from ${expectedRevision}; refusing to continue.`);
  }
  return state;
}

export function creatorProfileBody(existing, creator) {
  const currentAvatar = typeof existing.avatar === 'string' ? existing.avatar.trim() : '';
  const displayName = typeof existing.displayName === 'string' ? existing.displayName.trim() : '';
  const headline = typeof existing.headline === 'string' ? existing.headline.trim() : '';
  const bio = typeof existing.bio === 'string' ? existing.bio.trim() : '';
  return {
    displayName: !displayName || displayName === 'NexEdu Creator' ? creator.name : displayName,
    headline: !headline || headline === 'Giảng viên phát triển nội dung NexEdu'
      ? 'HTTP, API và thiết kế phần mềm có ranh giới rõ ràng'
      : headline,
    bio: !bio || bio === 'Hồ sơ development dùng để kiểm thử creator dashboard và publish workflow.'
      ? 'Chia sẻ cách theo dõi request, xác thực quyền trên tài nguyên và xử lý lỗi để hệ thống dễ kiểm tra, dễ phục hồi.'
      : bio,
    avatar: isHttpUrl(currentAvatar) ? currentAvatar : CREATOR_AVATAR,
    slug: existing.slug || 'tran-hoang-nam-api',
    socialLinks: existing.socialLinks && typeof existing.socialLinks === 'object' ? existing.socialLinks : {},
  };
}

async function ensureCreatorProfile(creator) {
  const current = responseData(await ownerApi('/course/api/instructors/profile', { token: creator.token }));
  const requested = creatorProfileBody(current, creator.identity);
  const sameProfile = ['displayName', 'headline', 'bio', 'avatar', 'slug', 'socialLinks']
    .every((key) => stableJson(current[key] ?? null) === stableJson(requested[key] ?? null));
  if (sameProfile) return current;
  const updated = responseData(await ownerApi('/course/api/instructors/profile', {
    method: 'PUT', token: creator.token, body: creatorProfileBody(current, creator.identity),
  }));
  if (updated.instructorId && updated.instructorId !== creator.identity.id) {
    throw new Error('Creator profile update returned a different owner.');
  }
  return updated;
}

export function publishInput(fixture, lessonId) {
  const mappings = fixture.outcomes.map((outcome) => ({
    outcome,
    lessonKeys: [`lesson:${lessonId}`],
    assessmentVersionIds: [],
    assessmentEvidence: [],
  }));
  return {
    completionMode: 'CONTENT_ONLY',
    requiredAssessmentKeys: [],
    promise: {
      outcomes: fixture.outcomes,
      targetLearners: ['Người mới học API, cần biết cách theo dõi request và xử lý response an toàn.'],
      prerequisites: [],
      workload: 'Khoảng 15 phút đọc có hướng dẫn, thêm 10 phút thực hành không bắt buộc.',
      guidedLearningMinutes: 15,
      optionalPracticeMinutes: 10,
      language: 'vi',
      completionSummary: 'Đọc bài và giải thích request, response cùng cách phục hồi qua các ví dụ.',
      accessibilitySummary: 'Bài đọc tiếng Việt có tiêu đề rõ ràng và ví dụ mã nguồn.',
      supportPromise: { hasDirectSupport: false },
    },
    outcomeMappings: mappings,
  };
}

async function verifyPublishedFreeCourse(course, fixture, creatorToken) {
  const workflow = responseData(await ownerApi(`/course/api/instructor/courses/${encodeURIComponent(course.id)}/workflow`, { token: creatorToken }));
  const version = workflow?.publishedVersion;
  if (!version?.id || version.versionNumber !== 1) throw new Error('Published free Course did not expose its exact version 1 checkpoint.');
  const resources = responseData(await ownerApi(
    `/course/api/creator/roadmap/resources?courseId=${encodeURIComponent(course.id)}&courseVersionId=${encodeURIComponent(version.id)}`,
    { token: creatorToken },
  ));
  const lessonResource = resources?.resources?.find((item) => item.selector?.kind === 'LESSON');
  if (!lessonResource?.selector?.lessonVersionId) throw new Error('Published Course has no version-bound Article lesson resource.');
  const preview = responseData(await ownerApi(
    `/course/api/public/course-versions/${encodeURIComponent(version.id)}/free-preview?lessonVersionId=${encodeURIComponent(lessonResource.selector.lessonVersionId)}`,
  ));
  if (preview.courseVersionId !== version.id || preview.lesson?.type !== 'ARTICLE') {
    throw new Error('Free preview did not resolve to the published Article Course version.');
  }
  assertCourseCheckpoint({
    id: version.id,
    versionNumber: version.versionNumber,
    status: version.status || 'PUBLISHED',
    price: course.price,
    title: course.title,
    slug: course.slug,
    lessonVersionId: lessonResource.selector.lessonVersionId,
    lessonTitle: preview.lesson.title,
    lessonContent: preview.lesson.content,
  }, { ...fixture, ownerSlug: course.slug });
  return {
    courseId: course.id, slug: course.slug, versionId: version.id,
    versionNumber: version.versionNumber, lessonVersionId: lessonResource.selector.lessonVersionId,
  };
}

async function seedFreeCourse(fixture, creator, admin, learner, receipt) {
  let checkpoint = receipt.freeCourse;
  if (checkpoint && (checkpoint.creatorId !== creator.identity.id || checkpoint.fixtureKey !== fixture.key)) {
    throw new Error('Development demo receipt belongs to a different Creator or Course fixture; refusing to continue.');
  }

  const category = await ensureDemoCategory(ownerApi, creator.token, admin.token, receipt);
  if (checkpoint && (checkpoint.categoryId !== category.id || checkpoint.categorySlug !== category.slug)) {
    throw new Error('Recorded Course category no longer matches the live Backend category; refusing to rewrite the draft.');
  }

  const existingCourses = responseData(await ownerApi('/course/api/instructor/courses', { token: creator.token }));
  if (!Array.isArray(existingCourses)) throw new Error('Creator course listing did not return an array.');
  const candidates = existingCourses.filter((course) => course.title === fixture.title
    || (checkpoint && (course.id === checkpoint.courseId || course.slug === checkpoint.slug)));
  const ownedDetails = await Promise.all(candidates.map(async (course) => responseData(await ownerApi(
    `/course/api/instructor/courses/${encodeURIComponent(course.id)}`,
    { token: creator.token },
  ))));
  const existing = findOwnedDemoCourse(ownedDetails, fixture, checkpoint);

  if (existing?.status === 'PUBLISHED') {
    if (!['PUBLISH_PENDING', 'PUBLISHED'].includes(checkpoint?.phase)) {
      throw new Error(`Published Course ${existing.id} has no matching publish checkpoint; refusing to adopt its history.`);
    }
    const published = await verifyPublishedFreeCourse(existing, fixture, creator.token);
    checkpoint = {
      ...checkpoint, phase: 'PUBLISHED', versionId: published.versionId,
      versionNumber: published.versionNumber, lessonVersionId: published.lessonVersionId,
    };
    persistFreeCourseCheckpoint(receipt, checkpoint);
    const enrollment = await ensureFreeEnrollment(ownerApi, learner.token, {
      courseId: published.courseId, versionId: published.versionId, price: fixture.price,
    });
    return { ...published, enrollmentStatus: enrollment.status };
  }

  let draftState;
  if (existing) {
    if (existing.status !== 'DRAFT') {
      throw new Error(`Matching Course ${existing.id} is ${existing.status}; inspect it before changing its history.`);
    }
    draftState = await readCourseDraftState(existing.id, creator.token);
    assertResumableDraft(draftState.course, draftState.curriculum, checkpoint, fixture, creator.identity.id);
  } else {
    if (checkpoint) throw new Error(`Checkpoint Course ${checkpoint.courseId} is missing from the Creator-owned list; refusing replacement.`);
    const created = responseData(await ownerApi('/course/api/courses', {
      method: 'POST', token: creator.token,
      body: {
        title: fixture.title, description: fixture.description, price: fixture.price,
        level: fixture.level, categoryId: category.id,
      },
    }));
    if (!created?.id || !created?.slug || !Number.isInteger(created.draftRevision)) {
      throw new Error('Course create response omitted its ID, API-returned slug, or draft revision; refusing to adopt it.');
    }
    checkpoint = {
      fixtureKey: fixture.key, creatorId: creator.identity.id, courseId: created.id, slug: created.slug,
      categoryId: category.id, categorySlug: category.slug, draftRevision: created.draftRevision, phase: 'COURSE_CREATED',
    };
    persistFreeCourseCheckpoint(receipt, checkpoint);
    draftState = await readCourseDraftState(created.id, creator.token);
    assertResumableDraft(draftState.course, draftState.curriculum, checkpoint, fixture, creator.identity.id);
  }

  const thumbnail = `http://localhost:3000${fixture.thumbnailPath}`;
  if (checkpoint.phase === 'COURSE_CREATED') {
    const updated = responseData(await ownerApi(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}`, {
      method: 'PUT', token: creator.token,
      body: { thumbnail, expectedRevision: checkpoint.draftRevision },
    }));
    if (updated.draftRevision !== checkpoint.draftRevision + 1 || updated.thumbnail !== thumbnail) {
      throw new Error('Thumbnail update did not confirm the expected Course draft revision and value.');
    }
    checkpoint = { ...checkpoint, phase: 'THUMBNAIL_UPDATED', thumbnail, draftRevision: updated.draftRevision };
    persistFreeCourseCheckpoint(receipt, checkpoint);
    draftState = await readCourseDraftState(checkpoint.courseId, creator.token);
    assertResumableDraft(draftState.course, draftState.curriculum, checkpoint, fixture, creator.identity.id);
  }

  if (checkpoint.phase === 'THUMBNAIL_UPDATED') {
    const chapter = responseData(await ownerApi(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}/chapters`, {
      method: 'POST', token: creator.token,
      body: { title: DEMO_CHAPTER_TITLE, expectedRevision: checkpoint.draftRevision },
    }));
    if (!chapter?.id) throw new Error('Article chapter create response omitted its ID.');
    draftState = await assertRevisionAdvanced(checkpoint.courseId, creator.token, checkpoint.draftRevision);
    checkpoint = { ...checkpoint, phase: 'CHAPTER_CREATED', chapterId: chapter.id, draftRevision: draftState.course.draftRevision };
    assertResumableDraft(draftState.course, draftState.curriculum, checkpoint, fixture, creator.identity.id);
    persistFreeCourseCheckpoint(receipt, checkpoint);
  }

  if (checkpoint.phase === 'CHAPTER_CREATED') {
    const lesson = responseData(await ownerApi(
      `/course/api/courses/${encodeURIComponent(checkpoint.courseId)}/chapters/${encodeURIComponent(checkpoint.chapterId)}/lessons`,
      {
        method: 'POST', token: creator.token,
        body: { title: fixture.lessonTitle, isFree: true, sourceType: 'UPLOAD', content: fixture.article, expectedRevision: checkpoint.draftRevision },
      },
    ));
    if (!lesson?.id) throw new Error('Article lesson create response omitted its ID.');
    draftState = await assertRevisionAdvanced(checkpoint.courseId, creator.token, checkpoint.draftRevision);
    checkpoint = { ...checkpoint, phase: 'LESSON_CREATED', lessonId: lesson.id, draftRevision: draftState.course.draftRevision };
    assertResumableDraft(draftState.course, draftState.curriculum, checkpoint, fixture, creator.identity.id);
    persistFreeCourseCheckpoint(receipt, checkpoint);
  }

  const input = publishInput(fixture, checkpoint.lessonId);
  if (checkpoint.phase === 'LESSON_CREATED') {
    const preflight = responseData(await ownerApi(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/publish-preflight`, {
      method: 'POST', token: creator.token, body: input,
    }));
    if (!preflight?.ready) throw new Error(`Free Article Course preflight is not ready: ${JSON.stringify(preflight?.blockers ?? [])}`);
    checkpoint = {
      ...checkpoint, phase: 'SUBMISSION_PENDING', sourceFingerprint: preflight.sourceFingerprint ?? null,
      submitCommandId: randomUUID(),
    };
    persistFreeCourseCheckpoint(receipt, checkpoint);
  }

  if (checkpoint.phase === 'SUBMISSION_PENDING') {
    const fingerprint = checkpoint.sourceFingerprint || undefined;
    const submission = responseData(await ownerApi(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/submissions`, {
      method: 'POST', token: creator.token,
      body: {
        commandId: checkpoint.submitCommandId,
        expectedRevision: checkpoint.draftRevision,
        ...(fingerprint ? { expectedSourceFingerprint: fingerprint } : {}),
        publishInput: { ...input, ...(fingerprint ? { expectedSourceFingerprint: fingerprint } : {}) },
      },
    }));
    if (!submission?.submissionId || submission.status !== 'SUBMITTED' || !Number.isInteger(submission.revision)) {
      throw new Error('Course submission did not return its ID, revision, and SUBMITTED state.');
    }
    checkpoint = {
      ...checkpoint, phase: 'SUBMITTED', submissionId: submission.submissionId,
      submissionRevision: submission.revision,
    };
    persistFreeCourseCheckpoint(receipt, checkpoint);
  }

  if (checkpoint.phase === 'SUBMITTED') {
    const workflow = responseData(await ownerApi(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/workflow`, { token: creator.token }));
    const activeSubmission = workflow?.activeSubmission;
    if (activeSubmission?.id !== checkpoint.submissionId || activeSubmission.status !== 'SUBMITTED') {
      throw new Error('Course workflow does not match the receipt-bound SUBMITTED checkpoint.');
    }
    const queue = responseData(await ownerApi('/course/api/admin/course-submissions?status=SUBMITTED', { token: admin.reviewerToken }));
    if (!Array.isArray(queue?.submissions) || !queue.submissions.some((item) => item.id === checkpoint.submissionId)) {
      throw new Error('Admin review queue did not expose the receipt-bound submitted Course.');
    }
    checkpoint = { ...checkpoint, phase: 'REVIEW_PENDING', reviewCommandId: randomUUID() };
    persistFreeCourseCheckpoint(receipt, checkpoint);
  }

  if (checkpoint.phase === 'REVIEW_PENDING') {
    const workflow = responseData(await ownerApi(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/workflow`, { token: creator.token }));
    const activeSubmission = workflow?.activeSubmission;
    if (activeSubmission?.id !== checkpoint.submissionId) {
      throw new Error('Course workflow lost the receipt-bound review submission.');
    }
    if (activeSubmission.status === 'APPROVED') {
      checkpoint = { ...checkpoint, phase: 'APPROVED' };
      persistFreeCourseCheckpoint(receipt, checkpoint);
    } else if (activeSubmission.status === 'SUBMITTED') {
      const reviewed = responseData(await ownerApi(`/course/api/admin/course-submissions/${encodeURIComponent(checkpoint.submissionId)}/review`, {
        method: 'POST', token: admin.reviewerToken,
        body: {
          commandId: checkpoint.reviewCommandId,
          decision: 'APPROVE',
          reason: 'Technical development evidence: exact free Article version and owner workflow checked.',
          expectedRevision: checkpoint.submissionRevision,
        },
      }));
      if (reviewed.status !== 'APPROVED') throw new Error('Technical development review did not approve the submitted Course.');
      checkpoint = { ...checkpoint, phase: 'APPROVED' };
      persistFreeCourseCheckpoint(receipt, checkpoint);
    } else {
      throw new Error(`Receipt-bound Course submission has unexpected status ${activeSubmission.status}.`);
    }
  }

  if (checkpoint.phase === 'APPROVED') {
    checkpoint = { ...checkpoint, phase: 'PUBLISH_PENDING', publishCommandId: randomUUID() };
    persistFreeCourseCheckpoint(receipt, checkpoint);
  }
  if (checkpoint.phase !== 'PUBLISH_PENDING') {
    throw new Error(`Course checkpoint phase ${checkpoint.phase} cannot proceed to free publication.`);
  }

  draftState = await readCourseDraftState(checkpoint.courseId, creator.token);
  assertResumableDraft(draftState.course, draftState.curriculum, checkpoint, fixture, creator.identity.id);
  responseData(await ownerApi(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}/publish`, {
    method: 'POST', token: admin.token,
    body: { commandId: checkpoint.publishCommandId, submissionId: checkpoint.submissionId },
  }));
  const published = await verifyPublishedFreeCourse({
    ...draftState.course, price: fixture.price, title: fixture.title, slug: checkpoint.slug,
  }, fixture, creator.token);
  checkpoint = {
    ...checkpoint, phase: 'PUBLISHED', versionId: published.versionId,
    versionNumber: published.versionNumber, lessonVersionId: published.lessonVersionId,
  };
  persistFreeCourseCheckpoint(receipt, checkpoint);
  const enrollment = await ensureFreeEnrollment(ownerApi, learner.token, {
    courseId: published.courseId, versionId: published.versionId, price: fixture.price,
  });
  return { ...published, enrollmentStatus: enrollment.status };
}

export async function ensureBackendMyRoadmap(api, learner, receipt, {
  persist = saveDemoReceipt,
  commandIdFactory = randomUUID,
} = {}) {
  const ownerId = learner.identity.id;
  const title = 'Lộ trình học Backend của Minh Anh';
  let checkpoint = receipt.myRoadmap;
  if (checkpoint && (checkpoint.ownerId !== ownerId || checkpoint.sourceSlug !== 'backend')) {
    throw new Error('My Roadmap receipt belongs to a different Learner or source; refusing to continue.');
  }

  if (checkpoint?.planId) {
    const plan = responseData(await api(`/learning/api/my-roadmaps/${encodeURIComponent(checkpoint.planId)}`, { token: learner.token }));
    if (plan.id !== checkpoint.planId || plan.sourceRoadmapId !== checkpoint.sourceRoadmapId
      || !['ACTIVE', 'ARCHIVED'].includes(plan.status)) {
      throw new Error('Learner-owned My Roadmap no longer matches its ID and source provenance.');
    }
    return {
      planId: plan.id, title: plan.title, status: plan.status,
      sourceSlug: 'backend', sourceRoadmapId: plan.sourceRoadmapId, revision: plan.revision,
      preservedExistingState: true,
    };
  }

  const catalogData = responseData(await api('/course/api/public/roadmaps'));
  const catalog = catalogData?.dataset ?? catalogData;
  const sources = Array.isArray(catalog?.roadmaps) ? catalog.roadmaps : [];
  const source = sources.find((roadmap) => roadmap.slug === 'backend');
  if (!source?.id || source.status !== 'PREVIEW') {
    throw new Error('Public PREVIEW Roadmap with slug backend is unavailable; refusing to clone another source.');
  }

  const activePlans = responseData(await api('/learning/api/my-roadmaps?status=ACTIVE', { token: learner.token }));
  const entries = Array.isArray(activePlans?.entries) ? activePlans.entries : [];
  if (!checkpoint) {
    const sameTitle = entries.find((entry) => entry.title === title);
    if (sameTitle) throw new Error(`My Roadmap ${sameTitle.id} exists without a task receipt; refusing adoption by title.`);
    const preview = responseData(await api('/learning/api/my-roadmaps/preview', {
      method: 'POST', token: learner.token,
      body: { mode: 'CLONE', sourceRoadmapId: source.id, selectedChoices: {} },
    }));
    if (preview.sourceRoadmapId !== source.id || typeof preview.sourceFingerprint !== 'string' || !preview.sourceFingerprint) {
      throw new Error('My Roadmap preview omitted its canonical source fingerprint.');
    }
    checkpoint = {
      ownerId, title, sourceSlug: 'backend', sourceRoadmapId: source.id,
      sourceFingerprint: preview.sourceFingerprint, selectedChoices: {},
      commandId: commandIdFactory(), phase: 'CREATE_PENDING',
    };
    persistReceiptUpdate(receipt, { schemaVersion: DEVELOPMENT_RECEIPT_VERSION, myRoadmap: checkpoint }, persist);
  } else if (checkpoint.sourceRoadmapId !== source.id) {
    throw new Error('Public backend Roadmap ID changed since the recorded preview; refusing clone replay.');
  }

  if (checkpoint.phase === 'CREATE_PENDING') {
    const preview = responseData(await api('/learning/api/my-roadmaps/preview', {
      method: 'POST', token: learner.token,
      body: { mode: 'CLONE', sourceRoadmapId: checkpoint.sourceRoadmapId, selectedChoices: checkpoint.selectedChoices },
    }));
    if (preview.sourceFingerprint !== checkpoint.sourceFingerprint) {
      throw new Error('Public backend Roadmap changed since the recorded clone preview; refusing to create a stale copy.');
    }
    const created = responseData(await api('/learning/api/my-roadmaps', {
      method: 'POST', token: learner.token,
      body: {
        commandId: checkpoint.commandId, title: checkpoint.title, mode: 'CLONE',
        sourceRoadmapId: checkpoint.sourceRoadmapId,
        selectedChoices: checkpoint.selectedChoices,
        sourceFingerprint: checkpoint.sourceFingerprint,
      },
    }));
    if (!created?.planId || created.revision !== 1 || created.commandId !== checkpoint.commandId) {
      throw new Error('My Roadmap create response did not match the recorded command and revision.');
    }
    checkpoint = { ...checkpoint, phase: 'CREATED', planId: created.planId, revision: created.revision };
    persistReceiptUpdate(receipt, { schemaVersion: DEVELOPMENT_RECEIPT_VERSION, myRoadmap: checkpoint }, persist);
  }

  if (checkpoint.phase !== 'CREATED' || !checkpoint.planId) {
    throw new Error('My Roadmap receipt is not in a resumable created state.');
  }
  const plan = responseData(await api(`/learning/api/my-roadmaps/${encodeURIComponent(checkpoint.planId)}`, { token: learner.token }));
  if (plan.id !== checkpoint.planId || plan.sourceRoadmapId !== source.id
    || !['ACTIVE', 'ARCHIVED'].includes(plan.status)) {
    throw new Error('Learner-owned My Roadmap no longer matches its creation receipt.');
  }
  return {
    planId: plan.id, title: plan.title, status: plan.status,
    sourceSlug: 'backend', sourceRoadmapId: source.id, revision: plan.revision,
    preservedExistingState: false,
  };
}

export async function seedPremiumDemoCourse({
  api = ownerApi,
  creator,
  reviewer,
  admin,
  receipt,
  persist = saveDemoReceipt,
  assertSnapshot = assertRoadmapSnapshot,
  seedPremium,
} = {}) {
  if (!receipt || receipt.schemaVersion !== DEVELOPMENT_RECEIPT_VERSION) {
    throw new Error('Premium Course requires the active development demo receipt.');
  }
  const runPremiumSeed = seedPremium ?? (await import('./development-demo-premium.mjs')).seedPremiumArticleCourse;
  if (typeof runPremiumSeed !== 'function') throw new Error('Premium Article seed helper is unavailable.');
  const checkpoint = receipt.premiumCourse;
  return runPremiumSeed({
    creatorToken: creator?.token,
    reviewerToken: reviewer?.token,
    adminToken: admin?.token,
    api,
    assertSnapshot,
    course: {
      actors: {
        creatorId: creator?.identity?.id,
        reviewerId: reviewer?.identity?.id,
        adminId: admin?.identity?.id,
      },
      fixture: DEMO_COURSES[1],
      lessonType: 'ARTICLE',
      checkpoint,
      onCheckpoint: (premiumCourse) => persistReceiptUpdate(receipt, {
        schemaVersion: DEVELOPMENT_RECEIPT_VERSION,
        premiumCourse,
      }, persist),
    },
  });
}

async function runApply() {
  loadDevelopmentIdentityEnv();
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('development-demo.mjs requires NODE_ENV=development.');
  }
  assertLocalGatewayUrl(gateway());
  await verifyDemoDevelopmentTargets();
  const identities = resolveDevelopmentIdentities();
  const learnerIdentity = identities.find((identity) => identity.role === 'STUDENT');
  const creatorIdentity = identities.find((identity) => identity.role === 'INSTRUCTOR');
  const adminIdentity = identities.find((identity) => identity.id === 'nexedu-canonical-admin');
  const reviewerIdentity = identities.find((identity) => identity.id === 'nexedu-knowledge-reviewer');
  if (!learnerIdentity || !creatorIdentity || !adminIdentity || !reviewerIdentity) {
    throw new Error('Reusable development Learner, Creator, Admin, and Reviewer identities are required.');
  }

  const [learnerToken, creatorToken, adminToken, reviewerToken] = await Promise.all([
    login(learnerIdentity), login(creatorIdentity), login(adminIdentity), login(reviewerIdentity),
  ]);
  let receipt = loadDemoReceipt();
  if (receipt?.creatorId && receipt.creatorId !== creatorIdentity.id) {
    throw new Error('Development demo receipt belongs to another Creator identity; refusing to continue.');
  }
  receipt ??= { schemaVersion: DEVELOPMENT_RECEIPT_VERSION, creatorId: creatorIdentity.id };
  if (receipt.schemaVersion !== DEVELOPMENT_RECEIPT_VERSION || receipt.creatorId !== creatorIdentity.id) {
    throw new Error('Development demo receipt is missing valid Creator provenance; refusing to continue.');
  }
  saveDemoReceipt(receipt);
  const creator = { identity: creatorIdentity, token: creatorToken };
  const admin = { identity: adminIdentity, token: adminToken, reviewerToken };
  const learner = { identity: learnerIdentity, token: learnerToken };
  const initialRoadmapSnapshot = await assertRoadmapSnapshot(ownerApi, admin.token);
  const profile = await ensureCreatorProfile(creator);
  const freeCourse = await seedFreeCourse(DEMO_COURSES[0], creator, admin, learner, receipt);
  const personalRoadmap = await ensureBackendMyRoadmap(ownerApi, learner, receipt);
  const premiumCourse = await seedPremiumDemoCourse({
    api: ownerApi,
    creator,
    reviewer: { identity: reviewerIdentity, token: reviewerToken },
    admin,
    receipt,
    assertSnapshot: assertRoadmapSnapshot,
  });
  const finalRoadmapSnapshot = await assertRoadmapSnapshot(ownerApi, admin.token, initialRoadmapSnapshot);
  console.log(JSON.stringify({
    technicalDevelopmentEvidence: true,
    creatorId: creator.identity.id,
    creatorProfileId: profile.id,
    creatorAvatar: profile.avatar,
    freeArticleCourse: freeCourse,
    learnerMyRoadmap: personalRoadmap,
    premiumCourse,
    roadmapCatalogChanged: false,
    roadmapCatalogSnapshot: {
      draftRevision: finalRoadmapSnapshot.revision,
      matchesPublicCatalog: finalRoadmapSnapshot.matches,
      draftHash: finalRoadmapSnapshot.draftHash,
      publicHash: finalRoadmapSnapshot.publishedHash,
      statuses: finalRoadmapSnapshot.publicStatuses,
    },
    humanValidation: 'PENDING',
  }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--apply')) {
    runApply().catch((error) => {
      console.error(`Development demo seed failed: ${error instanceof Error ? error.message : 'unknown failure'}`);
      process.exitCode = 1;
    });
  } else {
    console.log(JSON.stringify({
      mode: 'dry-run',
      freeArticleCourse: { title: DEMO_COURSES[0].title, slugBase: DEMO_COURSES[0].slugBase, price: 0 },
      premiumCourse: { title: DEMO_COURSES[1].title, slugBase: DEMO_COURSES[1].slugBase, price: DEMO_COURSES[1].price, status: 'NOT_APPLIED' },
      mutatesRuntime: false,
    }, null, 2));
  }
}
