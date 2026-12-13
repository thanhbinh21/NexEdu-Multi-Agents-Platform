# NexEdu · CV/JD → Learning Roadmap | Review và Implementation Plan

> **PO đã duyệt P0–P4 · 12/12/2026.** Xem §7 để biết kết quả triển khai và giới hạn. §§1–6 lưu bối cảnh và quyết định trước triển khai.

**Mục tiêu** — Giúp người học chọn đúng nội dung và độ sâu từ kinh nghiệm tự khai hoặc yêu cầu công việc, giữ hành trình demo đến lưu và học tiếp.

**Kiến trúc** — Giữ Skill làm đơn vị xác nhận. Dùng bằng chứng trong từng nguồn để gợi ý Item dưới Skill. Catalog quyết định nội dung công khai, Learning dựng và lưu bản cá nhân, AI chỉ đề xuất.

**Công nghệ** — Next.js, TypeScript, Zod, Kong, NestJS, Prisma/PostgreSQL, Vitest và Playwright hiện có. Phạm vi theo yêu cầu PO trong phiên này và [Master Product Plan](MASTER-PRODUCT-PLAN.md) dòng 40, 136, 290, 566–567, 599.

## 1. Quyết định đề xuất

| Câu hỏi | Kết luận |
|---|---|
| Pipeline hiện tại có đúng không? | **Đúng về phân quyền và trình tự.** Review trước, preview từ Catalog, xác nhận rồi mới lưu. Độ chính xác và chiều sâu từng trường hợp còn cần đo. |
| Có cần Skill không? | **Giữ.** Một Skill nối nhiều cách viết, nhiều đoạn CV/JD và nhiều Item. Người dùng có thể bỏ cả nhóm, truy ngược bằng chứng và bổ sung mục tiêu. Có thể tìm Item trực tiếp từ câu mô tả rồi đặt dưới Skill để duyệt. Chưa có bằng chứng phương án bỏ Skill tốt hơn. |
| AI có thể hơn Standard ở đâu? | Phân biệt vai trò thực hiện, mức tiếp xúc, phạm vi chuyên sâu và nhu cầu JD ngầm trong câu dài. Chỉ có giá trị khi gợi ý có bằng chứng, sửa được và làm thay đổi lựa chọn học đúng hướng. Hiện AI chủ yếu bổ sung ứng viên, ưu tiên JD còn trống, vai trò và sắp xếp. |
| Đáng làm trước? | **Duyệt P0 và P1 trước.** Đo đúng bản cuối, làm rõ độ phủ và thao tác chọn. Chỉ mở từng thử nghiệm P2–P4 khi có sai lệch cụ thể. Giữ mặc định Standard và khả năng AI hiện hữu. |

**Mốc dừng hợp lý** — Nếu sau P1 người dùng đã phân biệt được nội dung khớp một phần, tự điều chỉnh được phạm vi qua luồng hiện có và chưa có sai lệch đáng kể trên tập đối chiếu, dừng ở đó. Không có mục tiêu tăng số Item hay số lần gọi AI.

## 2. Cơ sở và giới hạn

- [Đặc tả tháng 10](../product/CV-JD-INTELLIGENCE-FEATURE.md) mô tả chọn roadmap nền. [Kế hoạch hoàn thiện tháng 11](../superpowers/plans/2026-11-25-cv-jd-my-roadmap-completion-implementation-plan.md) và [refinement tháng 12](../superpowers/plans/2026-12-05-cv-jd-roadmap-builder-refinement-implementation-plan.md) giải thích V2. Phân biệt chỉ đạo thu hẹp sản phẩm cũ ở Master dòng 428 với các checkpoint L06 và tích hợp sau đó. Bảo trì builder hiện hữu, không mở nền tảng tuyển dụng hay AI Functional Completion.
- [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md) giữ chấm retrieval xác định. [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md) giới hạn self-report ở định hướng học. `EVIDENCED` chỉ cho biết có lời khai phù hợp. [ADR-018](../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) là tiền lệ đề xuất có duyệt trong Course, không cấp quyền publish cho builder. [ADR-019](../decisions/ADR-019-platform-service-ownership.md) và [owner map](../architecture/SERVICE-OWNERSHIP.md) giữ ranh giới service. Tuân thủ [policy](../../AGENT-POLICY.md) và [standards §§5, 9–10](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) về consent, quyền nguồn, accounting và recovery.
- **Lịch sử để định hướng, không dùng làm điểm HEAD.** [Báo cáo refinement](../testing/CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md) dòng 153–170 ghi 65/80 dùng AI, 14 fallback, một ca lỗi, AI chưa vượt deterministic trên snapshot đó. Kế hoạch tháng 11 dòng 269–271 ghi V3 mention P/R 93,75%/93,75%, priority macro-F1 70,9%, negation 84,6%, V2 mapping accuracy 54,9%. Khác rubric, tập và thời điểm. Kế hoạch 05/12 §8 ghi LIVE CV, JD, CV+JD đã lưu/mở lại sau sửa scope bịa, supersede §7 về LIVE. Không chứng minh ưu thế học tập hoặc failover.
- **Giới hạn lần này.** Đọc Git, source, schema, fixture, test và JSON tĩnh. Không build, chạy test, gọi API/provider, truy cập DB, runtime hay Production. Không có số liệu mới về chất lượng, chi phí, thời gian hoặc người dùng thật. Các ví dụ dự đoán dưới đây cần xác nhận sau duyệt.

## 3. Từ nguồn đến lúc học

Đường dẫn và số dòng theo HEAD trên. Ký hiệu dùng xuyên suốt để xác định file chịu tác động.

| Mã | Source và vai trò |
|---|---|
| W | [Trang](../../apps/web-client/src/app/(learning)/my-roadmaps/intelligence/page.tsx) → [personal-roadmap-intelligence.tsx](../../apps/web-client/src/components/roadmap/personal/intelligence/personal-roadmap-intelligence.tsx) trong `apps/web-client/src/components/roadmap/personal/intelligence/`. Cùng thư mục có [review](../../apps/web-client/src/components/roadmap/personal/intelligence/personal-career-skill-review.tsx) và [draft](../../apps/web-client/src/components/roadmap/personal/intelligence/personal-career-draft.ts). |
| B | [BFF](../../apps/web-client/src/lib/server/personal-roadmap-bff.ts) 14–80, [analyze](../../apps/web-client/src/app/api/roadmap-intelligence/analyze/route.ts), [Kong](../../kong.yml) 461–585 và [controller](../../services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-intelligence.controller.ts) 42–79. |
| A | [career-intelligence.service.ts](../../services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.ts), [public-jd-import.ts](../../services/learning-service/src/modules/roadmap-knowledge/career-intelligence/public-jd-import.ts) và [career-roadmap-generation.ts](../../services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-roadmap-generation.ts) trong Learning. |
| T | [career-intelligence.ts](../../packages/types/src/career-intelligence.ts), [career-skill-composition.ts](../../packages/types/src/career-skill-composition.ts), [personal-roadmap.ts](../../packages/types/src/personal-roadmap.ts) 16–36 và [roadmap.ts](../../packages/types/src/roadmap.ts) 180–215, 467–520 trong `packages/types/src/`. |
| C | [Catalog controller](../../services/catalog-service/src/modules/roadmap-catalog/api/roadmap.controller.ts) 51, 108 và [course-roadmap-client.ts](../../services/learning-service/src/modules/roadmap-knowledge/clients/course-roadmap-client.ts) 50–100. |
| L | Learning [personal-roadmap-skills.ts](../../services/learning-service/src/modules/roadmap-knowledge/roadmap/personal-roadmap-skills.ts) 63–316, [personal-roadmap.service.ts](../../services/learning-service/src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.ts) 369–379, 763–801, 1850–1863, [schema](../../services/learning-service/prisma/schema.prisma) 1072–1104. |

