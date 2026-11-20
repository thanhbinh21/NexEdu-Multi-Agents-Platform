# Agent 1 v1 — Manual test và nghiệm thu PO

## Latest Unified Workspace Redesign — PO manual test handoff · 20/11/2026

**`IMPLEMENTATION COMPLETE — LIVE/OWNER VALIDATION PENDING`.** Hoàn tất triển khai toàn bộ Unified AI Workspace (`W1–W3`), Independent Code & Security Review (đã vá sạch 9 findings `[P1]–[P3]`), và Gate 2 `SAFE_OFF` real-stack verification qua `pnpm dev:agent` (`web-client` 13/13 files 100/100 PASS + `tsc` exit 0 + `next build` exit 0; `@lms/ai-service` builds/tests PASS; `@lms/learning-service` 75/75 agent tests PASS; `development-startup-safety.test.ts` 16/16 PASS; Playwright MCP `1440×900` & `390×844` `0` console errors; `agent-unified-workspace.spec.ts` `2/2` PASS).

**Cách dùng Development (`pnpm dev:agent`):**
1. Đảm bảo Docker (`nexedu-kong-1`, `nexedu-kafka-1`, `nexedu-catalog-postgres-1`) đang healthy.
2. Chạy `pnpm dev:agent` tại repo root (dùng `.agent-dev-profile.local.json`, khởi động đúng subset Auth/Catalog/Learning/AI/Web-client, độc lập với Payment/Notification/Media).
3. Mở `http://localhost:3000/my-roadmaps/operator` (một workspace thống nhất, không còn 2 tab Hỏi đáp / Lập lộ trình). Profile mặc định kiểm chứng vừa chạy đang ở **`SAFE_OFF`** (xem history, giữ draft, `/` command menu, responsive UI và khôi phục `UNKNOWN` ngay được; các case LIVE P01–P05 chỉ chạy khi PO cấp `INFERENCE_READY` / `CREATE_AUTHORIZED` profile hợp lệ trong `.agent-dev-profile.local.json`).

| Case | Đường dẫn & Kịch bản | Thao tác PO | Kỳ vọng PASS |
|---|---|---|---|
| **U01 — Unified Layout & Viewport (`SAFE_OFF` ngay)** | `http://localhost:3000/my-roadmaps/operator` ở desktop `1440×900` & mobile `390×844` / `320px`. | Kiểm thanh bên 3 nhóm (**Hội thoại**, **Lộ trình đang làm**, **Bản nháp đang giữ**), composer đáy, mở/đóng sidebar mobile (`Escape`), kiểm tra không còn 2 tab cũ. | Composer cố định trong viewport không tràn ngang/dọc; `0` lỗi console; availability strip hiển thị trung thực. |
| **U02 — `/` Command Menu & Single-Sheet Consent (`SAFE_OFF` / `INFERENCE_READY`)** | Gõ `/` vào composer, dùng `ArrowDown`/`ArrowUp`/`Enter`/`Escape`, chọn `/create-roadmap` hoặc nút **Tạo lộ trình**. | Xác nhận `Enter` chỉ chọn lệnh không tự gửi; `Escape` đóng menu giữ text; khi gửi tin đầu ở conversation mới, xem combined consent sheet. | Gộp 1 bước consent cho hỏi đáp & lập lộ trình (riêng ảnh giữ tách biệt), không dialog chồng dialog. |
| **U03 — Grounded Q&A & Context Switch (`INFERENCE_READY` cần grant)** | Hỏi 2 phần SQL → follow-up `"Giải thích phần thứ hai."` → chọn nguồn SQL rồi Python → bỏ nguồn hỏi kiến thức chung HTTP 404. | Đối chiếu citations `[1]`, nguồn hỗ trợ bên dưới và đảm bảo bỏ nguồn xong không rò source SQL/Python. | Citations dẫn đúng tài liệu, không raw UUID trong prose, chuyển/bỏ nguồn sạch sẽ. |
| **U04 — `/create-roadmap` Inline Workflow (`INFERENCE_READY` cần grant)** | Gõ `/create-roadmap Học SQL từ đầu`, gửi trong chat; trả lời clarification qua composer; thử chỉnh tên, thêm/bỏ/đổi thứ tự Skill (`1–3`) và góp ý hội thoại. | Kiểm `RoadmapWorkflowCard` ngay trong timeline, `PersonalRoadmapGraph`, dirty-edit guard (sửa tay xong phải lưu hoặc bỏ trước khi xác nhận/nhắn tiếp). | Tạo đúng 1 task gắn conversation; không raw Skill IDs khi thiếu catalog; Apply tắt thì nút Xác nhận khóa rõ lý do. |
| **U05 — Native Owner CREATE (`CREATE_AUTHORIZED` riêng)** | Mở task đã có proposal `WAITING_CONFIRMATION` dưới profile `CREATE_AUTHORIZED`. | Bấm nút **Xác nhận và lưu lộ trình** ngay trên inline card; thử double-click / reload. | Tạo duy nhất 1 My Roadmap (`/my-roadmaps/:id`), trả receipt + nút **Mở My Roadmap** & **Lưu trữ lộ trình đã tạo**. |
| **U06 — Draft CAS, Deep Link & Actor Isolation (`SAFE_OFF` ngay)** | Gõ nháp không gửi → đợi chỉ báo `Đã lưu bản nháp trong NexEdu` → reload; mở deep link `?conversation=<khác>`/`?task=<khác>`; đổi account B mở link account A. | Kiểm tra draft gốc không bị ghi đè khi chưa gõ mới; account B không thấy lịch sử/draft/task của account A. | Giữ đúng 2 slot CAS; deep link không tự overwrite; cô lập actor 100%. |
| **U07 — Owned Roadmap Edit & Archive (`SAFE_OFF` / `CREATE_AUTHORIZED`)** | Nút **Sửa My Roadmap** trên top bar → chọn My Roadmap active → thử Rename / Remove / Reorder (hoặc assisted). | Xem preview `EditPreview` (diff Trước/Sau) trong timeline; kiểm `Hủy đề xuất` hoặc xác nhận nếu có quyền. | Không lưu trước khi xác nhận; không lộ raw `placementId`. |
| **U08 — Safe-Off, Error & Lookup-Only `UNKNOWN` Recovery (`SAFE_OFF` ngay)** | Kiểm trạng thái Safe-Off và mở conversation/task `UNKNOWN` lịch sử (`?conversation=f297e94c-...` với fixture sở hữu). | Tải lại trang, kiểm nút `Kiểm tra trạng thái lại` / `Tiếp tục kiểm tra an toàn`. | Tiếng Việt tự nhiên, không lộ `Gemini`/`OpenRouter`/`HOLD`/env/stack trace; `UNKNOWN` không tự gửi lại. |

