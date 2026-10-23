# CV/JD Intelligence — Technical Refinement Report

2026-10-16 · Development evidence, không phải production rollout hoặc human validation.

## Phạm vi và authority

Thực hiện refinement trực tiếp theo yêu cầu Product Owner, trên feature hiện có và [Implementation Plan](../superpowers/plans/2026-10-16-cv-jd-intelligence-personalized-my-roadmap.md). [Báo cáo implementation trước](CV-JD-INTELLIGENCE-IMPLEMENTATION-REPORT.md) giữ nguyên bằng chứng lịch sử; không dùng các số PASS cũ thay cho lần xác minh này.

Master Plan vẫn có disposition defer CV/JD trong hướng sản phẩm trước đó. Yêu cầu implementation/refinement trực tiếp là authorization riêng cho task này; không sửa lịch sử phase, mở R8/R9, publish catalog, deploy hoặc commit. Các thay đổi AI Legacy Cleanup song song được giữ nguyên, không phục hồi legacy.

## Kiến trúc và Core tái sử dụng

Web route `/my-roadmaps/intelligence` → Web BFF `/api/roadmap-intelligence/*` → Kong `/learning/api/roadmap-intelligence/*` → Learning owner. Course vẫn sở hữu published Roadmap/Item catalog. Learning lấy catalog qua owner API, không đọc database Course.

| Thành phần Core | Cách sử dụng |
|---|---|
| Catalog, branches, choices, stable Item IDs | Candidate lookup và chọn route khả thi; chỉ public PREVIEW/SUPPORTED. |
| Personal Roadmap preview/CLONE, command receipt | Tạo nền bằng contract hiện có; retry cùng lệnh khi ACK bị mất. |
| Draft provider, composer, graph renderer | Chèn đề xuất vào draft, thêm/bỏ/thay node, kéo thả, Undo, Save/CAS. |
| Reader, Questions, resources, progress, Continue | Canonical reference dùng chung nội dung và lịch sử; AI không ghi trạng thái học. |
| Auth/Gateway/ApiResponse | Identity do Kong forward, active account/role/ownership ở owner, envelope giữ nguyên. |

Không thêm Roadmap Engine, Knowledge System, Learning Core, service, Agent/MCP workflow hoặc vector database. Không có schema/migration mới trong lượt refinement. Feature gốc đã bổ sung ba additive migrations `20261016180000_*`, `20261016190000_*`, `20261016210000_*` cho support requests/receipts và AI usage ledger; lượt này dùng development schema hiện có.

## Thay đổi và nguyên nhân

### UI và workflow

`apps/web-client/src/components/roadmap/personal/personal-roadmap-intelligence.tsx` dùng các bước Thông tin → Kỹ năng → Roadmap gợi ý, cùng UI tokens/components của NexEdu. PDF CV là tương tác đầu, có drop/pick/filename/replace/cancel; dán CV text là phụ. JD có paste/PDF/URL. Kết quả nhóm theo nguồn, có sửa/thêm/bỏ và chọn Học/Ôn hàng loạt bằng thao tác rõ ràng.

Gợi ý tách EXACT/PARTIAL, có link preview dùng trang roadmap chuẩn và phân biệt nội dung ngoài nền với không có nội dung phù hợp trong catalog. `personal-career-draft.ts` chỉ tạo unsupported info từ mapping nhu cầu chưa được hỗ trợ; một Item có ở roadmap khác không bị biến thành unsupported chỉ vì nằm ngoài nền được chọn. Learner bỏ chọn candidate không bị coi là catalog thiếu nội dung và không thấy CTA yêu cầu bổ sung sai ngữ cảnh. Sau match, các kỹ năng chưa chọn Học/Ôn vẫn được giữ để rà soát tiếp.

Reload/đóng trang có cảnh báo khi source chưa lưu còn trong bộ nhớ; sau tạo thành công cho phép chuyển sang composer. Không lưu raw CV để phục hồi. Nhãn bước trên mobile được xuống dòng thay vì cắt mất chữ. UI ghi rõ AI đang thử nghiệm, cần rà soát hoặc dùng phân tích thủ công; disclosure được kiểm tra trên mobile 390, không gây overflow. Tests PDF bổ sung lỗi mật khẩu và hủy tác vụ, bảo đảm không nhận partial text.