### 3.1 Nhập và xác nhận nguồn

1. W 139–222, 473–575, 1418–1490 cho dán text hoặc PDF riêng cho CV/JD. PDF.js chạy trong browser, kiểm chữ ký, 5 MiB, 20 trang, 10 giây. Nối chuỗi bằng khoảng trắng, ngăn trang bằng dòng trống. Không OCR. PDF scan, khóa hoặc quá hạn có đường dán text. Cột và tiêu đề dòng có thể bị trộn, làm mất ranh giới Required/Preferred trước cả hai bộ phân tích.
2. Chỉ JD có URL. W gọi `/api/roadmap-intelligence/import-jd-url`. A 456–461 kiểm flag, độ dài URL và rate. Importer 13–140 kiểm HTTPS công khai và kết nối ghim địa chỉ qua mỗi redirect, tối đa 3 redirect, 8 giây, 2 MiB. Ưu tiên JSON-LD JobPosting, sau đó HTML tĩnh đã lọc hoặc text/plain, 30–24.000 ký tự. Không chạy JS. JobPosting chỉ có title có thể lấn phần mô tả ở HTML. Cho kiểm tra text và dán lại khi lỗi.
3. W 577–669, draft 107–121 gửi nguồn text tới NexEdu sau đồng ý. V2 một CV, một JD hoặc cả hai, không nhận GOAL làm nguồn phân tích. Tổng tối đa 30.000 code point và 96 KiB. Thay nguồn hủy công việc cũ, kiểm actor và revision khi nhận kết quả. B kiểm origin, giới hạn JSON analyze 128 KiB, proxy qua `/learning/api/roadmap-intelligence/*`, Learning kiểm đăng nhập và tài khoản active, trả `ApiResponse<T>`.
4. W lấy Catalog qua [action](../../apps/web-client/src/app/actions/roadmap.ts) dòng 5. Learning tự lấy snapshot nội bộ từ Catalog, lọc public. Preview ở owner mới là căn cứ lưu. Không tin ID, scope hoặc trạng thái hiển thị từ client.

### 3.2 Standard và AI Analysis

| Khía cạnh | Standard | AI được chọn và đủ điều kiện |
|---|---|---|
| Nền chung | A 463–511 lấy profile, kiểm feature, chạy T 704–868. Từ điển chung, nhóm công nghệ, alias, tên Skill roadmap và Item công khai. Nhận thêm nhãn lạ ngắn trong dòng Skills/Tech stack, đánh dấu cần xác nhận. | Chạy cùng nền trước. Prompt chứa text đã che và `knownSpans`. AI kiểm tài liệu, nhận diện role/company, span, priority, thứ tự và stage. Có thể bác tài liệu đã qua rule. |
| Chuẩn hóa | T 205–305, 728–868 dùng biên từ, ưu tiên match dài không chồng, chặn vài ngữ cảnh nhiễu, phân nhóm OR, gộp theo `skillKey` như K8s/Kubernetes. Phân loại ngôn ngữ, framework/runtime, dữ liệu, cloud, công cụ, kiến thức và nhóm khác. | A 255–380, 575–621 xác minh đoạn theo nguồn và offset UTF-16, V2 có tìm lại nhãn khi lệch vị trí. Bỏ trùng span. Chỉ thêm nhãn hợp lệ, không chồng, tối đa 100, `AI_CANDIDATE` cần xác nhận. |
| Phủ định và độ chắc | T 307–429 dùng mệnh đề, từ trước/sau. CV “no experience with X” hoặc “muốn học X” → UNKNOWN, “chưa từng dùng X” có thể EXCLUDED. JD “not required” → NOT_REQUIRED, cấm dùng → EXCLUDED. Còn lại có thể ASSERTED dù chỉ liệt kê. | Learning tính lại negation/evidence từ nguồn. Không tin cờ negated của model. V2 lấy scope từ văn bản. Với span trùng chỉ bổ sung scope trống và ưu tiên JD ASSERTED còn UNSPECIFIED. Không tự gỡ kết quả rule sai. |
| Ưu tiên và kinh nghiệm | CV là CLAIM, UNSPECIFIED. Gợi ý PRACTICE/WORK từ lab, tutorial hoặc production. JD là REQUIREMENT, xét heading, dấu hiệu MUST/NICE và phạm vi. Khử trùng theo nguồn, nhãn, scope, ưu tiên, trạng thái, exposure và nhóm thay thế. | Có thể nhận ra công nghệ ngoài từ điển, phân biệt trọng tâm và đề xuất nhóm. Chưa có contract gắn số dự án, vai trò thực hiện, thời gian, mức tự chủ, tần suất độc lập hoặc độ thành thạo với từng Skill. |
| Hỏng hoặc thiếu | A 140–185 đánh giá text gộp, có thể bỏ sót một nguồn kém khi nguồn kia hợp lệ. Mất Catalog có thể trích bằng từ điển, không bảo đảm preview. Feature false hoặc không xác định chặn analyze/match kể cả Standard (A 406–438, 683–686). | A 492–627 có fallback deterministic khi thiếu consent hợp lệ, giới hạn, output rỗng/sai, lỗi provider. Nhánh mất Catalog với AI trả sớm trước document gate. Assessment invalid trả phản hồi sửa nguồn. Không tính fallback là AI thành công. |

**Ý nghĩa khi ghép nguồn.** T 870–935 so sánh cùng identity và scope, xét exposure khi yêu cầu production, dùng nhánh thay thế tốt nhất cho OR. CV_ONLY cho biết ứng viên tự khai. JD_ONLY không đánh giá ứng viên. Với cả hai, MISSING nghĩa là chưa thấy trong CV, REVIEW là bất định hoặc mâu thuẫn, EVIDENCED là có căn cứ văn bản theo rule. Ví dụ CV chỉ kể lab và JD yêu cầu vận hành thực tế cần được rà soát. Nếu JD không có scope, một lần liệt kê cũng có thể đủ cho EVIDENCED. Không tự bỏ Skill đó hay ghi mastery.

**Giới hạn đo tần suất.** Hai dòng giống nhau có thể bị gộp trước khi nhóm. Đếm `skill.evidence.length` sẽ bỏ mất lần lặp thực hoặc đếm alias thành nhiều lần. Ngược lại, lặp từ khóa ở tiêu đề, footer và danh sách không tạo ba dự án. Tìm lại nhãn bằng `indexOf` trong A 280–313 có thể chọn nhầm câu khi một nhãn xuất hiện cả trong lời phủ định và kinh nghiệm thật.

### 3.3 Review, gợi ý hệ thống và bản cá nhân

