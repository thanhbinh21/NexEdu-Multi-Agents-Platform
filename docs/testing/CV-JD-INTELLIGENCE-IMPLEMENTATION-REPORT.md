# CV/JD Intelligence & Personalized My Roadmap — bàn giao development

> Báo cáo snapshot implementation trước refinement. Các số test, trạng thái WP và giới hạn dưới đây là bằng chứng lịch sử; xem [Technical Refinement Report](CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md) để có kết quả mới nhất. Retention 30 ngày là cutoff dọn theo batch có giới hạn, không phải hard TTL khi outage hoặc backlog.

Ngày kiểm chứng: 2026-10-16. Phạm vi: [Plan WP01–WP06](../superpowers/plans/2026-10-16-cv-jd-intelligence-personalized-my-roadmap.md), trên checkout `binhdevk4` và normal development runtime Web → Kong → Course/Learning. Không commit, publish, deploy hoặc mở phase mới.

Luồng text/PDF/JD URL → review kỹ năng → tối đa ba roadmap → clone → composer → học/ôn đã chạy trên API, database và browser thật. AI Groq đã tích hợp và gọi thật bằng dữ liệu tổng hợp được authorize, nhưng **chưa đạt acceptance về chất lượng**. Không xem báo cáo này là nghiệm thu đầy đủ feature hoặc cho phép production rollout.

## Trạng thái work package

| WP | Trạng thái | Đã triển khai / giới hạn nghiệm thu |
|---|---|---|
| WP01 | PARTIAL | Text/manual extraction, matching public catalog, phân loại exact/partial/ambiguous/unsupported, giải thích và top-3 hoạt động; chất lượng matching trên holdout chưa đạt ngưỡng đề xuất. |
| WP02 | PASS | Unsupported dùng private Item discriminator, không content/status/progress giả; request có receipt, ownership, giới hạn ngày; Admin triage không publish hoặc tự thay node. |
| WP03 | PASS trong phạm vi journey đã chạy | Clone/composer/renderer/reader/questions/progress hiện hữu; thêm/bỏ/thay/undo và reorder cùng group/branch; consent tạo/lưu riêng; mất ACK retry cùng command. Xem giới hạn regression bên dưới. |
| WP04 | PARTIAL về nghiệm thu | PDF text trích xuất tại browser; public HTTPS URL có DNS/socket pinning và giới hạn tài nguyên. Capability đã tích hợp; chưa chạy đủ ma trận PDF password/cancel của Plan. Không OCR, login hoặc JavaScript. |
| WP05 | PARTIAL | Groq, consent theo provider/model/terms, redaction, schema/span validation, quota/deadline/receipts và fallback đã có; holdout thật chưa đạt quality gate, chưa có bằng chứng giảm thao tác chỉnh sửa ≥20%. |
| WP06 | PARTIAL | Unit, owner integration, E2E, Axe, desktop/mobile và review độc lập có bằng chứng; chưa nghiệm thu AI quality, toàn bộ regression R1–R7 hoặc production readiness. |

Không có capability đang BLOCKED bởi credential. Key development đã được cấu hình trong ENV local bị Git ignore theo authorization; báo cáo không chứa secret.

## Core tái sử dụng và phần bổ sung

Tái sử dụng `PersonalRoadmap` PRIVATE của Learning; canonical Items và public projection của Course; clone/preview/source fingerprint; command receipts và revision CAS; `PersonalDraftProvider`; composer/picker/replacement; graph/sections renderer; Item reader, resources, questions, Continue và shared `(userId,itemId)` progress. Giữ API envelope, Gateway identity và service database isolation.

Bổ sung shared career contracts/matcher; Learning intelligence module; Web BFF và trang `/my-roadmaps/intelligence`; `UNSUPPORTED_SKILL` trên private Item; support request/command receipt và trang Admin; Groq usage ledger; local PDF.js; bounded HTTPS importer. Không thêm service, vector database, Agent/MCP workflow, knowledge engine hoặc learning engine.

Ba migration additive trên Learning development đã được apply và Prisma generate: `20261016180000_personal_roadmap_support_and_career_ai_ledger`, `20261016190000_skill_support_command_receipts`, `20261016210000_career_ai_usage_retention_indexes`.

## Điều chỉnh fingerprint so với Plan

Không dùng hash toàn catalog để chặn mọi thao tác. `CREATE` giữ kiểm tra source topology và semantic mapping của nền được chọn. `SAVE` kiểm tra topology/scope nền và các canonical Items bổ sung còn được Learner giữ từ mapping; không hash nội dung của mọi Item đã có trong nền. Chỉnh nội dung Item nền không liên quan không chặn lưu. Mapping Item được thêm bị thay scope/outcome hoặc mất tính public vẫn bị từ chối. Node thêm thủ công được kiểm tra public reference riêng.

Reorder/remove không có mapping mới không bị ép re-analysis. Retry receipt đã commit được kiểm tra trước freshness; history không bị xóa hoặc chuyển sang Item thay thế. Gợi ý tự động không trở thành checkbox đã xác nhận; chỉ canonical IDs Learner chọn mới đi vào phần bổ sung của draft. Bản snapshot tạm giữ riêng theo actor, không chứa raw CV/JD.