Composer/learning routes cũ tiếp tục xử lý phần sau. Nhãn toggle trong composer đổi thành **Thu gọn công cụ**; link **Mở chế độ học** mới là chuyển route sang Learning. Không có renderer hoặc editor thứ hai.

### Trích xuất và matcher

`packages/types/src/career-intelligence.ts` và regression tests:

- Thêm thuật ngữ phổ biến còn thiếu: Prompt Engineering, LLM/RAG, HTTP và một số tên embedding/vector DB có căn cứ catalog; đọc tên trong ngoặc của canonical title. Cụm trong ngoặc chỉ là ứng viên, không tự thành alias EXACT: “Schema Design” không được coi là tương đương đầy đủ với một Item chỉ nói về MongoDB. EXACT theo tên yêu cầu full title hoặc explicit alias; regression bao gồm cả trường hợp alias được khai báo. Không tạo canonical ID hoặc sửa catalog để làm đẹp metric.
- Bỏ các mention trùng cùng nguồn/ngữ cảnh, giữ span UTF-16 đầu tiên; vẫn phân biệt phủ định, ưu tiên, scope và nhóm lựa chọn khác nhau.
- Bỏ unordered all-token overlap vốn ghép quá rộng. Dùng phrase/title/alias và nhóm từ tương đương Việt/Anh nhỏ, có căn cứ nội dung.
- Tên có qualifier trong title được ưu tiên hơn một từ chỉ xuất hiện tình cờ trong nội dung Item khác. Tier TITLE vẫn là PARTIAL, không nâng thành EXACT để làm đẹp metric.
- Scope chỉ dựa trên scope/inScope/outcomes, có veto outOfScope; tag nhắc tới phần bị loại trừ không trở thành bằng chứng EXACT.
- Nhận dấu hiệu `advanced`/`nâng cao` cạnh kỹ năng. Nội dung cơ bản liên quan chỉ là PARTIAL. Ưu tiên được xét theo mệnh đề tương phản, tránh “not required” của SQL làm mất MUST của Java.
- CV vẫn là CLAIM/UNDECIDED; chỉ có nhu cầu sau khi learner xác nhận Học/Ôn. Không ghi mastery hoặc learning state.

### Điều chỉnh rõ so với policy đề xuất trong Plan

**Ranking:** giữ PARTIAL với nửa trọng số để xếp độ liên quan nội bộ, cho phép gợi ý chỉ khớp một phần. Plan §4.3 từng đề xuất exact-only; catalog thực tế có tên/phạm vi hẹp và thiếu aliases, nên exact-only loại cả những nền có nội dung hữu ích. UI không gọi điểm này là coverage đầy đủ, tỷ lệ tiến độ hoặc năng lực; hiển thị EXACT và PARTIAL riêng. Đây là điều chỉnh sản phẩm có giới hạn, không thay rubric đánh giá hoặc biến PARTIAL thành EXACT.

**Fingerprint:** CREATE kiểm tra topology nền và ngữ nghĩa các Item liên quan. SAVE kiểm tra những mapped canonical Item mới được thêm và còn giữ trong draft; không ép re-analysis khi chỉ reorder/remove, không giữ bổ sung mới hoặc nội dung Item nền khác đổi. Fingerprint gồm cả `outOfScope` đã sắp xếp, vì thay đổi phần bị loại trừ có thể làm mapping cũ không còn hợp lệ. Cách này thu hẹp yêu cầu guard mọi save trong Plan §6.2/WP03 theo chỉ đạo user tránh thay đổi catalog không liên quan chặn lưu. CAS tiếp tục chống ghi đè plan; owner vẫn resolve/validate canonical refs. Receipt replay được xử lý trước freshness. Không có bảo đảm rằng cấu trúc clone đã lưu sẽ tự đồng bộ với mọi lần sửa roadmap gốc.