- **Review** — W 638–753, 1648–1715, review 43–198. Web nhóm lại requirements, giữ lựa chọn khi bằng chứng vẫn khớp. Tìm, lọc, xem trích đoạn đã che, chọn từng Skill, chọn theo danh sách đang hiện, sửa tên, xóa, thêm thủ công hoặc từ Catalog. Chỉ evidence ASSERTED hợp lệ được chọn. Bulk bỏ qua ambiguity chưa xác nhận (T 912–920, draft 183–189). Chọn riêng mặc định LEARN. Có thể bỏ chọn và quay lại trước khi lưu.
- **Hai kết quả tách biệt** — W 753–846 chạy `match` song song với `/api/my-roadmaps/preview`. T 922–935 ưu tiên gap JD đã chọn, nếu hết gap dùng JD, cộng mục tiêu thủ công. Không có JD đã chọn thì dùng tập đã chọn. T 970–1143 chấm tuyến khả thi theo nhóm yêu cầu, OR lấy điểm cao nhất, MUST trọng số 2, còn lại 1, EXACT đủ điểm, PARTIAL nửa điểm. Xét Role trước, nếu rỗng mới xét Skill có EXACT và tỷ lệ ≥50%. Xếp tối đa ba theo 65% coverage và 35% role relevance cùng quy tắc phá hòa. **100% có thể chỉ là 2/2 điểm cho một gap.** Không đồng nghĩa đáp ứng toàn bộ JD, đủ học liệu hay học xong.
- **Bản cá nhân** — W gửi toàn bộ Skill đã chọn, kể cả tự khai có bằng chứng, theo `mode: SKILLS` cùng `careerDraft.version: 2`. Tối đa 100 Skill. L dùng `prepareCareerDraft`. Nhánh thiếu careerDraft mới dùng composition có thể lấy FULL_ROADMAP (T career-skill-composition 213–265). Trong V2, chọn `catalogRef: ROADMAP` ưu tiên nguồn placement, không tự nhập cả tuyến. Lỗi ranking độc lập với preview.
- **Mapping** — T 486–532, 538–687 so tên, alias, từ tương đương, title và nội dung. Scope đối chiếu inScope, outcomes, loại trừ outOfScope, nhận BASIC/ADVANCED. W 762–764 chuyển tối đa 8 scope JD đã chọn thành level, tối đa 20 term mỗi scope và cờ unmapped. Có catalogRef thì bỏ danh sách scope này. L 145–184 xác minh lại public ID và scope, ưu tiên `itemPreferences`, sau đó ITEM chỉ định hoặc mapping. FULL/PARTIAL/UNSUPPORTED ở đây mô tả phạm vi khớp. FULL với một tên rộng không bảo đảm đủ chiều sâu.
- **Dựng tuyến** — L 63–101, 185–316 chọn stage gợi ý theo nhãn hoặc nhóm theo category, đặt nhóm chưa hỗ trợ cuối theo mặc định. Khi không có gợi ý, xếp nhóm theo ưu tiên cao nhất rồi category. MUST → REQUIRED, UNSPECIFIED → RECOMMENDED, NICE → OPTIONAL. Một Item dùng chung có một placement, giữ nhiều nguồn và importance cao nhất. Chỉ nối `RECOMMENDED_BEFORE` cho prerequisite đã có và tránh chu trình. Không tự kéo thêm tiên quyết. Thứ tự thủ công có ưu tiên. Có cạnh chưa bảo đảm thứ tự hiển thị luôn thuận chiều.
- **AI sắp xếp là thao tác thứ hai** — W 346–360, 846–903, A 641–681 và career-roadmap-generation 5–55. Một lựa chọn AI ở đầu, hai mục đích consent theo profile. Preview native trước, gửi ID Skill có nội dung, priority và tối đa ba tiêu đề Item mỗi Skill. Không gửi lại CV/JD cho bước này. API cho phép constraints lịch, W truyền undefined. Kiểm đúng hoán vị Skill hỗ trợ, stage tối đa 8, cho phép phủ một phần, không thêm ID lạ. Phân ưu tiên trước thứ hạng AI. Owner kiểm lại, Web preview lại. Checkbox learningOrder chỉ áp dụng cho thứ tự ban đầu cùng ưu tiên. Stage và generation vẫn có thể đổi thứ tự cuối.
- **Chi phí và lỗi** — Standard không inference. AI có thể dùng hai thao tác sinh, cộng profile, preview lại và chi phí điều phối. Không suy số physical call từ số thao tác. A 35–39, 520–579, 641–675 giới hạn prompt 20.000 byte, output tối đa 4.000 token hoặc thấp hơn theo profile, deadline owner 40 giây mỗi thao tác, BFF analyze/generate 45 giây. Text hợp lệ vẫn có thể vượt ngân sách prompt. Analysis FALLBACK không xóa lựa chọn AI nên generation vẫn có thể được gọi. Không có canonical fact → 422 trước dispatch. Khi generation lỗi, UI giữ lựa chọn, có thể quay lại đổi phương thức. Không tự lưu preview đầu, không tạo yêu cầu thay thế cho UNKNOWN.
- **Lưu và học** — W 910–1000, 1075–1091, 1869–1955, draft 123–130 và L. Người dùng chỉnh tên, thứ tự, bỏ mục, ghi chú placeholder, preview lại khi thay đổi rồi xác nhận. Owner dựng lại, so `sourceFingerprint` và `draftFingerprint` ràng buộc actor, trả 409 khi lệch. Lưu `PersonalRoadmap.document`, `learningState`, lệnh duy nhất theo owner + commandId. Kiểm GET đúng plan, revision và fingerprint sau ACK, phục hồi cùng lệnh nếu mất ACK. Recipe không cần nguyên văn CV/JD. Nhãn tự thêm, tiêu đề và ghi chú vẫn có thể nhạy cảm.

### 3.4 Tại sao người dùng chọn Skill nhưng học kiến thức?

| Khái niệm | Dữ liệu thực và giới hạn |
|---|---|
| Skill | Ý định có thể xác nhận, liên kết nhiều evidence bằng identity. Một câu có thể nêu nhiều Skill, một Skill có nhiều phạm vi. |
| Knowledge | `RoadmapItem` có ID ổn định. Nội dung gồm scope, outcomes, coreIdeas, nguồn và tùy Item có ví dụ, bài tập, câu hỏi và tham khảo. Dùng lại nội dung công khai qua ref. |
| Topic | Stage là nhóm trong kế hoạch. Bộ lọc chủ đề ở [personal-roadmap-review.tsx](../../apps/web-client/src/components/roadmap/personal/learning/personal-roadmap-review.tsx) 15–40, 68–71 lấy tags hoặc provenance.topic, đọc kiến thức và câu hỏi có sẵn. |
| Note | [personal-progress-controls.tsx](../../apps/web-client/src/components/roadmap/personal/learning/personal-progress-controls.tsx) dòng 67 đọc ghi chú theo placement. Placeholder cho Skill chưa có nội dung nhận ghi chú riêng và yêu cầu hỗ trợ. Không sinh bài học, quiz hoặc trạng thái hoàn thành giả. |
| Learning Path | Trong luồng này là tuyến cá nhân qua groups, placements, relations, nguồn và tiến độ. Không tạo Creator Learning Path, Course hay claim đánh giá mới. |

