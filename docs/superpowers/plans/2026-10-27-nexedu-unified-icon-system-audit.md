# NexEdu — Technology & Roadmap Icons Audit / Implementation Plan

> **Trạng thái:** PLAN UPDATED FOR PO REVIEW — 2026-10-27. Chưa authorize implementation.
> **Phạm vi của lượt cập nhật này:** chỉ sửa tài liệu Markdown này. Không sửa source, test, dependency, database; không commit/deploy.
> **For agentic workers:** chỉ sau khi PO authorize implementation mới dùng `executing-plans` hoặc phương thức PO chọn; các checkbox dưới đây là công việc tương lai.

**Goal:** thống nhất logo công nghệ giữa Authentication, Landing và Roadmap, giữ nguyên UI Functional Icons.

**Architecture:** một mapping TypeScript nhỏ chỉ chứa canonical key → Iconify ID, dùng trực tiếp Iconify tại các chỗ render. Tái sử dụng theme và component hiện có; role/chủ đề tổng quát dùng Lucide. Không Static SVG Registry, không tải vector về repo, không database/icon management service.

**Tech Stack hiện tại:** Next.js `16.1.4`, React/React DOM `19.2.3`, `lucide-react: ^0.563.0`; chưa khai báo Iconify trong `apps/web-client/package.json` tại thời điểm đọc working tree.

**Spec / authority:** yêu cầu PO ngày 2026-10-27 trong task này; [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md) là authority sản phẩm. Plan không đổi phase, coverage, trạng thái roadmap hay business contract. Source/config working tree quyết định hiện trạng; repo đang có thay đổi chưa commit của công việc khác, kể cả Auth mới.

## 1. Quyết định PO đã chốt và giới hạn

- Giữ nguyên Lucide cho search, navigation, button, trạng thái, milestone và các controls. Không audit/redesign lại hệ thống UI icons.
- Iconify là nguồn logo công nghệ; ưu tiên `logos`, `devicon`, `simple-icons` theo độ chính xác và khả năng nhận diện từng logo, không ép tất cả cùng collection.
- Mỗi công nghệ chỉ có một ID chuẩn trên toàn NexEdu. Kích thước/opacity có thể theo vị trí hiện tại; không cho từng trang chọn variant/màu logo khác nhau.
- Role Roadmap và các lĩnh vực tổng quát (System Design, AI Engineering, Cloud Computing, SQL...) dùng Lucide ngữ nghĩa; không dùng logo OpenAI, AWS hay PostgreSQL để đại diện cả lĩnh vực.
- Tận dụng cache/loading có sẵn; preload chỉ khi đo được nhu cầu. Không tải SVG về repo, không lưu DB, không cài toàn bộ collection JSON, không dựng proxy/cache service/icon CMS.
- Không thay layout, animation, routing, progress, authorization, OAuth behavior, nội dung học hay business logic. Không mở rộng thêm logo lên Course Cards/Creator/Admin khi hiện tại chưa có chỗ hiển thị logo công nghệ.

Các lựa chọn kiến trúc và semantic-vs-brand trên đã được PO quyết định, không đưa lại thành câu hỏi A/B. PO review mapping, các mục cần kiểm tra hình ảnh và phạm vi triển khai trước khi quyết định implementation.

## 2. Audit source: inventory đúng với repository

### 2.1. Catalog được build khác raw dataset

Nguồn: `data/canonical/roadmaps/{index,roles,roles-expanded,skills}.ts`, `data/canonical/build-catalog.ts`, `packages/types/src/roadmap.ts::publicRoadmapDataset`, `tests/seed/roadmap-catalog.test.ts`.

| Tập dữ liệu source | Số lượng / ý nghĩa |
|---|---|
| Raw skills trong `ALL_RAW_SKILL_ROADMAPS` | 59; không phải tất cả được đưa vào catalog |
| `SELECTED_SKILL_SLUGS` → `SKILL_ROADMAPS` | 45 = 40 PREVIEW + 5 DRAFT |
| `ROLE_ROADMAPS` | 25 = 11 base + 14 expanded; 21 PREVIEW + 4 DRAFT |
| `ALL_CANDIDATE_ROADMAPS` / build catalog | 70 = 45 skill + 25 role |
| Public projection theo PREVIEW/SUPPORTED | 61 = 40 skill + 21 role; source hiện tại đều PREVIEW |