## API, schema và dữ liệu

Các endpoint hiện có của feature, không đổi API contract trong refinement:

- `GET /api/roadmap-intelligence/capabilities`
- `POST /api/roadmap-intelligence/analyze`
- `POST /api/roadmap-intelligence/match`
- `POST /api/roadmap-intelligence/import-jd-url`
- `GET/POST /api/skill-support-requests`
- `GET /api/admin/skill-support-requests`, `PATCH /api/admin/skill-support-requests/:id`

My Roadmap tiếp tục dùng preview/create/get/update/progress/archive contracts cũ. `UNSUPPORTED_SKILL` là purpose của private information Item; không có canonical knowledge, quiz, completion hoặc fake progress. Support triage không publish content.

## Privacy, ingestion và provider

PDF.js đọc local, giới hạn 5 MiB/20 trang/10 giây; aggregate input 30.000 codepoint/96 KiB. Không OCR hoặc mở khóa PDF. JD importer chỉ HTTPS công khai, validate mọi DNS address, pin socket nhưng giữ TLS hostname, giới hạn redirect/time/body/decompression/concurrency. Không fetch mạng nội bộ hoặc chạy JavaScript.

Groq `openai/gpt-oss-120b` là tùy chọn, không phụ thuộc AI legacy. Consent gắn provider/model/terms và đúng reviewed source; PII redaction chỉ hỗ trợ một số mẫu, không bảo đảm anonymization. Provider không được gửi canonical IDs, tạo knowledge hoặc đổi learning state. Output schema/span/ID được kiểm tra; lỗi dùng deterministic/manual fallback.

Quota có durable reservation/settlement, một dispatch/request, actor $1/ngày/global $20/ngày, owner deadline 10 giây, input AI tối đa 8.000 UTF-8 bytes, output 2.000 tokens/64 KiB. Metadata có cutoff 30 ngày: dọn khi Learning khởi động, mỗi giờ và khi reserve AI hợp lệ. Mỗi lượt chỉ xóa tối đa 100 receipt và 100 daily rows, dùng `SKIP LOCKED`, transaction timeout 5 giây; job cùng instance không chạy chồng, lỗi chỉ log thông báo chung rồi thử lại chu kỳ sau, timer được hủy khi shutdown. Không có hard TTL: outage hoặc backlog lớn có thể làm dữ liệu tồn tại lâu hơn cutoff. Claim 30 ngày trong báo cáo trước cần hiểu theo giới hạn này. Đây là giới hạn ứng dụng, không phải bằng chứng billing settlement hoặc zero-retention của provider. Secret ở local ENV, không ghi vào source/report.

CV development thực tế được giữ ngoài Git (`/tests/CV_*.pdf`), xử lý bằng local PDF/deterministic path. Trace/screenshot/video tắt trong suite có private CV; trang được đóng trong finally để tránh failure DOM snapshot chứa source. Không gửi raw CV tới provider, không đưa raw text hay thông tin liên hệ vào fixture/report.

## Kết quả kiểm chứng

Kết quả là development technical evidence trên runtime hiện có, không thay thế nghiệm thu sản phẩm bằng người thật. Chỉ các command có exit code và output đã kiểm tra được ghi PASS.