**Kiểm tra tĩnh với SQL.** [Corpus](../../data/generated/CANONICAL-CORPUS.json) có 70 roadmap, 188 Item tổng cộng, chưa lọc như runtime. [Wave 1 SQL](../../data/canonical/roadmaps/wave1-upgrades-skills.ts) dòng 346–370 có 8 placement. Item `sql` dạy SELECT, JOIN, NULL, GROUP BY và tách transaction, EXPLAIN/index sang `sql-transactions`, `sql-query-plans`. Với nhãn SQL trần, không ref/preference/scope, T 651–673 ưu tiên tên chính xác. L có thể trả FULL cho riêng `sql`. [Integration fixture](../../tests/integration/career-intelligence-runtime.test.ts) 78–91 cũng kỳ vọng một canonical và một private khi chọn SQL và một Skill lạ. Vì thế thêm nhiều dữ liệu hoặc viết lại prompt generation không tự làm lộ trình sâu hơn.

**Ca cần phân biệt.** CV “dùng SELECT trong đồ án”, JD “phải phân tích EXPLAIN và tối ưu chỉ mục SQL”. Nên cho xem căn cứ, gợi ý ôn SELECT và học query plan nếu Catalog xác minh được. Khi người học bỏ SQL, không tự đưa query plan trở lại. Nếu chỉ có JD, không suy đã biết SELECT. Nếu chỉ có CV, hỏi ý định ôn hay mở rộng khi cần, không gán yêu cầu tuyển dụng. Đây là kết quả mong muốn của prototype.

## 4. Vấn đề và lựa chọn

| Ưu tiên | Quan sát từ source | Hệ quả cần kiểm chứng |
|---|---|---|
| F1 · cao | Review 24–62 gắn cùng nhãn cho EXACT và PARTIAL, dùng scope JD đầu tiên không phủ định. W 762–764 có thể lấy nhiều scope hoặc bỏ scope khi chọn ref. L 166–184 quyết định lại. | Người học có thể hiểu nhãn ban đầu như đã bao phủ đủ. Khi đổi sang Catalog cần biết phạm vi nào còn được áp dụng. |
| F2 · cao | W 720–725, 1670–1681 truyền onIntent/onPriority. Review 43–54 chỉ khai báo prop, không dùng trong render. L 174–228 ghi ngữ cảnh Ôn nhưng canonical intent vẫn LEARN. | Chưa có thao tác tương ứng trên thẻ này dù plan 05/12 dòng 217 đề cập Học/Ôn. Chỉ nối callback sẽ không thay đổi độ sâu. |
| F3 · cao | L 245–316 tính outcomes trước khi bỏ placement, sau đó lọc document và skillSources. W 1869–1883 dùng reason ban đầu nhưng lọc link theo bản sửa. | Bỏ hết mục của một Skill trong bản còn Skill khác có thể để lời giải thích tích cực mà không còn link. Cần tách độ phủ Catalog và phần thực giữ. |
| F4 · vừa | T 610–676 có đường rơi từ scope chưa đủ bằng chứng về match theo tên. A 321–322 gọi careerScopeForSpan, T 401–411 không truyền version vào explicitScope như extractor V2. | Có thể mất phạm vi trong ngoặc của ứng viên AI mới hoặc đánh giá quá cao một kết quả chung. Cần case tái hiện. Không nới kiểm tra nguồn. |
| F5 · vừa | T 870–935 gộp OR khi xét gap và demand. W 754–771 tạo selection riêng cho mọi Skill đã chọn. Bulk state ở review 188–197 tính cả ambiguity có thể chọn riêng, trong khi T 916–920 bỏ qua khi chọn hàng loạt. | “A hoặc B” có thể thành học cả hai nếu chọn tất cả. Checkbox có thể vẫn mixed sau bulk. Cần giải thích và giữ quyền chọn cả hai. |
| F6 · vừa | W 160–205 làm phẳng dòng PDF. A 280–313 sửa offset theo nhãn, T 855–865 gộp trùng. | Thứ tự mục, độ chắc của bằng chứng và tần suất dễ bị hiểu sai. |

| Phương án | Giá trị cho Standard và AI | Contract, chi phí, rủi ro và đường lui | Phân loại |
|---|---|---|---|
| Giữ pipeline, review, owner và save hiện tại | Giữ demo, khả năng truy nguồn và sửa. Còn giới hạn F1–F6. | Không thay đổi. Là đối chứng và lựa chọn khi chưa đủ bằng chứng. | KEEP CURRENT |
| Giải thích độ phủ và chọn hàng loạt | Cả hai hiểu đúng phần giữ, phần còn thiếu. | Chỉ Web, không inference hay đổi bản lưu. Có thể gỡ độc lập. | SAFE IMPROVEMENT |
| Sửa quy tắc theo lỗi tái hiện | Cải thiện đầu vào chung. Thay đổi span có thể đổi cả AI prompt và ranking. | Test từng rule riêng, không đổi V1. Hoàn nguyên rule nếu recall giảm. | CONDITIONAL IMPROVEMENT |
| Chọn độ sâu bằng Item công khai, kèm gợi ý trực tiếp từ câu | Tăng độ cụ thể cho cả hai. Ưu tiên trước mở rộng AI. | Dùng draft V2 và allowlist owner. Có thể tăng thời gian resolve và số lựa chọn. Bỏ gợi ý để về mặc định. | CONDITIONAL IMPROVEMENT |
| AI đánh giá ngữ cảnh trong lần analyze hiện có | Hữu ích nếu phân biệt được vai trò, mức dùng và mục tiêu ngoài rule. | DTO tùy chọn, thêm token và nguy cơ fallback. Bỏ enrichment, giữ AI hiện tại. | CONDITIONAL IMPROVEMENT |
| Bỏ Skill, luôn nhập toàn tuyến, AI viết bài/ID hoặc tự suy mastery | Dễ tăng số mục và sai phạm vi, mất liên kết xác nhận. | Đổi authority, data model, chi phí, khó rollback dữ liệu. Không đưa vào triển khai. | HIGH RISK |

## 5. Implementation Plan đề xuất

Mỗi ô dưới đây là công việc **sau phê duyệt**. Với thay đổi hành vi, viết test chỉ ra lỗi hoặc hành vi mới, chạy thấy thất bại đúng nguyên nhân, sửa tối thiểu, chạy lại rồi review diff và hành trình liên quan. Từng task có thể bị từ chối riêng. Không tự mở phase tiếp theo.

### P0 · Khóa đối chứng trước khi đổi chất lượng

- [ ] **0.1 · SAFE IMPROVEMENT · Đo từ nguồn đến bản cuối.** [Runner](../../services/learning-service/scripts/evaluate-career-intelligence-holdout.ts) 683–732 chỉ gọi extractor/matcher từ dist. [Holdout V3](../../services/learning-service/test/career-intelligence/fixtures/career-intelligence-holdout-v3.json) 1–7 khóa 66 roadmap, 132 Item công khai, PENDING_REVIEW. Không so chênh lệch số lượng với toàn corpus như tăng trưởng public. Không dùng điểm matcher thay chất lượng preview.
  - Chạy lại V2/V3 cục bộ đúng hash sau build types. Bổ sung ca thiếu trong [test T](../../packages/types/test/career-intelligence.test.ts), [integration](../../tests/integration/career-intelligence-runtime.test.ts) và [E2E](../../tests/e2e/roadmap/career-intelligence.spec.ts) theo ma trận §6. Ghi riêng snapshot public hiện hành và expected Item/loại trừ do người duyệt xác định trước khi xem kết quả. Không sửa gold cũ.
  - **Đạt khi** tái lập được baseline theo nguồn, phân tách lỗi extraction, mapping, nội dung chưa có và thay đổi sau review. Mỗi case nối được Skill → Item → placement → readback. Không kết luận trên ca thiếu nhãn hoặc bị skip. Chỉ bổ sung kiểm thử, không đổi sản phẩm. Cần Catalog tương ứng và guard Development cho integration.