Đây là đối chiếu source, không phải truy vấn DB/runtime đang publish. Không dùng số 61 để claim “61 Skill Roadmaps”, đủ coverage hay public support. `MASTER_PLAN_SLUGS` là một tập 45 slug khác, gồm cả role và skill, không đồng nghĩa `SELECTED_SKILL_SLUGS`.

5 skill DRAFT được chọn: `apache-spark`, `deep-learning-pytorch`, `machine-learning`, `rag-systems`, `terraform`. 4 role DRAFT: `blockchain-developer`, `embedded-systems`, `game-developer`, `ai-red-teaming`. Mapping chúng không được làm chúng xuất hiện public hoặc promote trạng thái.

14 raw skill bị loại khỏi build: `appsec-owasp`, `cloud-computing`, `cryptography`, `cybersecurity-fundamentals`, `data-engineering`, `devsecops`, `event-driven-architecture`, `mlops`, `network-protocols`, `php`, `prompt-engineering-llm`, `react-native`, `software-testing`, `test-automation-playwright`. `devsecops` vẫn tồn tại dưới **role** trong catalog. Không đưa lại các raw skill này vào catalog chỉ để tăng độ phủ icon.

### 2.2. Hiện trạng logo và nơi sử dụng

| Source / caller (đường dẫn tính từ `apps/web-client/src/`) | Hiện trạng và thay đổi cần thiết sau approval |
|---|---|
| `components/auth/TechIcons.tsx` | 14 inline SVG exports: React, Next.js, Docker, Kubernetes, PostgreSQL, Redis, Kafka, TypeScript, Python, Git, AWS, Linux, Java, Spring Boot; không có canonical mapping chung |
| `components/auth/AuthVisualShowcase.tsx`, `TechSkillBackdrop.tsx` | Hai caller trực tiếp của bộ Auth. Backdrop có 12 công nghệ; giữ orbit, reduced-motion và responsive behavior |
| `components/roadmap/reader/tech-icons.tsx` | 20 exports: 12 logo công nghệ + 8 hình role/lĩnh vực. Bộ hình công nghệ khác Auth; `PostgresIcon` là bảng dữ liệu, không phải voi PostgreSQL |
| `components/roadmap/reader/roadmap-tech-theme.tsx` | `getRoadmapKindTheme(slug, kind)` dùng substring, trộn brand/role/generic. `getTechTheme(itemId,title,context)` phân loại domain ngữ nghĩa: giữ nguyên |
| `components/home/hero-interactive-pipeline.tsx` | Caller trực tiếp còn lại của bộ Roadmap SVG. Mini badge chỉ hỗ trợ `docker/java/git/react/python/sql/spring/linux`; 4 role icons bị ép `as unknown as typeof Server` |
| `app/(public)/page.tsx::FeaturedRoadmapCard`, `app/(public)/roadmaps/[slug]/page.tsx`, `components/roadmap/discovery/roadmap-explore.tsx` | Cùng dùng `getRoadmapKindTheme`; Landing và detail page là server callers, explorer là client caller |
| `components/roadmap/learner/roadmap-continue.tsx`, `components/dashboard/roadmap-continue-learning.tsx` | Hai caller khác của cùng theme; hiện truyền kind cố định lần lượt SKILL_BASED/ROLE_BASED. Known slug cần resolve chính xác trước fallback; không đổi resume/business flow |
| `components/auth/google-oauth-button.tsx` | Inline `GoogleLogoSvg` riêng. Google là OAuth provider brand, không phải roadmap. Có thể dùng canonical Google ID, nhưng giữ text, loading, disabled, click và brand constraints của nút |

Không claim các inline SVG Auth là “official” chỉ vì comment source nói vậy. Chúng cũng cần đối chiếu nguồn thương hiệu; không tái dùng path như một registry mới.

**Các lỗi mapping cụ thể cần bảo vệ:**

- Rule `sql/database/postgres` trả cùng `PostgresIcon` cho SQL, MySQL và PostgreSQL; generic SQL phải là Lucide `Database`, MySQL/PostgreSQL phải là hai logo riêng.
- `s.includes('ai')` bắt nhầm `tailwind`; substring `git` không phân biệt Git/GitHub; các rule tổng quát dễ nuốt slug mới. Không giữ con số “50/61 fallback” của bản cũ: chưa có phép đếm chính xác theo resolver và selected catalog.
- Landing Backend ghi tên `PostgreSQL` nhưng `tech: 'sql'`; Landing AI/ML ghi `SQL` cũng `tech: 'sql'`. Phải sửa **metadata trình bày** dòng PostgreSQL thành key `postgresql`, giữ SQL semantic; không suy đoán từ label lúc render.
- Landing còn nhắc JavaScript, TypeScript, Tailwind, Playwright, Kubernetes, Terraform; topic kết hợp `Prometheus & Grafana`, `PyTorch / TensorFlow`, và focus nhắc NumPy/Pandas. Chưa có badge cho tất cả; không tự thêm hàng loạt badge hoặc chọn một hãng đại diện topic kết hợp. Phạm vi bắt buộc là chuẩn hóa slot hiện có và logo roadmap; các tên text-only giữ nguyên.