| Kiểm tra | Kết quả |
|---|---|
| Shared types: `pnpm.cmd --filter @lms/types test`, `build` | 294/294 tests, 22 files; build exit 0 sau sửa alias. |
| Web: `pnpm.cmd --filter web-client test -- --maxWorkers=2` | 205/205 PASS, 52 files; scoped ESLint exit 0. Production build kiểm tra TypeScript trên UI cuối. |
| Learning: `pnpm.cmd --filter @lms/learning-service test -- --maxWorkers=2`, `build` | 678 PASS, 2 SKIP, 78 files; test và build exit 0 sau sửa retention. Không tính SKIP là PASS. |
| Learning scoped lifecycle/provider spec | 13/13 PASS; bốn test lifecycle thất bại đúng trước khi thêm implementation. TypeScript `--noEmit` exit 0. |
| Kong/PostgreSQL: Core + career + gateway smoke | 23/23 PASS, 3 files, 42,74 giây ở lượt cuối sau alias fix/browser; ownership, roles, replay, CAS/progress races, migration compatibility, health và API envelopes. |
| Career browser suite cuối | 11/11 PASS, 1,4 phút sau alias fix/disclosure cuối; gồm private CV local, text/JD PDF/URL, goal-only, no-match, unsupported, Admin, privacy/consent/recovery và mapping review. |
| Core/composer browser regression | 10 ca có evidence PASS: lần chạy chung 9 PASS/1 lỗi nhãn test obsolete; ca còn lại đã sửa selector và chạy lại PASS. Không gọi đây là một lượt full-suite 10/10. |
| MCP trực tiếp | Desktop 1440/mobile 390 không overflow; Axe trên main recommendations không có violation; xem trực quan input/recommendations. |
| Public JD thực tế | UI import `https://www.python.org/jobs/8177/` HTTP 200, 3.934 ký tự; deterministic extract/match thành công, không gửi AI. |
| Web production build | Build cuối exit 0. Một lượt trước đó fail do file Next sinh `.next/dev/types/validator.ts` cũ có đoạn đuôi lỗi; dừng dev, xóa đúng generated type cache rồi build lại thành công, không sửa source/tsconfig để né TypeScript. Có cảnh báo dynamic prerender cho Admin cookie routes và deprecation từ development launcher. |

Kong integration command: bật `R4_RUNTIME_TEST=true`, `CAREER_RUNTIME_TEST=true`, `RUN_SERVICE_SMOKE=true`, rồi chạy `pnpm.cmd exec vitest run --config vitest.smoke.config.ts tests/integration/personal-roadmap-runtime.test.ts tests/integration/career-intelligence-runtime.test.ts tests/integration/gateway-smoke.test.ts --no-file-parallelism --maxWorkers=1`.

Browser command: `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts` với ba file `career-intelligence.spec.ts`, `personal-roadmap.spec.ts`, `personal-roadmap-composer.spec.ts`, workers=1. Có `E2E_DISABLE_ARTIFACTS=true` và private path chỉ ở ENV. Lần chung đầu 18/20 PASS: test mới click hidden checkbox thay vì thao tác bàn phím và test Core còn dùng nhãn Continue cũ; cả hai đã sửa theo component contract rồi rerun 2/2 PASS. Sau sửa UI explanation, riêng career suite được chạy đầy đủ lại 11/11 PASS. Không bỏ test, force click hoặc giảm assertion để hợp thức hóa lỗi.

UI explanation có test red đúng: React được hỗ trợ ở catalog nhưng thiếu trên tuyến Backend lại hiện “Không tìm thấy Hạng mục công khai phù hợp.” Sau sửa, hiển thị có nội dung ngoài tuyến đã chọn. Review tiếp tục làm rõ rằng đó có thể là nhánh khác cùng roadmap, không chỉ roadmap khác; wording cuối được rerun riêng 1/1 PASS. Giữ kết quả full 11-case và lượt wording riêng đúng phạm vi của từng run.

Regression bảo vệ stable IDs, add Item ngoài nền, groups/relations/choices, lost ACK, account isolation, CAS conflict giữ draft/intent, archive/restore và progress/history. Graph 50/200 placements được kiểm tra cả Reader/mobile/Axe; development render quan sát khoảng 1,76/3,21 giây, không phải production performance SLA. Core suites giữ pacing 12 giây/test vì `learning-protected-route` có ngân sách Kong 100 request/phút; không tắt rate limiter.

Một lần global setup gặp Neon auth target tạm không kết nối được; kiểm tra read-only sáu development targets sau đó thành công và các runtime tests đã chạy lại. Hai CLI tests từng lỗi `os.userInfo` trong sandbox; full Learning suite chạy ngoài sandbox đã PASS, không sửa CLI production để né lỗi môi trường. Không tuyên bố đã chạy toàn bộ monorepo/R1–R7 E2E hoặc mọi thiết bị/browser.