### P1 · Làm rõ kết quả hiện có, chưa đổi mapping

- [ ] **1.1 · SAFE IMPROVEMENT · Hiển thị đúng phạm vi (F1, F3).** W review và phần outcomes, `personal-career-skill-review.test.tsx`, `personal-roadmap-intelligence.test.ts`, E2E. Phân biệt “Có nội dung liên quan”, “Khớp một phần”, “Chưa kiểm tra”. Khi nhiều scope hoặc có ref, chỉ coi badge là sơ bộ. Ở preview hiển thị Item còn giữ theo giao với placements hiện tại, tách khỏi lý do Catalog ban đầu.
  - **Đạt khi** hai scope JD khác nhau, ref thủ công, bỏ một hoặc hết Item của một Skill, Item chung hai Skill, Catalog thiếu và placeholder đều cho số/link đúng, kể cả sau refresh. Không biến mục đã bỏ thành yêu cầu hỗ trợ. So cùng input phải giữ nguyên payload, fingerprint và kết quả lưu. Rủi ro nhãn gây hiểu nhầm, rollback riêng phần hiển thị.
- [ ] **1.2 · SAFE IMPROVEMENT · Minh bạch lựa chọn (F5).** W review, draft và hai file test cùng tên. Dùng lại quy tắc bulk trong T, chỉ rõ ứng viên phải chọn riêng và nhóm “hoặc”. Cho biết khi đã chọn cả hai. Dựa trên lựa chọn thực để mô tả checkbox. Không tự quyết định nhánh hay đổi tập đã chọn.
  - **Đạt khi** React hoặc Vue, một ứng viên mơ hồ, một phủ định và một mục bị ẩn qua filter. Bulk chỉ đổi bằng chứng hợp lệ như hiện tại, thao tác từng mục vẫn được, diễn giải trạng thái mixed đúng, dùng bàn phím và nhãn đọc màn hình được. Test không có lựa chọn, chỉ ambiguity, cùng Skill có evidence hỗn hợp. Rủi ro thay đổi selection, chỉ nhận diff giải thích/hiển thị có payload tương đương. Gỡ riêng UI nếu không đạt.

### P2 · Sửa sai có bằng chứng, mỗi lỗi một quyết định

- [ ] **2.1 · CONDITIONAL IMPROVEMENT · Ranh giới văn bản và priority (F6).** W `extractPdfText`, `personal-pdf-extraction.test.ts`, T `extractCareerMentions` và test T. So cùng nội dung dán với PDF có dòng Required, Preferred, hai cột và từ bị chia nhỏ. Nếu chứng minh mất heading làm sai priority, giữ ngắt dòng đáng tin từ PDF trong giới hạn hiện có. Chỉ chỉnh rule heading hoặc phủ định khi text đúng vẫn sai. Không tự suy layout cột hay thêm OCR.
  - **Đạt khi** sửa đúng ca sai, không giảm precision/recall trên phần còn lại, không ghép nhầm Node.js, C++, .NET, từ tiếng Việt hoặc OR. Scan, PDF khóa, giới hạn byte/trang, hủy và dán lại vẫn hoạt động. Rủi ro đổi offset và consent, luôn tạo revision mới khi text đổi. Khôi phục parser cũ nếu test đối chứng giảm.
- [ ] **2.2 · CONDITIONAL IMPROVEMENT · Chặn khớp scope quá rộng (F4).** T `careerScopeForSpan`, `explicitScope`, `evaluateMapping`, A `parseMentions`, L `prepareCareerDraft`. Test T, [test A](../../services/learning-service/test/career-intelligence/career-intelligence.service.test.ts) và integration. Tái hiện nhãn lạ kèm ngoặc, scope một phần, đã loại trừ, nhiều nghĩa và scope ngoài từ điển. Chỉ khi có sai khác, truyền đúng version cho nhánh AI V2. Nếu thiếu căn cứ scope, giữ kết quả nền như lựa chọn liên quan khi hợp lệ, không gọi EXACT chỉ nhờ tên. Không lấy scope bịa từ model.
  - **Đạt khi** cùng span cho scope V2 nhất quán, outOfScope không thành đầy đủ, SQL trần còn dùng được, unknown vẫn thêm thủ công, V1 không đổi. Chấm cả ranking và preview vì dùng chung matcher. Có thể tăng placeholder hoặc 422 generation. Nếu mất match hợp lệ, hoàn nguyên từng rule, không nới validation.

### P3 · Cá nhân hóa có kiểm soát, dùng native trước

- [ ] **3.1 · CONDITIONAL IMPROVEMENT · Học, ôn và ưu tiên (F2).** Cần PO chốt ý nghĩa Ôn. Đề xuất Ôn là chỉ dẫn cá nhân, không giảm MUST của JD hoặc xác nhận thành thạo. W review dùng callback hiện có cho Skill đã chọn. Phân biệt ưu tiên cá nhân với trọng số yêu cầu gốc vì W 825 hiện dùng override cả khi match. Giữ điểm JD gốc khi chỉ đổi ý định học. L kiểm Item trùng nguồn LEARN/REVIEW, thống nhất ngữ cảnh và intent của projection trước khi hiển thị. Kiểm test W, L và E2E.
  - **Đạt khi** CV-only đổi Học/Ôn, JD MUST vẫn có nhãn gốc, cùng Item có hai ý định ưu tiên học khi còn nguồn LEARN, lựa chọn không mất khi lọc. Preview và reload giữ ngữ cảnh đã duyệt. Không yêu cầu lưu raw evidence, đổi schema hoặc làm lại roadmap cũ. Nếu phải thêm trạng thái bền vững để đáp ứng định nghĩa mới, dừng xin quyết định riêng. Bỏ control mới để quay lại LEARN.
- [ ] **3.2 · CONDITIONAL IMPROVEMENT · Thử chọn độ sâu theo Item (F1, F4 và SQL).** Sau P0 và các sửa scope cần thiết, độc lập với 3.1. W review/draft, T `resolveCareerSkillItems`, `careerNativeDraftSchema`, L 145–184, 245–316. Trên một số Skill có gold, so mặc định với danh sách ngắn gồm nền tảng, nội dung đúng yêu cầu và phần mở rộng có giải thích. Dùng title, inScope, outcomes, outOfScope và prerequisite hiện có. Chỉ đề xuất mục hợp lệ. Khuyết tiên quyết thì nêu gợi ý, không tự thêm. Dùng `itemPreferences[skillId]` tối đa 20 ID sau khi người học chọn. Không gửi preference khi chưa chỉnh. L hiện hạ coverage khi có preference, phải giải thích tách biệt.
  - **Đối chứng mapping trực tiếp.** A giữ tham chiếu câu đã duyệt. Thử đối chiếu cụm hành động trong câu với outcomes của ứng viên T ngay trong phạm vi Skill đã chọn. So ba nhánh cùng Catalog và cùng lựa chọn ban đầu gồm mặc định, chọn từ danh sách theo Skill, danh sách được xếp lại bằng câu. Ví dụ “đọc kế hoạch thực thi” có thể đưa query plan lên trước khi có căn cứ. Nếu nhãn Skill vắng, chỉ gợi ý xác nhận Skill mới có dẫn chứng. Không gắn Item ngầm hoặc gửi câu riêng tư thêm lần nữa.
  - **Đạt khi** tăng tỷ lệ bao phủ đúng nhu cầu chuyên sâu so với mặc định, không tăng mục ngoài phạm vi, không làm mất nội dung nền bắt buộc. Kiểm SQL/EXPLAIN, React so với React Native, ID ẩn, ref đổi, trùng Item, branch loại trừ nhau, thứ tự tay và stale 409. Nếu ứng viên tốt nằm ngoài tập owner cho phép, ghi gap Catalog/matcher, không bypass. Nếu thứ tự trái prerequisite, chỉ cảnh báo trong thử nghiệm, giữ chỉnh tay. Rollback bỏ UI gợi ý, vẫn đọc được dữ liệu V2 đã lưu.