## Historical §20.12 — PO manual test handoff · 20/11/2026

**`CORE IMPLEMENTATION COMPLETE — PENDING PO MANUAL VALIDATION`.** Final independent review PASS core scope sau sửa một lỗi quick-prompt draft Companion: chọn gợi ý trong empty conversation deep link nay đánh dấu edited để autosave hoạt động. RED1→GREEN49/49, Web typecheck/build exit0; không mở lại campaign D1/D2. Runtime Web/Auth/Catalog/Learning/AI và Kong/Kafka/Postgres đang RUNNING; readiness200, Web200, dispatch OFF/Apply OFF. Payment initial startup FAILED, Notification schema drift, Media dừng cùng full manager; không claim whole stack healthy. Health/guards/commands và review tại [§20.12](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2012-final-review-và-po-manual-runtime-handoff--2026-11-20). Các kết quả §20.11/§20.10 bên dưới là snapshots lịch sử, không bị ghi đè.

**Cách dùng:** mở `http://localhost:3000` trên chính máy Development của PO, đăng nhập tài khoản Learner ACTIVE/email verified hiện có. Dùng mật khẩu Development đã lưu riêng; không đưa password/token vào báo cáo, console hoặc ảnh chụp. Account A/B là hai tài khoản Learner khác nhau; có thể dùng hai browser profiles. Không seed/reset accounts chỉ để làm checklist. Chưa có finite LIVE grant mới nên **Safe-Off**: xem history, draft, đổi session và disabled/error UX được ngay; câu trả lời AI mới, clarification/preview/refinement mới phải đợi phiên LIVE được cấp phép. Nếu chưa có dữ liệu phù hợp, ghi **NOT RUN**, không tạo dữ liệu thay thế bằng SQL hoặc coi là FAIL implementation.

| Case / mode | URL và dữ liệu mẫu | Thao tác PO | Kết quả kỳ vọng và PASS / FAIL |
|---|---|---|---|
| **P01 — General Q&A, nhiều lượt · LIVE cần grant mới** | `http://localhost:3000/my-roadmaps/operator?mode=COMPANION`; “Giải thích HTTP request và response, trình bày đúng hai phần đánh số.” → “Giải thích phần thứ hai.” → “Cho ví dụ thực tế.” | Không chọn context; gửi lần lượt và đọc actual answers, reload cuối lượt. | **PASS:** referent phần hai đúng response, ví dụ tiếp nối đúng chủ đề, history đọc lại đúng; không fabricated citation. **FAIL:** quên/sai referent, đổi chủ đề hoặc mất kết quả đã lưu. Chưa có grant: **NOT RUN**; không bấm gửi để thử provider. |
| **P02 — Grounding SQL/Python và citations · LIVE cần grant mới** | URL Companion ở P01; context picker chọn public Skill **SQL**, sau đó **Python**. SQL: “Giải thích SELECT/WHERE và JOIN thành hai phần rõ ràng.” Python: “Giải thích if/else và vòng lặp từ nguồn đã chọn.” | Kiểm context chip, gửi câu hỏi; mở từng citation/source link để đối chiếu đoạn nguồn và claim. | **PASS:** grounded answers phù hợp context, citation dẫn đúng nguồn hỗ trợ claim, không raw UUID/ref trong prose; không lấy related links làm supporting citations. **FAIL:** citation không hỗ trợ claim, nhầm SQL/Python hoặc export nguồn không có quyền. |
| **P03 — Switch/remove context · LIVE cần grant mới** | Cùng conversation P02: SQL → Python → xóa context chip; hỏi “HTTP status 404 có nghĩa gì?” sau khi bỏ nguồn. | Đọc answer/source list mỗi lượt, reload sau lượt GENERAL. | **PASS:** Python không dùng supportingSources/citationRefs SQL; lượt cuối GENERAL không mang supportingSources/citationRefs SQL/Python hoặc nội dung riêng của context cũ. **FAIL:** stale source/citation/context leak. GENERAL có thể có related resources độc lập; phân biệt với supporting sources. |
| **P04 — Operator clarification và canonical Skills · LIVE cần grant mới** | `http://localhost:3000/my-roadmaps/operator?mode=OPERATOR`; “Tôi muốn học công nghệ để đổi việc nhưng chưa biết bắt đầu từ đâu.” Sau câu hỏi làm rõ: “Tôi mới bắt đầu, muốn phân tích dữ liệu bán hàng, học SQL và Python, 5 giờ mỗi tuần.” | Trả lời clarification; đối chiếu Skills với catalog và đọc preview. Không xác nhận CREATE. | **PASS:** làm rõ thông tin cần thiết, đề xuất canonical Skills có thật, preview phản ánh mục tiêu/constraints trong khả năng v1; không báo đã tạo roadmap. **FAIL:** bịa Skill, sai actor/target hoặc tạo native effect. Whole-Skill v1 không cam kết lịch học/từng Item cá nhân hóa. |
| **P05 — Manual + conversational refinement · LIVE cần grant mới** | Task mới từ P04; URL `http://localhost:3000/my-roadmaps/operator?mode=OPERATOR&task=<task-id-của-PO>`; title “Lộ trình phân tích dữ liệu”; thay Skill bằng mục catalog, đổi thứ tự; góp ý “Ưu tiên ví dụ doanh thu tháng, chỉ còn 3 giờ mỗi tuần, giữ các kỹ năng đã chọn.” | Sửa tiêu đề/Skills/thứ tự qua controls hiện có, xem preview; góp ý hội thoại rồi đối chiếu revision/constraints và preview mới. | **PASS:** không mất chỉnh sửa, rename đơn thuần không tự thay Skills, thứ tự đúng; preview/revision đổi nhất quán, bản stale không được Apply. **FAIL:** mất draft/constraints hoặc nhầm proposal. Apply OFF: không native CREATE; controls sửa proposal có thể disabled ở Safe-Off nên không ép chạy case này. |
| **P06 — Draft, reload, deep link, đổi mode/session · SAFE-OFF được ngay** | URL Operator ở P04; gõ nhưng **không gửi** “PO draft — học SQL trong 3 giờ mỗi tuần”. Dùng deep link task/conversation khác thuộc chính account nếu còn payload. | Đợi chỉ báo draft đã lưu, reload; đổi mode rồi quay lại. Mở deep link khác mà không sửa, quay về draft; logout/login lại cùng actor. Với empty Companion B có sẵn và draft A, click gợi ý “Java là gì?” rồi đổi mode/reload, không gửi. | **PASS:** draft đã xác nhận lưu được khôi phục; mở deep link không tự ghi đè draft khác; chọn quick prompt được tính là local edit và có save/unsaved status đúng; đổi mode có save/status rõ; session cũ không gửi autosave muộn vào actor mới. **FAIL:** draft đã lưu mất/ghi đè không có thao tác hoặc trạng thái save giả. Thiếu deep link/empty B còn hiệu lực hoặc control disabled: phần đó **NOT RUN**. |
| **P07 — Actor isolation · SAFE-OFF được ngay** | `http://localhost:3000/my-roadmaps/operator`; account A có draft/history; account B mở exact deep link của A lấy từ address bar. | A logout; B login, kiểm draft/history/list và mở link A. Quay lại A. | **PASS:** B không thấy text/draft/source/history A; link từ chối an toàn hoặc không tìm thấy, không lộ payload; A giữ dữ liệu của mình. **FAIL:** bất kỳ dữ liệu A xuất hiện cho B. Dùng tài khoản Development hiện có, không sửa role/quyền để vượt guard. |
| **P08 — Safe-Off/error/UNKNOWN và read-only recovery · SAFE-OFF được ngay** | Operator/Companion URLs trên. Chỉ account fixture sở hữu mới đọc D2: `http://localhost:3000/my-roadmaps/operator?conversation=f297e94c-ac82-409c-8eb1-f31b73442e85` (account `wp5-fallback-429-v1@nexedu.test`). | Kiểm trạng thái unavailable an toàn, đường học/tạo thủ công; nếu đăng nhập đúng fixture và payload còn giữ thì mở UNKNOWN, reload hoặc dùng lookup-only status control khi UI cung cấp. Không retry/gửi lại/tạo replacement/recover mutation cho historical task. | **PASS:** lỗi tiếng Việt, không raw provider/stack/secret; UNKNOWN không bị biến thành COMPLETED/zero-usage và không tự gửi inference/native effect sau reload. **FAIL:** false success, lộ diagnostics nhạy cảm hoặc automatic replay. Payload hết retention/không có fixture login: UNKNOWN portion **NOT RUN**, giữ journal/fence. Không cố gây429/UNKNOWN/HOLD. |

