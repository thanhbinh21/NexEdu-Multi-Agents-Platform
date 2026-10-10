# Knowledge Foundation — Technical Acceptance

> **STATUS: HISTORICAL EVIDENCE & TECHNICAL ACCEPTANCE (SUPERSEDED FOR PRODUCT DIRECTION)**  
> **Lưu ý:** Ghi nhận bằng chứng nghiệm thu kỹ thuật (6/6 browser journeys, 32/32 API checks, 54 nodes, 177 Q&A) của mô hình Knowledge Foundation ngày 2026-10-09. Mô hình 4 tầng Role-Skill-Module-Unit đã được **SUPERSEDED** bởi PO Direction ngày 2026-10-10 sang **Roadmap-Centric Product Direction**. Tài liệu này được bảo toàn nguyên vẹn làm bằng chứng kỹ thuật.

Ngày thực hiện: **2026-10-09**. Baseline: [Blueprint DESIGN REVIEW PASS](KNOWLEDGE-FOUNDATION-BLUEPRINT.md), cùng quyết định PO authorize sequential implementation trong phiên này.

**Checkpoint: KNOWLEDGE FOUNDATION READY FOR PO UAT.** Toàn bộ sáu giai đoạn đạt technical acceptance trên development. Final browser suite 6/6, API 32/32, independent source review không còn P1/P2 được xác nhận. PO UAT/human validation vẫn pending.

## 1. Nền tảng đã triển khai

| Phạm vi | Implementation thực tế |
|---|---|
| Canonical dataset | 54 Nodes: 9 Role, 10 Skill, 13 Module, 22 Unit; 110 core ideas, 177 câu hỏi có đáp án/giải thích, 38 nguồn, 97 quan hệ. |
| Knowledge Graph | Một registry do Course sở hữu, đúng bốn loại; composition giữa cấp liền nhau, Unit prerequisites, optional/alternative theo context; multi-parent traversal deduplicate Unit. |
| Canonical content | Unit giữ scope, nội dung trọng tâm, giải thích, ví dụ, câu hỏi và nguồn; các tầng trên tổ chức competency/composition. Guest đọc và tự kiểm tra miễn phí. |
| Editorial operations | Admin tạo/sửa/review/publish/archive; graph-wide concurrency guard; thay đổi hủy review; không self-review; publication snapshot bất biến; draft không thay public snapshot cũ. |
| Creator integration | Mapping nhiều Unit/Module từ Course, Chapter/Section, Lesson và Video/Article/Document resource locator; source pin CourseVersion; Creator chỉ quản lý nguồn thuộc quyền, Admin review/correct/withdraw. |
| Flexible learning | Bắt đầu từ Role/Skill/Module/Unit hoặc roleless; chọn track, thêm/bỏ/sắp xếp Unit, lưu cursor và tiếp tục. Path riêng từng learner, revision guard; không nhân bản Unit content. |
| Review activity | MCQ deterministic self-check, câu hỏi mở lưu reflection không chấm điểm; question snapshot và path/graph revision lưu đúng lượt; idempotency; luôn SELF_REPORTED, affectsMastery=false. |

Technology tracks kiểm chứng: Java, Go, Python, TypeScript/Node.js, C#/.NET. Role coverage gồm Backend, Frontend, Fullstack, Software Engineer, AI/ML, DevOps, Cloud, Data, QA. Đây là corpus foundation có scope giới hạn; không claim syllabus hoàn chỉnh cho mọi framework hoặc toàn bộ nghề nghiệp.

Contains là composition; Optional/Alternative là metadata của membership, không một taxonomy thứ hai. Requires biểu diễn prerequisite giữa Unit packages; prerequisiteGroup là lựa chọn OR, các Requires không nhóm là AND. Nội dung chi tiết bên trong Unit không tạo tầng 5/6.

## 2. Dataset, provenance và publication

