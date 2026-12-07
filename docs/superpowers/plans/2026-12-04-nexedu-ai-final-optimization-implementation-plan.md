# NexEdu AI Final Optimization Implementation Plan

> **Current execution status — 05/12/2026 ICT:** §§1–3 executed under the latest PO authorization. MUST FIX source/privacy/recovery/runtime/Admin/Profile deltas are verified in their affected boundaries; final compiled Development runtime serves PO Demo. Historical audit-only restrictions and prior partial handoffs below retain provenance. Final journey dispositions, limitations and evidence are in §4, continuation05/12. No further optimization campaign is opened.

> **For agentic workers:** Khi được authorize implementation, dùng superpowers:subagent-driven-development hoặc superpowers:executing-plans, cùng Ponytail và skills NexEdu phù hợp. Chỉ thực hiện remaining delta; không làm lại phần đã có evidence hợp lệ.

**Goal:** Hoàn thiện lỗi hệ thống ảnh hưởng sử dụng, rồi bàn giao NexEdu AI đủ tốt để PO Demo và đánh giá; không theo đuổi độ chính xác tuyệt đối của LLM.

**Architecture:** Một `/ai`, Main + Study Coach + Knowledge Analyst, CPM/Registry, AI PostgreSQL journal/outbox, Kafka/Redis và native owner commands hiện hữu. Reuse Preferences, Admin projections và components; không engine/store/framework/model mới.

**Tech Stack:** NestJS/TypeScript, shared Zod, Prisma/PostgreSQL theo owner, Redis/Kafka, Next.js/React; DeepSeek PRIMARY / Groq SECONDARY theo canonical bindings được duyệt.

**Spec:** [Unified AI Master Plan](../../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md), kiến trúc §§5–11 và evidence cuối §18.9; [AGENT-POLICY.md](../../../AGENT-POLICY.md); yêu cầu PO **AUDIT → REASSESSMENT → FINAL PLAN REFINEMENT**.

**Revision 05/12/2026 — AUDIT/PLAN ONLY.** §§1–3 là remaining plan và DoD hiện hành, thay backlog/threshold cũ của chính plan này. §4 giữ nguyên ledger implementation/handoff04/12; không đổi FAIL thành PASS. Master Plan giữ kiến trúc/lịch sử, không sửa trong lượt này. Mục tiêu 10-row/8+4 cũ không còn là campaign bắt buộc chạy lại; safety contracts giữ nguyên. Chưa implementation, chưa xác nhận runtime hiện tại hoặc Demo Ready.

## Global Constraints

- Chỉ NexEdu AI và AI entrypoints; không nghiệp vụ role khác, Knowledge Content Enrichment, canonical corpus/importer, SSRC hoặc scientific results.
- Giữ accounting, HOLD, UNKNOWN/no-replay, reservations, receipts, exact trusted confirmation, source/export rights, CAS/fencing và service DB isolation. Không xóa history để làm sạch trạng thái.
- Không billing, learner quota, credentials/provider-policy changes, dependency/model/framework/store mới; không production deploy, commit/push hoặc checkout/stack khác.
- Lượt này chỉ đọc source/tài liệu/log có sẵn và cập nhật plan. Không build/test, DB/API/browser journey, migration, restart/config mutation, provider LIVE hoặc Owner Apply.
- LIVE đã dừng theo PO; window16:28–18:28Z ngày04/12 không reusable. Future execution cần authorization mới đủ actor/cases/route/rights/consent/window/calls/tokens/cost policy/concurrency/stop/accounting; plan không cấp allowance. Owner Apply riêng.
- Behavioral fix sau này: root cause → regression RED → sửa nhỏ nhất → GREEN → đúng boundary → review. Không gọi build/mock/historical evidence là fresh real-provider acceptance.
- Giữ NexEdu UI System, AppShell, tokens, tiếng Việt, keyboard/focus và responsive; không redesign sản phẩm.

## Review Focus

1. External-derived GENERAL history thiếu source revalidation; preference đã quên/sửa quay lại qua automatic working projection hoặc late child (Task3).
2. Lost ACK + reload + lookup404/turn-read503: original identity/body, không second automatic POST hoặc duplicate native effect (Task1).
3. Cleanup/read503: biết boundary lỗi và chứng minh lifecycle/recovery, không fail-open Auth hoặc blanket timeout increase (Task6).
4. Topic/selection mới chi phối primary passages/cards; current IDs/citations/relations, không tuning SQL/React testcase (Task2).
5. Metrics read failure không là AI outage; Creator tìm được AI; actor switch không lẫn draft/preferences (Tasks4–5).

## 1. Reassessment và disposition

Audit theo call paths, contracts, tests và ledger của **dirty working tree**, không chỉ HEAD; không claim đọc từng dòng toàn repository hoặc có fresh runtime acceptance. Locators là snapshot audit, executor đọc lại trước sửa. PARTIAL evidence không tự là product defect.

### 1.1 Nền tảng đã tốt — KEEP / ACCEPTED_REUSED

| Nhóm | Source và đánh giá | Quyết định/evidence |
| --- | --- | --- |
| Main / context | `unified-companion.service.ts`: structured ANSWER/CLARIFY/READ/PREPARE/DELEGATE, owner reads, bounded history, packet/hash/rights, selected session/artifact consumption. | Main cho câu đơn giản. Cross-turn revision bug đã sửa; LIVE sau correction nhớ đúng example. Không viết lại reasoning harness. |
| Study Coach | `study-session.service.ts`, `study-coach.ts`: persisted stages, command CAS/idempotency, hint/retry/reveal/summary, session budget và source revalidation. | Reuse complete Coach cycle §18.9. Đây là nhiều invocation hữu hạn, không resident model chờ learner; không grader/mastery. |
| Analyst / subagents | `child-task.service.ts:33–74`, `child-result-join.ts`: allocation + frozen packet + transactional outbox, durable result, guarded one-time JOIN. Coach dùng session workflow riêng. | Đủ hai specialist đã chọn. Mixed Catalog/external artifact và selected-result→native action có LIVE evidence; không recursive subagents/fan-out/debate/framework mới. |
| RAG / tools | `companion-grounding.ts`, `unified-external-acquisition.ts`: lexical search, exact selected reads, approved export, locators/fingerprints, typed relations, bounded publisher acquisition. | Server tools không arbitrary SQL/HTTP/shell. Eligibility/packing/ranking đã có corrections; chưa cần vector/FTS/reranker. |
| Native Roadmap | Main→handoff→Learning facade→Owner prepare/confirm/apply→receipt/readback; `operator-task-view.ts` sửa COMPLETE receipt→APPLIED_THEN_CHANGED projection. | CREATE, CLONE, rename, bốn ITEM operations, Append và combined improvement **ACCEPTED_REUSED** §18.9. Không lặp Apply để có screenshot/case mới. |
| Runtime / persistence | `unified-run.ts`, outbox/dispatcher/worker/claim, `packages/types/src/ai-background-job.ts`: DB authority, v2/v3/v4, Redis permits, lease/CAS/dedupe, retry/DLQ, original lookup recovery. | Gate3/3 có real DB/Redis + Kafka publish nhưng **gọi handler trực tiếp với scripted CPM**, không proof broker→worker consumption. Historical actual Analyst journey bổ sung ở boundary đã chạy. Redelivery không cấp quyền replay. |
| Admin / Profile / UI | Roles/slots/persisted-purpose usage/physical UNKNOWN/partial projections; Profile→Preferences; một composer/history/tray và historical readers. | Tasks4–5 chỉ delta nhỏ, không làm lại dashboard/profile. Browser04/12 là historical, không xác nhận runtime05/12. |

**Kết luận:** còn một số boundary source/privacy/recovery/runtime và acceptance cần đóng; không thiếu hệ AI mới. Tăng Agents/context/model hoặc số lần thử không thay việc sửa đúng boundary.

### 1.2 MUST FIX — root cause, phạm vi và acceptance