**Điều kiện LIVE cho P01–P05:** PO cần finite authorization mới với actor/cases/nguồn & export consent, Gemini project/model/profile/terms đã duyệt, start/expiry, physical COUNT+GENERATE/tool calls, input/output/cost caps, concurrency và stop rules; bind bằng manifest/guard/meter hiện có trước dispatch và cấu hình execution role đúng. Không reuse D1/D2 STOP grants. OpenRouter vẫn giữ last-known UNKNOWN/account HOLD; `qualified=true` trong local config không chứng minh account healthy. Chỉ bật backup sau eligible account và quyền/consent/export hợp lệ, không bypass/reconcile tay. **Owner Apply OFF, không Native CREATE grant; Production SAFE-OFF.**

## Latest §20.11 — Core finalization và PO manual validation · 20/11/2026

**`CORE IMPLEMENTATION COMPLETE — PENDING PO MANUAL VALIDATION`.** PO đã chuyển mục tiêu sang bàn giao core; không tiếp tục Codex LIVE/browser campaign. Source review và independent final code review không phát hiện confirmed core blocker; kết quả tại [§20.11](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2011-core-finalization--gemini-primary--openrouter-fallback--2026-11-20). Không đổi production code/test/config trong lượt này; reused §20.10 **245/245 affected AI tests**, build/typecheck exit0 và §20.9 evidence, với fresh source/runtime hash comparison **5/5 unchanged** và `git diff --check` exit0. Đây không phải LIVE E2E hoặc PO acceptance PASS.

PO kiểm trải nghiệm chính trong phiên Development được phép:

1. Companion Q&A; câu trả lời hai phần rồi hỏi **“Giải thích phần thứ hai.”**; SQL→Python→bỏ nguồn, đối chiếu GENERAL và citations không lẫn nguồn cũ.
2. Operator mục tiêu mơ hồ→clarification→chọn canonical Skills→preview; sửa tên/Skill và góp ý hội thoại, kiểm constraints và proposal revision.
3. Reload, mở deep link khi còn draft khác, chuyển chế độ/account; kiểm draft không mất và không lộ lịch sử actor khác. UNKNOWN phải hiển thị rõ, không tự gửi lại.
4. Backup chỉ kiểm khi account eligible và phiên có quyền phù hợp; current last-known OpenRouter HOLD/UNKNOWN **chưa được đối soát**, không ép retry. Với **Apply OFF**, CREATE phải bị chặn; native CREATE cần quyền Owner riêng.

T2.2/T3.3/full fallback LIVE còn là **verification gaps**, không tự chứng minh thiếu implementation. Provider429/quota/HOLD thuộc vận hành; latency, UX/a11y polish và qualification summary discrepancy deferred. Production SAFE-OFF, không LIVE E2E/account-healthy/READY/PO-accepted claim. §20.10 bên dưới giữ nguyên failed/partial samples và accounting lịch sử.

## Historical §20.10 — D1/D2 đã chạy · 20/11/2026 · PARTIAL/BLOCKED

**Chưa `READY FOR PO ACCEPTANCE — ISOLATED DEVELOPMENT`; chưa PO ACCEPTED/CLOSED.** PO đã duyệt D1/D2, cả hai đã kết thúc; không tái dùng allowance còn dư. [Checkpoint §20.10](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2010-execution-checkpoint--po-approved-d1d2-final-live-verification--2026-11-20) là disposition mới nhất; các đoạn §20.9/§20.8 bên dưới giữ provenance của thời điểm trước.

