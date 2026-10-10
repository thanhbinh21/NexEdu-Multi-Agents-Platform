# Roadmap-centric — Technical acceptance

Ngày kiểm chứng: 2026-10-10. Phạm vi: foundation được PO authorize trong yêu cầu rebuild; development runtime hiện có, Kong, Course/Learning và Neon development databases. Không phải closure toàn bộ Phase 1–8 hoặc human validation.

## Kết quả

**ROADMAP-CENTRIC KNOWLEDGE FOUNDATION READY FOR PO UAT**

Canonical development publication revision **7** đã được kiểm tra qua owner API sau khi khôi phục fixtures. Bản nháp và publication hiện hành cùng khớp corpus đã review:

`5f306c6093b89e815bb148ca6297cf86108ca6e5bdb1872890dbb9b5fc3146ae`

Hash SHA256 dùng JSON canonical với object keys sắp xếp ordinal; array order được giữ nguyên. Không có canonical English corpus hay runtime translation. Nội dung NexEdu được biên soạn/review tiếng Việt trước import; tên kỹ thuật, code, ID và metadata nguyên bản của nguồn ngoài được giữ.

## Model được thay thế và model mới

Role → Skill → Module → Unit không còn là hierarchy bắt buộc của learning flow mới. Các Role cũ được đối chiếu thành roadmap role phù hợp; Skill/Module cũ trở thành ngữ cảnh hoặc group cục bộ khi có giá trị. Không tạo canonical Module layer chỉ để giữ code. Publications và APIs lịch sử được giữ an toàn.

Course sở hữu Roadmap (`ROLE_BASED`, `SKILL_BASED`), Item dùng chung, core content, resource registry N:N và cấu trúc roadmap-local: groups, placements, prerequisite, recommended order, optionality, alternatives và branches. Admin sửa dữ liệu qua UI/API, kiểm tra global revision, review độc lập và publish snapshot bất biến. `legacyNodeId` chỉ là provenance; không tự đưa resource lịch sử vào active roadmap.

Learning sở hữu self-reported progress theo `(user, catalogRevision, item)` và cursor/choices theo roadmap. Item dùng lại giữa roadmaps chia sẻ progress trong cùng revision. Progress không đổi mastery, evidence, assessment, certificate hoặc entitlement. Service đọc snapshot qua owner API, không đọc DB của service khác.

## Corpus và nguồn nghiên cứu

- **20 roadmaps:** 7 Role-based (Backend, Frontend, Full Stack, DevOps, QA, Data Engineer, AI/ML); 13 Skill-based (Java, Python, JavaScript, TypeScript, SQL, Git/GitHub, Linux, Networking, React, Node.js, Spring Boot, Docker, Kubernetes).
- **34 Items dùng chung**, gồm 20 Item chuyển đổi từ Unit cũ và 14 Item mới; **119 placements**, **32 relations**, **78 FREE resources**, **111 sources** được tham chiếu.
- Đối chiếu 9 Roles, 10 Skills, 13 Modules, 22 Units, 59 references và legacy Path/Catalog/Goal/Pack/framework tại [RECONCILIATION.md](RECONCILIATION.md). Go/C# và các abstraction chưa tạo giá trị được defer hoặc bỏ khỏi active set, giữ lịch sử.
- roadmap.sh là benchmark discovery, structure và coverage; không copy prose. [RESEARCH.md](RESEARCH.md) xác định mẫu số **40 outcome families**: **28 accepted bounded (70%)**, **10 partial**, **2 deferred**. Đây không phải 70% mọi node roadmap.sh hoặc toàn bộ kiến thức nghề nghiệp. [COVERAGE-REVIEW.json](COVERAGE-REVIEW.json) ghi review độc lập và giới hạn từng family.
- Nguồn kiểm chứng gồm RFC HTTP/DNS, Java Language Specification, Python/TypeScript/React/Node.js/Spring docs, PostgreSQL, Docker/Kubernetes, Git, Debian manpages, Airflow và ISTQB CTFL syllabus. Resource lưu direct URL, original title/language và ghi chú tiếng Việt về phần kiến thức hỗ trợ. [RESOURCE-DESTINATIONS.json](RESOURCE-DESTINATIONS.json): **78/78** destination checks PASS; nguồn có thể thay đổi sau thời điểm kiểm tra. Research evidence riêng tại [SOURCE-VALIDATION.json](SOURCE-VALIDATION.json).

## Acceptance theo yêu cầu PO