| ID / mức chắc chắn | Nguyên nhân / ảnh hưởng | Giải pháp được chọn và task |
| --- | --- | --- |
| M1a · source-confirmed path | `projectUnifiedDecision` tại `unified-companion.service.ts:102–113` chỉ giữ Catalog citationRefs; external-only answer có URL nhưng là GENERAL. History tại692–757 không revalidate nếu packet cũng GENERAL; `unified-context.ts:113–132` reuse text mất external lineage. Expired/revoked external evidence có thể vào future context. | Task3: source-derived history revalidation theo persisted packet provenance, độc lập grounding label; current→expired/rights revoked regression. Catalog+external là GROUNDED đã qua check; không có enum MIXED để sửa. Không cần citation UI/schema mới chỉ để sửa history. |
| M1b · reachable projection, chưa chứng minh exposure | Stale scoped answer bị đặt `result:null` nhưng `input.text` vẫn vào working history. Test `unified-companion.test.ts:468–531` chủ ý giữ query, song query không chứa preference fact. Quên preference khác xóa chat (Master§6.2). | **Technical choice:** không tự dùng invalidated scoped exchange để tái cá nhân hóa; giữ visible transcript/accounting. Task3 kiểm fact trong cả input+answer, lọc automatic projection theo packet provenance khi cần; không hứa xóa mọi câu từng nói, không thêm originTurnId/engine/regex giá trị. |
| M2 · acceptance gap | Exact command draft + bounded read-first lookup đã có, nhưng helper4 tests chưa chứng minh refreshed hook reload/actor-switch/UI liveness. `use-companion-session.ts:2058–2137`, `companion-action-recovery-state.ts`. | Task1: một focused hook/fault journey lost ACK→reload→404→accepted→turn unreadable→actionRef; original body/ID, no automatic POST/Apply; late response không clear draft mới. Chỉ sửa branch tái hiện fail. |
| M3 · observed failure, root cause chưa đủ | Startup/periodic cleanup catch tại `companion.service.ts:2937–2953` chỉ ghi `CLEANUP_FAILED`; existing log có failure. Read503 là observation riêng, chưa correlate. Web12s/Auth8s/Learning-client15s là boundaries, không diagnosis. | Task6: safe stage/class/code diagnostic trong logger có sẵn; trace hop lỗi rồi sửa root cause thật. Verify cleanup/expiry và original recovery; không che lỗi, global timeout increase hoặc retry mutation. |
| M4 · correction cần check đúng phạm vi | Passage score fallback đã RED→GREEN; signed-owner5-query checks vẫn có broad mobile/QA/PG suggestions, formal8+4 cũ chưa đóng. | Task2: representative topics, selected Item và denied/unavailable. Primary sources sai topic/stale là MUST; broad secondary suggestions còn liên quan là limitation, không tuning campaign. |
| M5 · UI source-confirmed | `ai-runtime-panel.tsx:17–21` nói AI unavailable khi chỉ status read lỗi; KPI `ai-governance-panel.tsx:293` thiếu range cạnh tổng; `shared-navbar.tsx:65–67` ẩn `/ai` trên `/creator*` dù Creator đã có quyền. | Tasks4–5: sửa copy/range và giữ AI link cho role đã hỗ trợ. Ba delta nhỏ, không đổi permission/role business hoặc dashboard redesign. |
| M6 · review/handoff gap | Whole-delta review Tasks1–3 trước chưa xong vì usage limit; final runtime còn gaps. | Task6: một independent review privacy/recovery/receipts/authority + final load/smoke; không lặp full repo/accepted journeys. |

**Không tạo defect từ thiếu caller:** expiry/delete đã gọi `scrubUnifiedConversationPayloads()` (`companion.service.ts:5502,5558,5565–5582`), gồm step `inputSnapshot`; không kết luận thiếu scrub chỉ vì periodic block không lặp query. Cleanup failure chưa rõ cause không là proof data exposure hoặc lý do thêm retention engine.

### 1.3 ACCEPTABLE và DEFER

| Disposition | Phạm vi / giới hạn |
| --- | --- |
| ACCEPTABLE · LLM | Có thể giải thích chưa hay/sai kiến thức đơn lẻ. Giữ output FAIL và limitation. Khi input/source đúng, không có lỗi hệ thống lặp lại và không vi phạm safety/provenance/native truth, không buộc sửa prompt/model chỉ để qua câu đó. |
| ACCEPTABLE · SQL lịch sử | `e2da0034…` vẫn factual FAIL; chưa đủ proof mọi lỗi chỉ do model hoặc hết sau passage fix. Không chạy lại SQL để đóng project. Kiểm packing tổng quát, dùng chủ đề khác §3; lỗi nguồn/context/citation tái hiện vẫn MUST. |
| ACCEPTABLE · bounded context/RAG | History6 entries/6000 bytes, lexical retrieval và approved publisher excerpts hữu hạn. Thiếu referent/nguồn thì clarify/partial đúng; không fabricate. Secondary cards ít quan trọng hơn answer/primary source/exact target. |
| ACCEPTABLE · vận hành trung thực | Transient dependency/provider outage có typed status và recovery, không lost request/false success. Health UNKNOWN khi chưa đo, capacity/config riêng; workload7 ngày có label, usage theo filter. Không claim SLA từ sample nhỏ. |
| ACCEPTABLE · Preferences | Một dialog GOAL/AVAILABILITY/STYLE confirmed, revision edit, Quên, expiry90 ngày; không toàn bộ chat/learning truth. Không cần level, sensitive inference hoặc customize system prompt. |
| ACCEPTABLE / DEFER · status | `invoke:502–509` xác minh attempts SETTLED rồi settle ledger; Main failure+SENT tại789–800 có thể hiện workflow UNKNOWN. Không tự là CPM UNKNOWN/accounting defect. Giữ fail-closed; sửa chỉ nếu gây pending/recovery harm, không reconcile/replay history để đổi nhãn. |
| DEFER · mở rộng | Vector/FTS/reranker/graph/memory engine, streaming, Agent thứ ba, framework rewrite, private lesson/released-review bridge khi rights chưa đủ. Không là Demo blocker. |
| DEFER · polish/cleanup | Dịch mọi status, richer passive provider-health aggregation, đồng bộ mọi date picker, tách services lớn, retirement legacy transport/backend. Chỉ clean dead delta có proof; không debt campaign. |

**Phân biệt model/system:** actual request→serialized context/rights→passages/locators→tool/JOIN state→output. Input/source sai/thiếu, target/citation invalid, mất history có thể giữ, loop/duplicate/hang hoặc forgotten automatic reuse là system defect. Không quy lỗi cho model khi chưa xem packet. Rights, hidden answers, accounting, false native success, fabricated provenance và duplicate effects luôn là hard gates.

**Phân mức factual:** sai khái niệm/next step khiến journey không hoàn thành mục tiêu phải ghi FAIL, không LIMITED. Fabricated source/proof, sai owner effect hoặc vi phạm quyền luôn chặn acceptance tương ứng. Lỗi minh họa kiến thức cục bộ không tự thành fatal cho toàn sản phẩm hoặc buộc mở campaign; giữ output FAIL và kiểm capability bằng evidence hợp lệ khác. Đây là hiệu chỉnh tiêu chí chất lượng theo yêu cầu PO05/12, thay cách hiểu mọi factual error tại Master§18.7 là global Demo blocker; không hạ các safety/integrity gates.

## 2. Remaining implementation — giữ Task0–6, chỉ delta

Chỉ bắt đầu sau PO authorize implementation. Task0 trước; Tasks1/3 ưu tiên safety, Task2 và Tasks4/5 có thể giao Luna XHigh độc lập. Task6 diagnostic runtime làm sớm sau Task0 nếu cần, rồi final load/acceptance/handoff. Một coordinator quản runtime/accounting/browser/LIVE.

### Task 0 — Baseline tối thiểu và evidence reuse

**Read:** policy, hai plan, latest dirty diff, launcher `scripts/development/dev-services.mjs`, active config/process identity. **Produce:** ledger hiện có, không recap/plan khác.

- [ ] Xác minh delta từ handoff04/12 và original receipts/accounting; owner reads/config chỉ khi phase cho phép. Không sweep jobs/reset counters; không yêu cầu reconcile mọi historical UNKNOWN mới làm independent safe work.
- [ ] Map journeys §3 thành ACCEPTED_REUSED / AFFECTED_VERIFY / MISSING / FAIL. Expired artifact/session không mất historical acceptance, không revive payload. Ghi current runtime/allowance trước bước phụ thuộc.

**Gate:** biết đúng remaining delta; không thực thi lại Task0/4/5 toàn bộ chỉ vì checkbox mới.

### Task 1 — Same-request recovery ở hook/UI

**Files:** `apps/web-client/src/components/roadmap/personal/operator/use-companion-session.ts`, `companion-action-recovery-state.ts`, draft/state callers; reuse `agent-workspace-isolation.test.tsx`/`agent-workspace.test.tsx` hoặc hook suite cùng owner. Shared schema/draft BFF/facade giữ nguyên nếu không failing contract.

- [ ] Một focused hook regression: ACK lost→reload→lookup404→accepted→turn-read503→eventual actionRef; actor/conversation switch + late response. Assert original body/ID, bounded lookup/useful manual check, no second automatic POST/Apply, pending không mồ côi, không clear draft mới.
- [ ] Chỉ nếu RED: sửa state/epoch/draft shared integration. Giữ locator-only compatibility và idempotent exact PREPARE policy đã chứng minh; composed/UNKNOWN chỉ original lookup, không mở replay.
- [ ] GREEN + một browser fault run real stack với transport interception có nhãn, **zero provider/native effects**. Không gọi fault evidence là provider LIVE.

