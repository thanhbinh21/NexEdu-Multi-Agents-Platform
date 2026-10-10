# Learning References — Technical Acceptance

Ngày: **2026-10-09**. Phạm vi: cải thiện tài liệu học cho **22 Unit hiện có**, bổ sung nghiên cứu roadmap.sh. Đây là acceptance riêng của learning references; không thay historical Foundation acceptance, Blueprint, ADR hoặc milestone status.

## Dataset và publication development

- Dataset SHA-256: `f04e1b9f6b412b896fe048dd021079ed97e8e98c754ae3204d5b1df5a0e7dc0f`.
- Giữ 54 Node, 22 Unit, 177 câu hỏi, 97 quan hệ. Không tạo Node từ nguồn tham khảo hoặc roadmap leaf.
- Registry gồm 112 nguồn; 59 learning references liên kết 59 nguồn khác nhau: **1 VIDEO, 13 ARTICLE, 39 TUTORIAL, 6 DOCUMENTATION**; **3 tiếng Việt, 56 tiếng Anh**.
- Admin draft refresh hoàn tất revision 65. Explicit review/publish bằng development reviewer riêng, exact reviewed hash và stored-graph equality đã thành công: **54 published Nodes, publishedRevision 65**.
- Framework/catalog như ESCO, O*NET, ACM không hiển thị như bài học Unit. Chúng vẫn là research/provenance ở tầng phù hợp.
- Dataset nguồn được deduplicate theo URL; coverage gắn với core-idea IDs cụ thể, không mặc định coi một tutorial hẹp bao phủ toàn Unit.

## Research và lựa chọn nguồn

Các subagents nghiên cứu độc lập nhóm programming, systems và data/AI. Root kiểm tra bổ sung lesson bodies, phạm vi citations, video transcript, URL pinning và mapping. Research records: [programming](programming-research.md), [systems](systems-research.md), [data/AI](data-ai-research.md), [supplementary](supplementary-research.md), [systems supplement](systems-supplement.md).

Tiêu chí chọn là giải thích, ví dụ, đúng phạm vi, khả năng đọc nội dung và đối chiếu kỹ thuật; không chọn theo popularity hoặc official branding. Nguồn tiếng Việt đã kiểm tra được ưu tiên, với ghi chú rõ khi bản dịch tự động cần đối chiếu thuật ngữ tiếng Anh. Tài liệu legacy còn đúng được giữ khi ghi rõ giới hạn phiên bản/maintenance. Ví dụ Java MOOC dùng cho khái niệm nền tảng, không làm chuẩn cho API Java hiện đại; một số bài tập cần account.

Video đã đưa vào dataset: Harvard CS50P Lecture 0, direct YouTube link với start 28/end 6337 giây. Đã đọc transcript SRT Harvard, đối chiếu Python docs và metadata/player duration; **không claim đã xem toàn video**. Nguồn chỉ hỗ trợ functions/variables, không toàn bộ Python Fundamentals. Không embed player.

Các Vietnamese YouTube candidates có outline/titles nhưng không truy xuất được lesson body/transcript vẫn **PENDING**, không publish từ metadata. Các bài Docker tiếng Việt có nội dung lỗi thời/sai và false-404 đã bị loại. Không sao chép external prose, code, video, captions hoặc diagrams; sources là outbound links với use-basis/provenance.

### Roadmap.sh

[Roadmap research](roadmap-research.md) đối chiếu chín roadmap và repository revision cụ thể. Dùng để đánh giá coverage và tìm lesson candidates; không import nguyên văn taxonomy, graph hoặc content. Bốn tầng vẫn **Role → Skill → Module → Unit**.

Các gaps cần xem xét cho catalog tiếp theo: Linux/OS, networking/DNS, IaC/configuration management, statistics/EDA/visualization và distributed systems. Index/query planning, warehouse modeling và lineage cũng cần scope rõ. Đây là backlog research, **chưa phải canonical Units mới hoặc syllabus hoàn chỉnh cho mọi Role**.

## Evidence mới trên development

| Kiểm chứng | Kết quả và phạm vi |
|---|---|
| Shared contracts/dataset | 30/30 tests, 6 files PASS. |
| Course Knowledge/Creator Mapping | 26/26 tests, 5 files PASS. |
| Learning Knowledge | 21/21 tests, 2 files PASS; bao gồm thay đổi core đang được phiên khác thực hiện. |
| Gateway integration | 8 PASS, 1 skipped: public four tiers, all-22 reference hydration/metadata, 5 language tracks, anonymous/forged-role denial. Editorial lifecycle fixture intentionally skipped để tránh xung đột với phiên core. |
| Guest/Admin browser regression | 3/3 PASS: SQL free self-review/references/mobile; Python video ordering/direct timestamp; persisted Admin structured reference editor. `E2E_SKIP_SEED=true`. |
| Learner pinned-path references | 1/1 scoped browser regression PASS, retest PASS sau cleanup recovery: SQL references/UI/language, equality với snapshot Unit đã ghim, mobile 390px; fixture archive qua independent request context, UUID-title fallback khi create mất response. |
| Broad Learner workflow | Lần đầu FAIL timeout: pinned Module composer không có `module.testing-quality`, cleanup browser đã đóng. Exact fixture được archive qua owner API. Runtime sau đó trả đủ 13 availableModules do phiên core cập nhật; **retest 1/1 PASS (1.2 phút)**: roleless create/edit/resume, references, answered review/reflection. Không sửa core tại phiên references. |
| Shared build/Web typecheck | Types build và Web `tsc --noEmit` PASS sau rebuild shared dist. Không sửa Learning Path core của phiên khác. |
| Scoped ESLint | Reference renderer/editor, Unit/Admin editors và public Unit route PASS. |
| External links | [Link check](link-check.json) đúng dataset hash: **101/101 Unit-exposed URLs reachable**; hai Zoomcamp URLs ghim commit vẫn 200. Đây không phải evidence về nội dung, pedagogy, rights hoặc video playback. |
| Playwright MCP | Guest Python render video trước lookup, timestamp và scope; ML render Vietnamese tutorials/translation caveat; mobile 390px không overflow, không replacement character; trang ML không console errors. |
| Historical data | `history-fingerprint.mjs --check`: **16 tables, changed=[]** trước publication và sau regression. Không recapture baseline. |
| Independent review | [Review](independent-review.md): không actionable source-level findings; source review có scope/limits riêng, không thay runtime evidence hoặc human validation. |

## Giới hạn và checkpoint

Nguồn học đã hoạt động cho Guest/Admin/Learner và đã hydrate đủ 22 Unit trên API. Canonical nội dung cốt lõi/Q&A và Unit identities được giữ; references không tạo entitlement hoặc mastery. **Learning-reference scope READY FOR PO UAT**; broader core acceptance thuộc phiên core và có evidence riêng.

Độ bao phủ tiếng Việt/video còn hạn chế. Không coi 59 references là đủ toàn bộ mọi mục tiêu nghề nghiệp; không coi research/technical fixtures là evidence về usefulness hoặc learning effectiveness. **HUMAN VALIDATION PENDING** đối với các kết luận đó. PO UAT vẫn cần thực hiện; nguồn bên ngoài có thể thay đổi sau ngày kiểm tra.

Phiên này phụ trách references/research; PO xác nhận một phiên khác đang sửa core. Acceptance này không chứng nhận thay đổi core chưa hoàn tất, không mở stage mới và không tác động production. Không commit/deploy/reset lịch sử.