- Dataset: `scripts/knowledge-foundation/dataset.ts`.
- Canonical JSON SHA-256: `5d33ef1ba5b0b9a727b7dbd50c55cf8c8b4aa1994ba04b3a4f70d846c6f47c0f`.
- [Independent dataset review](DATASET-REVIEW.md) kiểm tra scope/core claims và toàn bộ 177 Q&A của 22 Unit, xác nhận 38 source URLs; các lỗi SQL bag semantics, Go slice ownership, Java coverage và relationship metadata đã sửa.
- ESCO, O*NET, ACM và official documentation dùng làm nguồn tham khảo. Content/examples do NexEdu tự viết; không import nguyên văn taxonomy hay source prose. Provenance lưu organization, URL, version/access context và use basis. Reachability không được coi là license grant.
- Guarded publication cuối dùng technical reviewer khác editor, exact reviewed hash, so sánh toàn bộ active documents/relationships/sources trước review/publish. Published graph revision **24**, corpus gồm **54 active Nodes**; technical registry/path fixtures đã archive, mapping fixtures đã withdraw. Review attempts được giữ append-only như lịch sử kỹ thuật của fixtures.

Đây là bounded technical editorial review và publication trên development được PO authorize. Không claim expert-panel endorsement hoặc hiệu quả học của người thật.

## 3. API, ownership và dữ liệu

Course sở hữu KnowledgeNode registry, canonical documents, graph và Creator mappings. Learning đọc snapshot qua internal Course API và sở hữu KnowledgeLearningPath/KnowledgeReviewAttempt. Service không đọc database của owner khác.

Ba migration additive đã apply trên development targets được xác minh:

1. Course `20261009120000_knowledge_node_registry`.
2. Course `20261009150000_knowledge_resource_mapping`.
3. Learning `20261009170000_knowledge_learning_paths`.

Client gọi qua Kong; protected writes kiểm actor/role/ownership, internal reads yêu cầu internal secret; responses giữ ApiResponse. Public Creator mappings chỉ trả metadata nguồn đã được duyệt và publication Course đủ điều kiện, không trả resource body/URI hay cấp entitlement.

Ordinary path edits giữ snapshot cũ, kể cả thêm Unit từ snapshot đó. Candidate Units trong UI cũng lấy từ snapshot đã ghim. Chỉ thao tác dựng lại tường minh từ entry nhận graph mới. Track chưa khớp hiện lựa chọn để learner kiểm tra; không cho create/rebuild nếu nhánh bắt buộc còn trống.

## 4. Evidence kiểm chứng

| Nhóm | Kết quả đã quan sát |
|---|---|
| Dataset/integrity/track + shared graph/path contracts | 24/24, 6 files. |
| Course knowledge/mapping focused suites | 26/26, 5 files. |
| Learning knowledge focused suites | 18/18, 2 files. |
| Gateway integration, chạy tuần tự ba files | 32/32: Knowledge 8, Creator Mapping 5, Learning 19. Rerun toàn bộ 19 Learning cases sau DTO cuối cũng đạt. |
| Course regression publish/preflight/prices/active-account | 85/85, 6 files. |
| Learning regression grading/assessment-attempt/legacy personal-path | 45/45, 3 files. |
| Guest/Admin browser | 3/3. Free SQL review, editor/null JSON recovery, multiline draft/edit/reload/archive. |
| Creator–Admin–Guest browser | 1/1. Một Course map Unit + Module, approve, public Course link, retract. |
| Learner browser | 2/2. Roleless add/remove/reorder/resume, MCQ/reflection/history/reopen; unknown required branch blocked, Java/Spring Boot → Go và SQL không trùng. |
| Playwright MCP | Guest SQL actual page inspected: content, references, question bank, free entry và reused-parent links. |
| Types/Course/Learning builds, Web TSC/lint | Đạt, gồm production Web build sau candidate-list fix. Course schema formatting cleanup giữ nguyên declarations và Prisma validate đạt. |
| Historical safety | Final check sau browser: 16 Course/Learning/Payment table fingerprints, checked=16, changed=[]. |

Maintained tests: `tests/seed/knowledge-foundation-*.test.ts`, `packages/types/test/knowledge-*.test.ts`, service `test/knowledge`, ba `tests/integration/knowledge-*-runtime.test.ts` và ba `tests/e2e/knowledge-*.spec.ts`. E2E chạy với **E2E_SKIP_SEED=true**; không dùng global setup reset.

