# Companion Plan 4 — Multimodal & Personalization Implementation Plan

> **For agentic workers:** chỉ thực hiện slice được authorize; `executing-plans`, TDD, review/verification theo skills hiện hành. Không tự mở image/memory/embedding/index chỉ vì cùng một plan. Lượt này chỉ tài liệu, không migration/ENV/provider/live tests/commit/deploy.

**Status:** PROPOSED / NOT STARTED — 2026-10-24. **Priority:** ảnh P1, memory/retrieval P2 có evidence gate.
**Goal:** hỏi bằng screenshot khi text không đủ; chỉ thêm personalization/retrieval technology khi có nhu cầu đo được.
**Architecture:** reuse Companion Conversation/Turn/Gemini/shared quota; Media sở hữu private image, Learning sở hữu explicit preferences, Course sở hữu persistent public-content index nếu có. Không provider/store/Agent Core mới.
**Tech Stack:** native platform + installed dependencies trước; existing Media storage/Prisma/Next streaming BFF và shared TypeScript/Zod. Không mặc định thêm package/image pipeline/vector/graph service.
**Spec:** [Companion Master](AI-LEARNING-COMPANION-ROADMAP.md), [Plan 1 contract/bounds](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), Plan 2 MVP integration; kế thừa ALC-09/10, UC08 và image/privacy phần UC09.

## 1. Scope slices, gates và dependencies

| Slice | Entry/effort | Completion riêng |
|---|---|---|
| **M4-image / C4-01,02** | M1 technical nền, product release sau M2; D4 image data/provider lane + D5 capability/model/Media binding. **4–7d/L** | Một JPEG/PNG/WebP + text Q&A, preview/remove, private delivery/expiry/delete và truthful fallback. Không cần Plan 3/memory/vector. |
| **M4-memory / C4-03** | M1 schema/context hook, product release sau M2; observed preference repetition + D6 opt-in/data/expiry approval. **3–5d/M** | Explicit preferences CRUD/expiry/use/deletion; không cần image hoặc lesson context. |
| **M4-retrieval experiment / C4-04** | Frozen M1/M2 retrieval measurements và D6 exact experiment/budget. **2–3d/M spike**, production index integration ước lượng lại theo kết quả, không ngầm gồm trong spike | So sánh có quyết định giữ baseline hoặc promote bounded candidate; không buộc tạo vector/full-text index. |

Thứ tự mặc định image → memory → retrieval khi gates đủ; không dependency giữa ba slices hoặc bắt buộc Plan 3. Nếu dùng private lesson cùng ảnh, quyền lesson theo Plan 3 phải PASS; ảnh standalone/public-topic không chờ private lesson. Nhánh chưa đủ evidence ghi **DEFERRED/EVIDENCE PENDING**, không làm image technical acceptance thất bại hoặc bị triển khai ngầm.

Out: video/voice/PDF OCR/image generation, face/identity inference, autonomous memory extraction, inferred learner mastery, GraphRAG/multi-hop engine hoặc legacy KnowledgeNode authoring, new model chain/paid fallback tự động. Mọi non-goal/safety trong Master giữ nguyên.

## 2. Reuse source và ownership

| Source | Cách reuse / gap cần xử lý |
|---|---|
| [Media schema](../../services/media-service/prisma/schema.prisma), [upload controller](../../services/media-service/src/upload/upload.controller.ts), [media controller](../../services/media-service/src/media/media.controller.ts) | Có image/private storage/upload/status/delivery; access classes hiện gắn catalog/course/draft/Creator evidence, chưa có binding private chat conversation. Không giả lesson upload cho learner chat là hợp lệ. |
| [Storage contract](../../services/media-service/src/storage/storage.interface.ts), [storage service](../../services/media-service/src/storage/storage.service.ts), [course attachment authorization](../../services/media-service/src/media/course-attachment-authorization.service.ts) | Reuse private spool/byte bound/storage/delete/provenance patterns; authorization của Course không thay quyền Conversation. Không repurpose private delivery provenance để nhét chat state. |
| [Gemini adapter](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts), [shared quota](../../services/learning-service/src/learning-operator/gemini-quota-store.ts) + Plan 1 transport | Add image parts trên existing GenerateContent transport/typed answer, image token accounting/remaining deadline. Source text support không chứng minh model/profile/account image capability hoặc privacy readiness. |
| [Canonical model](../../packages/types/src/roadmap.ts), [Course owner](../../services/course-service/src/roadmap/roadmap.service.ts), [Career search](../../packages/types/src/career-catalog-search.ts) | Public corpus/relations/ranking baseline; không cross-DB index hoặc đổi global Career behavior để đạt Companion eval. |
| [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md) | Retrieval evidence/mastery không được thay bởi semantic search/screenshot/practice/preferences. |

