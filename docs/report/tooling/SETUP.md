# Thử nghiệm diagram-skills-package trên NexEdu

## Bổ sung kiểm chứng Chương 3 — 02/12/2026

Đã dùng native renderer `C:/Users/iambi/AppData/Local/Programs/drawio-desktop-32.6.10/draw.io.exe` để render offline .drawio sang SVG và PNG 2×. Nguồn chính của hình mới ở `figures/<mã>/`; không gửi source lên PlantUML public. `chapter3_diagrams.py` cung cấp lệnh render các nguồn .drawio hiện có; các file `chapter3_views.py`, `chapter3_flows.py` và `chapter3_finish_erd.py` là helper dựng ban đầu, không thay nguồn .drawio đã được chỉnh/rà soát. Để sửa hình, chỉnh .drawio canonical rồi render; không chạy helper dựng ban đầu để ghi đè chỉnh sửa sau review.

Ví dụ: `python docs/report/tooling/chapter3_diagrams.py docs/report/figures/ARCH-001-system/ARCH-001-system.drawio`. Cả SVG và PNG được sinh cạnh nguồn. Kiểm tra bằng `python C:/Users/iambi/.agents/skills/drawio-skill/scripts/validate.py <source.drawio> --score`, sau đó xem PNG; XML hợp lệ không tự chứng minh nhãn/đường nối đọc được.

Google Docs: `updateTableColumnProperties` dùng `tableColumnProperties`; không đặt `pageBreakBefore` trong range gồm ô bảng. Dùng `pinTableHeaderRows` để lặp header. Chèn PNG local qua `image_uris` + `insertInlineImage` đã hoạt động; luôn giữ tỷ lệ, revision guard và đọc lại object ID. Figure paragraph dùng giãn dòng 100% và keepWithNext để caption đi cùng ảnh; body giữ 130%. Không xuất PDF/DOCX để QA báo cáo.

Ngày thực hiện: 30/11/2026. Phạm vi: cài skill người dùng và tạo tài liệu thử nghiệm; không sửa ứng dụng, repository config, AGENTS.md, Claude hooks, dependencies của NexEdu hoặc dữ liệu runtime.

## Xem mẫu

- [PNG — sequence đăng nhập](../figures/SEQ-001-authentication/authentication-sequence.png): ảnh 2× để đánh giá và chèn báo cáo.
- [SVG — sequence đăng nhập](../figures/SEQ-001-authentication/authentication-sequence.svg): vector để phóng to hoặc đưa vào Word.
- [Nguồn Markdown](../figures/SEQ-001-authentication/authentication-flows.md): nguồn chính, scope, đối chiếu code và quy ước ký hiệu.
- [Mermaid](../figures/SEQ-001-authentication/authentication-sequence.mmd): trích từ block trong Markdown để render; sinh lại từ Markdown khi sửa.
- [Cấu hình trình bày](../styles/mermaid-report.json): nền trắng, chữ Times New Roman, participant vuông, lifeline nét đứt. Cấu hình được nhúng trong block Mermaid để renderer dùng cùng style.

Mẫu này dùng skill `sequence` của gói mới, với góc nhìn luồng nghiệp vụ đăng nhập. Actor, thứ tự gọi và các bước lưu phiên được đối chiếu code hiện hành. Web gộp giao diện và Server Action; DB/Redis được chú thích trong trách nhiệm Auth Service. Đây không phải sơ đồ đầy đủ mọi nhánh login hoặc chứng nhận tuân thủ toàn bộ UML 2.x. Không thay thế tài liệu kiến trúc chính thức.

## Cài đặt

Đã cài 11 skill vào `C:/Users/iambi/.codex/skills/`:

`sequence`, `activity`, `activity-swimlane`, `usecase-diagram`, `state`, `erd`, `bpmn`, `d2-activity`, `d2-architect`, `d2-erd`, `dbdiagram`.

Skill được discovery từ lượt tiếp theo. Ví dụ yêu cầu: “Dùng sequence vẽ luồng đăng nhập NexEdu, xuất SVG và PNG theo docs/report/styles/mermaid-report.json”. Phiên hiện tại đã đọc và áp dụng trực tiếp SKILL.md để chạy thử.

Nguồn gốc và SHA-256 nằm trong `C:/Users/iambi/.codex/diagram-skills-package/installation.json`. Bản ZIP đã giải nén nguyên trạng nằm trong thư mục `upstream` cùng cấp. Không ghi đè skill đã tồn tại.

Các thay đổi tương thích Codex chỉ áp dụng vào bản cài:

- Sửa đường dẫn skill/script/template/rule thành đường dẫn người dùng tuyệt đối; kiểm tra các file tham chiếu tồn tại.
- Giữ rule của gói làm tài liệu tham chiếu khi dùng skill, không đăng ký chúng thành quy tắc global cho mọi task.
- Không tạo hook Claude, không sửa AGENTS.md và không đăng ký agent TOML tự động. Checklist reviewer vẫn được dùng cho lượt review độc lập của mẫu.
- Bổ sung ghi chú về instruction precedence và quyền đã được người dùng cấp trong task. Gói gốc yêu cầu xác nhận L1/L2 cho mọi lần ghi; lượt thử này đã được người dùng yêu cầu setup và tạo mẫu trực tiếp.
- Giữ nguyên verifier gốc trong `upstream`; bản chạy trong `scripts/mermaid-verify.mjs` hỗ trợ biến `PUPPETEER_EXECUTABLE_PATH`, Chromium Playwright/Edge trên Windows và gọi CLI qua Node thay vì phụ thuộc shim Bash.
- Cài Mermaid CLI 12.2.0 tại `C:/Users/iambi/.codex/diagram-skills-package/tools`, dùng Chromium hiện hữu. Cài dependencies BPMN tại skill người dùng bằng `npm ci`; không cài dependency vào NexEdu.