## Kiểm chứng kỹ thuật

Các kết quả sau là development/technical evidence, không phải human validation:

| Kiểm tra | Kết quả quan sát |
|---|---|
| Shared types, toàn bộ suite | 277/277 PASS, 22 files; chạy lại sau thay fingerprint. |
| Learning, toàn bộ suite | 668 PASS / 2 SKIP; skip các lane socket/database opt-in. Sau thay fingerprint chạy lại owner/support suite 25/25 PASS. |
| Web, toàn bộ suite | 196/196 PASS, 51 files sau sửa selection/consent/recovery. |
| Career API qua Kong/database thật | 3/3 PASS. |
| Core My Roadmap API runtime | 8/8 PASS trong phiên; không đồng nghĩa toàn bộ R1–R7 PASS. |
| Gateway và sáu owner service smoke | 12/12 PASS. |
| HTTPS socket thật | 1/1 PASS: certificate authorized, remote IP đúng IP đã validate, không lookup DNS lần hai. |
| Career browser E2E | 8/8 PASS trước lượt mở rộng PDF cuối: Admin triage; text→clone→composer→learning/questions; no-match/manual/storage; PDF Anh/scan/giới hạn; unsupported reader; URL reject/retry; lost create ACK; consent sau edit. PDF Việt/hai cột/malformed được kiểm riêng, không suy PASS từ lượt 8/8 cũ. |
| PDF mở rộng, browser thật | 1/1 PASS sau lượt 8/8: Chromium tạo PDF Việt hai cột/font hệ thống trong bộ nhớ; CV và JD đều trích được kỹ năng/cụm Việt; malformed header giữ đúng văn bản cũ; scan/page/size checks vẫn giữ. Không khẳng định thứ tự cột luôn đúng. |
| Regression spec cuối | Sau lượt PDF, thay bốn `any` bằng shared API/domain types và guard response data; scoped ESLint exit 0, Playwright discovery liệt kê đủ 8 tests. Không gọi discovery là browser PASS và không chạy lại cả suite cho thay đổi type của test. |
| 50/200 placements | Cả hai PASS ở 390/1440px với Axe trong suite Core được chọn. |
| Core private stable IDs | PASS: keyboard reorder → Undo → sửa private Item → Reader notes/status → reload → archive/restore giữ IDs và lịch sử. Lần cuối 1/1, 32,3 giây; test đợi route `?edit=1` trước archive. |
| MCP trực tiếp | Mouse drag và touch emulation ở 390px đổi thứ tự thật, Undo khôi phục thứ tự; consent edit bỏ tick và khóa submit; không overflow trong scenario đã chạy. |
| Build / static checks | Types, Learning và Web production build exit 0; Web TypeScript PASS. Scoped feature ESLint: 0 errors / 0 warnings. Full Web ESLint exit 0 với 249 warnings ngoài phạm vi kiểm tra hẹp; chưa xử lý toàn bộ warnings của repository. |

Lần browser thất bại trước có lỗi test đọc thứ tự trước khi editor load, action click vào input checkbox bị label che, và xác nhận URL trước khi App Router render xong. Regression đã được sửa để đợi nội dung và thao tác checkbox bằng bàn phím. Một lần archive trả 200 nhưng chưa chuyển trang, chưa tái hiện lại qua hai lượt MCP và lượt E2E sau; thêm synchronization route cho test, không bỏ async actor guards trong source. Có lần owner API trả 502 khi Learning watcher restart; Kong ghi upstream closed/refused cùng thời điểm. Lượt cuối trên runtime ổn định đã PASS. Không tính những lần lỗi đó PASS, không giảm assertion về stable ID, dữ liệu, order hoặc quyền để làm test xanh.

Web build vẫn in thông báo `DYNAMIC_SERVER_USAGE` từ `restoreSessionAction` khi Next thử prerender các route Admin dùng cookies; build kết thúc exit 0 và các route được phân loại dynamic. Sau restart normal Web, MCP mở intelligence thành công, capabilities trả 200 với Groq configured, không horizontal overflow và console có 0 errors / 0 warnings. Fixture MCP riêng của task đã được xóa có kiểm tra ID/title trên development target.

Review độc lập đã kiểm tra consent, mapping được chọn rõ, actor-scoped recovery, giới hạn PDF, DND và scope fingerprint. Những thay đổi AI legacy cleanup của task khác được giữ nguyên; không khôi phục lane cũ.

## Groq quality evaluation thật

Model: `openai/gpt-oss-120b`. Corpus `career-intelligence-holdout-v1`, 80 cases (40 Việt/40 Anh), 138 mentions; rubric có review độc lập trước run. SHA256: `73259febfebb930f50a933c55489e502352327ee6489f4362a8300d1aacb462a`. Public catalog snapshot: 20 PREVIEW / 78 Items. Không tune corpus/gold/prompt/matcher trên lượt chạy này.

Đã thử 80 cases; 64 dùng kết quả provider, 16 fallback do output không hợp lệ. Tất cả 80 nằm trong denominator; không loại timeout/fallback để cải thiện số liệu.