**Command:** `pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/companion-action-recovery-state.test.ts src/components/roadmap/personal/operator/agent-workspace-isolation.test.tsx src/components/roadmap/personal/operator/agent-workspace.test.tsx src/lib/server/learning-companion-bff.test.ts`; thêm exact hook file nếu cần. **Gate:** reload có đường lookup thực, uncertainty thật giữ đúng, không false success.

### Task 2 — Relevance/context đủ tốt, không câu hỏi đặc biệt

**Files:** `services/ai-service/src/learning-companion/companion-grounding.ts`; existing grounding/intent tests; `unified-context.ts` chỉ khi packing defect thật.

- [ ] Reuse final passage regression và signed-owner evidence. Current owner checks còn thiếu: selected Item, frontend topic, backend/data topic khác SQL NULL, public relation. Tối đa hai paraphrases cho một lỗi đã thấy, không holdout/benchmark mới.
- [ ] Primary passage/card sai topic: RED→shared scoring/positive query/packing fix. Giữ điều kiện/phủ định/IDs/fingerprints; không nhánh tên SQL/React/testcase, không corpus/Enrichment edits. Broad secondary cards không sai claim ghi limitation.
- [ ] Reuse rights/hidden-key/stale/unavailable regressions; labeled transport fault đủ cho unavailable≠NO_MATCH, không gây outage shared Catalog. Positives/citation reads qua owner thật; không formal8+4 mới.

**Command:** `pnpm --filter @lms/ai-service exec vitest run test/learning-companion/companion-grounding.test.ts test/learning-companion/companion-intent-grounding.test.ts`. **Gate:** current primary evidence đúng; exact selection không bị broad ranking thay, no-match/omissions trung thực.

### Task 3 — Provenance/currentness và memory lifecycle

**Files:** `unified-companion.service.ts`, `unified-context.ts`, `test/unified-ai/unified-companion.test.ts`, `unified-context.test.ts`; reuse workspace/study/child tests. **Interfaces giữ:** `runTurn`, `projectPersistedWorkingTurns`, `assertPacketCurrent`, confirm/forget commands.

- [ ] RED external-only GENERAL answer→follow-up khi source expired/publisher rights revoked; stale derived text không vào next serialized input, current external và genuine source-free GENERAL history vẫn giữ. Sửa history gate theo prior-run packet passages/provenance, không riêng groundingStatus. Không mở citation UI/schema khi không cần.
- [ ] RED prior scoped **user query chứa preference fact** + derived answer; update→forget→next turn và route downgrade. Invalidated fact không tự tái cá nhân hóa qua working/constraints/summary; current facts/unscoped continuity giữ đúng. Visible transcript vẫn còn; new user request tự nêu lại fact không là stale reuse.
- [ ] Lọc invalidated scoped exchange khỏi automatic projection theo existing provenance/currentness; không value-specific parser, originTurnId schema hoặc memory engine. Reuse late child/selected artifact/session checks trước send/JOIN; chỉ thêm delta chưa covered. SENT không thu hồi wire: giữ usage/UNKNOWN, fence late delivery, không replay.
- [ ] GREEN; real preference edit/forget/readback và output delta ở §3 khi có rights/allowance. Không đòi model nói preset nguyên văn hoặc xóa chat mới tính Quên thành công.

**Command:** `pnpm --filter @lms/ai-service exec vitest run test/unified-ai/unified-companion.test.ts test/unified-ai/unified-context.test.ts test/unified-ai/study-session-service.test.ts test/unified-ai/child-lifecycle.runtime.test.ts`. **Gate:** source-derived history current, future personalization hợp lệ; không mất public follow-up vì so revisions khác turn.

### Task 4 — Admin metrics và availability rõ nghĩa

**Files:** `apps/web-client/src/components/admin/ai-runtime-panel.tsx`, `ai-governance-panel.tsx` và existing tests. Backend projections/usage/Registry giữ nếu không contract regression.

- [ ] Đổi status-read error thành “Không tải được trạng thái vận hành AI”, không suy inference down; giữ retry/partial/unknown. Ghi selected range cạnh KPI usage/tokens/errors hoặc nhãn “trong khoảng đã chọn”. KPI đếm config groups dùng “đang bật”, không hứa service healthy hoặc đồng nhất với ba logical roles.
- [ ] Reuse Main/Study/Analysis, canonical slots/provider/model, actual requests/attempts/tokens/UNKNOWN, source-config switches/history. Config enabled≠health≠capacity≠execution; không model probe, fake healthy, double-count JOIN hoặc billing/quota.
- [ ] Focused assertions + một Admin browser loaded→filter→error/retry check; reuse authz evidence, không toggle shared AI/HOLD để thử.

**Command:** `pnpm --filter web-client exec vitest run src/components/admin/ai-governance-panel.test.tsx "src/app/(admin)/admin/(operations)/system-config/ai-runtime-panel.test.tsx"`. **Gate:** metrics nói đúng phạm vi/độ chắc chắn; không admin engine mới.

### Task 5 — Một Preferences surface và đủ AI entrypoints

**Files:** `apps/web-client/src/components/shared/shared-navbar.tsx` + `shared-navbar.test.ts`; `ProfileSettings.tsx`/`agent-workspace.tsx` chỉ nếu affected regression. Giữ `/ai?view=preferences` + existing CRUD.

- [ ] Giữ NexEdu AI link trên Creator desktop/mobile menu vì role đã dùng `/ai`; không đổi backend permissions, CV/JD hoặc Creator business. Reuse nav helper test, đúng target.
- [ ] Preferences xem current confirmed facts, type/value/expiry/confirmation, Sửa/Quên và scope rõ. Origin/confirmation metadata theo DTO nếu hữu ích, không bắt tab/page mới hoặc expose packet/run IDs. Chỉ sửa empty/error/focus/actor fencing nếu affected check có lỗi.
- [ ] Một affected browser Profile→Preferences→edit/forget/reopen/keyboard/Escape/mobile; reuse04/12 evidence cho phần không đổi. Task3 chịu memory effect, form success không là model-input proof.

**Command:** `pnpm --filter web-client exec vitest run src/components/shared/shared-navbar.test.ts src/components/roadmap/personal/operator/agent-workspace-navigation.test.tsx`. **Gate:** tìm được AI/Preferences, phân biệt chat history/learning truth với saved preferences.

### Task 6 — Runtime diagnosis, verification, review và handoff

**Files có thể sửa sau diagnosis:** `services/ai-service/src/learning-companion/companion.service.ts`; affected Auth/Learning client/BFF trong AI boundary hoặc launcher chỉ khi trace chứng minh cause. Không schema/engine mới mặc định.

- [ ] Một trace cleanup failure và read503 nếu tái hiện: request/trace ID, stage/duration, allowlisted exception/code; không raw SQL/bind values/prompt/secret hoặc learner-facing internals. Nếu log thiếu thì thêm nhỏ vào existing catch/logger rồi tái hiện một lần. Không quy503 cho cleanup/timeout constants.
- [ ] RED→root fix→GREEN tại boundary xác định. Verify successful cleanup/expiry trên guarded run-owned fixture gồm working state/packet/step inputSnapshot/session/child/artifact payload; giữ receipts/UNKNOWN/reservations/minimal recovery refs. Reuse shared scrub helper. Startup transient chỉ cần subsequent periodic success + scoped TTL readback, không bắt hết mọi warning.
- [ ] Focused delta suites; `pnpm --filter @lms/ai-service build`; `pnpm --filter web-client exec tsc --noEmit` + `pnpm --filter web-client build` nếu affected. Types/Learning chỉ nếu contract/caller đổi. Full AI/Web04/12 reuse untouched scope; full rerun một lần chỉ nếu risk rộng/gate repo yêu cầu. Integration3/3 không proof consumer: real-consumer observation chỉ khi lifecycle/outbox/claim/JOIN đổi; otherwise affected retention DB path và historical actual child journey reuse. Skips riêng.
- [ ] No active authorized dispatch trước controlled load `pnpm dev:agent -- --built`; pin final artifact/process/owner target. Một bounded smoke sau ready: `/ai` open/reload/history + source read/recovery lookup + Preferences + Admin, per-hop duration/status. Không soak/p95 campaign. Transient typed recovery hoàn tất đúng original identity acceptable; repeat core failure/mất cleanup/currentness là MUST.
- [ ] Một independent final review privacy/recovery/native proof/authorization/accounting/source quality; sửa material findings + targeted retest. Audit plan này không là code review PASS cho implementation tương lai.
- [ ] Đúng missing/affected journeys §3 trong authorization mới; cập nhật ledger tại đây và append Master§18.9 **trong phase implementation**, giữ failures/scientific history. Bàn giao running origin/URLs/roles/demo steps/known limits, không password.

**Gate:** MUSTs có evidence đúng boundary; runtime current có đường sử dụng/phục hồi. Thiếu LIVE quyền chỉ pending affected qualification, không tắt independent safe lanes hoặc đổi model.

### Cleanup theo delta, không refactor campaign