Lượt browser sau alias fix chạy cùng thời điểm full unit có 10 PASS/1 timeout ở lost-ACK navigation. Log dev ghi Learning reload và BFF 502 trong khoảng đó; không có source change ở career service và không kết luận lỗi sản phẩm chỉ từ tương quan này. Ca lost-ACK được chạy riêng khi upstream ổn định: PASS 6,8 giây, không sửa code/test hoặc tăng timeout. Sau đó chạy lại full career suite tuần tự: 11/11 PASS trong 1,4 phút, lost-ACK PASS 6,6 giây. Các lượt runtime nghiệm thu cuối chạy tuần tự; không dùng lượt lỗi làm bằng chứng 11/11. Independent review cuối không còn finding ở alias implementation/tests hoặc provenance đánh giá; báo cáo implementation cũ được gắn banner lịch sử và link tới báo cáo này.

## Disposition WP01–WP06

| WP | Trạng thái | Nghiệm thu và giới hạn |
|---|---|---|
| WP01 | PARTIAL | Text/manual extraction, confirmation, deterministic matching và tối đa ba nền hoạt động; quality status/scope/precision chưa đạt mục tiêu. |
| WP02 | PASS kỹ thuật | Unsupported info không có learning/progress giả; request idempotent và Admin triage đã kiểm tra bằng API/UI. |
| WP03 | PASS kỹ thuật | Clone/composer/renderer/reader/questions/progress cũ được tái sử dụng; DnD/Undo/Save/CAS/history có regression. |
| WP04 | PASS trong scope | PDF text Việt/Anh, private CV và URL HTTPS công khai hoạt động; scan/password/JS/auth/bot bypass ngoài scope, có fallback. |
| WP05 | PARTIAL | Provider/consent/quota/privacy/output validation/fallback và cleanup có implementation/test; chất lượng AI/mapping chưa qualified, không promote AI tự động. |
| WP06 | PARTIAL tổng thể | Các flow kỹ thuật được kiểm chứng; full feature quality acceptance còn mở. HUMAN VALIDATION PENDING; không phải technical blocker. |

Không có capability bị BLOCKED bởi thiếu credential/runtime trong lần bàn giao này. Kết quả provider theo từng ca và lỗi transient được giữ trong denominator, không chuyển thành PASS do provider có cấu hình.

### CV development thực tế

File Product Owner chỉ định được upload bằng UI và đọc local: 4.734 codepoint. Baseline trích xuất 52 mention có lặp và bỏ sót Prompt Engineering; sau sửa còn 25 mention theo nguồn/ngữ cảnh và đã nhận Prompt Engineering. Sau learner chọn Ôn: 2 EXACT, 18 PARTIAL, 5 UNSUPPORTED; ba nền là Full-stack, Backend và Data Engineer. `providerUsed=false` được assert từ cả request lẫn response.

Đã thực hiện keyboard reorder → Undo → đổi tên bản riêng → Save → Learning → Reader → Questions; assert tiến độ giữ nguyên. Đây là technical development evidence. Các nền được gợi ý có ích cho những phần công nghệ trong CV nhưng không chứng minh NexEdu có lộ trình đầy đủ cho vai trò Prompt Engineer; nhiều nội dung chuyên biệt vẫn chỉ PARTIAL/UNSUPPORTED. Không suy thiếu năng lực từ CV, không ghi dữ liệu tự khai thành mastery.

Report chỉ lưu số tổng hợp và tên công nghệ công khai; không lưu tên người, thông tin liên hệ, tên file hoặc raw text CV. Private CV không nằm trong holdout và không được gửi Groq.

## Matching Quality

V1 là holdout lịch sử, không tune/rerun để hợp thức hóa kết quả: deterministic mapping precision theo status+scope 7,84%, supported recall 24,49%; AI+fallback tương ứng 6,25% và 28,57%. Đây không phải raw candidate overlap.