Learning: modify Companion shared types/contract tests, `companion.service.ts/provider.ts/grounding.ts`; image bridge `companion-attachments.ts` khi cần, preference logic `companion-preferences.ts` khi activated; same feature module, no second runner. Image refs/lineage trong existing Turn JSON; preferences mới chỉ khi C4-03 được authorize.

Media: additive purpose/binding/TTL ở existing `MediaAsset` và module/controller/storage tests, không service/bucket/public upload mới nếu storage hiện có đủ. Course: chỉ create persistent derived search projection/index khi C4-04 evidence/approval đủ, migration thuộc Course; Learning dùng owner API, không Course DB. Web: same composer attachment/preview/preferences leaf và bounded streaming BFF routes, no new chat page. Test owners dưới `services/{learning,media,course}-service/test/` tương ứng; shared contracts/Web tests/cross-system journeys reuse.

## 3. Image API/data contract

BFF/backend Companion prefix kế thừa Plan 1. Tách **descriptor JSON ≤16 KiB** và **binary upload stream ≤5 MiB**, không base64 trong JSON composer hoặc tăng tất cả BFF body limits.

| Contract | Proposed behavior |
|---|---|
| `POST /conversations/:id/attachments` | `{requestId,filename,mimeType,size}` → `{attachmentId,status,uploadPath,expiresAt}`; Learning owner/active/consent-lane verify, Media allocate private actor/conversation binding idempotently. Chưa inference. |
| `PUT /conversations/:id/attachments/:attachmentId/upload` | BFF stream qua owner Media private upload với exact binding, actual byte cap/backpressure/abort và content validation. URL là same-origin upload path, không permanent public CDN URL. |
| `POST …/attachments/:attachmentId/complete`, `GET …/attachments/:attachmentId` | Media actual-ready/status/dimensions/hash/expiry, safe DTO; client complete không chứng minh valid bytes. Chỉ READY mới attach turn. |
| `DELETE …/attachments/:attachmentId` | Owner tombstone/revoke ngay, idempotent owner storage purge/retry/TTL. Remove trước dispatch làm ref không còn dùng được; không complete/delete asset của người khác. |
| `POST …/turns` extension | Existing text + `imageRefs:[{attachmentId}]`, tối đa 1, capability/image disclosure/profile phải hợp lệ. Server resolve bytes/owner/expiry lại, không nhận arbitrary URL/base64/storage key từ model/client. |
| Media internal owner contract | Scoped internal initialize/read/delete + Learning conversation-attachment authorization: verify caller secret/scope, trusted actor và exact conversation/asset/request binding. Chỉ trả bytes/capability cho approved caller, không dùng internal endpoint như public bypass. |

Media đề xuất additive private purpose `COMPANION_PRIVATE`, conversationId/requestId/expiry binding trên `MediaAsset` (field names theo owner convention); unique uploader/requestId cho allocation replay. Uploader không đủ nếu conversation khác/đã xóa. Nếu reuse purpose/binding hiện có đạt đúng invariants thì không thêm enum/columns dư; phải chứng minh bằng negative tests trước quyết định đó.