## Kiểm chứng

- 11/11 SKILL.md có tên frontmatter đúng và các tham chiếu tường minh tới file tồn tại.
- Mermaid mẫu: 1/1 block compile OK, exit 0; xuất PNG và SVG local, xem PNG trực tiếp để kiểm tra tiếng Việt, chữ cắt/chồng và ký hiệu.
- Verifier: đầu vào sai cú pháp trả exit 1; thiếu đầu vào trả exit 2; các assertion kiểm tra đều đạt.
- Coverage của mẫu: 4 actors, 5 nhóm bước chính, 1 nhánh thất bại đã chọn; chi tiết trong nguồn Markdown.
- Review độc lập: approve sau khi sửa chú thích để phân biệt phiên và hash refresh token trong Auth DB với cập nhật Redis sau commit. Đã render lại, kiểm tra ảnh cuối và xác nhận Markdown/Mermaid khớp nhau; PNG cuối 2342 × 2534 px.
- Không gọi dịch vụ NexEdu, không kết nối DB và không thử đăng nhập runtime. Đây là kiểm chứng công cụ/tài liệu, không phải nghiệm thu chức năng đăng nhập.

Lệnh tái tạo PNG và kiểm tra cú pháp trong PowerShell tại repository root:

```powershell
node C:/Users/iambi/.codex/diagram-skills-package/scripts/mermaid-verify.mjs --file docs/report/figures/SEQ-001-authentication/authentication-flows.md --png docs/report/figures/SEQ-001-authentication
# Verifier ghi block-0.png. Đổi tên thành authentication-sequence.png sau khi kiểm tra.
```

Để tạo lại SVG từ Mermaid đã trích:

```powershell
$env:PUPPETEER_EXECUTABLE_PATH='C:/Users/iambi/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'
node C:/Users/iambi/.codex/diagram-skills-package/tools/node_modules/@mermaid-js/mermaid-cli/src/cli.js -i docs/report/figures/SEQ-001-authentication/authentication-sequence.mmd -o docs/report/figures/SEQ-001-authentication/authentication-sequence.svg
```

## Đánh giá gói và giới hạn

Gói hữu ích cho chọn loại sơ đồ, quy tắc ký hiệu và kiểm tra coverage. Tuy nhiên, style báo cáo cần cấu hình bổ sung; bản gốc không tự bảo đảm bố cục đẹp hoặc đầy đủ chuẩn UML. Mẫu này là cơ sở để người dùng đánh giá hình thức trước khi áp dụng rộng hơn.

Chưa chạy thử activity, use case, D2, BPMN hoặc DBML end to end. D2, Java/PlantUML và dbml2sql chưa có trên PATH trong lượt kiểm tra này. Cài dependencies BPMN không chứng minh engine BPMN đã render đúng. Các helper PlantUML của gói mặc định gửi nội dung tới máy chủ công khai; chưa chạy chúng cho NexEdu. Trước khi sử dụng cho tài liệu hệ thống, chọn renderer local hoặc xác nhận quyền xuất nội dung tương ứng.

Không kiểm thử ứng dụng và không chứng nhận sơ đồ đạt quy định riêng của trường/khoa. Đánh giá thẩm mỹ và mẫu báo cáo cuối cùng chờ người dùng.


## Chuy?n sang kho b?o c?o ? 30/11/2026

Original trial artifacts now live under `docs/report/figures/SEQ-001-authentication/`; shared style is `docs/report/styles/mermaid-report.json`. The Markdown source retains the embedded matching style for reproducibility. The diagram files were moved with SHA-256 verification, not redrawn. See [report workspace](../README.md) and [figure registry](../figures/INDEX.md).

All 11 installed skills and their supporting files were checked against the supplied ZIP; the extracted upstream copy matches the archive byte for byte. Skill references resolve outside `tmp-skill-diagram/`. The ZIP is provenance only and can be deleted; no installed skill or renderer reads it. Keep `C:/Users/iambi/.codex/skills/` and `C:/Users/iambi/.codex/diagram-skills-package/` because those are the installed dependencies. This verification does not claim that every renderer has been exercised.

## Architecture Diagram Library renderer

Current canonical sources and exports: [registry](../figures/ARCHITECTURE-LIBRARY.md). Run `python docs/report/tooling/architecture_library.py --id ARCH-001` or omit `--id` for all 13 active Vietnamese diagrams. `--check` is read-only and detects source/export/evidence drift. Existing native Draw.io exports SVG; existing @playwright/test/Chromium rasterizes PNG 2x. The renderer never regenerates canonical diagrams. Run `python docs/report/tooling/test_architecture_library.py` for offline tooling guards. Older chapter3/prototype builders are not the update route for these 13 current architecture diagrams.