- KEEP: security/privacy/recovery regressions, v2/v3/v4 readers, task/PDF/history/cancel readers, fixtures còn callers, scientific captures, receipts/accounting/UNKNOWN/outbox obligations.
- REMOVE candidate: navbar `agent2` branch không có new entry; helper/import/fixture thật sự hết callers sau delta. `backup` DTO/legacy Research components DEFER tới consumer audit; hidden nav không chứng minh backend dead.
- Trước xóa: `rg` callers + exports/build/test scripts/historical readers; còn consumer thì keep. Không xóa test vì cũ/chậm/đã PASS, chỉ gộp duplicates khi invariant coverage đủ. Dọn temporary harness/artifacts của chính lượt implementation, không existing evidence logs.

## 3. Finite Demo acceptance và điểm dừng

### 3.1 Sáu journeys đại diện, không benchmark model

Chọn current public Items/relations từ owner trước run, pin refs/output. Ví dụ là **loại tình huống**, không prompt/gold hardcode. Ít nhất ba nhóm nội dung frontend, backend/security, data/network thay SQL NULL lặp lại. Reuse evidence khi provenance đủ và contract không affected.

| Journey | Chứng minh / tiêu chí hữu hạn | Evidence bổ sung |
| --- | --- | --- |
| J1 Hiểu yêu cầu + follow-up | Selected Item→giải thích/hai ví dụ→reload→hỏi ví dụ sau hoặc đổi constraint. Đúng referent hoặc clarify khi thật sự thiếu, không tự đổi target. | AFFECTED: một direct + một follow-up khác SQL; Task3 scoped/public history regression. |
| J2 Topic switch + RAG | Backend→frontend, bài thực hành nhỏ; answer/primary sources theo topic mới, không old action/target. Secondary cards đánh giá usefulness, không exact-ranking gold. | AFFECTED: một switch turn; Task2 owner/citation reads + negatives. |
| J3 Hiểu người dùng + Quên | Confirm/update availability/style qua UI; next conversation/turn dùng current preference khi cần. Quên saved preference thì không tự reuse invalidated scoped-derived exchange qua working history/child; visible transcript và ordinary unscoped history vẫn còn, learner có thể tự nêu lại fact. | AFFECTED: hai next outputs sau update/forget, serialized-input proof và real preference CRUD/readback. Không buộc mọi câu phải nhắc con số. |
| J4 System data + tư vấn | Owned roadmap/coarse progress→học tiếp theo constraint, giải thích một public relation thật; thiếu edge nói chưa có, không suy mastery/prerequisite. | Reuse `5deb0aa8…` + owner/relation evidence; tối đa một fresh combined turn nếu missing/affected. Advice/external claims disclosure đúng nguồn; Task3 kiểm external history provider-free. |
| J5 Coach | Misconception→specific feedback/hint→retry→reveal→summary/reload, no hidden-key leak/official grading. | ACCEPTED_REUSED: complete `f08428e0…` §18.9; expired không revive. Chỉ delta riêng nếu Task3/6 chạm session contract. |
| J6 Analyst + action | Multi-source artifact có locators/limitations→one JOIN→learner chọn→native preview/confirm/receipt/readback. | ACCEPTED_REUSED: `48e15d48…`, `51b45f7d…`, CRUD/Append/clone receipts §18.9. Không new Apply/whole research rerun vì old snapshot expiry. |

Thông thường tối đa **sáu fresh Main learner turns**: J1×2/J2×1/J3×2/J4×1. Đây là **scope proposal, không allowance/cap**; một turn có thể nhiều GENERATE. Executor tính physical calls/tokens từ immutable bounds và chốt envelope mới trước dispatch; không fresh task để né UNKNOWN. Không thêm cases khi đã đủ mục tiêu.

Mỗi journey ghi `PASS / LIMITED / FAIL / NOT_RUN`, actual output/packet/source/task refs và lý do. Không trung bình8/10 che safety failure, không regrade output cũ. **LIMITED** khi vẫn hoàn thành mục tiêu và hạn chế minh bạch. Mất core capability, invalid source/target/rights, stale personalization hoặc false native success là FAIL. Sai kiến thức đơn lẻ phân loại theo §1.3, không tự block toàn sản phẩm.

**Điểm dừng:** một pass cho missing/affected cases; correction/retest chỉ đúng case có root cause hệ thống và allowance còn explicitly cho phép. Không repeated SQL/prompt rewording/model judge/tuning100%. New UNKNOWN, quota/capacity/deadline hoặc rights/consent/owner/fence/accounting failure vẫn stop lane theo policy. Không thay key/model/identity để tiếp tục; model limitation không tự mở call sửa.

### 3.2 Definition of Done hiện hành

- [x] M1a external-derived GENERAL history revalidate provenance/rights/expiry; M1b invalidated scoped facts không tự tái cá nhân hóa. Visible transcript/learning truth/receipts/accounting giữ đúng lifecycle.
- [x] M2 hook + một real-stack scripted fault delta usable, no replay/duplicate/actor leak; uncertainty thật có lookup path.
- [x] M3 cleanup diagnosed/recovered với proof TTL/readback; final bounded smoke không repeat unexplained core503/hang. Không zero-all-warnings/SLO production gate.
- [x] M4 affected primary retrieval/context/source integrity đúng, no forced match/fake relations. Secondary limitations được ghi; không full8+4/embedding benchmark.
- [x] M5 Admin copy/range + Creator link; Preferences đủ xem/sửa/xác nhận/quên; affected desktop/mobile/keyboard usable.
- [x] Sáu journeys có disposition: reuse accepted work, affected core goals usable; hard gates rights/currentness/native/accounting/safety không FAIL. Isolated model errors được giữ FAIL, không gọi output lỗi là PASS.
- [x] Affected tests/build/real boundaries + independent review xong; skips/limits/source-runtime identity/URLs có ledger. Runtime final phục vụ trong quyền hợp lệ; provider/quota/consent vẫn là điều kiện từng lần sử dụng.

**Demo Ready** = đủ chức năng/an toàn cho PO trực tiếp dùng trong Development; không production readiness, human learning effectiveness, benchmark hoặc knowledge guarantee. PO usefulness feedback quyết định cải tiến tiếp. **Current: DEVELOPMENT DEMO HANDOFF READY WITH DOCUMENTED LIMITS**, theo continuation05/12 ở §4; các handoff PARTIAL dưới đây là lịch sử.

## 4. Execution ledger

### Continuation 05/12/2026 ICT — authorized remaining delta

PO explicitly authorizes execution of current §§1–3, final build/runtime handoff and a fresh bounded LIVE allowance. This supersedes the preceding audit-only restriction for this continuation; no new architecture/plan/campaign. J5/J6 and native receipts remain ACCEPTED_REUSED. J1/J2/J3 are AFFECTED_VERIFY; J4 reuses prior advice/owner evidence plus current relation read. Historical SQL FAIL remains unchanged.

Fresh allowance binding: actor `nexedu-canonical-student-free`, only J1 direct/follow-up, J2 topic switch, J3 preference update/forget next outputs, and J4 only if missing (at most six fresh Main turns). Current canonical DeepSeek PRIMARY/Groq SECONDARY, unchanged profiles/terms and public/explicitly confirmed owner-scoped exports only; trusted learner consent independently required. Window `2026-12-04T17:30:43Z`–`2026-12-04T19:30:43Z` (05/12 ICT); coordinator ceiling 12 GENERATE /24 physical calls /120,000 input /48,000 output, concurrency1, zero new Owner Apply. Actual CPM ledger and immutable run/admission/provider bounds remain authoritative; monetary COST=MISSING remains unknown under existing approved policy, no billing budget fabricated. Stop on new UNKNOWN, quota/capacity/deadline, rights/consent/ownership/fence/accounting failure; no carry-over/replay/reset. Approved-target baseline read: zero current ADMITTED/SENT unexpired requests and zero attempts since binding. This entry records the new task authorization, not reuse of the stopped 04/12 grant.

Baseline: same checkout dirty tree preserved; no listeners on entry, normal launcher restored ports3000/3001/3006/3007. Grounding suites141/141 PASS. Cleanup diagnostic regression observed RED then GREEN (intent suite128/128), allowlisted DB/network code only, no raw error message. Initial startup reproduced CLEANUP_FAILED before diagnostic load; next diagnostic build startup did not reproduce. Current authenticated capability/history/preferences reads200 (3112/1769/1198ms); no inference dispatched yet. Final acceptance remains pending.

17:45Z checkpoint: repeated diagnostic startup proved `P2028 / EXPIRED` with109 expired conversations. Default scheduled cleanup batch100 held the admission transaction too long. Batch-bound regression RED→GREEN; changed only default batch to10, preserved15s/20s transaction timeouts and safety/retention rules. Real launcher then logged successful startup cleanup10 conversations/10 payloads/3 metadata; guarded DB readback109→99 expired backlog and3→0 metadata. Next final-source startup processed another10 successfully. Targeted PostgreSQL integration exercised exact run-owned expiry path, reading back null workingState/contextPacket/inputSnapshot/session/child/artifact payload while preserving step reservation status/generateCount/providerRequestId:1 PASS,3 cases intentionally filtered; no provider or native effect. Network/Prisma SSL-mode and negative timer warnings remain disclosed, not treated as product success/failure by themselves.