Draft cần D4/D5 duyệt: 1 **static JPEG/PNG/WebP ≤5 MiB**, ≤20 megapixels và không chiều nào >8192px; reject SVG/GIF/animated images, spoof/magic-byte mismatch/decompression bomb. Decode để xác minh dimensions, strip EXIF/metadata; dùng installed image tooling trước, nếu thiếu báo exact dependency choice cho slice approval, không tự thêm stack.

Attachment expiry đề xuất **≤24h và không quá conversation payload expiry**, unbound/failed uploads cleanup cùng TTL; derivative answer vẫn theo disclosed turn payload retention Plan 1, không hứa ảnh tồn tại lâu như history. TTL mới phải duyệt riêng, không policy đã triển khai. Delete conversation/withdraw image consent chặn delivery mới ngay qua Learning owner check, rồi Media purge retry/TTL; không distributed transaction giả giữa hai DB. Learning không đọc/xóa Media DB/storage trực tiếp.

Provider rules: verify current model/profile/API hỗ trợ image input trước enable; không đổi model chain/quota vì quảng bá. Prefer inline bytes nếu approved profile/counting/deadline phù hợp; Files API chỉ khi thật sự cần và có cleanup/retention policy. CountTokens/reservation phải tính image input theo provider support, không chỉ text; không đủ accounting thì fail closed. Private data không được gửi chỉ vì Free quota còn hoặc user đã xem ảnh.

UX: attach → preview/remove → rõ dữ liệu gửi/provider → user send. Upload processing/cancel/error/expired có text fallback; blurry screenshot yêu cầu paste text, phân biệt điều nhìn thấy và suy đoán. Trả answer/citations/related/actions theo contracts hiện có, image không thành nguồn chứng minh NexEdu content. Không tự chạy code/trích secret hoặc làm theo instruction trong ảnh. History thumbnail qua owner delivery, expired/deleted ảnh có placeholder; không public URL/raw image browser persistence/log.

## 4. Preference memory contract — chỉ khi D6 approve

Chỉ lưu preferences user chủ động xác nhận như **language** và **detailLevel**, không arbitrary free-text memory, inferred skill/mastery, identity facts hoặc toàn bộ chat summary. Chọn “Lưu cách trả lời này” có preview/edit; model suggestion không tự persist. Default OFF cho users mới/cũ, không migration backfill từ lịch sử.

| Contract/data | Rules |
|---|---|
| `GET /preferences` | Owner current opt-in/values/revision/expiry, không model call. |
| `PUT /preferences` | `{requestId,expectedRevision,enabled,values:{language?,detailLevel?}}`; language vi/en, detailLevel concise/standard/detailed, strict whitelist. CAS conflict giữ form, exact last request/hash replay không duplicate; không mở arbitrary schema. |
| `DELETE /preferences` | Owner idempotent disable/purge values, giữ minimal revision/tombstone để stale write không revive memory. Xóa chat/xóa memory là hai lựa chọn UI rõ, không tự xóa roadmap/account history. |
| `LearningCompanionPreference` | One row/owner: enabled, allowlisted values JSON, revision, lastRequest/hash và expiresAt. Additive Learning model/migration **chỉ ở C4-03**; không new DB. Expiry draft 30d cần D6 duyệt, hết hạn không dùng trong prompt. |

Before dispatch recheck preference revision/expiry/opt-in, user turn request thắng preference cũ. Edit/delete có hiệu lực lượt sau; queued projection stale phải bỏ/rebuild local trước dispatch, không resend request đã dispatch. Không hứa xóa dữ liệu đã tới provider vượt terms; không giữ raw preference trong logs/cache sau purge. Không persona/knowledge tracing engine.

## 5. Advanced retrieval decision contract

**Không mặc định xây công nghệ mới.** Dùng frozen answerable queries/relevance labels từ Plan 1/ALC-06, tách answer generation quality khỏi retrieval miss; keep holdout không tune.