- [ ] **3.3 · CONDITIONAL IMPROVEMENT · Nhu cầu ngoài Catalog.** W review, W placeholder và L 180–207. Tận dụng ghi chú và yêu cầu hỗ trợ hiện có. Với Skill đã chọn nhưng thiếu nội dung, cho người học tự chọn chủ đề cần tìm hiểu từ cụm có bằng chứng. Nếu P4 có lợi, có thể thử một đề xuất AI ghi rõ “gợi ý chưa được NexEdu kiểm duyệt”, tách khỏi trích dẫn. Chỉ chuyển vào ghi chú sau khi người học chủ động duyệt. Không tự gửi yêu cầu cho Admin.
  - **Đạt khi** case toàn placeholder vẫn lưu được bằng native, mixed vẫn giữ Item thật, ghi chú riêng có thể sửa/xóa và reload. Không URL bịa, không công khai dữ liệu, không có quiz, completion, ID giả hoặc tăng điểm coverage. Nếu không chứng minh giúp ít thao tác hơn tự ghi chú, giữ placeholder hiện tại. Rollback bỏ gợi ý, giữ notes.

### P4 · Chỉ thử AI khi còn lỗi ngữ nghĩa đáng kể

- [ ] **4.1 · CONDITIONAL IMPROVEMENT · Đánh giá bằng chứng ngay trong analyze (F4, F6).** So Standard, AI hiện tại và AI bổ sung trên cùng ca. Phạm vi A `jsonSchema/parseMentions/analyzeCareerSources`, T `CareerAnalysisResult`, W review/draft, test A, W và [generation](../../services/learning-service/test/career-intelligence/career-roadmap-generation.test.ts). Đề xuất một trường tùy chọn trong kết quả V2 gắn với ID bằng chứng đã xác minh, chỉ mang loại ngữ cảnh, tham chiếu span hợp lệ và khuyến nghị. Schema model và decoder strict phải đổi đồng bộ. Không sửa request save, không lưu profile năng lực.
  - **CV** — Phân biệt liệt kê, học thử, tự triển khai, chịu trách nhiệm vận hành và muốn học. Cân nhắc số dự án độc lập, vai trò cá nhân hay cả nhóm, mốc thời gian rõ, độ gần đây và mức dùng. Ưu tiên hành động cụ thể hơn số lần nhắc. Không cộng dồn thời gian chồng, không suy số năm từ chức danh. Chưa rõ hoặc chỉ một lời khai thì cho xác nhận. “Đã dùng”, “chưa vững”, “muốn học” là lựa chọn người học có thể sửa, không phải điểm mastery.
  - **JD** — Đánh giá nhiệm vụ chính, bắt buộc, lợi thế và lựa chọn thay thế. Tần suất chỉ hỗ trợ khi không trái cue rõ. Không suy người học thiếu năng lực từ JD. Khi ghép nguồn, gợi ý học trước MUST chưa có bằng chứng cùng phạm vi, ôn phần đã có bằng chứng nếu người dùng muốn, đưa NICE xuống sau. Cho xem nguyên do và từ chối. Không tự đổi priority đã duyệt.
  - **Đạt khi** trên ca lặp keyword, hai dự án độc lập, thời gian không rõ, phủ định rồi khẳng định, lab so với production và mong muốn cá nhân, cải thiện đúng ngữ cảnh/ưu tiên theo §6. Span lặp không phân giải được thì bỏ suy luận. Không thêm lượt inference, không tăng trần. Nếu output lỗi, thiếu quyền hoặc vượt chi phí, dùng đường hiện hữu cho request đủ điều kiện, không gọi lại để lấy kết quả đẹp. Rollback prompt và decoder đồng bộ, client chịu được thiếu trường.

## 6. Verification và điều kiện quyết định

| Kiểm tra sau duyệt | Tiêu chí chấp nhận |
|---|---|
| CV, JD, cả hai × tiếng Việt/Anh × Standard/AI | Đúng nguồn, không gán JD cho CV, không tự chọn hoặc suy mastery. Tách precision/recall identity, F1 priority, negation, gap và tỷ lệ phải sửa. Ghi cả tử số và mẫu số. |
| Từ evidence đến kết quả | Đo riêng strict Item precision/recall, false FULL, tỷ lệ MUST có Item đúng scope trên các MUST có hỗ trợ, Item thừa, prerequisite đảo thứ tự, số sửa tay. OR tính một nhu cầu. Chấm trước và sau chỉnh, giữ unsupported ngoài mẫu recall có hỗ trợ và báo riêng. So top 3 và abstain riêng với preview. |
| Chất lượng và hiệu quả | Đề xuất PO duyệt trước thử nghiệm. Không giảm precision/recall tổng và từng nhóm nguồn trên tập khóa. Thử nghiệm mới phải sửa được lỗi mục tiêu. Chỉ giữ xếp hạng trực tiếp nếu tốt hơn danh sách Skill đơn giản. Với AI đề xuất tăng ≥5 điểm phần trăm trên chỉ số chính đã chốt của nhóm khó so với phương án đơn giản tốt nhất, không giảm mapping hoặc tăng fallback. Nếu mẫu quá nhỏ, ghi chưa đủ bằng chứng. |
| Chi phí và fallback | So p50/p95 theo analyze, match, preview, generation và tổng chờ. Ghi logical request, physical attempts, token, chi phí thực nếu có, 422, timeout, fallback, UNKNOWN theo từng operation. Không xem thiếu giá là 0. Nếu chưa có ngân sách/độ trễ chấp nhận được do PO chốt thì không bật cải tiến AI. Không dùng consent cũ hoặc tính fallback thành LIVE thành công. |
| Hồi quy bắt buộc | Không có ID giả, sai actor, rò text/ghi chú, placement trùng, tự lưu, sửa canonical, suy mastery hay đổi progress. Kiểm sai fingerprint, Catalog thay đổi, mất ACK, replay cùng command, nhận lại đúng một plan, reload, bản V1/không careerSource và V2 cũ. Tất cả invariant phải đạt. |
| UX và lỗi | Desktop web, keyboard, trạng thái chờ/rỗng/lỗi, đổi nguồn khi đang chờ, invalid document, zero mention, mất Catalog, hết quyền AI, mất mạng. Giữ lựa chọn và đường quay lại, không lộ lỗi nội bộ. Human usefulness và learning effectiveness vẫn **HUMAN VALIDATION PENDING**. |