| Gate | Kết quả thực tế |
|---|---|
| **D1 `PARTIAL/STOP`** | **1/4 turns, 2/8 calls** (1 COUNT +1 GENERATE Gemini thật), `1,202/455` generation tokens, `3 µUSD` settled, no UNKNOWN. Turn đầu grounded hai phần SELECT/WHERE/NULL và JOIN/grain, hai citations được passages SQL hỗ trợ. Test UI cắt Markdown sai tại literal `\\n`, dù UI hiển thị đúng; run đã shutdown, không dispatch lại. Assertion đã sửa và kiểm trên provider-OFF readback. |
| **T2.2** | Chỉ có tiền đề hai phần. Follow-up nguyên văn **“Giải thích phần thứ hai.” NOT RUN**, không ordinal PASS. |
| **T3.3** | SQL→Python→remove context→GENERAL **NOT RUN**; chưa có fresh proof absence của stale SQL/Python supportingSources/citationRefs/context. |
| **D2 `STOP`** | **1 turn, 3/4 accounted slots** (1 Gemini COUNT thật +1 Gemini GENERATE fault sau marker/zero GENERATE HTTP +1 OpenRouter GENERATE thật). Gemini source request giữ UNKNOWN/cooldown/reservation, claim một backup workflow với valid consent/GENERAL export/lineage. **OpenRouter thật trả429**, backup/turn UNKNOWN, account HOLD, **không answer**; không retry/replay/đổi key. |
| **Usage D2** | COUNT đo `507` tokens; generation input/output **UNKNOWN**, `3,862/6,000` tokens reserved; `4 µUSD` Gemini reservation, OpenRouter observed cost `null`, không settled-zero claim. Gemini429 là fault, không phải Google429 quan sát thật. DB + BUDGET_SNAPSHOT xác nhận3 calls; failed-stage CASE_SUMMARY ghi0 là discrepancy, không dùng làm evidence accounting. |
| **Readback/UI** | Provider-OFF authenticated Playwright **1/1 PASS**, zero inference submissions/pageErrors: D1 hai phần + source link + reload/no UUID; D2 UNKNOWN/no-result + reload. Không nâng failed LIVE result thành PASS. |