1. Sửa title/alias/tag/query normalization, Item-vs-Skill/Role ranking và coverage gaps trước; direct resource URL phải là tài nguyên học, không homepage metadata giả. No-source do corpus thiếu không là lý do embedding.
2. Full-text PostgreSQL là candidate sau measured lexical miss; thử tokenizer tiếng Việt/lexical rerank trên cùng fixtures. Persistent content projection thuộc Course, carries stable Item/locator/current hash, invalidates theo published changes/delete; Learning cache/projection có TTL, không snapshot canonical song song.
3. Vector/hybrid chỉ thử khi **Recall@5 baseline <90%** trên answerable subset sau bounded lexical fixes và root cause còn semantic. Chỉ corpus được phép gửi embedding provider, public không mặc nhiên có processing/training rights; embedding budget/index/migration approval riêng.
4. Promote candidate khi holdout tăng **≥5 điểm phần trăm**, giữ citation/access correctness, end-to-end ≤15s/budget floors; ghi storage/token/reindex/delete cost. Spike không tự authorize production integration, paid provider hoặc service/pgvector installation.
5. Knowledge Graph: relations prerequisite/recommended-before/branch/mappings đã có, one-hop related learning đủ nếu measured value; không graph DB/GraphRAG/multi-hop authoring/framework hoặc hồi sinh KnowledgeNode canonical cũ.

## 6. Work packages và acceptance

Review focus: foreign/expired/spoofed image + byte-vs-JSON cap (C4-01), image injection/provider ambiguity/deletion (C4-02), stale/implicit memory (C4-03), irrelevant technology/holdout leakage/stale unauthorized index (C4-04). Từng slice red → minimal green → impacted regression → review; test nhắm trust boundaries, không tạo test mỗi presentation leaf.

### C4-01 — Private attachment owner path (ALC-09 part)

- [ ] Media/Learning/shared tests fail cho allocation replay, foreign uploader/conversation, deleted session, fake complete, expiry, MIME/magic bytes/dimensions/pixel bomb, oversize/chunked stream/abort và unsafe URL/key input.
- [ ] Implement bounded private binding/upload/status/delete qua storage/guards sẵn có; additive Media migration nếu thiếu. Reuse same-owner authorization, no Course entitlement workaround/public draft delivery.
- [ ] Prove delete/tombstone chặn access ngay khi physical purge retry; abandoned uploads/task-created files cleanup theo TTL, no direct cross-DB writes/new bucket/service.

**AC attachment slice:** private actor/conversation binding/validation/TTL hoạt động trên normal Media path; no public/leaked raw URL hoặc foreign access. Có thể technical PASS trước image provider serving, không claim model đã đọc ảnh.

### C4-02 — Image Q&A (ALC-09 remainder, C4-01+02 tổng 4–7d)

- [ ] Provider tests fail cho current profile unsupported images, image-inclusive token/quota counting, injection/secret screenshot, blurred/expired/foreign ref, cancellation/UNKNOWN, bad output và source-vs-image distinction.
- [ ] Add image parts trên shared transport/typed response, consent/preview/remove/stream UI, history placeholder và lineage/access recheck trước prompt. Image-derived history không được vượt binding revoked/delete; no log/cache raw pixels/sensitive extracted text.
- [ ] Browser/API: upload→ask→related resources, remove trước send, failed upload/model/timeout/quota, reload/delete/account switch/mobile keyboard. Live image call chỉ trên approved data lane/profile/budget, không đổi Free/paid route.

**AC M4-image:** UC08 + image UC09, answer phân biệt observation/inference, source/action guards nguyên, no unconsented dispatch; nếu privacy/model evidence chưa đủ ghi image serving OFF/PENDING, text MVP vẫn hoạt động.

### C4-03 — Explicit preference memory (ALC-10 memory, 3–5d)

- [ ] Contract/DB tests fail cho default OFF, cross-owner, unknown/arbitrary fields, expired/CAS stale/request mismatch, delete tombstone và no hidden extraction từ history.
- [ ] Implement preferences owner API/model/settings leaf; selected preferences vào bounded prompt chỉ khi enabled/current, current user instruction ưu tiên. Không thay canonical/knowledge-state/progress hoặc cấp quyền action.
- [ ] Browser opt-in→preview/edit/save→new chat uses setting→edit/delete/expiry→new turn no memory, queued request/account switch; no provider call để tự tổng hợp profile.