**Trình tự kiểm tra dự kiến, chưa chạy trong lượt này.** Chạy hẹp theo task, từ repo root. Build types trước runner vì nó đọc dist. Chạy riêng V2 và V3, giữ hash catalog và module. Không dùng runner offline để nghiệm thu native save.

```powershell
pnpm --filter @lms/types test test/career-intelligence.test.ts test/career-skill-composition.test.ts
pnpm --filter @lms/types build
pnpm --filter @lms/learning-service career:holdout --local --fixture=v2 --extractor=current
pnpm --filter @lms/learning-service career:holdout --local --fixture=v3 --extractor=current
pnpm --filter web-client exec vitest run src/components/roadmap/personal/intelligence
```

Với Learning và integration, xác minh đúng Development target theo policy trước khi dùng wrapper của service, chạy `pnpm --filter @lms/learning-service test test/career-intelligence` và `pnpm exec vitest run tests/integration/career-intelligence-runtime.test.ts`. Kiểm tra điều kiện `runIf` cho case owner tại dòng 78 (chế độ giữ fixture cần kế hoạch quản lý dữ liệu riêng), không coi skipped là đạt. Dùng Web/BFF/Kong, owner services và DB thật, fixture cô lập với kế hoạch cleanup đúng ID. Kiểm trực tiếp bằng Playwright MCP và `pnpm test:e2e tests/e2e/roadmap/career-intelligence.spec.ts` trên Development. Tách ca LIVE có điều kiện ở dòng 16. Chỉ chạy khi có quyền, consent, giới hạn và accounting còn hiệu lực. Không tự bật LIVE, không replay UNKNOWN. Mock chỉ chứng minh nhánh lỗi.

**Bảo toàn và rollback chung.** Không migration, backfill, thay provider, giảm guard hay sửa roadmap đã lưu. Duy trì envelope, quyền actor, giới hạn, consent, feature gate, không ghi raw CV/JD vào log hoặc thêm vào recovery. Khi rollback giữ reader V2, không hạ version dữ liệu. Nếu draft đang mở lệch fingerprint, yêu cầu preview lại và xác nhận. Không thay thế lệnh đang chờ đối soát. Review độc lập trước khi mở rộng. Ghi rõ test đã chạy, skipped và phần thiếu evidence.

## 7. Sổ triển khai Development · 12/12/2026

PO đã duyệt P0–P4 sau khi lập kế hoạch. Trạng thái bên dưới thay thế đề xuất ở §§1–6. Nhánh `binhdevk4`, mốc `b72e78d0`. Không đổi schema DB, cấu hình provider, dữ liệu lịch sử hoặc quyền xuất dữ liệu.

| Task | Quyết định | Kết quả và giới hạn |
|---|---|---|
| 0.1 | FIXED | Đo hai holdout khóa và tích hợp xuyên Kong đến readback. Mở rộng `tests/integration/career-intelligence-runtime.test.ts` với ba ca tiếng Việt chọn hai Item SQL, kiểm trạng thái Redis đang học, Docker không yêu cầu và intent Ôn. |
| 1.1 | FIXED | Review hiện khớp một phần và trạng thái chưa kiểm tra, không kết luận từ scope đầu khi có nhiều scope. Preview đếm số mục thực giữ, phân biệt lựa chọn thủ công. |
| 1.2 | FIXED | Bulk loại ứng viên chưa xác nhận riêng. Hiển thị các Skill thay thế cùng nhóm OR, không ép chọn một nhánh. |
| 2.1 | FIXED | PDF giữ hasEOL kể cả marker rỗng. Test tái hiện hai heading dính nhau. V2 nhận “đang học”, “currently learning” là chưa đủ bằng chứng. Chưa tái bố cục PDF nhiều cột. |
| 2.2 | FIXED / KEPT | Truyền đúng version khi lấy scope từ span. Giữ fallback matcher cũ sau thử nghiệm thất bại bên dưới. Không thay V1. |
| 3.1 | FIXED | Học/Ôn và ưu tiên cá nhân tác động bản cá nhân. Giữ trọng số JD cho ranking. Projection giữ REVIEW và ngữ cảnh Ôn, nếu nhiều nguồn cùng Item thì LEARN thắng. Không ghi mastery. CV UNKNOWN có thể thêm mục tiêu riêng mà không đổi lời khai. |
| 3.2 | FIXED / DEFERRED | Chọn 1–20 Item liên quan có trong tập owner cho phép khi Skill rộng, chưa chọn ref và không có scope JD. Dùng itemPreferences V2, có đường về mặc định. Không thay thứ tự thủ công. Chưa xếp lại Item bằng câu nguồn vì thiếu gold chứng minh cải thiện, không tự kéo cả tuyến. |
| 3.3 | FIXED | Gợi ý chủ đề ngoài danh mục được gắn nhãn chưa kiểm duyệt và chỉ có thể chép vào ghi chú trống sau khi người học chọn. Không tạo canonical ID, tự publish hay gửi yêu cầu hỗ trợ. |
| 4.1 | FIXED | Đề xuất theo bằng chứng CV/JD ở lượt analyze V2 hiện có. Không tăng số lượt, không thay model hoặc trần token. Chất lượng LIVE đánh giá riêng bên dưới. |

### Đối chứng offline

Chạy `pnpm --filter @lms/types build` và runner §6 với snapshot khóa, exit 0. Mỗi dòng 80/80 ca đã chấm. Mapping đo độ chính xác trạng thái, không đo đầy đủ nội dung. Runner báo NOT_ASSESSED, rubric PENDING_REVIEW.

| Bộ | Precision / recall Skill trước và sau | F1 priority / negation | Scope accuracy | Mapping trước → thử → cuối | Role đúng trước → thử → cuối |
|---|---|---|---|---|---|
| V2 | 94,44% / 100% | 94,44% / 84,10% | 11,76% | 54,90% → 45,10% → 54,90% | 29 → 26 → 29 trên 30 |
| V3 | 93,75% / 93,75% | 70,92% / 84,55% | 5,56% | 47,66% → 40,63% → 47,66% | 26 → 23 → 26 trên 29 |

Hạ toàn bộ hit thiếu overlap xuống PARTIAL hoặc UNSUPPORTED làm mất kết quả đúng. Đã rút thay đổi này. Matcher vẫn có thể đánh EXACT theo tên rộng dù scope chưa được chứng minh. Native kiểm scopeReferences, unmapped và ID. Không nới allowlist. Ví dụ corpus tĩnh chỉ cho phép một phần trong tám placement SQL khi gọi resolveCareerSkillItems với includeRelated. Người học có thể thêm `sql-safe-queries` vào `sql`, chưa bảo đảm mọi mục chuyên sâu đều được đề xuất.

### Kiểm chứng và review