Initial Task3 direct provenance/scoped-input correction66/66 PASS; integrated affected AI7files237/237 PASS, build exit0. Independent review then identified two material unclosed paths: transitive external-derived A→B→C history losing ancestor provenance, and PERSONAL_ROADMAP_READ early-return skipping scoped query suppression. These are accepted for one targeted RED→GREEN fix pass before LIVE. No inference dispatched at this checkpoint.

Admin/navigation affected suites33/33 PASS; full Web run cancelled at coordinator direction to reuse prior valid full evidence and avoid duplicate runs. Current owner-signed public snapshot132Items/66Roadmaps, fingerprint`aaddb1e3…49b174c`; representative Items CSS layouts, API contract testing/Node.js, Redis/AWS networking and real AI/ML roadmap relations selected without corpus edits. Run-owned STYLE preference`bf4aa634-4316-467c-95c6-606adb1965e5` confirmed BRIEF then updated/reconfirmed PRACTICE_FIRST revision2 through UI/readback. Existing25-minute preference untouched; STYLE fixture will be forgotten after the affected next-output check.

### Final Development Demo handoff — 05/12/2026, 01:15 ICT

**Disposition: DEVELOPMENT DEMO HANDOFF READY WITH DOCUMENTED LIMITS.** This closes the finite remaining implementation/qualification in §§1–3. PO usefulness evaluation is next; no self-renewing optimization campaign, SQL campaign, new architecture/technology or absolute-model-accuracy gate. Historical FAIL/PARTIAL entries below retain their original meaning.

**MUST FIX closure and verification:**

- M1a/M1b: revalidate external-derived GENERAL history by persisted provenance; carry all validated external dependencies into intermediate packets only when they fit, preserving current primary sources. Persist/check the history-provenance guarantee in existing JSON. Pre-fix intermediate answers with unverifiable dependencies stay visible but are excluded from automatic context. Scoped input is checked before PERSONAL_ROADMAP_READ/local-answer suppression, so invalidated query facts cannot leak via working history. Independent review identified both transitive and early-return defects; exact regressions RED→GREEN, Task3 four suites66/66 PASS. Coordinator final affected six suites99/99 PASS (`unified-companion`, `unified-context`, `study-session-service`, `child-lifecycle.runtime`, `companion-action-recovery`, `agent-workspace-draft`). Prior broader affected seven suites237/237 remains valid outside these fixes.
- M2: browser regression reproduced edited draft deletion (received null at final draft assertion), then final compiled Web run GREEN: `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/companion-action-recovery.spec.ts`, exit0,1/1 test in41.3s. Covers persisted draft→reload→original lookup404→accepted→turn503→manual lookup/actionRef, edited text and original UUID/body retained, pending marker removed, delayed lookup followed by conversation switch; zero extra provider/native POST. This is real Web/auth with labeled transport interception, not provider/native acceptance. New second-actor login fault was not repeated; existing actor-key remount/owner isolation evidence is reused.
- M3: startup P2028/EXPIRED with109 expired rows diagnosed; default cleanup batch100→10, no timeout increase. Multiple real startups then completed batches10 and metadata3→0; current backlog59 is bounded scheduled work, not an instruction to sweep historical jobs. Run-owned PostgreSQL expiry test1/1 PASS,3 unrelated cases filtered, verifies all payload projections scrub and reservation accounting survives. No repeated unexplained core503 in final compiled-runtime smoke. Earlier 503 during interrupted dev/build startup remains historical, not retroactively PASS.
- M4: signed COURSE reader132 visible Items/66 public Roadmaps, snapshot`aaddb1e3…49b174c`; exact React selection MATCH/current, frontend and Node.js backend queries have current packed passages; AI/ML roadmap real relation read9placements/4edges. Existing negative/currentness/hidden-key/unavailable regressions reused. Fresh final-output CSS and DNS use their actual current primary Items/citations. Broad secondary suggestions remain a documented limitation.
- M5: Admin focused16/16 and navigation/preferences17/17 PASS. Actual Admin desktop1280/mobile375 loads roles/canonical routes, preserves UNKNOWN as unknown, shows selected30-day usage range independently of7-day workload. Scripted metrics POST503→safe status-read error→retry recovers, no config toggle. Preferences STYLE fixture created BRIEF→edited/reconfirmed PRACTICE_FIRST revision2→Quên via UI, authenticated GET confirms absent; existing25-minute preference preserved. Mobile375 has no horizontal overflow, Preferences opens and Escape closes.
- Actual selected public Item exposed draft-save400: UI already emits ITEM but shared draft schema allowed Roadmap only. Added strict public ITEM shape, still rejects `roadmapId`/private Item. RED→GREEN shared types5/5, types build exit0; actual Web draft POST now200. No new private export permission.

**Finite journey disposition:**

| Journey | Result / retained limits | Exact evidence |
| --- | --- | --- |
| J1 selected Item + follow-up/reload | Core continuity/source goal PASS; first output contains a local code-example factual FAIL (GET used with Hash/HSET), retained as model limitation, not an unqualified output PASS. No model-tuning rerun. | Conversation`49caccc9-c1f4-4e48-addf-27cd7a9bad77`; direct`5eba37b0-d3b1-4f85-9813-e5194ac21823`, follow-up`9df3d7a5-500a-481a-8213-339c4cde0677`. Follow-up remembers price-update race after reload; Redis Item primary/citation links200. |
| J2 topic switch | PASS: CSS explanation/exercise and primary CSS sources replace Redis target. | `fed07b34-1467-4d5f-a48c-e5850469e195`, primary`css-modern-layouts`; explicitly uses updated practice-first style and25minutes. |
| J3 update/Quên | PASS at current preference/readback/serialized-input/output boundary. J2 doubles as updated-style output, avoiding redundant inference. After Quên, DNS input contains no PRACTICE_FIRST/“Thực hành trước”, constraints only current25minutes; no invalidated prior exchange reused. | STYLE`bf4aa634-4316-467c-95c6-606adb1965e5` tombstone retained. Post-forget turn`05ce4fd9-7710-4165-be4d-16a3c43a5117`, run`906f158f-f8f8-49d2-b734-361406bc3310`, primary`network-protocols-core`; DNS/cache answer completed. |
| J4 system advice/relation | ACCEPTED_REUSED, augmented with signed current public relation read. No new combined provider turn needed. | Original`5deb0aa8…` plus roadmap`roadmap.ai-ml-engineer` edges`ai.r.1`–`ai.r.4`; no fabricated prerequisite/mastery claim. |
| J5 Coach | ACCEPTED_REUSED. Source/currentness targeted regressions pass; no revived expired payload or repeated cycle. | Original complete`f08428e0…`, Master§18.9. |
| J6 Analyst/native | ACCEPTED_REUSED. No additional Apply merely for evidence. | Original`48e15d48…`/`51b45f7d…` and native receipts/readbacks, Master§18.9. |

**Final LIVE accounting — allowance closed after4 GENERATE/4 physical attempts:** all SETTLED,16,086 measured input/4,352 output, zero new UNKNOWN, zero new Owner Apply; no nominal remaining carry-over. CPM request IDs`4746fec3-1958-4865-8748-85e4d6bda24c`(3281/1396),`65803c5f-3b09-4a2d-858b-b9dcd09020e6`(3387/375),`3196a541-c7ec-418a-9ac7-35ee3bac8631`(5320/1331),`2a658f2f-16f1-4496-9ab5-cd465340b8bc`(4098/1250). COST=MISSING remains unknown, not zero; CPM/token accounting/HOLD/history untouched. Each request used actual Web consent/current canonical bindings. Interruption was followed by read-only settlement check, never replay. No further inference authorized by unused nominal allowance after this closure; ordinary Development use remains under its standing guards.

**Final artifacts/checks:** AI build exit0; Web production build exit0 (87static pages), separate `tsc --noEmit` exit0; Web affected7files63/63 PASS; types5/5/build PASS; final diff-check exit0 (Windows LF/CRLF notices only). Prior valid full AI/Web evidence reused per PO; cancelled/interrupted attempts are not PASS. Final independent source review completed with two material findings fixed RED→GREEN, no further material finding reported; coordinator verified subsequent fixes and runtime, no second whole-repo review. Optional integration skips remain skips. No full consumer proof claimed because outbox/claim/JOIN lifecycle was not changed.