V2 có 80 ca synthetic Việt/Anh được xây dựng độc lập với matcher implementation; dùng cùng `career-extraction-v1` và không hạ thresholds. Baseline dùng cả extractor lẫn matcher snapshot trước sửa; after dùng cả hai bản mới. Candidate ban đầu đã được chạy chẩn đoán trước khi review gold hoàn tất, vì vậy không coi candidate là qualification run. Reviewer độc lập chỉ đọc gold và canonical source, không xem matcher outputs, sửa 15 annotation PARTIAL thành EXACT do scope thực tế đã bao phủ (K8s, Node.js backpressure và các mô tả LLM/RAG). Cả baseline lẫn after được chấm lại trên cùng final gold. Không thay rubric hoặc annotation theo kết quả để hợp thức hóa PASS.

| Chỉ số offline, cùng 80/80 ca | Snapshot trước sửa | Sau refinement |
|---|---:|---:|
| Mention precision | 94,68% | 94,34% |
| Mention recall | 87,25% (89/102) | 98,04% (100/102) |
| Mapping status accuracy | 54,90% | 54,90% |
| Strict mapping Item precision, yêu cầu đúng cả status + scope | 12,40% (15/121) | 11,81% (15/127) |
| Strict mapping Item recall | 26,32% (15/57) | 26,32% (15/57) |
| Supported mapping recall | 28,57% | 28,57% |
| Scope accuracy | 0/17 | 0/17 |
| Useful-base hit rate | 68,75% (22/32) | 100% (32/32) |
| Không gợi ý khi không có nền hữu ích | 93,75% (45/48) | 93,75% (45/48) |
| Roadmap ID precision / recall | 81,25% / 55,32% | 83,78% / 65,96% |

**Disposition: PARTIAL / NOT QUALIFIED.** Trích xuất và tìm nền hữu ích tốt hơn; strict mapping precision không tăng, scope vẫn chưa đạt. Không dùng useful-base hit rate để thay thế precision/recall. Nhiều request tên công nghệ gặp title có qualifier hoặc synonym và vẫn bị matcher bảo thủ trả PARTIAL; scope literal chưa hiểu được diễn đạt ngữ nghĩa. Candidate tương đối đúng ID vẫn bị rubric loại nếu sai status/scope. Đây là khoảng trống chất lượng thực, không chỉ catalog coverage; cần mapping/scope development corpus riêng và holdout mới trước promotion. Không đổi PARTIAL thành EXACT chỉ để tăng điểm.

Thresholds 95% precision / 85% supported recall và 95% uncertainty còn là `PROPOSED_PENDING_REVIEW` trong runner; kết quả hiện tại không đáp ứng các mục tiêu đó. Runner trả `NOT_ASSESSED`, không phải quality PASS; exit 0 chỉ xác nhận runner hoàn thành.

Reproducibility: final v2 SHA-256 `655b95704b44506b3f4230c7182b163f44ab63aa8ee7ceb015a3928d6c544e7a`; candidate trước review `711f60b462b1bb8abae17fb5d542ecc79646b14e6353e9470e3b8bbddfda6aea`; catalog `aaa5dc5f8e913273251ada30a44bd321564de67fd4ca99e884b71fb3dee3df87`; baseline module `2fbafff43460309d9c7652b7cfbc7ef797ec2ace8dc4c40aeaa387f920a96ce0`; module sau sửa alias cuối `61472ced9ce4c8b3d25b96de74f102b47ea9555148f269b62559f26e96427145`. Fixture/hash và evaluator ở `services/learning-service/test/career-intelligence/fixtures/` và `services/learning-service/scripts/evaluate-career-intelligence-holdout.ts`. Lượt offline cuối sau alias fix vẫn đủ 80/80 ca, các metrics trong bảng không đổi. Hai regression mới fail đúng trước fix; một assertion cũ về parenthetical RAG được đổi EXACT → PARTIAL theo cùng policy, không sửa gold/rubric.

### Groq thực tế trên dữ liệu synthetic