| Tiêu chí | Kết quả và bằng chứng |
|---|---|
| Role-based / Skill-based rõ ràng | PASS — Home/discovery và guest E2E; Java vào trực tiếp không cần Role. |
| Roadmap có cấu trúc hợp lý | PASS — bounded corpus review, groups/order và validator kiểm tra references/cycles/membership. |
| Item reuse thật | PASS — một body canonical; runtime kiểm tra Item dùng chung, SQL progress qua Backend/Java. |
| Prerequisite/optional/alternative/branch | PASS — roadmap-local semantics; kiểm tra branch/choices/cursor, không khóa core bằng prerequisite. |
| Click Item có core content | PASS — Backend → SQL và direct Java qua Web/Kong. |
| FREE resources hoạt động | PASS — 78 direct destinations; Item UI hiển thị direct learning links. |
| Creator resource gắn đúng Item, không khóa core | PASS — runtime fixture exact published version; cùng resource gắn HTTP/SQL N:N, metadata/privacy/eligibility kiểm tra; core/free luôn mở. Fixture là technical evidence, không phải endorsement hay marketplace corpus thực tế. |
| Admin sửa Roadmap/Item/content/resources/relations | PASS — validated draft API và per-entity JSON editor; E2E giữ invalid input, sửa/lưu draft, Item/resources/history; runtime CAS và independent review/publish. UI đủ kiểm chứng, chưa redesign. |
| Progress không làm sai evidence/mastery | PASS — shared self-reported status, CAS và pinned revision; không chuyển legacy progress thành mastery. |
| Historical data không bị phá | PASS — additive migrations; fingerprint checks 11 tables và 16 tables đều `changed: []` sau final E2E. |

## Verification

| Check | Kết quả |
|---|---|
| Dataset focused suite | 8/8 PASS |
| Course/Learning focused domain tests, 3 files | 11/11 PASS |
| Roadmap + return-intent shared types tests | 100/100 PASS |
| Real Kong/Neon runtime integration | 4/4 PASS: auth, forged headers, CAS, independent review, pinned publication, progress, Creator selectors/privacy/reuse |
| Playwright roadmap E2E | 3/3 PASS, final run 53.4s: Guest, Learner, Admin |
| Navigation regression | PASS — cố tình giữ parent progress GET, trả sau khi SQL core xuất hiện; trang Item và thao tác lưu/return vẫn đúng |
| Typecheck | Course, Learning, Web PASS; shared types build PASS |
| Changed progress BFF/components eslint | PASS |
| Playwright MCP | Guest Backend/Java → SQL core/free, Admin invalid JSON retained, mobile 390px không overflow |
| Published corpus read-only check | PASS — revision 7 và hash đã review |
| Historical fingerprints | PASS — 11/11 và 16/16 tables không thay đổi |
| Independent subagent review | PASS — Luna/max review corpus/domain và final progress BFF; không có blocking findings. Final reviewer review source và sử dụng runtime evidence của root. |

Chạy lại E2E bằng `E2E_SKIP_SEED=true pnpm exec playwright test --config tests/e2e/playwright.config.ts roadmap-centric.spec.ts`; runtime integration bật `ROADMAP_RUNTIME_TEST=true`. Kiểm tra corpus không ghi bằng `pnpm exec tsx scripts/roadmap-centric/import.ts --check-published`. Historical checks: `node scripts/roadmap-centric/history-check.mjs` và `node scripts/knowledge-foundation/history-fingerprint.mjs --check`. Không overwrite baseline fingerprints.

Lỗi navigation do progress GET Server Action trả Flight cũ đã sửa bằng JSON BFF qua Kong và effect dependencies ổn định. Client bỏ qua kết quả obsolete nhưng để request hoàn tất để auth refresh trả cookies; upstream vẫn có timeout hiện hữu. Mutations giữ Server Actions và CAS. Admin return intent đã thêm vào allowlist, giữ role guard.

## Phần cần reconcile tiếp

Foundation này chưa triển khai visual graph/drawer hoàn chỉnh, My Roadmap composer hoặc Creator contribution workflow mới. Cần work item riêng để reconcile Goal/Pack, legacy paths/framework, dashboard/search/catalog/navigation và Creator proposal/review sang Item semantics, sau khi PO UAT foundation ổn định. Không mở AI Agent, JD/CV, interview expansion, recommendation AI, graph service, security/performance project riêng.

**PO UAT và HUMAN VALIDATION PENDING.** Technical PASS không chứng minh usefulness, learning effectiveness, job readiness, willingness-to-pay hoặc authorize closure/stage tiếp theo. Không commit tự động; giữ các thay đổi có trước trong workspace.
