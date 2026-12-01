# AI Governance — báo cáo dừng và bàn giao

Ngày: 2026-11-28. **Trạng thái: PARTIAL — DỪNG THEO YÊU CẦU PO.**

PO yêu cầu báo cáo vấn đề vào docs rồi dừng, không tiếp tục sửa hoặc kiểm thử. Báo cáo này là checkpoint bàn giao, không phải nghiệm thu WP0–WP7. Các subagent đang làm việc đã bị ngắt; không khởi động thêm kiểm thử hoặc provider call.

## 1. Đang gặp vấn đề gì?

| Vấn đề | Bằng chứng và trạng thái khi dừng |
|---|---|
| Learning kiểm tra eligibility qua sai cơ chế xác thực nội bộ | Endpoint `/internal/agent-accounts/:id` của Auth yêu cầu service token, còn Learning ban đầu gửi shared-secret headers nên bị 403. Thử chuyển Learning sang service token không hoạt động vì cấu hình thật chỉ có khóa Learning→AI, không có Learning→Auth; runtime hiện trả 503 cho các probe capability Agent. Không tạo/thay khóa. |
| Bản sửa transport cuối chưa chạy trong runtime | Source đã thêm `/internal/learning-agent-accounts/:id`, dùng InternalGuard + scope hiện có, gọi lại cùng `InternalService` để trả canonical eligibility; endpoint ký dành cho AI giữ nguyên. Auth focused 5/5, Learning guard/transport/owner 67/67 và Learning typecheck PASS. Auth/Learning build cuối exit 0, **chưa restart với bản sửa này** do PO yêu cầu dừng. |
| AI chỉ chạy API, thiếu worker xử lý yêu cầu đã xếp hàng | Runtime AI hiện vẫn role `api`. Source đã sửa local launcher mặc định `combined` và loại probe readiness giả của API-only; chưa kích hoạt runtime mới. Chưa thể kết luận sự cố gửi/lưu/xử lý Learning Assistant đã khép lại. |
| Regression của Central Provider Manager chưa sạch | Lần chạy bốn file gần nhất được ghi nhận: 217 PASS / 14 FAIL. Ba failure phía Research sau đó đã được xử lý và hai file Research chạy lại 44/44 PASS. Manager suite còn các fixture/hợp đồng cũ và các kiểm tra chưa chốt; **không suy ra toàn bộ suite đã PASS**. |
| Groq serving còn giới hạn ngày dư thừa | `inspectGroqCapacity` vẫn enforce RPD/TPD từ cấu hình cũ. Test mới đã RED: serving bị chặn khi vượt daily request/token caps. Hunk bỏ giới hạn ngày cho serving, giữ backpressure/cooldown và qualification bounds, **chưa triển khai**. Đây là phần còn lệch amendment pricing-agnostic của PO. |
| Nhánh context window của DeepSeek chưa hoàn tất | Test manager mới đã RED với 6k input + 8k output, profile 10k input / 8k output, `limits:null`: nhận `REQUEST_TOO_LARGE` thay vì dùng đúng tổng context. Source manager vẫn dùng nhánh giới hạn input cũ; hunk sửa chưa triển khai. Riêng giới hạn 8k TPM/1000 RPD bị sao chép sang DeepSeek profile đã được bỏ, có regression PASS. |
| Finite LIVE evaluation chưa hỗ trợ đủ Career | Đã cho evaluation caps không cần dollar ceiling và sửa shared call budget cho nhiều step Research/Career/Operator. Tuy nhiên finite DevelopmentSession trong manager vẫn yêu cầu persisted Agent owner, chưa có nhánh Career facade/actor-bound tương ứng. Không dùng bypass hoặc chạy LIVE ngoài bounds để lấy kết quả. |
| Chưa có đánh giá chất lượng provider thật | **0 provider LIVE calls trong task này.** Chưa có kết quả LIVE Career, Companion/Operator hoặc Research; chưa chứng minh gateway B bằng provider thật. Contract tests không thay thế các kết quả này. |

## 2. Vì sao kéo dài?