| Metric | Deterministic | AI + fallback |
|---|---:|---:|
| Mention precision | 96,46% | 95,52% |
| Mention recall | 78,99% | 92,75% |
| Valid span structure | 100% | 100% |
| Mapping precision theo rubric status + scope | 7,84% | 6,25% |
| Mapping recall theo rubric status + scope | 22,86% | 25,71% |
| Supported-slice mapping recall | 24,49% | 28,57% |
| Uncertainty precision / recall | 52,94% / 34,62% | 76% / 73,08% |
| Top-3 có base phù hợp | 37/48 (77,08%) | 36/48 (75%) |
| Abstain khi không có base hữu ích | 28/32 (87,5%) | 30/32 (93,75%) |

Mapping metric chỉ tính ID đúng khi status và scope cũng đúng; một gold `EXACT` được trả `PARTIAL` dù chứa đúng Item vẫn không được credit. Đây không phải raw retrieval overlap. Tuy nhiên có gap thật: alias thiếu trên Item có tên Việt/qualified làm kỹ năng rộng như Java trả nhiều candidate `PARTIAL`; deterministic extraction không suy seniority hay scope. Không đổi nhãn `EXACT` để che thiếu coverage. Ngưỡng trong Plan còn là đề xuất, và kết quả hiện tại không đạt chúng. Runner giữ `qualification: NOT_ASSESSED`; process exit 0 chỉ chứng minh runner kết thúc.

Privacy/cost controls: review văn bản trước khi gửi, consent theo lần/provider/model/terms, che email/phone/URL, không persist raw source; một call/request ID; deadline owner 10s; input provider giới hạn 8 KiB, output 2.000 tokens/64 KiB; durable reservation, actor $1/ngày, global $20/ngày; metadata retention cleanup 30 ngày. Kết quả không rõ giữ reservation thận trọng. Không bảo đảm zero retention ở phía Groq.

## Cách Product Owner trải nghiệm

1. Chạy normal development services và Web như repo hiện có; dùng Student development ổn định. Mở `http://localhost:3000/my-roadmaps/intelligence` hoặc **My Roadmaps → Tạo từ CV/JD**.
2. Dán JD: `Required Java and SQL. Redis is nice to have.` Có thể thêm CV, mục tiêu hoặc PDF có text. URL cần HTTPS công khai.
3. Chọn **Phân tích thủ công**, rà soát nhãn/ưu tiên và chọn **Học/Ôn**. CV nhắc tới kỹ năng không tự cập nhật mastery/progress.
4. Chọn **Ghép roadmap công khai**; xem giải thích, chọn canonical candidates nếu muốn bổ sung, ghép lại sau thay đổi và chọn một base trong tối đa ba gợi ý. No-match có **Chọn roadmap nền**.
5. Trong composer, kéo thả hoặc dùng bàn phím, thêm/bỏ/thay node và Undo; **Lưu thay đổi**. Quan hệ học trước chỉ cảnh báo. Nội dung canonical không chỉnh được.
6. Chọn **Mở chế độ học**; mở canonical Item để đọc core knowledge/tài nguyên và ôn câu hỏi. Node unsupported chỉ thông tin và **Yêu cầu bổ sung nội dung**, không có completion giả.
7. Admin mở `/admin/skill-support-requests` để triage; cập nhật không publish nội dung hoặc tự đổi roadmap Learner.
8. Muốn thử Groq: **Rà soát nội dung gửi AI**, xóa thông tin cá nhân còn lại, tick consent rồi gửi. Sửa preview làm consent mất hiệu lực. Dùng dữ liệu tổng hợp khi kiểm thử; chất lượng AI chưa được nghiệm thu.

## Giới hạn và quyết định tiếp theo

- Không OCR; PDF nhiều cột/font/đọc thứ tự bất thường cần Learner review. Đã kiểm PDF Việt hai cột từ Chromium/font hệ thống và malformed header; chưa kiểm PDF mật khẩu, mọi trường hợp malformed/cancel hoặc mọi font/bố cục thực tế. URL không có login/cookie/JS/captcha/crawl; URL PDF dùng download/paste fallback.
- Catalog hiện PREVIEW, không được promote SUPPORTED bằng test. Chất lượng alias, scope và top-3 cần cải thiện trên development data rồi một qualification set mới; không dùng lại holdout đã xem để claim cải thiện độc lập.
- Admin triage metadata dùng last-write-wins; hai Admin có thể ghi đè note/status. Không ảnh hưởng learning history, publication hoặc payment.
- Chưa chạy toàn bộ regression R1–R7, kiểm thử tải production hoặc UAT người thật. **HUMAN VALIDATION PENDING** cho usefulness, hiệu quả học tập và vận hành thực tế.
- Đề xuất PO amend Master Plan để ghi nhận authorization CV/JD + personal customization hiện tại, thay disposition deferred/removed trong lịch sử. Báo cáo không tự cập nhật authority, mở R8/R9 hoặc đóng phase.
- PO cần chốt quality thresholds và pilot/rollout sau khi gap matching/provider đã được giải quyết. Không coi implementation presence hoặc 8 browser tests là full product acceptance.