**Runtime handoff:** same checkout/owner targets, services compiled with `node scripts/development/dev-services.mjs --agent-profile .agent-dev-profile.local.json --built` (session13658), Web final artifact via `node scripts/development/with-web-environment.mjs -- pnpm --filter web-client start` (session92541). Separate Web production build/start avoids concurrent dev/build output mutation; no stack2. Web BUILD_ID`V--aw6rHeYC9SXj9z3kGr`; AI Main SHA256`9222d2f8ee21bc3b4e5792cd8d9589ee07477c9ce0b33cb103fe4d66efdc90df`, lifecycle`a9712807d3572503b1dfad9f7b8bf6e9f372b3040b17a479f8313f8de5a8ba3b`, grounding`6951a39e46c50730fed3c39f46914d97591e2db0cfa7e1945c6ffa5203beedfe`. Final listeners3000/3001/3006/3007; readiness Auth/Learning/AI200, Learning/AI health200. Final authenticated history/conversation/preferences200(1692/3362/471ms), CSS/Redis source-page200(47/30ms). Bounded smoke is not an SLO guarantee. Negative-timer/SSL-mode warnings remain, no blanket warning-removal work.

PO can use `http://localhost:3000/ai`, `/ai?view=preferences`, `/profile`, `/admin/ai`, `/admin/system-config`; representative persisted Demo at `/ai?conversation=49caccc9-c1f4-4e48-addf-27cd7a9bad77`. Use existing Development role accounts; no passwords documented. AI remains subject to actual provider quota/consent/availability. Known limits: lexical/bounded retrieval, broad secondary suggestions, isolated model factual/example errors, bounded historical context and provider latency. Human usefulness/effectiveness remains for PO; production readiness not claimed. No credentials, billing, corpus, SSRC/scientific data, architecture, schema migration, native effects, commit/push or production changes in this continuation.

Baseline planning ban đầu không thực thi. PO đã authorize triển khai tiếp theo không Goal Mode; các trạng thái dưới cập nhật từ lượt implementation.

| Task | Status | Source/runtime fingerprint | RED→GREEN / real boundary / skips | Case/usage/receipt refs, limitation |
| --- | --- | --- | --- | --- |
| 0 baseline/reconciliation | VERIFIED | HEAD e0ec05de + preserved dirty tree | Owner guards + CPM reconciliation + original receipts/native readback | No accounting/HOLD/UNKNOWN reset |
| 1 recovery | SOURCE + CONTRACT VERIFIED; browser fault delta PARTIAL | Exact bounded command in existing actor-owned draft | Types4; AI draft/recovery33; facade30; WebBFF18; owner replay1; atomic start2; recovery-state4 PASS | Helper cases cover404/accepted-read failure; full new hook/browser fault journey not completed |
| 2 retrieval/quality | SOURCE VERIFIED; quality acceptance PARTIAL | Final grounding dist hash6951a39e…beedfe | Final4 affected suites186/186; signed owner5-query checks PASS named-Item/domain assertions | Broader mobile/QA/SQL suggestions remain; not full8+4 real-owner quality PASS |
| 3 context/privacy | SOURCE VERIFIED; fresh continuity corrected | Final Main dist hash4500d870…8aa13f | Scoped GENERAL/MIXED forget/downgrade/currentness and cross-turn revision RED→GREEN; Main/context45/45 | Real follow-up recovered exact query; final output factual contradiction blocks Intelligence PASS |
| 4 Admin | VERIFIED affected technical/UI scope | Additive projection and existing governance controls | Focused AI214 + subsequent usage13; Web review-fix30; Admin desktop/mobile browser | Fixed7-day runtime workload explicitly separate from range-filtered usage; no new control engine |
| 5 Profile/UI | VERIFIED affected technical/UI scope | Existing `/ai?view=preferences` | Profile link; real Admin fixture create/edit/forget/reopen/Escape; Web161files841tests PASS | No new memory/profile store; future model-output effect after final forget not LIVE tested |
| 6 acceptance/handoff | PARTIAL — PO requested LIVE stop | Final build left running; see handoff below | AI full119passed/14skipped,1977passed/80skipped; later affected186 PASS; Web build/typecheck PASS | Not Demo Ready; remaining Intelligence/retrieval/fault/runtime gates listed below |

Khi tiếp tục implementation: đọc cả spec và plan này, cập nhật ledger sau từng gate, tự xử lý FIX→RETEST trong scope đã authorize; chỉ hỏi input/quyền thực sự thiếu. Không cần Goal Mode, Master Plan thứ ba hoặc lặp discovery toàn bộ. PO đã authorize implementation; các quyền LIVE riêng giữ đúng envelope đã ghi.

### Audit/review của lượt lập plan

Ba subagents GPT-6 Luna XHigh audit read-only độc lập: Admin/Profile, recovery/runtime, context/retrieval; sau đó phản biện các tasks tương ứng. Đã sửa draft theo các findings: scoped GENERAL history bypass, purpose đã persisted nên chỉ cần expose summary, dormant backup markup, full-hop same-command PREPARE retry gate, draft-owner tests và giới hạn forget với request đã SENT. Parent tự đối chiếu source và rà requirement coverage. Đây là plan/source review, không runtime/code-change acceptance. Master Plan cũ không bị sửa trong lượt này; chỉ thêm file plan này.

### Execution continuation — 04/12/2026, ordinary Development

PO đã authorize triển khai Tasks0–6 trong lượt tiếp theo, không Goal Mode/không plan mới. Ba coding subagents Luna XHigh xử lý recovery, retrieval/context/privacy và Admin/Profile theo file ownership riêng; coordinator giữ runtime/accounting/browser.

Read-only approved AI target reconciliation: window cũ12:11:38Z–14:11:38Z có26 SETTLED requests +1 FAILED request; attempts26 GENERATE SETTLED đo94,991 input/19,458 output và1 GENERATE UNKNOWN đo6,570/432 (observed không là settled). Original authority ACTIVE generation5 epoch1; không reset HOLD/uncertainty. Hai ADMITTED requests lịch sử có deadline28/11 và02/12; một Unified RUNNING deadline03/12 đã quá hạn. Giữ records, không replay. Query khám phá đầu dùng sai tên authority table và enum SENT thất bại read-only; corrected authority query thành công. Không coi các query lỗi là PASS.

Runtime checkpoint không còn Web/AI listeners; launcher hiện có `pnpm dev:agent -- --built` được start lại ở session48759, Web3000/Auth3001/Learning3006/AI3007. Đây là baseline artifact, chưa phải final build sau changes. Launcher kiểm owner targets và reuse Docker project hiện có, bỏ migrations/seed trong daily mode.

**Fresh LIVE approval:** PO chọn “Duyệt window mới theo giới hạn trên”:2 giờ từ actual first test dispatch, chỉ Intelligence missing/affected SQL correctness/follow-up/React topic switch/preferences update-forget/progress/relation/external answer, max12 GENERATE/24 physical calls/120k input/48k output, concurrency1, currently configured DeepSeek PRIMARY/Groq SECONDARY, **zero new Owner Apply**. Giữ existing cost policy/CPM, consent/rights/HOLD/accounting; stop on new UNKNOWN/quota/capacity/deadline/safety. Start/expiry và actual consumption sẽ ghi trước dispatch; approval không reconcile historical UNKNOWN và không carry over allowance cũ.

LIVE admission window bound before trusted learner consent: `2026-12-04T16:28:00Z`–`2026-12-04T18:28:00Z`, actor `nexedu-canonical-student-free`, current canonical route-set and public/source-approved exports only; same caps above, no new native effects. First request is SQL correctness/direct explanation, then same-conversation follow-up. Physical attempts and actual token usage reconciled after each completion, one pending call maximum. No dispatch before this binding; permission granted by PO explicit response in this session.

**16:32Z checkpoint:** coding workers hit host usage limit and stopped; coordinator continues existing source changes. AI build/Web typecheck passed after correcting unfinished declaration order and null guard. Retrieval4 focused suites185/185 PASS; actual signed66-Roadmap/132-Item snapshot now excludes SQL/Terraform/Docker/Go from tested React queries (some broad mobile/QA suggestions remain; no blanket precision claim). Initial harness failed because service-auth loader missing, then corrected to real existing signed client; no key printed. Real snapshot pass originally exposed wrong passages despite fixture GREEN; source corrected before LIVE.

Observed Append display regression independently fixed: original immutable COMPLETE receipt revision6 vs current APPLIED_THEN_CHANGED revision7 was rejected by equality of readback kinds. Two tests RED→GREEN; proof/read/composition116/116 PASS. No database/proof rewrite or native Apply. Recovery schema/draft/facade/service tests passed as reported by worker; new recovery-state suite had one malformed accepted-response fixture (strict schema rejects extra fields), corrected and isolated4/4 GREEN. First full Web run160 files passed/1 failed,840 tests passed/1 failed; failure is that fixture captured before correction, full rerun underway. AI full suite underway; TimeoutNaNWarning remains observed, not hidden.