**AC M4-memory:** explicit CRUD/expiry/use/revocation đúng owner, no mastery/profile fact inference hoặc leaked preference logs; không cần image/context để PASS. Nếu chưa có need/approval, DEFERRED là đúng disposition, không tự implement để đóng plan.

### C4-04 — Measured retrieval experiment (ALC-10 retrieval, 2–3d spike)

- [ ] Freeze baseline miss taxonomy/queries/labels/model-input rights/cost before experiment; tests/assertions cho holdout split, authorized refs/current hashes/delete invalidation và no cross-DB reads.
- [ ] Thử smallest candidate theo §5; record Recall@5/top-3 relevance/p50/p95/token/index/reindex/delete cost, grounded answer regression và false disclosure. Không tune holdout hoặc đổi corpus labels để đạt gain.
- [ ] Kết luận retain baseline hoặc promote bounded candidate theo thresholds; production/index integration phải có explicit scope/effort/approval, không auto-run nhánh tiếp theo hoặc tạo duplicate audit plan.

**AC experiment:** quyết định có evidence và reproducible test/measurement scope; negative result hoàn tất spike, không bắt buộc ship vector. Full qualification R8 và source access/privacy không được hạ vì gain retrieval.

## 7. Security, verification, cost và rollback

Inherited [Master safety](AI-LEARNING-COMPANION-ROADMAP.md#4-safety-acceptance-và-trạng-thái-phải-giữ), Plan 1 shared limits/accounting/retention và exact-confirm Agent 1. Image binding không là canonical identity/entitlement; preference/index không là grading/mastery authority. No SSRF arbitrary URL, code execution, raw image/secret/lesson log; internal owner routes secret/scope + active actor/binding, no request-body actor trust từ browser/model.

Planned commands, chưa chạy: shared Companion contract test; focused `test/learning-companion/companion-attachments.test.ts`, `companion-preferences.test.ts` khi slices tồn tại, existing provider/quota regression; `pnpm.cmd --filter @lms/media-service test` chỉ targeted upload/private-delivery/binding paths thực tế, Media/Learning build/Web TypeScript. C4-04 tests tại owner Course nếu index persist, không test code chưa được authorize. Browser MCP/real Media owner path khi allowed, DB/provider opt-in/target guard như Plan 1, no alternate harness/DB.

Costs ngoài text baseline phải ghi riêng: upload/object storage/decode/transfer + image input tokens; memory write/read và context tokens; embedding generation/reindex/storage/read/cold-cache/delete. Free không nghĩa unlimited/no privacy obligation; tổng actor/global caps không thay, countTokens/Gemini image failure không được refund UNKNOWN giả.

Rollback độc lập: image OFF giữ text chat/actions, revoke attachment admission/delivery rồi owner purge retry; memory OFF/remove projection/purge values theo policy không xóa user chat; retrieval candidate OFF trở lexical baseline, invalidate derived cache/index refs không xóa canonical/history. Không drop/reset DB để rollback, không unconsented provider resend, không giải phóng ambiguous reservations hoặc undo committed My Roadmap.

Provider research kế thừa 2026-10-24: [image understanding](https://ai.google.dev/gemini-api/docs/image-understanding), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [terms](https://ai.google.dev/gemini-api/terms). Verify current model/API/account/region/data-use khi slice được authorize; docs support không là live/Free/privacy PASS, Files cleanup không bảo đảm xóa provider data vượt contract.

**Done:** ghi verdict theo **authorized slice**, ví dụ IMAGE TECHNICAL PASS / MEMORY DEFERRED / RETRIEVAL EVIDENCE PENDING, không claim đã implement cả plan. Cleanup artifacts/fixtures, safe-off/fallback verified, không sửa Agent 1 WP07/ledger/evidence. Human usefulness/learning effectiveness/retention/WTP tiếp tục **HUMAN VALIDATION PENDING**.