- TDD đã tái hiện PDF mất ngắt dòng, checkbox tính nhầm ứng viên mơ hồ, thiếu control và intent luôn LEARN. Vitest types 93/93 trên hai file với timeout 30 giây. Không dùng timeout để bỏ assertion.
- Integration Development qua Kong và Learning sau guard DB, `CAREER_RUNTIME_TEST=true`, lọc `standard V2 saves|keeps reviewed SQL depth`. Trước thay đổi 3/3 ca nguồn tiếng Anh, sau bổ sung 6/6 ca Anh–Việt, 7 ngoài bộ lọc. Tạo, lưu và đọc lại đúng document, dùng cleanup fixture của suite. Các ca tiếng Việt chứng minh giữ hai mục và REVIEW, không chứng minh người dùng học hiệu quả hơn.
- Review GPT-6 Luna High phát hiện nhãn OR thiếu tên lựa chọn, trạng thái PARTIAL dễ lẫn với việc chủ động giới hạn chủ đề. Đã sửa. Giữ giới hạn mapping nêu trên. Human validation pending.
- Sau review, người dùng có thể sửa kinh nghiệm tự khai cho Skill từ CV (đã dùng, chưa vững, chưa có kinh nghiệm, muốn học). “Đã dùng” gợi ý Ôn, các mức khác gợi ý Học. Có thể đổi mục tiêu tiếp. Câu trả lời tự đánh giá chỉ ở phiên chọn Skill, không thành hồ sơ năng lực. Với tập lớn hơn 20 Item, cần thu hẹp trước khi tùy chọn.

### Kết quả kỹ thuật

Trên Development, guard xác minh đúng target trước test. Learning, Catalog và AI dùng các database Development riêng trên PostgreSQL cục bộ, Auth qua cấu hình Development. Không chạy migration.

| Phạm vi | Kết quả |
|---|---|
| Vitest trên `packages/types` | 93/93 hai file career-intelligence và career-skill-composition |
| Vitest trên `services/learning-service/test/career-intelligence` | 98 qua sau sửa bộ lọc, 1 bỏ qua do chưa bật kiểm tra mạng TLS công khai. Build Learning chạy lại exit 0. |
| Vitest trên `apps/web-client/src/components/roadmap/personal/intelligence` | 57/57 sau sửa mobile |
| Playwright Chromium với `tests/e2e/roadmap/career-intelligence.spec.ts`, 1 worker, retries 0 | 5 ca Standard/PDF/recovery qua tính theo kết quả cuối từng ca chạy chọn lọc. Bao gồm CV, JD, CV+JD, xác nhận Ôn qua combobox, lưu và đọc lại, PDF, mất ACK. Không chạy toàn bộ suite. |
| Build và kiểm tra tĩnh | Exit 0 cho build @lms/types, @lms/learning-service và web-client (88/88 trang), Web tsc --noEmit, ESLint 4 file Web thay đổi và git diff --check |

Playwright tái hiện lỗi thanh bên ở 320 px. Khi mở, callback đóng thay đổi làm effect của shell chạy lại và tự đóng. Cố định callback tại màn hình CV/JD, giữ nguyên shell chung. Chạy lại CV+JD qua cả kiểm tra nút lưu ở 1280/390/320 px và tìm đúng liên kết lịch sử trong thanh bên đã mở.

### Đối chứng AI Development LIVE

Chromium qua Web và CPM, tài liệu tổng hợp, consent riêng, chạy tuần tự. Baseline đo prompt cũ trên luồng đã có P1–P3. Không phải đối chứng hai checkout độc lập. Mỗi ca thành công có analyze và organize, lưu rồi mở lại. Số giây đo từ trình duyệt, cột tạo gồm cả preview.

| Phiên bản | Hành trình | Lưu và mở lại | Phân tích / tạo (giây) | Kết quả |
|---|---|---|---|---|
| Prompt cũ | CV, JD, CV+JD mỗi ngôn ngữ Anh và Việt | 6/6 | 5,19 / 8,72 trung bình 5 ca | Ca CV Anh đầu chưa đo thời gian. Không có trường nhận xét theo bằng chứng. |
| P4 lần đầu | CV Anh | 1/1 | 5,88 / 7,59 | 3 Skill, 5 vị trí, 3 giai đoạn. 5 nhận xét gồm 3 LISTED, 1 IMPLEMENTED và 1 LEARNING. |
| P4 lần đầu | JD Anh | 1/1 | 7,93 / 8,95 | 4 Skill, 5 vị trí, 3 giai đoạn. Bộ kiểm tra loại toàn bộ nhận xét dùng nhãn CV. |
| P4 lần đầu | CV+JD Anh | 0/1 | Không có cặp số đo | Groq HTTP 400 JSON_VALIDATION_FAILED. Trả Standard, dừng trước organize. |
| P4 sau chỉnh schema | CV Việt | 1/1 | 12,70 / 8,52 | 3 Skill, 5 vị trí, 3 giai đoạn. 5 nhận xét, trong đó có WANTS_TO_LEARN chưa có bằng chứng. |
| P4 sau chỉnh schema | JD Việt | 1/1 | 4,84 / 5,60 | 4 Skill, 5 vị trí, 3 giai đoạn. Nhận đúng 2 MUST và 1 NICE. Đề xuất Ôn cho một yêu cầu chưa có CV. |
| P4 sau chỉnh schema | CV+JD Việt | 1/1 | 6,30 / 7,04 | 4 Skill, 8 vị trí, 4 giai đoạn. 2 LISTED, 1 LEARNING, 2 MUST. |

CPM ghi 12 lượt cũ với 13.840 token và 5 lượt Anh mới với 5.421 token đã biết, trong đó một lượt lỗi thiếu usage. Đã dừng khi UNKNOWN. PO duyệt riêng 3 ca Việt còn lại, không phát lại ca lỗi. Cả 6 lượt Việt SETTLED với 8.931 token. Tổng 23/48 physical calls, 28.192 token đã biết, cộng dự phòng 12.000 thành 40.192/300.000. Theo [bảng giá DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) giả định cache miss 0,30 USD input và 1,20 USD output mỗi triệu token, phần DeepSeek quan sát được ước tính 0,001572 USD trước và 0,001257 USD sau, tổng khoảng 0,00283 USD trên trần 2 USD. Groq dùng tuyến miễn phí. Không có đối soát hóa đơn đầy đủ. Sau nâng cấp 5/6 hành trình AI đã lưu và mở lại so với 6/6 ban đầu. Không kết luận tiết kiệm, nhanh hơn hay tốt hơn từ hai nhóm khác phiên bản và thiếu một lần tạo.

**Sửa sau LIVE.** Nhãn muốn học cần cụm ý định trực tiếp trước Skill. Chỉ giữ gợi ý Ôn với tín hiệu đã triển khai, vận hành hoặc sử dụng ở mức hạn chế. Khi JD chỉ nêu nhu cầu hoặc CV chỉ liệt kê tên, đổi gợi ý Ôn thành hỏi người học. Không phát thêm request LIVE để thử bộ lọc này.

**4.1 FIXED về contract, DEFERRED về chứng minh chất lượng LIVE.** Sau lỗi, giới hạn enum theo loại nguồn đơn, nêu rõ nhãn theo chỉ số nguồn khi kết hợp và yêu cầu tối đa 5 bằng chứng chính. Chưa xác nhận provider hết lỗi JSON. Không retry ngoài CPM. Khi sát trần prompt, bỏ phần hướng dẫn mở rộng và giữ schema cũ. Nhận xét phải khớp nguồn, offset và Skill được chấp nhận. Không tự ghi độ thành thạo. Gợi ý ngoài Catalog giới hạn theo mẫu và nhóm mục tiêu đã duyệt, chưa hỗ trợ văn bản tự do. Vai trò, thời gian, dự án và tần suất là tín hiệu cho model, chưa có điểm năng lực định lượng hay kiểm chứng độc lập về độ đúng. Chưa đủ dữ liệu kết luận AI tốt hơn Standard hoặc tăng ngân sách.