## 3. Canonical mapping đề xuất và bằng chứng Iconify

### 3.1. Mức xác minh

Kiểm tra ngày **2026-10-27** bằng truy vấn chỉ đọc, không lưu SVG/JSON vào repo:

- **ID VERIFIED:** ID có trong `icons` của response JSON trực tiếp từ Iconify API, không chỉ dựa vào tên suy đoán. Đã kiểm tra 39 ID `logos`, 1 ID `devicon`, 2 ID `simple-icons` bằng các request dạng `https://api.iconify.design/{prefix}.json?icons={names}`. Tất cả 42 ID trả dữ liệu; không có `not_found` trong các batch này.
- Đối chiếu catalog upstream [logos JSON](https://raw.githubusercontent.com/iconify/icon-sets/master/json/logos.json), [devicon JSON](https://raw.githubusercontent.com/iconify/icon-sets/master/json/devicon.json), [simple-icons JSON](https://raw.githubusercontent.com/iconify/icon-sets/master/json/simple-icons.json). Đây là snapshot truy cập ngày trên, không phải pin revision upstream.
- **VISUAL/BRAND REVIEW PENDING:** ID tồn tại chưa chứng minh vector là phiên bản mới nhất, được chủ thương hiệu endorse, tuân thủ trademark hay hiển thị tốt trên UI NexEdu. Chưa review hình ảnh toàn bộ logo tại 14–48px. Các lựa chọn có đánh đổi cụ thể được đánh dấu **REVIEW** bên dưới; mọi logo vẫn cần visual acceptance khi implementation được authorize.
- Không sử dụng các ID đoán như `logos:spring-boot`, `logos:apache-kafka`: không có trong catalog upstream đã đọc. `devicon:java` được tìm thấy; không tự thêm hậu tố `-original` từ naming Devicon upstream vào Iconify ID.

Nguồn collection: [SVG Logos](https://github.com/gilbarbara/logos), [Devicon](https://github.com/devicons/devicon), [Simple Icons](https://github.com/simple-icons/simple-icons). Đây là các bộ do cộng đồng duy trì, không phải giấy chứng nhận logo chính thức của mọi hãng. License bộ icon không thay thế quyền sử dụng trademark; kiểm tra metadata/license/guidelines từng thương hiệu trước acceptance, không mặc định MIT cho mọi logo.

### 3.2. 37 skill gắn công nghệ cụ thể trong selected catalog

Mỗi dòng là một đề xuất canonical duy nhất. Toàn bộ ID trong bảng là **ID VERIFIED**. `PREVIEW`/`DRAFT` lấy từ source; cột review không phải technical failure hay quyết định đổi catalog.

| Roadmap slug / canonical key | Iconify ID chuẩn đề xuất | Trạng thái source / ghi chú review |
|---|---|---|
| `angular` | `logos:angular-icon` | PREVIEW; REVIEW nhận diện Angular hiện hành so với shield cũ |
| `ansible` | `logos:ansible` | PREVIEW |
| `apache-kafka` | `simple-icons:apachekafka` | PREVIEW; monochrome, dùng màu thương hiệu phù hợp nền |
| `apache-spark` | `logos:apache-spark` | DRAFT; REVIEW wordmark rộng ở kích thước nhỏ |
| `aspnet-core` | `devicon:dotnetcore` | PREVIEW; REVIEW .NET Core badge có phù hợp ASP.NET Core hiện hành; không claim logo ASP.NET riêng |
| `aws` | `logos:aws` | PREVIEW; REVIEW wordmark/nụ cười dễ đọc; không dùng logo EC2 cho toàn AWS |
| `bash` | `logos:bash-icon` | PREVIEW |
| `cpp` | `logos:c-plusplus` | PREVIEW |
| `csharp` | `logos:c-sharp` | PREVIEW |
| `css` | `logos:css-3` | PREVIEW; REVIEW shield CSS3 quen thuộc so với nhận diện CSS mới |
| `deep-learning-pytorch` → `pytorch` | `logos:pytorch-icon` | DRAFT; framework cụ thể được nêu trong title, không dùng cho toàn Deep Learning |
| `django` | `logos:django-icon` | PREVIEW |
| `docker` | `logos:docker-icon` | PREVIEW; cá voi/container |
| `fastapi` | `logos:fastapi-icon` | PREVIEW |
| `git-github` → `git` | `logos:git-icon` | PREVIEW; REVIEW roadmap kết hợp Git/GitHub; chọn Git cho nền tảng version control, không coi hai thương hiệu là một |
| `golang` → `go` | `logos:go` | PREVIEW; REVIEW wordmark Go so với mascot Gopher, chọn một variant dùng chung |
| `graphql` | `logos:graphql` | PREVIEW; logo specification, không dùng Apollo thay thế |
| `html` | `logos:html-5` | PREVIEW; title source là HTML5 |
| `java` | `logos:java` | PREVIEW; đề xuất tách cà phê/hơi nước quen thuộc, không gọi tách cà phê là mascot Duke |
| `javascript` | `logos:javascript` | PREVIEW; JS vuông vàng |
| `kubernetes` | `logos:kubernetes` | PREVIEW; bánh lái |
| `linux` | `logos:linux-tux` | PREVIEW; Tux |
| `mongodb` | `logos:mongodb-icon` | PREVIEW |
| `mysql` | `logos:mysql` | PREVIEW; REVIEW wordmark/cá heo khi thu nhỏ |
| `nestjs` | `logos:nestjs` | PREVIEW |
| `nextjs` | `logos:nextjs-icon` | PREVIEW; REVIEW độ tương phản logo đen trên nền hiện có |
| `nodejs` | `logos:nodejs-icon` | PREVIEW |
| `postgresql` | `logos:postgresql` | PREVIEW; đề xuất voi PostgreSQL, thay hình bảng dữ liệu |
| `python` | `logos:python` | PREVIEW; xanh/vàng |
| `react` | `logos:react` | PREVIEW; dùng cùng variant ở Auth/Landing/Roadmap, không chọn lại theo version 19 |
| `redis` | `logos:redis` | PREVIEW; REVIEW hình khối quen thuộc so với brand hiện hành |
| `rust` | `logos:rust` | PREVIEW |
| `spring-boot` | `simple-icons:springboot` | PREVIEW; REVIEW biểu tượng Boot riêng, không thay bằng lá Spring Framework `logos:spring-icon`; màu brand xanh |
| `tailwind` | `logos:tailwindcss-icon` | PREVIEW; không bị nhận nhầm AI |
| `terraform` | `logos:terraform-icon` | DRAFT |
| `typescript` | `logos:typescript-icon` | PREVIEW |
| `vue` | `logos:vue` | PREVIEW |

Bảng có **37** skill công nghệ, gồm 34 PREVIEW + 3 DRAFT; 8 skill tổng quát ở bảng tiếp theo hoàn tất 45 selected skills. Không hiểu title “deep-learning-pytorch” thành lĩnh vực trung lập vì roadmap này gọi tên PyTorch cụ thể.

### 3.3. Skill tổng quát, role và raw-only

8 selected skill tổng quát dùng Lucide hiện có từ `lucide-react`, không đi qua Iconify:

| Slug | Lucide đề xuất | Trạng thái source |
|---|---|---|
| `cicd` | `GitBranch` | PREVIEW |
| `data-warehousing` | `Database` | PREVIEW |
| `machine-learning` | `Sparkles` | DRAFT |
| `microservices` | `Network` | PREVIEW |
| `networking` | `Network` | PREVIEW |
| `rag-systems` | `Layers` | DRAFT |
| `sql` | `Database` | PREVIEW; tuyệt đối không PostgreSQL |
| `system-design` | `Cpu` | PREVIEW |

Toàn bộ 25 role dùng semantic icon. Đây là thay biểu tượng đại diện roadmap, không đổi functional icons ở controls:

| Role slug(s) | Lucide đề xuất |
|---|---|
| `backend` | `Server` |
| `frontend` | `Code2` |
| `full-stack` | `Layers` |
| `devops`, `sre-engineer` | `Container` |
| `cloud-engineer` | `Cloud` |
| `ai-ml-engineer`, `mlops-engineer` | `Sparkles` |
| `data-engineer`, `database-administrator` | `Database` |
| `data-analyst`, `bi-analyst` | `ChartNoAxesCombined` |
| `mobile-developer`, `android-developer`, `ios-developer` | `Smartphone` |
| `qa` | `ShieldCheck` |
| `security-engineer`, `devsecops`, `ai-red-teaming` | `ShieldCheck` |
| `system-architect` | `Cpu` |
| `network-engineer`, `api-designer` | `Network` |
| `blockchain-developer` | `Layers` |
| `embedded-systems` | `Cpu` |
| `game-developer` | `Gamepad2` |

Lucide trên là đề xuất ngữ nghĩa; kiểm tra exports của version cài đặt khi triển khai, không đổi dependency chỉ để lấy một tên icon. Unknown slug dùng fallback `Compass` cho role, `Layers` cho skill. Không đoán brand từ substring/title.

Raw-only `cloud-computing` → `Cloud`; `prompt-engineering-llm` → `Sparkles`; `data-engineering` → `Database`; `event-driven-architecture`, `network-protocols` → `Network`; `appsec-owasp`, `cryptography`, `cybersecurity-fundamentals`, `devsecops` → `ShieldCheck`; `mlops` → `Sparkles`; `software-testing` → `CheckCircle2`. Chỉ là chính sách nếu tương lai được activate, không thêm mapping/runtime route cho chúng ở đợt này. Với raw-only `react-native`, `php`, `test-automation-playwright`, chưa chọn canonical brand ID riêng trong phạm vi này (Playwright tại Landing bên dưới là công nghệ đang được nhắc, không phải activate raw roadmap).

### 3.4. Auth/Landing ngoài tên slug

- Auth: Java 21 → `java`; React 19 → `react`; Next.js 16 → `nextjs`; AWS Cloud → `aws`; Redis Cache → `redis`; Kafka → `apache-kafka`; Spring Boot → `spring-boot`. Chỉ bỏ version ở khóa trình bày, không đổi label hoặc curriculum.
- Landing đang dùng `git` và `spring`: resolve `git` → `logos:git-icon`, chuẩn hóa `spring` thành key `spring-boot` tại dữ liệu slot đang ghi Spring Boot. Backend PostgreSQL → `postgresql`; AI SQL → Lucide `Database`.
- Google provider → `logos:google-icon` (**ID VERIFIED**); **BRAND REVIEW** riêng theo [Google Sign-In branding](https://developers.google.com/identity/branding-guidelines) trước khi thay inline SVG. Không đổi nút hoặc OAuth flow chỉ để phục vụ icon migration; nếu vector không phù hợp guidelines thì giữ inline hiện tại và ghi rõ ngoại lệ provider, không lấy logo sai thay vào.
- Các ID bổ sung đã trả về từ API để review nếu cần cho slot text-only sau này: `logos:playwright`, `logos:prometheus`, `logos:grafana`, `logos:tensorflow`. Không phải scope tự động thêm badge. Không chọn một ID duy nhất cho `Prometheus & Grafana` hoặc `PyTorch / TensorFlow`; giữ text hiện tại. `logos:php` kiểm tra được trong upstream, chưa nằm batch live 42 ID và không nằm mapping triển khai.

## 4. Tích hợp Iconify trực tiếp: lựa chọn nhỏ nhất

### 4.1. Khuyến nghị khởi đầu: remote SVG qua thẻ ảnh chuẩn

Dùng SVG endpoint trực tiếp của Iconify qua `<img>` với URL cố định suy ra từ canonical ID, ví dụ `https://api.iconify.design/logos/java.svg`. Đây là lựa chọn baseline **0 dependency mới**, render được từ cả RSC và client component, không tải SVG về repository. Một thin component `TechIcon` dùng chung chỉ nhận canonical technology key, className/size và thuộc tính accessibility cần thiết; không cho caller truyền arbitrary Iconify ID/URL.

Một module mapping chỉ chứa strings và alias exact-match không phải Static SVG Registry. Không lưu SVG body/path, không tự vẽ lại, không fetch JSON rồi `dangerouslySetInnerHTML`, không tạo API quản lý icon. Mapping dùng chung ở cấp Web; không thêm service schema, field DB hay package types vì hiện không có contract backend cần thay.

Tích hợp đề xuất sau approval:

- `src/lib/technology-icons.ts` (mới, tên dự kiến): typed mapping + alias rõ ràng của công nghệ và roadmap; `getTechnologyIconId(key: string): string | undefined`, không chứa React hay SVG data.
- `src/components/ui/tech-icon.tsx` (mới): renderer nhỏ `TechIcon({technology, size?, className?, ...accessibility})`; cùng một canonical key tạo cùng URL ở mọi trang. Giữ nội tại aspect ratio bằng `object-contain` trong slot kích thước cố định; không ép viewBox của hãng thành 24×24.
- `roadmap-tech-theme.tsx`: giữ các trường style/theme và contract `.icon` dùng như component. Thay nguồn icon bằng canonical renderer/Lucide; kiểm tra caller truyền `size`, `className`, SVG-specific props để không spread nhầm vào `<img>`. Không biến cả public page thành client component. Exact map known slug trước fallback; không sửa logic domain `getTechTheme`.
- Nếu cần fallback khi remote image lỗi, chỉ client hóa renderer nhỏ với `onError`; placeholder Lucide có cùng slot. Giữ label/accessible name khi chưa có JS, ảnh lỗi hoặc offline. Không thay fallback bằng logo hãng khác. Chưa cần error boundary/service retry/custom cache.

Theo [Iconify SVG API](https://iconify.design/docs/api/svg.html), endpoint trả SVG; browser tải tài nguyên sau khi nhận HTML. SSR có **thẻ ảnh và kích thước**, không có inline vector và không bảo đảm ảnh xuất hiện ở first paint. Không gọi phương án này “zero network”, “100% offline” hay “zero delay”. Không dùng `next/image` mặc định hoặc bật global `dangerouslyAllowSVG`; remote SVG không cần image optimization. `next.config.ts` hiện chưa có Iconify trong `images.remotePatterns`, nhưng thẻ `<img>` chuẩn không cần config đó. Kiểm tra rule `@next/next/no-img-element`: nếu lint yêu cầu, chỉ giải thích/disable tại renderer SVG này, không tắt toàn project.

### 4.2. Đối chiếu `@iconify/react` và phương án loại bỏ

| Cách tích hợp | Phù hợp / đánh đổi |
|---|---|
| Remote SVG `<img>` — **baseline khuyến nghị** | Nhỏ nhất, không thêm package, SSR markup tự nhiên; browser HTTP cache và native lazy loading; request riêng mỗi URL, khó đổi màu SVG bằng CSS, cần xử lý lỗi và đo cold load |
| `@iconify/react` trực tiếp bằng canonical ID | Phương án kế tiếp nếu pilot cần inline SVG, batch JSON loading hoặc `loadIcons` preload. Thêm một dependency, client renderer nhỏ; không cài `@iconify-json/*`. Không làm song song hai renderer khi chưa có nhu cầu |
| Iconify web component | Có thể dùng theo docs nhưng thêm custom element/runtime để xử lý cùng bài toán; chưa có lợi ích đủ rõ so với `<img>` trong repo hiện tại |
| Static SVG Registry / tải SVG về repo / DB / custom proxy | **Loại khỏi kiến trúc khuyến nghị và phạm vi triển khai** theo PO; không phải fallback ngầm khi API chậm |

[Iconify React docs](https://iconify.design/docs/icon-components/react/) mô tả render theo tên và load on demand; trong Next.js SVG được trì hoãn tới mount để tránh hydration error. Vì vậy **delay không đồng nghĩa chắc chắn hydration mismatch**. API của component lấy JSON data rồi render SVG; không mô tả sai rằng component luôn fetch endpoint `.svg`. Dữ liệu có sẵn và version có thể làm khác behavior; chưa có pilot với Next.js `16.1.4`/React `19.2.3`, không claim compatibility runtime đã PASS.

Nếu đổi sang React component, sử dụng cache/load API của thư viện; [loadIcons](https://iconify.design/docs/icon-components/react/load-icons.html) cho phép preload tập nhỏ. Không tự xây localStorage/IndexedDB cache hoặc giả định persistent cache luôn có/không bao giờ hết hạn. Không import cả collection JSON chỉ để có logo ở server render.

### 4.3. Hiệu năng, SSR, caching và nguồn ngoài

- **Cache:** với `<img>`, cùng URL tận dụng browser HTTP cache theo response headers và browser policy. Không có cam kết thời gian cache tuyệt đối, offline lần đầu hay tránh mọi request sau refresh. Nếu React renderer được chọn, phân biệt cache icon data của thư viện với HTTP cache; đo hành vi theo version thực tế.
- **Lazy loading:** dùng `loading="lazy"` cho ảnh ngoài viewport khi có lợi; slot nhìn thấy ở Auth/hero không tự động lazy. CSS `hidden` không bảo đảm không có request, cần xem network trên mobile. Không preload toàn bộ 37 logo hay cả collection.
- **Preload:** chỉ preload vài logo above-the-fold nếu cold-load waterfall chứng minh cần; dùng đúng cùng URL và màu để cache reuse. Không thêm global root-layout preload hoặc preconnect theo thói quen. Với React renderer, preload bằng `loadIcons` theo route, không gọi lại mỗi render.
- **SSR/hydration/layout:** reserve slot cố định, giữ aspect ratio, không thêm `suppressHydrationWarning` để che lỗi. SSR markup không có nghĩa remote vector đã tải. Client fallback phải có initial markup nhất quán; production build và console mới kiểm chứng được.
- **Bundle/network:** remote ảnh tránh bundling collection; vẫn có bytes SVG, DNS/TLS, cache miss và request overhead. Không giữ ước lượng vô căn cứ “15–20KB cho 60 logo”, không cam kết không có client JS ở các caller vốn là client component. Đo transfer/request count và bundle delta trong pilot trước khi chọn React renderer.
- **Availability:** API/CDN có thể chậm, bị chặn, rate-limit hoặc đổi dữ liệu dưới cùng ID. Canonical ID khóa lựa chọn giữa các trang, không pin bất biến nội dung upstream. Label và fallback bảo toàn khả năng sử dụng; không bảo đảm logo luôn xuất hiện. Không có SLA được xác minh trong lượt audit này.
- **Privacy/security:** remote requests chia sẻ IP/network metadata với nhà cung cấp. Chỉ tạo URL từ allowlist ID; dùng `referrerPolicy="no-referrer"`, không gửi tên account, token hay context học vào URL. Nếu deployment có CSP, kiểm tra `img-src` cho baseline hoặc `connect-src` nếu React; không nới wildcard và không sửa gateway/business routing.
- **Màu/brand:** logo full-color giữ palette hãng, không ép `currentColor` theo domain theme. `simple-icons` là monochrome: màu phải đặt ở canonical metadata/URL chung, không tùy trang; với Spring Boot/Kafka cần review màu guideline trước chốt. Nền, opacity watermark, hover và animation hiện có giữ nguyên; kiểm tra contrast, không tự redesign.

## 5. Kế hoạch triển khai dự kiến — chỉ sau PO approval

### Task 1: Mapping chung và pilot Auth

**Files dự kiến:** tạo hai file nhỏ ở §4.1; sửa `components/auth/{AuthVisualShowcase,TechSkillBackdrop}.tsx`; xem xét riêng `google-oauth-button.tsx`; không đổi login/register logic. Mở rộng test phù hợp trong Web test convention; tối đa một test mapping mới nếu không có owner test tái sử dụng.

- [ ] PO review các mục REVIEW, đặc biệt Spring Boot, ASP.NET Core, CSS/Angular/Redis và Google provider; không coi ID VERIFIED là brand approval.
- [ ] Viết một regression gọn cho canonical consistency: Java ở Auth/roadmap alias cùng `logos:java`; unknown key không tạo remote URL; SQL không resolve PostgreSQL. Chạy để thấy thất bại đúng trước khi thêm mapping.
- [ ] Thêm mapping strings, renderer trực tiếp theo baseline; dùng lại slot hiện có. Giữ accessible label khi ảnh pending/error; decorative icons có `alt=""`/`aria-hidden` phù hợp, không thêm tên lặp cho screen reader.
- [ ] Dùng browser MCP trên normal runtime kiểm tra Login/Register, mobile/desktop, cold/warm cache và block `api.iconify.design`. Ghi nhận logo, waterfall, delay/CLS thực tế; không tạo browser harness hay lưu screenshot tạm vào repo.
- [ ] Chỉ đổi sang `@iconify/react` nếu pilot chứng minh cần batch/inline; khi đó recheck API/version, bundle và client boundary. Không cài dependency trong lượt cập nhật Plan này.

### Task 2: Landing và Roadmap consumers

**Files dự kiến:** sửa `components/home/hero-interactive-pipeline.tsx`, `components/roadmap/reader/roadmap-tech-theme.tsx`; mở rộng test hiện hữu `roadmap-tech-theme.test.ts`. Rà soát 5 caller theme ở §2.2; chỉ sửa chữ ký/props nơi renderer mới yêu cầu, không sửa business flow.

- [ ] Thêm test vào suite theme hiện có: `sql` → Database; MySQL/PostgreSQL logo khác nhau; `tailwind` không AI; `java` khác JavaScript; `cloud-engineer`/AI role là Lucide; known slug resolve đúng dù caller truyền kind fallback cố định; unknown slug có fallback theo kind. Chạy FAIL rồi triển khai exact mapping tối thiểu và chạy PASS.
- [ ] Áp dụng đủ 45 selected skill và 25 role ở mức mapping; không promote DRAFT hay thêm catalog entries. Thay role SVG bằng Lucide semantic; giữ style/theme, `getTechTheme`, API shape và hành vi các caller.
- [ ] Sửa key trình bày PostgreSQL/SQL ở Landing; dùng chung canonical key cho các mini badge đang có; thay 4 role SVG bằng Lucide để bỏ type cast ép khớp. Không thêm badge cho mọi từ trong nội dung.
- [ ] Kiểm tra Landing 4 tracks, FeaturedRoadmapCard, Explorer card/watermark, detail hero và hai continue surfaces. Java phải cùng logo ở Auth/Landing/Roadmap; PostgreSQL phải là voi, SQL không phải voi. Kiểm tra Lucide controls, animation và click vẫn như trước.
- [ ] Chỉ xóa `auth/TechIcons.tsx` và `roadmap/reader/tech-icons.tsx` sau khi `rg` xác nhận không còn caller và kiểm tra exports không bị dùng ở test/fixture khác. Không xóa SVG thương hiệu NexEdu hoặc fixture khác.

### Task 3: Verification và review trước bàn giao implementation

- [ ] Chạy focused suite trước: `pnpm --filter web-client test -- src/components/roadmap/reader/roadmap-tech-theme.test.ts` và test mapping nếu thêm. Sau đó `pnpm --filter web-client build`, `pnpm --filter web-client lint`; phân biệt lỗi đã có sẵn với lỗi của thay đổi. Không bắt buộc backend/architecture/full E2E suite cho thay icon trừ khi có dấu hiệu regression cần mở rộng.
- [ ] Browser MCP xác minh responsive, console hydration, network/cache, unknown/missing icon, timeout/offline, screen-reader naming và layout stability. Không coi unit test URL là visual/brand acceptance.
- [ ] Review diff với `nexedu-review-baseline`, kiểm tra canonical mapping không bị copy vào từng page; chỉ mở rộng review sang UX khi có thay đổi thực tế. Không tạo evidence/recap document mới mặc định; dọn artifact tạm.
- [ ] Bàn giao kết quả technical và các visual/brand review còn pending. Không commit/deploy hoặc tự đóng phase. Implementation cần authorization riêng, không được suy từ Plan này.

## 6. Review Focus / tiêu chí PO review

| Điều kiện dễ sai | Kết quả mong đợi / task kiểm chứng |
|---|---|
| Alias Java 21, React 19, key `spring`, `git-github` | Exact alias về một canonical ID, không đổi ID theo trang; test mapping Task 1/2 |
| SQL/MySQL/PostgreSQL và Tailwind/AI | Semantic/brand phân biệt đúng; regression theme Task 2 |
| API lỗi, cache rỗng, offline hoặc CSP chặn | Không mất label/nút thao tác, có slot/fallback; browser Task 1/3 |
| Public RSC gọi theme dùng chung với client caller | Không kéo nguyên page sang client; build/console Task 3, không claim zero hydration risk |
| DRAFT/raw-only và role dùng tên công nghệ | Không xuất hiện thêm public roadmap, không dùng brand cho role; review source + browser Task 2/3 |

Plan được coi là sẵn sàng PO review khi đã: sửa inventory, cung cấp mapping đủ selected catalog, phân biệt ID verification với visual/brand review, thay kiến trúc Static Registry bằng Iconify trực tiếp và ghi rõ tradeoffs. Đây **không phải** acceptance của implementation.

**Evidence của lượt Plan-only:** đã đọc source/callers/config/test liên quan, kiểm tra catalog upstream và 42 ID qua API. Một số trang icon catalog/web fetch không truy cập được bằng web tool; dùng JSON upstream và live API để xác minh ID thay thế, không suy từ lỗi fetch thành ID không tồn tại. Chưa chạy UI, build, unit tests, benchmark hay review toàn bộ vector trên browser vì chưa implementation. PO cần review Plan này trước khi quyết định triển khai.