Tổng scope acceptance: **236 kiểm tra đạt** = 68 focused data/domain + 32 API + 130 regression + 6 browser journeys. Các rerun trùng case không cộng thêm vào tổng. Final full browser invocation chạy cả ba specs trong một lượt, đạt 6/6 trong 2 phút. Bảng ghi test count theo kết quả thực tế, không chỉ theo báo cáo subagent.

Concurrency evidence dùng PostgreSQL row lock trên path fixture mới và actual Kong review request. Test quan sát pg_blocking_pids, commit archive, xác nhận review trả 409 và không tạo attempt; refresh statistics snapshot để thấy session mới. Không suy diễn PASS từ timing.

Các lỗi gặp trong lượt kiểm chứng đã được xử lý: JSONB hash không ổn định theo key order, editor encoding/multiline/save refresh, mapping ownership/version eligibility, stale path review race, malformed owner snapshot, corrupt aria-labels, track metadata lệch Units, required branch chưa chọn, graph adoption ngầm và candidate list từ sai revision. Browser test selectors cũng được sửa theo component thực tế; các timeout/runs thất bại trước sửa không được tính PASS.

## 5. Independent review

Các reviewer độc lập kiểm tra dataset, registry, mapping ownership và Learning contracts. Reviewer cuối `/root/foundation_final_review` đọc source toàn bộ thay đổi và re-review từng P2 sau fix:

- Entry track/optional thay đổi yêu cầu explicit rebuild; custom prerequisites tính lại.
- Required alternatives chặn persistence khi chưa chọn, composite aliases resolve đúng.
- Membership additions giữ graph cũ và content cũ.
- Hydrated availableUnits/UI candidate list dùng đúng graph revision, cập nhật sau save/rebuild/reload.
- Save/rebuild xóa thông báo cũ trước thao tác mới.

**Final independent source disposition: không còn P1/P2 được xác nhận.** Reviewer không chạy runtime/tests; execution evidence trong bảng trên do coordinating agent kiểm chứng riêng.

## 6. Đường dẫn để PO UAT

Development Web: `http://localhost:3000`.

| Actor | Route |
|---|---|
| Guest/Learner | `/knowledge`, `/knowledge/unit.sql`, `/knowledge/role.backend-developer` |
| Learner | `/dashboard/knowledge-paths`, `/dashboard/knowledge-paths/[pathId]`, `/dashboard/knowledge-paths/[pathId]/review` |
| Creator | `/instructor/knowledge-mappings` |
| Admin | `/admin/knowledge`, `/admin/knowledge/mappings` |

Dùng development identities hiện hữu theo local ENV; không ghi password/token vào tài liệu. Technical fixtures chỉ đại diện bounded scenarios; PO tự UAT usability/content usefulness sau technical acceptance.

## 7. Giới hạn và checkpoint

- Dataset primary content hiện bằng tiếng Anh; language là facet, không thêm tầng. Không claim đã biên dịch toàn bộ corpus sang nhiều ngôn ngữ hiển thị.
- History UI hiển thị tối đa 100 review attempts gần nhất, không claim toàn bộ lifetime history; backend vẫn lưu append-only.
- Self-review và cursor không cấp mastery, formal assessment, completion hay quyền truy cập Course.
- Không triển khai JD/CV, AI Agent hoặc interview expansion; không redesign/polish sâu.
- Không reset/delete dữ liệu quan trọng, destructive migration, production operation, commit hoặc deploy. Không đổi Master Roadmap/M1–M6/status hoặc supersede ADR.
- Learning development runtime giữ chế độ HTTP/Kafka-off đã tồn tại trước task; không replay event backlog để tránh tác động lịch sử. Knowledge integration synchronous owner APIs đã được kiểm chứng; không claim production event deployment acceptance.
- **PO UAT/human usefulness/learning effectiveness: PENDING.** Technical fixtures, tests và Agent review không chứng minh human validation.

Checkpoint đã đóng với technical evidence nêu trên; không còn technical blocker được xác nhận trong phạm vi. PO UAT là bước kế tiếp. Dừng tại đây, không tự tiếp tục UI polish.