- Audit và kiểm thử thực tế phát hiện nhiều lỗi nối giữa các phần đã sửa: eligibility của Admin, xác thực Learning→Auth, worker topology, provenance và fallback. Unit tests riêng lẻ chưa chứng minh được các boundary này.
- Regression cũ còn kỳ vọng Free Tier/spend gate và fallback sau SENT/UNKNOWN. Việc sửa source và cập nhật fixture theo amendment chưa được hoàn tất thành một checkpoint ổn định.
- Tôi đã mở thêm các kiểm tra trong lúc còn các vòng fix/retest chưa khép lại, khiến việc bàn giao kéo dài. Đáng lẽ cần chốt checkpoint nhỏ, báo phần chưa hoàn tất sớm hơn.
- Có lỗi thao tác khi thêm test: một suite 35 test bị ghi đè nhầm. Suite gốc đã được khôi phục từ Git, chỉ áp lại bốn request fixtures cần thiết; 35/35 chạy đạt. Test transport mới đã tách file riêng. Kết quả rút gọn 33 test trước đó **không dùng làm bằng chứng nghiệm thu**.

## 3. Phần đã có source và bằng chứng

- Master Plan đã cập nhật quyết định pricing-agnostic và routing mặc định: Groq primary / DeepSeek fallback; Roadmap Generation và Research ưu tiên DeepSeek.
- Auth có DB-backed email/capability grants, pending canonical binding, CRUD, revision/idempotency, reauthentication và audit. AI có durable feature/model configuration, CAS và audit revisions.
- Dashboard có bốn nhóm Feature, Access, Model và Usage. Browser thật đã đi qua BFF/Kong/owner: thêm allowlist, đổi email/quyền, thu hồi; tạm ngừng/bật lại toàn AI; đổi primary/fallback rồi khôi phục. Reload xác nhận cấu hình lưu bền vững.
- Usage Overview đã đọc journal lịch sử thật; token không đủ evidence hiển thị thiếu dữ liệu, không thay bằng số 0. SQL aggregation có real PostgreSQL transaction tests.
- DeepSeek binding đọc key/base URL/upstream model tổng quát, giữ logical identity riêng. Test A→B đi qua binding, adapter, transport và extraction với hai bộ fake key/base/upstream khác nhau: xác nhận auth header, redirect denial, logical account ổn định và gateway provenance khác nhau. Adapter suite 26/26 PASS; đây là **network-stubbed contract test**.
- Career có generation operation riêng, consent riêng, canonical facts, validation ID/fingerprint và proposal/owner-preview flow. Chưa nghiệm thu inference/save/reload qua provider thật.
- Research đã sửa nhận diện DeepSeek ở V2 để không áp nhầm output bounds dành cho Groq; engine 8/8 PASS. V1 fallback journal dùng current backup profile và consent tương ứng, không hardcode Groq; hai file Research 44/44 PASS sau retest.
- Fallback classifier chặn SENT/UNKNOWN; không replay hoặc đổi provider cho các request lịch sử.

### Bằng chứng kiểm thử cần đọc đúng phạm vi

| Kiểm tra | Kết quả đã ghi nhận |
|---|---|
| Auth full regression trước các hunk cuối | 304 PASS, 1 DB test skipped; DB test chạy riêng PASS |
| Web full regression trước các hunk cuối | 137 files / 661 PASS; Web typecheck gần nhất exit 0 |
| Learning full bounded run | 884 PASS / 3 FAIL / 21 SKIP; ba failure cold-import/cascade đã sửa test-only và focused 4/4 PASS; chưa chạy lại toàn bộ |
| Learning transport/guard/owner sau khôi phục suite | 67/67 PASS; typecheck PASS |
| Auth dedicated eligibility route | 5/5 PASS |
| Research WP2 + task/handoff mới nhất | 44/44 PASS |
| Research V2 engine | 8/8 PASS |
| Binding + finite session + call budget | 25/25 PASS tại checkpoint tương ứng |
| Governance/controller/usage unit | 15/15 PASS tại checkpoint tương ứng |
| Schema artifact + source tracking | 9/9 PASS tại checkpoint tương ứng |
| Provider LIVE / real gateway B / full Browser AI execution | Chưa chạy, không PASS |

Không cộng các focused suites chồng lặp thành tổng test độc lập. Build/typecheck không thay thế integration hoặc provider evidence. Các RED tests mới của manager là vấn đề đang mở, không phải test đã đạt.

## 4. Trạng thái dữ liệu và runtime bàn giao

### Dữ liệu