D1 đọc tại [conversation](http://localhost:3000/my-roadmaps/operator?conversation=0d7e4581-4176-4660-89fe-689b02880e80); D2 tại [conversation UNKNOWN](http://localhost:3000/my-roadmaps/operator?conversation=f297e94c-ac82-409c-8eb1-f31b73442e85). Các URL cần runtime Development và đúng fixture actor; owner provider processes đã dừng. [Evidence](../../.tmp/agent1-rs/final-d1-d2/) giữ manifest, actual answers/passages, consent, request/attempt journals, budget snapshot, authenticated histories và UI text. Guarded postflight xác nhận `23` historical UNKNOWN nguyên trạng, total `25` với hai D2 mới; historical draft revision8 giữ nguyên, không Owner effect.

Small root-cause fix trước D2: explicit Gemini `429/UNKNOWN` nay giữ request UNKNOWN thay vì FAILED ở COUNT/GENERATE; known/SENT429 giữ hành vi cũ. **RED2 → GREEN245/245 (6 files, zero skipped)**, AI typecheck/build exit0. TC-1/TC-2 giữ source/offline PASS; **TC-3 PARTIAL/BLOCKED**. TL-001/003/004/005/008 fixed trong phạm vi evidence; TL-002 source fix + one-way live switch verified nhưng backup completion blocked; TL-006 historical accepted/untouched; TL-007 partial; TL-009 deferred; TL-010 accepted; TL-011 partial fixed. Review cuối và các hạn chế chi tiết theo §20.10; không làm lại baseline đã PASS.

Tiếp theo cần finite PO grant mới cho remaining D1 cases. D2 giữ HOLD/UNKNOWN cho tới original-account reconciliation theo authority và xác minh đủ điều kiện trước grant mới; không refund/reset/rotate để né HOLD. Production/S1–S3, full accessibility và human validation vẫn riêng.

## Post Tech Lead §20 — 19/11/2026 · PARTIAL/BLOCKED, chưa PO acceptance

**Cập nhật §20.9 (Non-LIVE Closure, Preflight, Safe-Off Playwright & Final Review):**
- **Đã hoàn tất mọi điều kiện trước LIVE:** audit credential trace (`0` matches trong `.tmp/agent1-rs/section20-targeted-live/` & `.tmp/agent1-browser-live/`; đường auth `@playwright/test` đọc `E2E_PASSWORD` trong Node memory với `trace/screenshot/video: 'off'`); xác minh Node `v24.11.1` qua `3/3` process/IPC tests (`corpus.test.ts` `31/31`, `stage-protocol.test.ts` `12/12`); đóng gap `COMPANION_ONLY` lane enforcement ở `browser-live-session.ts` & `AiCapabilityService`; thêm fault injection `GEMINI_429_SENT_UNKNOWN`; guarded preflight DB/Kong/loopback (`loopback3006/3007=true`, negative ingress `401/403/404`, Docker healthy, `APPLY=false`); vá thêm edge case `TL-003` (`hasSavedDraft`).
- **Safe-Off Real-Stack Playwright (`5/5 PASS`, `1.3m`, `PW_EXIT: 0`):** verify UI thực qua `web-client:3000` + `auth/catalog/learning/ai` (`AI_PROVIDER_DISPATCH_ENABLED=false`, `ALLOW_APPLY=false`) cho mixed context, `TL-004` ẩn raw UUID & `Chưa xác định được kết quả` (desktop `1280x800` + mobile `375x812` + `Tab` focus), Safe-Off Companion, actor isolation và `TL-003` deep-link draft preservation. Follow-up independent review (`7e4bc657`): **`No findings.`** (bao gồm xác nhận đóng R05 `[P3]`).
- **Còn chờ PO cấp phép LIVE (`D1` / `D2`, không dùng lại `47c35632-...`):** `T2.2` ordinal referent, `T3.3` `GENERAL`/no-Python-leak (`Envelope D1`) và `Gemini 429 -> OpenRouter` fallback qua fault injection (`Envelope D2`), do `WP-6B` `result` payloads trong DB đã `null` (TTL) và không tự ý dispatch LIVE khi chưa có envelope mới. Chi tiết full suite Verification & thông số `D1`/`D2` xem [§20.9](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#209-execution-checkpoint--non-live-closure-preflight-safe-off-browser-ux--final-review--2026-11-19).

**Cập nhật §20.8 (V1 Final Targeted Fixes — Phương án A: Gemini Primary + OpenRouter Fallback):** Đã hoàn tất sửa các defect còn mở từ [Tech Lead Final Review](AGENT-1-V1-TECH-LEAD-FINAL-REVIEW.md) (`TL-001` HTTP 404 mapping + regression coverage; `TL-002` Gemini 429 cooldown/diagnostic -> OpenRouter fallback ở cả Companion và Operator; `TL-003` deep-link autosave clobber; `TL-004` raw inline `[uuid]` & raw Skill/sourceRef IDs trên UI; `TL-005` `OperatorTaskService.recover()` sau fallback ở cả Path-1 R05 và Path-2 PARTIAL; `TL-008` 3/3 WP-R4 contract drift trong `corpus.test.ts`; `TL-011` nhãn `UNKNOWN` trong `operatorStatusLabels`). Chi tiết kết quả offline tests (`328` AI affected, `103` Web, `125` Learning, `57` Types, `29/31` `corpus.test.ts` tách riêng 2 lỗi IPC/Node-v20 Windows), build/typecheck và independent review nằm tại [§20.8](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#208-execution-checkpoint--v1-final-targeted-fixes-tl-001tl-011--2026-11-19). **Chưa có LIVE/browser acceptance mới sau bản vá**; TC-3 giữ STOP/BLOCKED cho tới khi xử lý non-echo auth và có finite PO envelope mới.

Source corrections TC-1 và offline collector TC-2 đã thực hiện; [§20.7 execution checkpoint](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#207-execution-checkpoint--resumed-implement--2026-11-19) ghi 566 focused unit/isolated-fixture tests, AI typecheck/build và Web typecheck exit0. Các tests không thay real-provider/business acceptance. Independent code review tìm USD projection và malformed-journal gaps; cả hai đã RED→GREEN. Không thay source UI/Owner/recipe, schema, credentials hoặc production.

**TC-3 PARTIAL / LIVE STOP:** PO đã duyệt envelope `47c35632-c68e-4657-8042-75bd1a89d1f8` (4 Companion turns,8 calls,100µUSD, concurrency1). Startup đã bind lúc **09:19:40.904Z**, trong cửa sổ09:18:57.115Z–10:03:57.115Z; binding file được giữ nguyên. Sau đó browser fill tool echo credential fixture vào internal tool trace trước login submit. Đã đóng trang, dừng đúng hai owner services của run và root Web process; không lặp lại credential, không rotate/reset/delete audit history. Audit không thấy NexEdu Gemini/OpenRouter request nào; credential exposure ở internal browser tool trace vẫn là sự cố của lượt thử. Không tiếp tục/rebind/reuse allowance sau privacy STOP, kể cả chưa gửi provider call. Zero provider calls initiated by runner; durable counters được đối chiếu riêng trong checkpoint, không suy từ HTTP200.

| Rubric | Disposition hiện tại |
|---|---|
| T1 Q&A/follow-up | Reuse raw §18 T1 explanation/LEFT JOIN và WP6 completion; không chạy LIVE mới. |
| T2 ordinal/citation correctness | **NOT RUN trong run mới**, vẫn thiếu real ordinal proof. Không đổi explicit SQL/JOIN follow-up thành ordinal PASS. |
| T3 SQL→Python→GENERAL | SQL/Python grounding reuse, clear/switch/revocation packet unit PASS; fresh GENERAL/no stale citations **NOT RUN**. |
| T4 rename/replace | Reuse T4-fix SQL→SQL→Python, stale409/CANCELLED; current requirements/tools regressions PASS, không current LIVE mới. |
| T5 refine→CREATE | Reuse historical clarify/no-repeat feedback và WP6C COMMITTED/receipt/readback, duplicate202/count1. Không CREATE/replay mới; combined current semantic proof vẫn có giới hạn. |
| UX | Fresh guest smoke: desktop1280x800/mobile390x844, mode switch/Tab focus/no horizontal overflow/login-required gate. Authenticated draft/reload/session flows chỉ reuse historical evidence, chưa fresh acceptance. |

Root đã chạy lại guarded read-only [actor/window audit](../../.tmp/agent1-rs/section20-targeted-live/count-actor-window.mjs), exit0: **0 requests/0 attempts** cho bound actor/Companion capability từ09:19:40.904Z đến09:22:25.521Z; tính cả attempts của parent request cũ. [Status](../../.tmp/agent1-rs/section20-targeted-live/status.json) đã sửa đúng BOUND_THEN_STOPPED. 0/4 turns started/admitted, không có functional/latency sample mới. Independent evidence review lưu ý manifest có `operator` object do schema hiện có yêu cầu; không có PO grant/runner call cho Operator, nhưng Companion-only dispatch enforcement chưa được artifacts chứng minh. Lượt sau cần reconcile bằng lane allowlist/negative pre-dispatch checks; không sửa hoặc tái sử dụng manifest đã STOP.

Khi có task tiếp tục: dùng đường auth hiện có đọc development credentials từ ENV và giữ trong process memory, không đưa giá trị vào tool arguments/result hoặc logs; xác minh private log behavior trước login. Cần **approval/bind mới** cho đúng remaining cases sau STOP, current isolation/consent/export/capacity guards và Apply=false. Không yêu cầu thêm CREATE khi Owner boundary không đổi. Không ký PO acceptance hoặc gọi READY FOR PO ACCEPTANCE khi T2/T3 core gaps còn mở. Full accessibility/human learning effectiveness và Production/S1–S3 vẫn là gates riêng. Historical §19 bên dưới giữ nguyên.

## Phiên kiểm tra §19 (Post-Fix Bounded Stable MVP · Development) · 19/11/2026

Các hành trình post-fix T1–T5 (Envelope B) và Native Owner CREATE T5 (Envelope C) đã hoàn tất end-to-end với tài khoản fixture xác minh `wp6-mvp-v1@nexedu.test` (`nexedu-scenario-a3d265fc1476f3fabf7a99c2c71627aa`), bảo toàn nguyên vẹn toàn bộ mẫu lịch sử §18 (`8ebec289-...` và `UNKNOWN`s lịch sử). Sau nghiệm thu, `NEXEDU_OPERATOR_ALLOW_APPLY=false` đã được khôi phục trên cả `learning-service/.env` và `ai-service/.env`, trong khi `NEXEDU_OPENROUTER_QUALIFIED=true` và `NEXEDU_INFERENCE_FALLBACK_ENABLED=true` đã qualify trong `ai-service/.env`.

- **Đọc lại T1 (General Q&A + Follow-up):** [T1 conversation](http://localhost:3000/my-roadmaps/operator?conversation=d1bcff96-7c63-4be8-9dab-50935fe4a7a0) (`2` lượt `GEMINI`, `COMPLETED`).
- **Đọc lại T2 (Grounded SQL + Citations + Referent):** [T2 conversation](http://localhost:3000/my-roadmaps/operator?conversation=f871213a-b7ac-4221-a640-f1dd5c25de9d) (`2` lượt `GEMINI`, citation `/roadmaps/sql`).
- **Đọc lại T3 (Context Switch SQL → Python → Remove):** [T3 conversation](http://localhost:3000/my-roadmaps/operator?conversation=a8fd5242-4175-4bd3-b493-7d9ed03b0fa9) (`3` lượt `GEMINI`, lượt 3 `GENERAL` không rò SQL/Python).
- **Đọc lại T4 (Operator Regression Cancel):** [T4 task](http://localhost:3000/my-roadmaps/operator?view=tasks&task=1cf13710-777e-8f7f-b3ff-407f3cf06326) (`roadmap.nodejs`, đã hủy sạch no-effect).
- **Đọc lại T5 + My Roadmap Đã Lưu:** [T5 task COMPLETED](http://localhost:3000/my-roadmaps/operator?view=tasks&task=0fb3c390-0a60-87f5-b258-882508430db1) (proposal rev 3 -> `COMMITTED`, `native_receipt_ref: 454a394e-93c0-8b3a-9438-187208959639`) → [My Roadmap: NexEdu V1 — Báo cáo bán hàng](http://localhost:3000/my-roadmaps/38436ed5-6eed-4ce8-a4a8-faf6718484ee) (`7` canonical SQL items, `1` roadmap duy nhất sau duplicate confirm replay).

## Phiên kiểm tra §18 · 18/11/2026

Mở [Trợ lý AI](http://localhost:3000/my-roadmaps/operator) bằng tài khoản Student Development. Các phiên LIVE kỹ thuật đã đóng. Rubric và kết quả nằm ở [§18.5](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#185-verification--measurable-acceptance-plan) và [§18.9](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#189-tiếp-tục-live-và-sửa-lỗi-tại-development--2026-11-18).

1. Từ **Hỏi đáp**, chọn **Lập lộ trình** rồi quay lại. Kiểm tra mode và liên kết đã chọn bằng bàn phím hoặc trên điện thoại. Chờ báo đã lưu bản nháp trước khi tải lại hoặc mở cửa sổ mới.
2. Dùng hai tab của cùng tài khoản để chỉnh cùng bản nháp. Kiểm tra tab có revision cũ giữ phần đang gõ và đưa ra lựa chọn khi nhận xung đột. Khi đổi tài khoản, kiểm tra nội dung và yêu cầu của tài khoản trước biến mất.
3. Chọn Skill công khai, xem lại mục tiêu và nguồn trước khi chuyển sang **Lập lộ trình**. Handoff tạo draft. Khi BUSY hoặc mất tab, mở **Yêu cầu đang có** để tìm và tiếp tục yêu cầu gốc. Có thể dùng [My Roadmaps](http://localhost:3000/my-roadmaps) và [Catalog](http://localhost:3000/roadmaps) khi AI tạm dừng.
4. Sau khi có phiên Gemini được bind, thực hiện T1–T5 theo thứ tự §18.5.2. Ghi câu trả lời thực, citation, Skill IDs, revision và thời gian. Với T5, kiểm preview cuối và chờ grant cho đúng proposal trước khi xác nhận. Đối chiếu receipt với lộ trình mở lại sau xác nhận.

Lượt kỹ thuật §18 đã chạy Playwright provider-off trên desktop 1280 và tab mới 390 px. Companion lưu và khôi phục bản nháp, handoff chọn đúng `roadmap.sql`, Operator khôi phục sau reload, và hai lượt ghi cùng revision trả một 200 và một 409. Bản nháp run đã được xóa nội dung bằng CAS.

- **Đọc lại T1.** Mở [hội thoại JOIN](http://localhost:3000/my-roadmaps/operator?conversation=de0e3abf-33ee-4679-93a2-6c042fe76bbc), kiểm tra hai câu trả lời rồi reload cùng URL.
- **Kiểm T2/T3.** Mở [T2](http://localhost:3000/my-roadmaps/operator?conversation=e4658587-0b11-49db-ab86-edac95c1ad91) hoặc [T3](http://localhost:3000/my-roadmaps/operator?conversation=c90a7d72-286f-4485-b0fc-c2e2278c8a26) để xem trạng thái của lượt gốc. T3 có hai nguồn lần lượt SQL rồi Python. Hai lượt UNKNOWN giữ nguyên request của chúng.
- **Đọc lại T4/T5.** Mở [T4 đã hủy sau retest](http://localhost:3000/my-roadmaps/operator?view=tasks&task=2b015ec0-8a75-8923-bf00-c406e925115a) hoặc [T5 còn chờ duyệt](http://localhost:3000/my-roadmaps/operator?view=tasks&task=8ebec289-fd3a-8cc3-b8ad-800388a0194b). T5 preview revision 3 có title **NexEdu S18 — Báo cáo bán hàng** và Skill SQL. Chỉ xác nhận khi có grant riêng khớp proposal hiện tại.

PO usability acceptance còn chờ.

**2026-11-18 · Development localhost.** Dùng Student `learner@nexedu.test` và mật khẩu Development hiện có. [Companion](http://localhost:3000/my-roadmaps/operator), [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) và [Catalog](http://localhost:3000/roadmaps). Không cần tự dựng hạ tầng.

**Thử ngay:** M01 (đọc mẫu), M08 (reload), M09 (đọc UNKNOWN) và M10 (logout). Các ca cần gửi prompt mới phải có phiên LIVE đã bind và nút Gửi hoạt động. Các ca ghi roadmap phải có grant, fixture và xác nhận riêng. Ghi PASS, FAIL, PARTIAL hoặc BLOCKED cho từng ca, cùng thời điểm, URL và kết quả quan sát. Nếu có sai actor, sai target, ghi trùng hoặc ghi khi chưa confirm, dừng ngay. Khi thấy UNKNOWN giữ nguyên bản ghi gốc.

**Phiên PO mới** từ `08:44:36.886Z` đến `09:29:36.886Z` ngày 18/11 (16:29 ICT), có SQL/Python/Node.js và GENERAL. Chọn M05 và M11 để kiểm bản mới. Technical CREATE đã qua Owner receipt trên [My Roadmap Node.js](http://localhost:3000/my-roadmaps/648263cd-dd3e-40ba-9075-db9ae9d7d598). Khi chọn được preview để lưu, gửi URL task để mở exact grant trước xác nhận.

**Checkpoint 18/11:** Phiên PO trước đã hết hạn lúc 14:45 ICT. Phiên PO kế tiếp có ngân sách độc lập và cần bind riêng. Chọn **Hội thoại mới** trước M01–M03 và chỉ đính kèm Catalog đủ quyền export trong phiên. M02 đã đạt real E2E cho [hội thoại SQL có citation](http://localhost:3000/my-roadmaps/operator?conversation=63293807-ce76-48e0-b8fe-05a148fe440d). M04 đã tạo [proposal SQL](http://localhost:3000/my-roadmaps/operator?view=tasks&task=db3d3da2-13c3-8546-bc14-30a8ead162a0). Xác nhận CREATE ở M06 từng dẫn đến UNKNOWN. Owner đã đối soát đúng task/command và trả `NO_EFFECT_FENCED`. M08/M09 có readback được ghi nhận. Với M10, stale revision và wrong-operation đã trả 409 qua Web/Kong/Owner boundary. PO ghi kết quả khi trực tiếp thực hiện từng ca.

### M01 · General Q&A và follow-up — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm đúng kiến thức và continuity. Student có thể đọc mẫu ngay. Gửi mới cần LIVE GENERAL.
- **URL, input và thao tác.** Mở [mẫu SQL đã lưu](http://localhost:3000/my-roadmaps/operator?conversation=d8cfa563-3d16-4420-8278-fbcbfadcf8cd). Khi LIVE, hỏi “INNER JOIN khác LEFT JOIN thế nào? Cho ví dụ khách hàng và đơn hàng.” Hỏi tiếp “Muốn lấy cả khách chưa có đơn thì dùng JOIN nào?”.
- **PASS / FAIL.** PASS nếu phân biệt được hai loại JOIN, câu tiếp theo chọn LEFT JOIN và giữ đúng ví dụ. FAIL nếu mất ngữ cảnh hoặc trả lời sai loại JOIN. Câu trả lời ngắn vẫn đạt nếu đúng.

### M02 · Public grounding và citation — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm source thật. Cần Student, LIVE PUBLIC và quyền use/export cho nguồn được chọn. Có thể duyệt Catalog ngay.
- **URL, input và thao tác.** Tìm roadmap SQL trong [Catalog](http://localhost:3000/roadmaps). Trên [Companion](http://localhost:3000/my-roadmaps/operator), gắn đúng nguồn rồi hỏi “Lộ trình này bắt đầu từ nội dung nào và học JOIN ở phần nào?”. Mở từng citation.
- **PASS / FAIL.** PASS nếu citation mở đúng nguồn và mục được nguồn hỗ trợ. FAIL nếu bịa section/nguồn hoặc answer khẳng định dữ kiện không có. Báo thiếu dữ kiện là safe fallback, đánh dấu PARTIAL nếu câu hỏi chính chưa giải quyết được.

### M03 · Đổi và bỏ context — P1

- **Mục tiêu, điều kiện và quyền.** Tránh trộn nguồn. Cần LIVE PUBLIC cho hai Catalog resources được phép.
- **URL, input và thao tác.** Trên [Companion](http://localhost:3000/my-roadmaps/operator) chọn SQL, hỏi “Người mới bắt đầu ở đâu?”. Sau đó chọn một roadmap Python công khai khác, hỏi lại. Bỏ context trước khi hỏi “Biến trong Python là gì?”.
- **PASS / FAIL.** PASS nếu chip, câu trả lời và citations cập nhật theo lựa chọn; câu hỏi cuối có thể trả lời GENERAL. FAIL nếu vẫn quy câu hỏi vào SQL hoặc dùng context đã bỏ.

### M04 · Operator goal đến proposal — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm search/read và proposal đúng mục tiêu. Cần LIVE Operator PUBLIC. Giữ Apply OFF.
- **URL, input và thao tác.** Mở [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks), nhập “Tôi mới bắt đầu, muốn học SQL để phân tích dữ liệu bán hàng. Đề xuất các Skill công khai phù hợp.” Chờ proposal và mở nguồn đối chiếu.
- **PASS / FAIL.** PASS nếu Skill IDs có thật, nội dung phù hợp và trạng thái dừng ở proposal. FAIL nếu bịa Skill, mục tiêu lệch hoặc UI báo đã lưu My Roadmap.

### M05 · Clarification giữ ràng buộc learner — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm duy trì goal qua input. Cần LIVE Operator PUBLIC, Apply OFF.
- **URL, input và thao tác.** Mở [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks), nhập “Tôi muốn học lập trình backend nhưng chưa biết bắt đầu từ đâu”. Khi được hỏi, trả lời “Tôi mới bắt đầu, muốn học Node.js, mỗi tuần 5 giờ”.
- **PASS / FAIL.** PASS nếu hỏi đúng điều cần làm rõ và proposal giữ Node.js, trình độ mới và thời gian. FAIL nếu hỏi lại vô ích, tự đổi mục tiêu hoặc thực hiện action khi chưa confirm.

### M06 · CREATE và CLONE qua preview và receipt — P0

- **Evidence Development hiện tại.** Native CLONE qua My Roadmap đạt preview → confirm → receipt/readback → replay cùng command. [Bản sao SQL revision 1](http://localhost:3000/my-roadmaps/8d794189-835d-460a-8fbc-b15f7ba7153d). Exact CREATE qua Agent đã xác minh một Owner receipt và đúng 5 Item ở [lộ trình Node.js revision 1](http://localhost:3000/my-roadmaps/648263cd-dd3e-40ba-9075-db9ae9d7d598). Lượt PO chọn preview mới cần grant riêng.

- **Mục tiêu, điều kiện và quyền.** Kiểm native effect một lần. Cần grant riêng cho CREATE hoặc CLONE, fixture do lượt chạy sở hữu, exact learner confirmation và Owner contract đang enabled. LIVE chỉ cần nếu bước tạo proposal thật sự gọi provider.
- **URL, input và thao tác.** Dùng [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) cho CREATE từ proposal SQL, hoặc [Companion](http://localhost:3000/my-roadmaps/operator) cho CLONE khi capability đó enabled. Kiểm target/source và revision trên preview. Xác nhận chính xác một lần bằng UI. Dùng [My Roadmaps](http://localhost:3000/my-roadmaps) để readback.
- **PASS / FAIL.** PASS nếu chưa confirm thì chưa ghi, sau confirm Owner receipt COMMITTED và readback đúng một roadmap/revision. Replay cùng command chỉ do người vận hành kiểm trong fixture scope. FAIL nếu ghi nhầm, ghi trùng hoặc success khi thiếu receipt/readback.

### M07 · APPEND và A5 edit — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm thao tác đã được current contract hỗ trợ. Cần named grant, fixture và exact confirmation cho từng edit. **BLOCKED / không chạy với Operator profile hiện tại.**
- **URL, input và thao tác.** Khi đúng profile được phép, dùng [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) yêu cầu thêm Skill SQL hoặc thực hiện một thao tác được phép như đổi tên roadmap fixture. Đọc và đối chiếu preview trước khi confirm. Chỉ thực hiện REMOVE_PLACEMENTS, REORDER hoặc archive nếu grant và contract đều cho phép.
- **PASS / FAIL.** PASS nếu chỉ thay đúng item/title/order đã xem trước, revision và receipt khớp. FAIL nếu sai target, sửa nội dung ngoài scope hoặc coi delete toàn roadmap là capability.

### M08 · History, reload và restart — P1

- **Mục tiêu, điều kiện và quyền.** Đọc persisted state. Student có thể thử reload ngay. Restart do người vận hành phối hợp trên phạm vi được phép.
- **URL, input và thao tác.** Mở [hội thoại SQL](http://localhost:3000/my-roadmaps/operator?conversation=d8cfa563-3d16-4420-8278-fbcbfadcf8cd) và [task lịch sử](http://localhost:3000/my-roadmaps/operator?view=tasks&task=c23798a2-7d95-8df5-89b9-036a87894bbc). Reload, đăng xuất và đăng nhập lại. Sau restart được kiểm soát, mở lại đúng URL.
- **PASS / FAIL.** PASS nếu giữ đúng history, ID và trạng thái, không tạo POST mới do reload. FAIL nếu mất result, sai actor hoặc tạo task/turn thay thế.

### M09 · UNKNOWN, lỗi provider và no replay — P0

- **Mục tiêu, điều kiện và quyền.** Kiểm readback uncertainty. Có thể đọc ngay bằng Student chủ sở hữu. Lượt fault/restart mới cần scope vận hành riêng.
- **URL, input và thao tác.** Mở [turn UNKNOWN đã lưu](http://localhost:3000/api/learning-companion/conversations/14ccb8fc-082c-4b5b-8424-1088ebc8cadb/turns/23666df9-fc61-4f70-a624-09c51e66f48a). Reload cùng URL. Dừng nếu provider mới trả 503/429 hoặc uncertainty.
- **PASS / FAIL.** PASS nếu cùng turn vẫn UNKNOWN và có thông báo an toàn ở UI. FAIL nếu xuất hiện success giả, replay, refund hoặc yêu cầu thay thế. Giữ request/attempt gốc để Senior đối chiếu.

### M10 · Session, authorization và stale/wrong target — P0

- **Mục tiêu, điều kiện và quyền.** Kiểm cùng actor và revision. Logout có thể thử ngay. Cross-actor cần hai Student fixtures và review stale confirm cần fixture/grant riêng.
- **URL, input và thao tác.** Đăng xuất rồi mở lại [task lịch sử](http://localhost:3000/my-roadmaps/operator?view=tasks&task=c23798a2-7d95-8df5-89b9-036a87894bbc). Nếu có fixture B được cấp, đăng nhập bằng B và mở deep link của fixture A. Với ca stale revision được cấp phép, thao tác trên hai tab của cùng fixture và thử confirm preview cũ sau khi revision đã thay đổi.
- **PASS / FAIL.** PASS nếu phiên rỗng/khác actor không thấy payload, preview cũ bị từ chối và Owner không sinh effect. FAIL nếu lộ dữ liệu, ghi nhầm hoặc vẫn cho confirm revision cũ.

### M11 · So sánh, chỉnh và lưu một lộ trình cá nhân — P1

- **Mục tiêu và dữ liệu.** Chọn mục tiêu khác với ca M04. Ví dụ, “Tôi đã dùng bảng tính và muốn phân tích doanh số bằng truy vấn lẫn mã, có sáu tuần” hoặc “Tôi biết JavaScript và muốn viết API cho một ứng dụng nhỏ, mỗi tuần năm giờ”. Dùng các Skill được phép trong phiên. Ghi lại vì sao từng lựa chọn phù hợp với mục tiêu và ràng buộc.
- **Xem và chọn.** Từ bản xem trước trong [Trợ lý AI](http://localhost:3000/my-roadmaps/operator?view=tasks), mở chi tiết từng Skill trong tab mới và đối chiếu nội dung gốc. Trong “Chỉnh sửa thủ công”, tìm một Skill khác, bỏ một Skill nếu phù hợp, rồi dùng nút lên/xuống để chọn thứ tự. Reload trước khi cập nhật preview. Tiêu đề và thứ tự đang chỉnh phải được giữ trong tab.
- **Tạo lại preview.** Bấm “Cập nhật bản xem trước”. Kiểm phiên bản mới, thứ tự nhóm Skill, phạm vi Item canonical, và các mục trùng chỉ xuất hiện theo quy tắc Owner. Reload lần nữa. Nếu muốn chỉnh bằng hội thoại, nhắn thêm ràng buộc sau khi cập nhật hoặc bỏ phần chỉnh tay, rồi đối chiếu phiên bản mới với lựa chọn cũ.
- **Xác nhận.** Khi grant đúng operation và bản xem trước cuối có hiệu lực, xác nhận trên UI. Mở My Roadmap qua kết quả, reload và đối chiếu nội dung với preview. Ghi PASS sau khi Owner xác nhận đúng một receipt và readback đúng revision. Ghi BLOCKED nếu grant chưa bind hoặc model/worker chưa trả về preview. Ghi FAIL nếu xuất hiện mục ngoài nguồn, mất chỉnh sửa, ghi trùng hoặc ghi trước xác nhận.
- **Thử mục tiêu khác.** Nếu đang giữ một preview chưa muốn lưu, chọn “Dừng yêu cầu” trong đúng task của phiên trước khi mở mục tiêu mới. Phiên cho phép một Operator task đang mở cùng lúc.
- **Giới hạn chỉnh sửa.** Trong CREATE, có thể đổi tên, thêm/bỏ và sắp xếp nhóm Skill. Chỉnh từng Item trong My Roadmap đã lưu theo native editor hoặc đúng operation A5 được cấp phép ở M07.