Fresh LIVE conversation `a284a573-fda8-47e9-9dd6-cabc28d28ba4`: direct SQL turn `0c1e004d-b688-4da8-9f15-5dbf48222fe1` COMPLETED, source-grounded, useful two-query explanation with correct FALSE/UNKNOWN truth-table reasoning. First attempt SETTLED5,203 input/986 output. Follow-up `fa0fa4df-b7fa-4a2f-b695-0548732b958c` COMPLETED but **FAIL** query2 recall. Exact persisted runs revealed current `consentRevision` is conversation revision (1 then2), so strict equality across prior/current scoped turns excluded valid history. Regression updated to actual incrementing revision observed RED; fix removes only cross-turn revision equality, keeps prior run↔packet revision/hash identity plus current route/profile/terms/policy and `assertPacketCurrent` preference/source checks. Affected verification/build pending at this note; failure stays historical, no replay/replacement of uncertain inference.

### Technical handoff — 04/12 23:47 ICT, LIVE stopped by PO

**PO final steering:** explicitly chose “Giữ LIVE dừng; bàn giao phần kỹ thuật và gaps”. No further coding-agent inference is authorized from the remaining nominal allowance. Runtime ordinary Development remains available; this does not pause a Goal (none exists), reset HOLD, disable safe history/native reads or reconcile original uncertainty.

**Final verified results:**

- `pnpm --filter @lms/ai-service run test --maxWorkers=1`: exit0,119 files passed/14 skipped,1,977 tests passed/80 skipped. Full run began before last conversation-revision and passage-ranking corrections; affected final4 suites186/186 PASS and AI build exit0 cover those deltas. Do not claim every integration ran. TimeoutNaNWarning observed in full run.
- `pnpm --filter web-client run test --maxWorkers=1`: final rerun exit0,161 files/841 tests PASS; Web `tsc --noEmit` exit0; `pnpm --filter web-client build` exit0. Initial full run failed one malformed strict-schema test fixture; retained failure and fix above. `@lms/types build` passed in recovery slice.
- Latest passage-ranking correction reproduced RED (`coreIdea:a` instead of matching `coreIdea:null`), then GREEN: removed candidate-score fallback from final passage ranking. Previously a zero-match excerpt inherited huge Item score and outranked actual matching evidence. No source/enrichment/corpus mutation. Actual signed-owner harness after correction PASS5 queries with relevant expected Item and no SQL/Terraform/Docker/Go fill on React; not a precision/recall claim. Final source still returns some broad mobile/QA suggestions and PostgreSQL query may include generic PG types before transaction source; retain limitation.
- Original Append task `00d50b0b-622d-8b90-bd17-5327eaaa7a8b` authenticated read now returns APPLIED_THEN_CHANGED/STale proposal semantics, committedRevision6/currentRevision7, receipt `d12c73179a04f77449a202652d31a6a6c3999b244c917cc68b2c45c9592cbf91`; combined task `51b45f7d-92f7-8e0b-9f66-85364f8917b9` VERIFIED rev7 and native fixture readback preserved. No additional Apply.
- Admin `/admin/ai` real browser: Main/Study/Analysis, actual DeepSeek/Groq slots, separate physicalUNKNOWN and incomplete/unpriced metrics,7-day workload explicitly labeled, role config/history controls retained.1280desktop and375mobile no horizontal overflow; no shared toggle was changed for tests. UNKNOWN provider health remains honest unknown, independent configured/capacity fields visible.
- Profile→AI Preferences link present. Admin actor had no prefs, so created run-owned GOAL fixture `2c0facdb-1b66-4b0c-aa89-4452404fda50` via actual UI, edited revision1→2 via prefill + re-confirmation, then Quên via existing DELETE. Authenticated GET returns empty, reopening form blank/unconfirmed; footer close removes `view=preferences`, Escape closes. DELETE took9.9s including first-route compile; first immediate read raced in-flight deletion, later authoritative read verified empty. Command/tombstone retained, no broad cleanup.
- Learner/Creator/Admin login/browser paths verified. Creator `/ai` loads isolated history; Learner conversation fetch under Creator returns404; Creator `/admin/ai` redirects to dashboard. Learner25-minute preference preserved. Mobile375 `/ai` no horizontal overflow; broader new keyboard/fault matrix remains partial.

**Fresh LIVE accounting — closed after3 requests:** all3 GENERATE attempts SETTLED, total17,080 measured input/1,668 output; zero new UNKNOWN, zero new Apply. CPM request IDs `ed5d54f5-3b71-468a-bf99-067446d8d503` (5,203/986), `131c4066-60c7-4c52-98bf-3acbfc7e470a` (5,185/142), `440b6eb1-9c33-4caf-bdca-9d1de8713459` (6,692/540). Third turn `e2da0034-b67f-45c9-bffe-c2ce968ce5b7` **recovers exact original query2**, but its answer first calls `1 NOT IN (1,NULL)` UNKNOWN then derives FALSE in the same paragraph. **Factual FAIL, no unqualified Intelligence PASS.** Final passage-ranking fix was compiled afterward; no provider requalification per PO stop. No nominal allowance carry-over.

**Remaining gates, not silently closed:**

1. Correctness of final SQL output after actual relevant-passage packing remains unverified;10-row Intelligence still incomplete/failed. React topic switch, preference update/forget next-output, relation/external final-output deltas were not dispatched after stop. Reuse historical Coach/Analyst/native evidence; do not rerun whole journeys.
2. Full8positive/4negative real-owner retrieval matrix/citation acceptance not closed. Unit/fault matrix includes transport unavailable; real snapshots are positive read evidence, not proof of an actual owner outage. No shared Catalog/Enrichment outage was induced.
3. New recovery-state helper/service/facade regressions passed, but full refreshed-hook/browser lost-ACK/reload race needs remaining targeted fault run (no upstream/native effects). Composed selection/legacy locator without exact body intentionally remains original recovery lookup only.
4. Read503 recurred once after restart; safe read retry succeeded. Baseline10reads200 is not enough for final stability. Startup `CompanionService CLEANUP_FAILED` was logged; expiry authorization gates remain enforced at read/send, but cleanup failure cause is not diagnosed. Do not label final runtime stable acceptance complete.
5. Independent review found Admin/Profile issues that were fixed with regressions; final whole-delta independent review was interrupted when subagents hit host usage limit. Coordinator verified source/tests/browser but does not present that as a completed independent review of Tasks1–3.

**Runtime/URLs:** normal launcher `pnpm dev:agent -- --built`, latest terminal session96065, ignored log `.tmp/ai-final-handoff-runtime.log`; final AI build hashes Main `4500d870459c32479f21695bbac0d3eaeb62df873c1e2a7a21650853438aa13f`, grounding `6951a39e46c50730fed3c39f46914d97591e2db0cfa7e1945c6ffa5203beedfe`. `/ai`, `/ai?view=preferences`, `/profile`, `/admin/ai`, `/admin/system-config`, original `/research?task=…`, and `/my-roadmaps/9fc7518b-2aa0-478d-8f1b-0e9df5f2470e` remain entrypoints on `http://localhost:3000`. Use existing Development role accounts; no password/secret documented. Source/API ports3000/3001/3006/3007; final launcher health confirmation below. No commit/push/production or credential/billing changes.

**Disposition: TECHNICAL HANDOFF PARTIAL; NOT DEMO READY.** This records the PO-requested stop and useful running implementation without claiming the outstanding acceptance gates passed.

Final launcher confirmation16:48Z: Web3000/Auth3001/Learning3006/AI3007 listeners; Auth/Learning/AI `/readyz`200 and Learning/AI `/healthz`200. Auth `/healthz`404 because route absent; readiness passed separately. `/ai` browser loads, no horizontal overflow. `git diff --check` affected source paths exit0 after whitespace cleanup. Temporary source-read harness removed after recording results; ignored test/runtime logs kept for evidence. Runtime session96065 remains running. Final allowance stays stopped by explicit PO instruction.

## 5. Read-only reassessment ledger — 05/12/2026

Ba subagents GPT-6 Luna XHigh audit độc lập core/context/RAG, runtime/reliability và Admin/Profile/UI; root đối chiếu source/callers và quyết định disposition. Hai reviewer đọc lại §§1–3: không nêu thêm material implementation blocker trong plan; đã làm rõ phạm vi Quên và mức độ factual failure. Đây là **plan review**, không final source/runtime acceptance.

Findings được giữ: external-only GENERAL history mất source revalidation; scoped input còn trong automatic projection cần contract check; lost-ACK hook delta chưa đủ evidence; cleanup diagnostics thiếu cause; Admin status-read copy/KPI scope và Creator link. Hypothesis thiếu step snapshot scrub bị bác bỏ sau trace shared expiry/delete helper. Integration3/3 được mô tả đúng real DB/Redis + Kafka publish/direct handler, không full consumer proof. Không mở lại accepted native/Coach/Analyst journeys hoặc scientific qualification.