- Đã áp dụng additive migrations trên Development có target guard: Auth `202611280001_ai_access_grants`; AI `20261128030000_ai_governance`, `20261128030100_ai_governance_runtime_grants`.
- Không đổi tên hoặc sửa SQL migration đã áp dụng. Packaging đã hỗ trợ chính xác tên Auth 12 chữ số này theo explicit allowlist; các migration khác vẫn cần 14 chữ số.
- Artifact additive đã package/verify: `artifacts/release/nexedu-schema-v1-e88f43612bafe595278d4825372a8c63813d6c75cd33ce32107ddb71d5d1d544`. Có cả forward migrations Learning/Payment đã có trong checkout; không mở lại hoặc ghi đè các artifact Phase 1–3.
- Theo xác nhận trực tiếp mới nhất của PO, đã ghi email verification attestation qua Auth-owner transaction cho đúng ba stable Development identities: canonical Admin, knowledge reviewer Admin và canonical Learner. Chỉ điền `emailVerifiedAt` trước đó null, giữ role/status/password/session; có ba `USER_EMAIL_VERIFIED` audit entries với method `PO_VERIFICATION_ATTESTATION`, ref `PO-AI-GOVERNANCE-20261128-VERIFICATION-ATTESTATION`.
- Hai Admin được cấp management capabilities và bảy AI-use capabilities qua luồng của Admin đối diện, có reauth/audit. AI-use entries được tạo pending; chỉ trở thành effective sau canonical Auth binding, không đánh đồng bản ghi pending với quyền đã sử dụng thành công.
- Hai synthetic email dùng Browser CRUD đều đã thu hồi; giữ tombstones/audit. Cấu hình toàn AI đã khôi phục enabled; Companion khôi phục Groq→DeepSeek sau test đổi model.
- Read-only AI snapshot: authority ACTIVE/KAFKA, generation 5; 708 outbox rows đều COMPLETE, không runnable/leased tasks, pending handoff hoặc due quarantine. Vẫn có historical UNKNOWN requests/attempts đã expired, gồm một attempt chưa settled. **Giữ nguyên, không reset hoặc replay.** Chưa kiểm tra Kafka committed offsets; source ACK/no-op đối với retained messages có outbox COMPLETE.

### Runtime tại thời điểm dừng

| Service | Port / PID đang listen | Trạng thái source/runtime |
|---|---|---|
| Auth | 3001 / 18104 | Runtime cũ; build source cuối đã exit 0, dedicated Learning eligibility route chưa được restart vào runtime |
| Learning | 3006 / 21852 | Runtime bản thử signed-header; thiếu Learning→Auth key nên probe Agent capability còn 503. Source đã đổi sang dedicated internal route và build exit 0, chưa restart |
| AI | 3007 / 19932 | Role API, runtime chưa chứa toàn bộ manager/Research/readiness hunk cuối; chưa bật combined worker |

Đã ngắt các subagent; không còn process test mục tiêu được tìm thấy trong kiểm tra dừng. Các dịch vụ hiện có được giữ chạy, không restart tiếp sau lệnh STOP. Không được coi việc source/build đã có là runtime đã được cập nhật.

## 5. Phần chưa khép lại nếu PO cho tiếp tục ở một đợt khác

1. Chốt ba manager hunk đang mở và toàn bộ manager regression; review lại finite evaluation actor/resource scope.
2. Review endpoint eligibility cuối, đưa Auth rồi Learning đúng build vào runtime và chạy lại positive/negative Admin probes. Không tạo khóa thay thế.
3. Đưa AI build đã kiểm tra vào đúng topology; giữ nguyên UNKNOWN/history và kiểm tra worker readiness thật.
4. Chạy Backend Integration, Browser E2E AI execution và finite LIVE evaluation theo Master Plan: tối đa 60 physical calls, 100k input / 40k output tokens, 24 giờ, concurrency 1; không commercial/pricing gate. Dừng khi UNKNOWN/owner/export mismatch; không dùng allowance đã STOP lại.
5. Hoàn tất chất lượng thực tế, independent review và báo cáo giới hạn từng chức năng. Gateway B LIVE chỉ khi có endpoint/credentials/quyền đã cấu hình hợp lệ; không dùng mock để nhận PASS.

Đây là danh sách bàn giao, **không tự cấp phép tiếp tục sau STOP**. Không có commit/push/deployment cho phần AI, không reset/rebuild/reseed DB, không thay provider credentials hoặc billing.

Liên quan: [Master Plan](../roadmap/NEXEDU-AI-ACCESS-GOVERNANCE-AND-QUALITY-IMPROVEMENT-MASTER-PLAN.md). Checkpoint chi tiết cục bộ: `.superpowers/sdd/NEXEDU-AI-ACCESS-GOVERNANCE-AND-QUALITY-IMPROVEMENT-MASTER-PLAN/progress.md`.