Chạy đúng một lượt 80 ca v2 qua Kong/Learning, model `openai/gpt-oss-120b`, consent và cấu hình development hợp lệ, trước bounded alias fix cuối (module `4d6fb8676477c61d613f19bfd4846782767687de1196a7a5f0a75c87b6fb15dc`). Không sử dụng CV cá nhân. Ghi nhận đủ 80 ca: 65 dùng provider, 14 fallback (13 `AI_PROVIDER_INVALID_OUTPUT`, một `AI_PROVIDER_FAILED`) và một ca không chấm được do `INVALID_ENVELOPE_502`. Không retry để thay kết quả lỗi; denominator vẫn là 80. Runner exit 0 chỉ cho biết hoàn tất ghi nhận, không phải 80 ca AI thành công. Không chạy lại provider sau alias fix; bảng sau mô tả chính snapshot đã kiểm tra, không phải qualification của matcher cuối.

| Chỉ số cùng lượt runtime | Deterministic | AI + fallback |
|---|---:|---:|
| Ca chấm được | 80/80 | 79/80 |
| Mention precision / recall | 94,34% / 98,04% | 92,93% / 90,20% |
| Strict mapping Item precision / recall | 11,81% / 26,32% | 10,62% / 21,05% |
| Supported mapping recall | 28,57% | 23,81% |
| Mapping status accuracy | 54,90% | 45,10% |
| Scope accuracy | 0/17 | 0/17 |
| Uncertainty precision / recall | 92,50% / 90,24% | 75,61% / 75,61% |
| Useful-base hit rate | 32/32 | 29/32 |
| Abstention khi không có nền hữu ích | 45/48 | 44/48 |
| Roadmap ID precision / recall | 83,78% / 65,96% | 82,35% / 59,57% |

AI không tốt hơn deterministic trên bộ kiểm tra này. Giữ AI tùy chọn và review/manual fallback; chưa đủ cơ sở promote AI hoặc tuyên bố matching đáng tin cậy. Các span hợp lệ ở 79 ca có output; tiêu chí đủ cấu trúc toàn bộ tập vẫn không đạt do ca thiếu output. Không coi fallback thành provider PASS.

Latency analyze round trip qua Kong/Learning/provider, chưa tính match và khoảng nghỉ giữa các ca: 79 response có median 3.625 ms, p95 6.095 ms, max 6.346 ms. Riêng 65 ca provider USED: median 3.605 ms, p95 5.409 ms, max 6.162 ms. Runner chưa ghi token usage/cost thực thu; không báo chi phí bằng 0 hoặc coi quota reservation là billing evidence.

Catalog runtime được đối chiếu read-only với **`publicRoadmapDataset` của snapshot đã khóa**: deep equality đúng, 78 public Items/20 roadmaps. JSON nguồn đầy đủ có 139 Items/70 roadmaps, nên so trực tiếp full JSON với public API sẽ khác; đây là projection/visibility đúng Core, không phải catalog drift. Lượt deterministic runtime cho cùng kết quả offline sau refinement. Runner hiện chưa tự chặn nếu live catalog đổi trong một lượt tương lai; cần kiểm tra lại snapshot trước khi dùng kết quả cho qualification.

Artifacts development được ignore: `tmp/career-intelligence-v2-metrics/{baseline,current,final}.json` và `provider.log`. SHA-256 provider log: `ab15f89c936b05467abc0bb255bb8ccb5b8031a3535e74d65035c299f59eb6c9` (UTF-16LE). Log chỉ chứa ca synthetic và metrics, không chứa raw CV hoặc credential. Đây là diagnostic evaluation, không phải qualification hoặc bằng chứng hiệu quả học tập.

## Giới hạn và bàn giao

Chưa chứng minh learning effectiveness, usefulness hoặc khả năng vận hành support bằng người thật: HUMAN VALIDATION PENDING. Catalog hiện có vẫn hạn chế nội dung và nhãn PREVIEW; không tạo nội dung để bù coverage. Không deploy production, không mở stage mới hoặc tự commit.

Hướng dẫn Product Owner nằm trong [Feature Documentation](../product/CV-JD-INTELLIGENCE-FEATURE.md); báo cáo này dành cho kiến trúc, source, contracts và evidence kỹ thuật.