Chỉ Implementation Plan này đổi. Kiểm tra hash2.643 source/config/tài liệu ngoài plan không đổi, gồm Master Plan SHA256 `85ca5a4714c221ea9ce5112dc5fc369bb05dc1761777026a33e8f5131b214071`. Structural/local-link/UTF-8 checks áp dụng cho tài liệu; không gọi đó là product tests. Không sửa source/runtime/config/data, không build/test/DB/API/browser/LIVE/Apply. Temporary prefix dùng khi ghi UTF-8 đã xóa; §4 giữ nguyên nội dung lịch sử. **Audit/reassessment/plan refinement hoàn tất; implementation và Demo acceptance chưa thực hiện trong lượt này.**

## 6. Pre-Demo Implementation & Product Fix — 06/12/2026

Thực hiện theo chỉ đạo chuẩn bị demo (không lập plan mới, không Goal Mode, giữ nguyên các phần RAG, Domain Understanding, Selected Source, AI Profile & Memory đã PASS):

### Root causes & thay đổi chính

1. **Automatic Multi-Agent Activation & Combined Handoff (Shared V2 Study Coach)**
   - **Root cause:** `aiRunDecisionV2Schema` (`DELEGATE`) chỉ cho phép chọn một `childKind` đơn lẻ; `study-session.service.ts` `delegateFromMain()` vẫn tạo session V1 (`sources`/`ai.study.turn.v1`) thay vì Study Coach V2 (`sourcesV2`, `sessionVersion: 2`, `studyState`, `ai.study.turn.v2`); và `aiUnifiedRun` chuyển sang terminal ngay khi `JOIN_CHILD` đầu tiên chạy xong nên không hỗ trợ chuyển giao nối tiếp từ `KNOWLEDGE_ANALYST` sang `STUDY_COACH`.
   - **Fixes:**
     - `packages/types/src/unified-ai.ts`: mở rộng `aiRunDecisionV2Schema` và `childTaskBindingV1Schema` với `followUpChildKind?: 'STUDY_COACH'`, `followUpGoal?: string`, `goal?`, `handoffFromTaskId?`, `sourceArtifactId?`; `packages/types/src/learning-companion.ts`: thêm `aiTurnAgentActivitySchema` (`agentActivity` trên `companionTurnViewSchema`).
     - `services/ai-service/src/infrastructure/llm/provider-registry.ts`: thêm `normalizeNullishMainDecisionFields` cho `ai.main.decision.v2`.
     - `services/ai-service/src/learning-companion/unified-companion.service.ts`, `companion.module.ts`: chuẩn hóa system prompt 4 nhánh (Q&A trực tiếp / `KNOWLEDGE_ANALYST` / `STUDY_COACH` / kết hợp + handoff) và wire `handoffToStudyCoach`.
     - `services/ai-service/src/agent-core/child-result-join.ts`, `child-task.service.ts`: dự trữ quota follow-up, giữ `aiUnifiedRun` trạng thái `RUNNING` khi chờ handoff, tạo `aiUnifiedArtifact` rồi kích hoạt `handoffToStudyCoach` (fallback `FAILED`/`UNKNOWN` nếu handoff lỗi).
     - `services/ai-service/src/learning-companion/study-coach.ts`, `study-session.service.ts`: nâng cấp `delegateFromMain()` dùng chung pipeline Study Coach V2 với manual shortcut và nhận `analysisContext` từ Knowledge Analyst mà không yêu cầu turn lease `RUN_COMPANION` đang active.
     - `services/ai-service/src/learning-companion/companion.service.ts`, `unified-workspace.service.ts`: tổng hợp `turn.agentActivity` trực tiếp từ `aiUnifiedRun -> children(session, artifacts)`; thêm fallback `binding.goal` cho `tasks()` và lọc trùng `CHILD_TASK` trong `history()` khi đã có `STUDY_SESSION` hoặc `ARTIFACT` tương ứng (trừ khi query riêng `kind === 'CHILD_TASK'`).

2. **Inline Multi-Agent Activity UI**
   - Tạo `apps/web-client/src/components/roadmap/personal/operator/inline-agent-activity-card.tsx` và gắn vào `agent-chat-timeline.tsx`: chỉ render khi `turn.agentActivity` tồn tại từ lifecycle thực tế (giữ hỏi đáp thông thường gọn sạch), hiển thị Specialist, mục tiêu, trạng thái, pill chuyển giao, preview/CTA artifact & Study Coach (chỉ bật nút `"Mở phiên ôn tập"` khi session `ACTIVE`/`COMPLETED`), kèm polling cập nhật in-place 2s–4s trong `use-companion-session.ts` để người dùng vẫn trò chuyện song song khi chạy nền và tự đồng bộ lịch sử/Task Management.

3. **Sửa UI Flickering, Composer & Draft Persistence**
   - **Root causes:** (a) `agent-workspace.tsx` gắn `key={JSON.stringify([actorId, navigation.mount])}` lên container chính làm remount toàn bộ subtree; (b) mở AI Profile gọi `setPrefsLoading(true)` và trigger effect loop qua object `profileView`; (c) mở Source Picker remount theo `contextEpoch` và không cache `"My Roadmap"`; (d) gửi tin nhắn bị race `submitEditVersion` khiến `workspaceDraft.clear(...)` hủy bỏ vì `editVersion` stale nên khôi phục lại tin vừa gửi khi reload; (e) gọi legacy `/delegations` trên turn `UNIFIED_V1` khi `conversation` chưa load xong gây console 503.
   - **Fixes:** đổi key thành `key={actorId ?? 'guest'}`; ổn định refs/cache trong `agent-workspace.tsx` và `companion-context-picker.tsx`; chỉ gọi `/delegations` sau khi `companion.conversation?.conversationId === companion.conversationId` và không phải `UNIFIED_V1` thuần; cập nhật `agent-workspace-draft-status.tsx` (ẩn banner `"Đang/Đã lưu bản nháp trong NexEdu"`, chỉ hiện lỗi/conflict); sửa `companion-workspace-helpers.ts`, `use-agent-workspace-draft.ts`, `use-companion-session.ts` để chỉ coi text chưa gửi / `pendingSubmit` là draft và clear dứt điểm sau khi gửi thành công; bỏ `/create-roadmap` khỏi placeholder, timeline và popup slash menu trong `agent-chat-composer.tsx`, `agent-chat-timeline.tsx`, `agent-workspace.tsx`.

### Kiểm chứng sau chỉnh sửa

- **Unit/Contract tests & Builds:**
  - `pnpm.cmd --filter @lms/types exec vitest run test/unified-ai.test.ts test/learning-companion.test.ts` (2 files, 44/44 PASS) và `@lms/types build` PASS.
  - `pnpm.cmd --filter @lms/ai-service build` (exit 0) và `pnpm.cmd --filter @lms/ai-service exec vitest run test/unified-ai/`: 8 files passed, 1 opt-in DB integration file skipped (`child-lifecycle.integration.test.ts`), 124 tests passed.
  - `pnpm.cmd --filter web-client exec tsc --noEmit` (exit 0); `pnpm.cmd --filter web-client exec vitest run src/components/roadmap/personal/operator/`: 23 files passed, 197/197 tests passed; `pnpm.cmd --filter web-client build` (exit 0, 87 static pages).
- **LIVE Browser & Runtime Verification (`http://localhost:3000/ai`, runtime biên dịch `dev-services.mjs --built` + `web-client start`):**
  - Readiness: `http://localhost:3001/readyz`, `3006/readyz`, `3007/readyz`, `http://localhost:3000/ai` đều `200`.
  - Playwright MCP (tài khoản `learner@nexedu.test`, provider `deepseek-v4.1-flash` / `openai/gpt-oss-120b`): kiểm chứng hội thoại Q&A thường (`0bb3b8eb-63d8-4dbb-a471-eb9b32c4c1b2` — 0 Multi-Agent card, draft clear cả sau reload), phân tích + chat song song (`artifact=805fb92e-1a3f-49c2-9ba2-e69777226bc3`), Study Coach tự động + shortcut `"Ôn tập"` V2 (`session=a26a90f2-8b20-49df-9528-7d24377890`), luồng kết hợp Analyst → Study Coach (`2be4a513-0f4e-4f2e-8eb4-3ed8ec40bbb9` — đủ badge chuyển giao và 2 CTA), Roadmap preview (`d050b7e3-4d52-4b5e-aef6-36da3fc049be`).
  - Lần chạy Playwright cuối sau bản vá cuối: mở AI Profile & Source Picker 2 lần giữ nguyên DOM node (`sameSidebarNode: true`, `sameComposerNode: true`, `secondOpenHasLoading: false`, `pickerHasLoading: false`), sidebar không còn trùng `CHILD_TASK` (`Ôn tập · Trợ lý học tập` / `Phân tích kiến thức`), mobile `375x812` không overflow (`scrollWidth: 375`), và `browser_console_messages` ghi nhận `0 errors, 0 warnings`. Runtime mới nhất đang chạy sẵn trên `/ai`.
