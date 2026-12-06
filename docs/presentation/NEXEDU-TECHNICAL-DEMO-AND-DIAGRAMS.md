# NexEdu — Technical Demo & Presentation Documentation

Ngày đối chiếu: **06/12/2026 (ICT)**. Baseline Git: `62b86b56e9b14c927524915863b4a6b1561f2e18`; tài liệu mô tả **working tree được đọc trong lượt audit**, bao gồm thay đổi chưa commit. Không đồng nhất snapshot này với release tại HEAD. Có công việc Admin, dữ liệu và AI reporting đang diễn ra đồng thời; cần kiểm tra readiness trước buổi demo.

## Cách sử dụng và nguyên tắc bằng chứng

Tài liệu này là nguồn biên soạn slide và phản biện, không thay thế luận văn Google Docs, không phải biên bản nghiệm thu production. Phạm vi nghiên cứu bao phủ các composition roots, owner schemas, contracts, cấu hình và đường chạy liên quan đến các sơ đồ; không có tuyên bố đã đọc từng dòng của toàn repository.

| Nhãn | Ý nghĩa |
|---|---|
| SOURCE | Cơ chế hiện diện trong source/config đã đối chiếu; không tự chứng minh đang chạy |
| HISTORICAL VERIFIED | Ledger trước ghi nhận kiểm chứng trong phạm vi, phiên bản và thời điểm cụ thể; lượt này không chạy lại |
| IN PROGRESS / PARTIAL | Có implementation hoặc evidence nhưng còn bước chưa đóng |
| TARGET | Định hướng hoặc thiết kế chưa có bằng chứng triển khai tương ứng |
| UNVERIFIED NOW | Không kiểm runtime trong lượt tài liệu này |

Thứ tự giải quyết tài liệu lệch nhau: source quyết định đường chạy được hiện thực; checkpoint cuối cùng trong đúng scope quyết định evidence; quyết định PO/ADR quyết định contract và định hướng. Banner lịch sử không phủ nhận amendment triển khai mới hơn. Cụ thể, Unified AI được đề xuất ngày 03/12 nhưng đã có triển khai/cutover và demo handoff ngày 04–05/12; không dùng đoạn planning-only cũ để mô tả toàn bộ AI hiện tại. Ngược lại, demo handoff không chứng minh AI runtime ngày 06/12 đang sẵn sàng: công việc local storage/reporting và authority fencing có gate riêng.

Lượt này chỉ đọc source/tài liệu và kiểm Mermaid offline, không truy cập database, không chạy nghiệp vụ, gọi provider, đổi cấu hình, commit, push hoặc deploy. Số liệu test, provider và latency được dẫn lại có nhãn lịch sử; không phải kết quả mới của lượt audit.

Quy ước sơ đồ: mũi tên có nhãn HTTP/API là gọi đồng bộ; Kafka/outbox/worker là xử lý bất đồng bộ; mũi tên nét đứt trong sequence thường là kết quả trả về, không tự mang nghĩa asynchronous. Các quan hệ canonical và liên owner có thể là tham chiếu logic, không mặc định là foreign key PostgreSQL xuyên database. Sơ đồ overview cố ý lược chi tiết implementation và được bổ sung bởi sơ đồ dự phòng.



## Business Flow — vòng nội dung và học tập

**Mục đích:** mở đầu bài trình bày bằng mục tiêu của bốn actor và mối nối giữa các phân hệ; đây là business overview, không phải mô tả thứ tự mọi API.

```mermaid
flowchart TB
  G["Guest"] --> D["Khám phá Roadmap / Item / Content công khai"]
  L["Learner"] --> D
  D --> M["My Roadmap · học · progress / resume"]
  L --> AI["AI hỗ trợ hiểu / luyện tập / đề xuất"]
  AI -->|"xác nhận owner nếu ghi"| M
  C["Creator có credential hợp lệ"] --> P["Soạn → readiness → self-publish Content / Path"]
  P --> D
  A["Admin"] -->|"canonical editorial review / publish"| D
  A -->|"Creator postmoderation"| P
  D -->|"Content trả phí tùy chọn"| O["Order → xác nhận Payment → Learning enrollment"]
  O --> M
```

**Flow và kỹ thuật:** canonical catalog cung cấp tri thức chung; Creator bổ sung học liệu có publication snapshot; Learner học và lưu trạng thái riêng. Payment cung cấp financial fact, Learning cấp enrollment theo owner policy. AI hỗ trợ hành trình, không thay quyết định publish, entitlement hoặc mastery.

**Lý do/trade-off:** tách vòng biên tập và vòng học giúp tái sử dụng Item, giữ nội dung đã phát hành và evidence cá nhân; cần mapping học liệu và freshness/version policy giữa các miền. **Slide copy:** “Tri thức dùng chung → hành trình cá nhân → hỗ trợ AI có nguồn.” **Talking points:** Creator self-publish khác canonical review; progress khác mastery; tài nguyên liên kết không tự cấp quyền học trả phí. **Nguồn/trạng thái:** Master Product Plan (Creator publication amendment và §§4–5), Catalog/Creator publication, Learning progress/enrollment và Payment flow được dẫn trong phần hệ thống chi tiết. SOURCE; từng journey có HISTORICAL VERIFIED riêng, không có runtime acceptance mới.


## Kiến trúc hệ thống, dữ liệu và nghiệp vụ

**Mục đích:** bản nghiên cứu nguồn cho một slide tổng quan hệ thống và lời thuyết minh; không phải bản nghiệm thu runtime hay sơ đồ kiến trúc đích.  
**Trạng thái:** source/config và tài liệu nội bộ đã đọc; runtime/provider chưa được kiểm tra trong task này.  
**Ngày đối chiếu tài liệu:** 06/12/2026.

## 1. Kết luận dùng cho bài trình bày

NexEdu là nền tảng học công nghệ theo lộ trình. Web client đi qua Next.js BFF và Kong tới **sáu logical owner services**: Auth, Catalog/Course, Learning, Payment, Platform và AI. Platform là một Nest service/database duy nhất, trong đó module Media quản lý asset và private delivery còn module Notification quản lý inbox/delivery. Catalog quản lý Roadmap/Item và khóa học; Learning quản lý tiến độ, lộ trình cá nhân, enrollment và kết quả học; Payment quản lý đơn hàng và giao dịch. Mỗi owner có schema/migration riêng; các owner trao đổi bằng API nội bộ và event, không dùng chung bảng nghiệp vụ.

Mô hình tri thức nền là `Roadmap → Groups/placements → Items → relations/branches/choices`, liên kết với nguồn, tài nguyên học miễn phí và coverage manifest. Một Item có thể được dùng lại bởi nhiều Roadmap. Course owner xuất bản catalog qua draft, review độc lập và publish; Learning lưu tiến độ riêng của người học và PersonalRoadmap, nhưng không trở thành một bản sao canonical. Tiến độ tự khai báo không được diễn giải thành mastery hoặc chứng chỉ.

Các event bất đồng bộ biểu diễn sự kiện đã được owner xác nhận: Payment phát `payment.order.completed`, Learning tạo enrollment và phát `learning.enrollment.created`, các consumer cập nhật projection/notification. Outbox, idempotency, retry và DLQ giúp xử lý delivery lặp/lỗi; quyền truy cập và sự thật tài chính vẫn do service owner quyết định.

**Giới hạn về AI và triển khai:** kiến trúc source hiện có AI Service độc lập, nhưng checkpoint 06/12 ghi AI local database/migration/startup và safe no-dispatch read path là phần completion chưa được nghiệm thu. Master Plan cho phép triển khai C-WP01–05; quyền đó không phải bằng chứng đã xong. Không khẳng định các Neon owner DB đang cùng là runtime hiện hành, cũng không suy provider inference hoạt động. Đây là mô tả source/config và trạng thái tài liệu, không phải quan sát runtime mới.

## 2. Sơ đồ hệ thống hiện tại theo source/config

```mermaid
flowchart LR
  U["Learner · Creator · Admin"] --> W["Web + Next.js BFF"] --> G["Kong\nJWT · identity · routing"]
  G --> A["Auth\naccount · session"]
  G --> C["Catalog / Course\nRoadmap · Item · Course"]
  G --> L["Learning\nprogress · enrollment"]
  G --> P["Payment\norders · earnings"]
  G --> X["Platform\nMedia + Notification modules"]
  G --> I["AI Service\ntasks · provider accounting"]
  A --- DA[("Auth DB")]
  C --- DC[("Catalog DB")]
  L --- DL[("Learning DB")]
  P --- DP[("Payment DB")]
  X --- DX[("Platform DB")]
  I --- DI[("AI DB\nNeon in 06/12 snapshot\nlocal cutover unverified")]
  C <-->|"internal capability APIs"| I
  L <-->|"owner command · receipt/readback"| I
  P -. "owner outbox facts" .-> K[("Kafka")]
  L -. "owner outbox facts" .-> K
  K -. "consumer groups" .-> C & L & X
```

**Mục đích/giới hạn:** overview rút gọn cho slide 16:9; đường liền là ingress/owner API/store, nét đứt là event. Có sáu owner và sáu database. Trong repo, Catalog service mang tên `catalog-service`; Platform là `platform-service`, và `AppModule` nạp cả `MediaModule` lẫn `NotificationModule` vào cùng một app/Prisma module. Platform giữ hai gateway prefix `/media` và `/notification`; Media/Notification là module, không phải owner service/database riêng.

**Tình trạng DB:** Product Plan/Service Ownership ghi topology 5 Neon owner DB + Catalog local PostgreSQL ở mốc 27/11. Admin Master Plan §10.2 ghi AI Neon `nexedu_ai` đã được đọc trong snapshot 06/12; §10.1/§10.3–10.4 đặt AI local DB/cutover trong completion work chưa được chấp nhận. Vì thế sơ đồ ghi đúng mốc AI Neon và trạng thái cutover chưa xác minh; không khẳng định cả năm Neon vẫn là bind runtime hiện tại. Không có runtime check trong task này.

### Sơ đồ 1b — Store và tích hợp bên ngoài (chi tiết nguồn)

**Mục đích:** bổ sung các hạ tầng bị lược khỏi overview. Đây là sơ đồ trách nhiệm được thể hiện trong source/config; nét đứt tới Kafka là event/jobs, còn connector khác là dependency của module/service. Không phải topology HA hay xác nhận kết nối hiện thời.

```mermaid
flowchart LR
  subgraph Owners["Sáu owner services"]
    A["Auth"]
    C["Catalog / Course"]
    L["Learning"]
    P["Payment"]
    X["Platform\nMedia + Notification modules"]
    I["AI Service"]
  end
  A --- DA[("Auth DB")]
  C --- DC[("Catalog DB · local Docker PostgreSQL theo release map")]
  L --- DL[("Learning DB")]
  P --- DP[("Payment DB")]
  X --- DX[("Platform DB · shared by both modules")]
  I --- DI[("AI DB · Neon in 06/12 snapshot, local cutover not accepted")]
  A -. "session coordination" .-> R[("Redis")]
  C -. "cache · provider admission" .-> R
  I -. "provider quota / coordination" .-> R
  P --> PP["Payment provider\nwebhook / reconciliation"]
  A --> OA["OAuth provider"]
  X --> OS["Object storage\nlocal / Cloudinary / S3 adapter"]
  X --> EM["Resend email API\nsecurity + bulk lanes"]
  P -. "transactional outbox" .-> K[("Kafka")]
  L -. "transactional outbox" .-> K
  K -. "domain consumers" .-> C & L & X
  I -. "AI background transport\nstatus depends on configured lane" .-> K
```

**Trách nhiệm và source:** Redis không thay database authority: Auth dùng session coordination; Catalog có cache/admission coordination; AI dùng provider quota/coordination. Platform quản lý media/object storage và Resend delivery; Auth dùng OAuth; Payment có verified webhook/reconciliation boundary. Kafka chuyển một số financial/learning facts cùng notification consumers; không bắt mọi HTTP/CRUD hoặc mỗi token AI qua broker. Sơ đồ storage adapter không khẳng định cả local, Cloudinary và S3 đang được cấu hình đồng thời; source ghi factory/adapter hỗ trợ các chế độ này. Source/config chỉ cho biết ranh giới và cấu hình; Redis/Kafka/Cloudinary/email/provider chưa được ping/test trong task này.

**Nguồn chính:** `docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md` §§2.1–2.3, 6, 7; `docs/decisions/ADR-019-platform-service-ownership.md`; `docker-compose.yml`; `services/platform-service/src/app.module.ts`, `services/platform-service/src/storage/`, `services/platform-service/src/notification/resend.adapter.ts`; `services/auth-service/src/`, `services/payment-service/src/`; `services/ai-service/src/`; `packages/kafka-client/src/index.ts`.

## 3. Sơ đồ 2 — Mô hình tri thức canonical (logical)

### Nguyên tắc miền

- **Roadmap** định nghĩa scope/audience và tập knowledge; không mang content version hoặc publication registry riêng. Stable IDs giữ danh tính khi thứ tự/nội dung thay đổi.
- **Groups và placements** biểu diễn cấu trúc và ngữ cảnh hiển thị. Placement gắn Item vào Roadmap/nhánh; bản thân Item được dùng lại giữa nhiều Roadmap.
- **Item** mang nội dung cốt lõi, outcome, ý tưởng, provenance và nguồn tham chiếu. Ví dụ, câu hỏi ôn tập và bài thực hành có thể bổ sung nhưng không phải mastery evidence.
- **Relations, branches, choices** thể hiện prerequisite hoặc khuyến nghị và các lộ trình lựa chọn; không tự khóa quyền đọc. Mỗi nhánh được đánh giá coverage riêng.
- **Resources/mappings** gắn học liệu với Item/outcome. Coverage manifest nối requirement → outcome → Item/core idea → tài nguyên miễn phí; số lượng Item không thay thế bằng chứng coverage.
- **Course/Catalog owner** là authority cho dataset draft/published. Admin sửa draft, reviewer khác editor kiểm tra hash của draft, sau đó owner publish. Public đọc dataset đã publish.
- **Learning owner** lưu `PersonalRoadmap`, cursor, progress, selections/notes. Lộ trình cá nhân tham chiếu stable Item ID, không nhân đôi canonical Item. Progress `REVIEWED` là người học tự khai, không phải kết luận năng lực.

```mermaid
erDiagram
  ROADMAP ||--o{ GROUP : contains
  ITEM ||--o{ KNOWLEDGE_PLACEMENT : reused_by
  GROUP ||--o{ KNOWLEDGE_PLACEMENT : contains
  ROADMAP ||--o{ KNOWLEDGE_PLACEMENT : scopes
  ROADMAP ||--o| SKILL : "kind = SKILL_BASED"
  KNOWLEDGE_PLACEMENT ||--o{ ORDERING_RELATION : from_placement
  KNOWLEDGE_PLACEMENT ||--o{ ORDERING_RELATION : to_placement
  ORDERING_RELATION {
    string fromPlacementId
    string toPlacementId
    string type
  }
  ROADMAP ||--o{ BRANCH : offers
  BRANCH ||--o{ CHOICE : selected_through
  ITEM ||--o{ OUTCOME : teaches
  ITEM ||--o{ CORE_IDEA : explains
  CORE_IDEA }o--o{ SOURCE : grounded_by
  ITEM ||--o{ RESOURCE_MAPPING : maps
  RESOURCE ||--o{ RESOURCE_MAPPING : provides
  ROADMAP ||--|| COVERAGE_MANIFEST : qualifies
  BRANCH ||--|| COVERAGE_MANIFEST : scopes
  LEARNER ||--o{ PERSONAL_ROADMAP : owns
  ROADMAP ||--o{ PERSONAL_ROADMAP : optional_origin
  PERSONAL_ROADMAP ||--o{ PERSONAL_PLACEMENT : contains
  ITEM ||--o{ PERSONAL_PLACEMENT : referenced_by
  LEARNER ||--o{ ITEM_PROGRESS : tracks
  ITEM ||--o{ ITEM_PROGRESS : shared_across_roadmaps
  LEARNER ||--o{ ROADMAP_CURSOR : resumes
  ROADMAP ||--o{ ROADMAP_CURSOR : cursor_for
```

**Giải thích:** `Skill` trong catalog là Roadmap có discriminator `kind = SKILL_BASED`, không phải owner hoặc bảng độc lập. `KnowledgePlacement` là vị trí knowledge Item trong Roadmap/group/branch; nó gắn nội dung dùng chung vào đúng curriculum context. Ordering/prerequisite relation nối hai placement (`fromPlacementId`, `toPlacementId`), không nối trực tiếp hai Item vì cùng một Item có thể được đặt trong nhiều ngữ cảnh. `ITEM_PROGRESS` dùng `(userId, itemId)`, vì vậy trạng thái học của Item được chia sẻ giữa các Roadmap; `ROADMAP_CURSOR` dùng `(userId, roadmapId)` để lưu điểm resume của từng lộ trình. PersonalRoadmap thuộc người học và có thể có nguồn clone, nhưng không sở hữu shared Item hoặc shared progress.

**Giới hạn ký hiệu:** đây là logical model, không hàm ý mọi khái niệm là bảng quan hệ độc lập. `RoadmapCatalogState` lưu dataset canonical dạng JSON trong Catalog DB; `Skill`, `KnowledgePlacement`, `Outcome`, `CoreIdea`, `Source` là cấu trúc contract/domain trong dataset. `PersonalRoadmap`, `RoadmapItemProgress`, `RoadmapCursor` là model Learning riêng. Đường nguồn/clone mô tả tham chiếu/ngữ nghĩa, không phải FK liên DB. Cardinalities ở hình là khái niệm; không thể suy ra constraint vật lý từ đây.

**Nguồn chính:** `docs/roadmap/MASTER-PRODUCT-PLAN.md` §4; `packages/types/src/roadmap.ts`; `services/catalog-service/src/modules/roadmap-catalog/application/roadmap.service.ts`; `services/catalog-service/prisma/schema.prisma` (`RoadmapCatalogState`); `services/learning-service/prisma/schema.prisma` (`PersonalRoadmap`, progress); `services/learning-service/src/modules/roadmap-knowledge/roadmap/`.

### Cách biểu diễn coverage và trạng thái

Coverage ghi mức `ACCEPTED`, `PARTIAL`, `MISSING`, hoặc `OUT_OF_SCOPE`; roadmap chỉ được gắn `SUPPORTED` khi các yêu cầu nằm trong phạm vi công bố có bằng chứng phù hợp về outcome, core idea và học liệu miễn phí. Theo Master Product Plan 05/12, trạng thái catalog runtime gần nhất trong lịch sử đã ghi 6 SUPPORTED / 60 PREVIEW / 4 DRAFT sau đợt 24/11; đó là snapshot lịch sử, không phải số liệu runtime ngày 06/12. Canonical knowledge enrichment ghi 139 Items được làm giàu và publish revision 35 theo bounded content scope; tài liệu cũng nêu việc này không tự chứng minh coverage nghề hoặc hiệu quả học tập.

## 4. Sơ đồ 3 — Luồng người học và lộ trình cá nhân

### Học theo Roadmap — actor journey

| Actor | Nghiệp vụ chính | Owner/quyền quyết định |
|---|---|---|
| Khách / Learner | Khám phá Roadmap và Item đã publish; Learner chọn branch/choice, học, ghi progress/resume và tùy biến My Roadmap. Có thể đi tiếp sang Course miễn phí/trả phí nếu chọn. | Catalog giữ curriculum; Learning giữ progress, PersonalRoadmap, enrollment/access projection; Payment giữ order/settlement facts. |
| Creator | Tạo/sửa Course/Skill/Content hoặc Creator Path, kiểm tra readiness/ownership/revision, preview và self-publish theo owner lifecycle; có thể đề nghị liên kết resource với Item. | Catalog/Course giữ content/version/publish; Platform Media xử lý asset; Learning giữ learner activity; Payment giữ commerce. AI có thể hỗ trợ proposal nếu capability được phép, không publish thay owner. |
| Admin | Review/publish dataset Roadmap canonical độc lập với editor. Với Creator Path, hậu kiểm moderation/ẩn-hiện và góp ý theo phiên bản; đây không phải cổng pre-publish. | Catalog là authority cho canonical publication và Creator Path moderation. Creator Path publication là self-service khi Creator eligibility/readiness đạt; các owner khác giữ Admin command/audit/recovery của mình. |

Các luồng Creator/Admin ở bảng là ranh giới nghiệp vụ, không là bằng chứng về từng UI route hôm nay. Canonical Roadmap editorial review là workflow riêng với Creator Path self-publish và Admin postmoderation. Hình dưới tập trung một hành trình Learner để giữ độ đọc trên slide.

1. Người học/khách duyệt Roadmap và Item public đã publish.
2. Người học chọn nhánh/choice nếu có, mở nội dung và nguồn học liệu.
3. Learning lưu trạng thái Item, cursor và tùy chọn liên quan theo actor; trạng thái shared theo `(userId, itemId)`, cursor theo `(userId, roadmapId)`.
4. `My Roadmap` cho phép người học clone cấu trúc tham chiếu Item ổn định hoặc bắt đầu từ trống, chỉnh nhóm/placement/quan hệ cá nhân, sắp xếp và lưu bằng revision/CAS. Custom item/link là riêng tư và không sửa curriculum canonical.
5. Khóa học trả phí là đường tùy chọn. Payment xác nhận order/payment; Learning quyết định entitlement/enrollment theo hợp đồng. Mapping giữa Item và resource không tự cấp quyền xem.

```mermaid
sequenceDiagram
  actor Learner
  participant Web as Web / BFF
  participant Kong
  participant Catalog as Catalog owner
  participant Learning as Learning owner
  Learner->>Web: Mở Roadmap / Item
  Web->>Kong: Yêu cầu có session
  Kong->>Catalog: Public catalog query
  Catalog-->>Kong: Dataset đã publish + Item/resources
  Kong-->>Web: ApiResponse
  Web-->>Learner: Nội dung đã publish
  Learner->>Web: Ghi progress hoặc chỉnh My Roadmap
  Web->>Kong: Actor + command + expected revision
  Kong->>Learning: Progress / PersonalRoadmap command
  Learning->>Learning: Kiểm owner, revision/CAS, lưu trạng thái
  Learning-->>Web: Kết quả hoặc conflict an toàn
  Web-->>Learner: Tiến độ/resume hoặc bản hiện hành để đối chiếu
```

**Nguồn chính:** `docs/roadmap/MASTER-PRODUCT-PLAN.md` §§4–5; `packages/types/src/roadmap.ts`; `services/catalog-service/src/modules/roadmap-catalog/`; `services/learning-service/src/modules/roadmap-knowledge/roadmap/`, especially `roadmap-progress.service.ts` and `personal-roadmap.service.ts`.

## 5. Sơ đồ 4 — Order → enrollment → projection / notification

Order và financial facts thuộc Payment; enrollment và access projection thuộc Learning; course enrollment count thuộc Catalog; notification delivery thuộc Platform. Kafka chuyển các fact sau khi producer ghi outbox. Consumer idempotency giúp delivery lại không tạo nghiệp vụ lặp, nhưng không biến Kafka thành authority dữ liệu hay tạo exactly-once end-to-end.

```mermaid
sequenceDiagram
  participant Pay as Payment
  participant K as Kafka
  participant Learn as Learning
  participant Cat as Catalog
  participant Notif as Platform / Notification
  Pay->>Pay: Commit order/payment + outbox fact
  Pay-->>K: payment.order.completed
  K-->>Learn: Enrollment consumer
  Learn->>Learn: Idempotent enrollment / entitlement projection
  Learn->>Learn: Ghi learning.enrollment.created vào outbox
  Learn-->>K: learning.enrollment.created
  K-->>Cat: Enrollment count projection
  K-->>Notif: Notification consumer group
  K-->>Pay: Payment earnings consumer
  Pay->>Pay: Idempotent ensure earning
  Note over Pay,Notif: Owner DB riêng, retry/DLQ và replay theo consumer/owner policy
```

Order completion creates the earning and enqueues its outbox event within the same Payment transaction in `sepay.controller.ts`. The Payment Kafka consumer also calls an idempotent “ensure earning” handler for delivered/replayed completion events; it is not the initial authority for creating the earning. Event consumers remain owner-scoped and idempotent.

**Nguồn chính:** `packages/kafka-client/src/index.ts` (topic and schemas); `services/payment-service/src/sepay/sepay.controller.ts` (completion transaction), `src/lib/earnings-service.ts`, `src/lib/kafka-consumer.ts` (idempotent ensure), `src/lib/outbox.ts`; `services/learning-service/src/infrastructure/messaging/kafka-consumer.ts`, `outbox.ts`; `services/catalog-service/src/infrastructure/jobs/enrollment.worker.ts`; `services/platform-service/src/notification/notification-events.service.ts`; `docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md` §2.3; `docs/decisions/ADR-019-platform-service-ownership.md`.

`payment.order.refunded.v1` đi từ Payment outbox tới Learning để cập nhật access theo refund policy. Completion/certificate/Q&A events do Learning phát notification intents/events; Auth và Payment cũng có notification-intent HTTP path, vì vậy không phải mọi thông báo đều đi Kafka. Consumer group/delivery cụ thể cần giữ theo source contract.

## 6. Trade-offs kiến trúc

### Lựa chọn kiến trúc và lý do

| Lựa chọn | Giá trị | Chi phí/giới hạn |
|---|---|---|
| Database theo owner, không join DB xuyên service | Giữ quyền sở hữu và giao dịch cục bộ rõ; giảm nguy cơ một service ghi domain của service khác | Cần API/read projection/event và xử lý nhất quán hội tụ; thêm vận hành mạng và schema từng owner |
| Roadmap/Item canonical dùng stable IDs và quan hệ; PersonalRoadmap chỉ tham chiếu | Cho tái sử dụng kiến thức, giữ tiến độ người học qua nhiều lộ trình, cho cá nhân hóa mà không tạo curriculum thứ hai | Cần quản trị publish/review, kiểm tra referential integrity và freshness nguồn |
| Owner outbox + Kafka cho domain facts phù hợp | Gắn commit nghiệp vụ với ý định phát sự kiện; consumer retry/idempotency tách khỏi request tương tác | Không phải mọi CRUD cần Kafka; delivery có thể lặp/đến muộn; DLQ/replay là thao tác owner-scoped; chưa tuyên bố mọi lane đã có runtime PASS |
| AI service tách provider authority khỏi domain owners | Tập trung admission/accounting và tránh đưa provider key vào caller; Learning/Course vẫn giữ domain decision | Native effect qua nhiều DB là eventual consistency, phải giữ exact consent, receipt/readback, CAS/fencing; AI local cutover vẫn cần bằng chứng riêng |

### Gợi ý trình bày trong slide (16:9)

- **Tiêu đề:** “NexEdu: nền tảng học công nghệ theo lộ trình”.
- **Thông điệp một dòng:** “Catalog dùng chung tri thức; Learning cá nhân hóa tiến độ; các service owner bảo toàn dữ liệu và quyền nghiệp vụ.”
- Dùng sơ đồ overview §2 làm hình trung tâm; giữ sơ đồ chi tiết §2.1 cho phụ lục hoặc slide kỹ thuật. Bên dưới có 3 nhãn: **Tri thức canonical** · **Hành trình học cá nhân** · **Event do owner phát**.
- Không đưa vào slide tổng quan: số lượng record/database, provider/model, trạng thái dự án nội bộ, hoặc target Kafka worker/AI architecture chưa chứng minh vận hành.

### Talking points (khoảng 60–90 giây)

> NexEdu tổ chức nội dung học quanh Roadmap và các Item kiến thức có thể dùng lại. Catalog owner kiểm soát biên tập và xuất bản; Learning giữ tiến độ cùng lộ trình cá nhân của từng người học. Vì hai miền dùng stable ID thay vì sao chép nội dung, một Item có thể xuất hiện trong nhiều lộ trình mà vẫn giữ một nguồn chuẩn. Các nghiệp vụ như thanh toán, enrollment, media và thông báo thuộc owner service riêng. Khi một nghiệp vụ cần lan sang service khác, hệ thống dùng API nội bộ hoặc event để cập nhật projection; consumer phải xử lý idempotent và lỗi có đường phục hồi. Thiết kế này làm ranh giới trách nhiệm rõ hơn, đổi lại cần quản lý nhất quán eventual và các owner workflow. AI hiện tách riêng trong source, nhưng phần local database/cutover được checkpoint 06/12 ghi là chưa nghiệm thu; vì vậy slide chỉ trình bày ranh giới service, không khẳng định provider runtime đang hoạt động.

## 7. Gợi ý slide 16:9 và talking points

- **Vì sao microservices?** Domain ownership, independent schema và luồng tích hợp có ý nghĩa cho nền tảng có nhiều loại dữ liệu nhạy cảm/khác vòng đời. Đây không phải tuyên bố microservices luôn nhanh hơn monolith; chi phí là thêm HTTP/Kafka, vận hành nhiều owner và nhất quán eventual.
- **Vì sao canonical Item?** Một khái niệm học có stable identity và được nhiều Roadmap tham chiếu; tránh fork nội dung/progress theo từng roadmap. Đổi lại cần reviewer, source provenance và validation coverage.
- **Progress có phải năng lực đã thành thạo?** Không. Các trạng thái là tự quản lý học tập; `REVIEWED` là self-reported và không thay grading, mastery hay certificate.
- **Kafka có đảm bảo mỗi event chỉ chạy đúng một lần?** Không. Thiết kế dùng at-least-once-safe handling qua idempotency/outbox và owner recovery; event có thể redeliver, delayed hoặc vào DLQ.
- **AI có quyền tự đổi lộ trình/chấm điểm không?** Không theo authority map: AI có thể hỗ trợ/gợi ý trong contract; Learning/Course owner và người học giữ xác nhận/quyết định nghiệp vụ tương ứng. Không trình bày đích AI như đã nghiệm thu nếu thiếu evidence hiện hành.

## 8. Nguồn nội bộ và mức độ chứng cứ

| Luận điểm | Nguồn gần nhất | Dùng/giới hạn |
|---|---|---|
| Topology, service ownership, current-vs-target, event inventory | [NEXEDU-SYSTEM-ARCHITECTURE.md](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md) §§2.1–2.4, 3.1–3.5; [ADR-019](../decisions/ADR-019-platform-service-ownership.md); [AppModule](../../services/platform-service/src/app.module.ts) | Sáu owners; Media + Notification là hai module trên cùng Platform app/DB. D1/D2 và Kafka AI worker ở phần khác là target, không dùng làm deployment hiện tại |
| API identity/routing, service endpoint | [kong.yml](../../kong.yml) (services/routing; identity plugin e.g. lines 983–1068 for AI), [docker-compose.yml](../../docker-compose.yml) | Config evidence, không phải process liveness/health hiện giờ |
| Stable canonical model, scope/coverage rules | [MASTER-PRODUCT-PLAN.md](../roadmap/MASTER-PRODUCT-PLAN.md) §4, §6; [roadmap.ts](../../packages/types/src/roadmap.ts) | Product/contract model và validator; logical concepts không tương đương tables |
| Canonical dataset shape and editing/review/publish | [roadmap.service.ts](../../services/catalog-service/src/modules/roadmap-catalog/application/roadmap.service.ts), [roadmap.controller.ts](../../services/catalog-service/src/modules/roadmap-catalog/api/roadmap.controller.ts), [schema.prisma](../../services/catalog-service/prisma/schema.prisma) model `RoadmapCatalogState` | Source behavior; dataset is JSON document in owner storage. Verify current publication by owner read if a runtime claim is needed |
| Progress/PersonalRoadmap owner | [schema.prisma](../../services/learning-service/prisma/schema.prisma) models `RoadmapProgressState`, `RoadmapItemProgress`, `PersonalRoadmap`; [roadmap-progress.service.ts](../../services/learning-service/src/modules/roadmap-knowledge/roadmap/roadmap-progress.service.ts), [personal-roadmap.service.ts](../../services/learning-service/src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.ts) | Source/DB schema; does not make progress mastery evidence |
| Service ownership and admin completion status | [NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md](../roadmap/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md) §10 (06/12), [SERVICE-OWNERSHIP.md](../architecture/SERVICE-OWNERSHIP.md), owner Prisma schemas under `services/*/prisma/` | §10 authorizes remaining Development work and lists AI as unaccepted at audit baseline; ADR-019 governs Platform consolidation. No new runtime check performed here |
| Canonical knowledge published content evidence | [CANONICAL-KNOWLEDGE-ENRICHMENT.md](../roadmap/CANONICAL-KNOWLEDGE-ENRICHMENT.md) §“Kết quả cuối” | Records bounded content work and publication readback; does not prove wider occupational coverage or learning effectiveness |
| Latest unified AI status and target lifecycle | [NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) current handoff 05/12 and final §18.9; [NEXEDU-ADMIN…](../roadmap/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md) §10 is newer for 06/12 completion status | Unified AI plan says final optimization implemented for demo; 06/12 Admin checkpoint separately says AI local DB/reporting/no-dispatch acceptance is not complete. Do not merge these claims into provider inference PASS |
| Event names/types and payload validation | [kafka-client/index.ts](../../packages/kafka-client/src/index.ts), [outbox.ts](../../services/payment-service/src/lib/outbox.ts), [kafka-consumer.ts](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts), [outbox.ts](../../services/learning-service/src/infrastructure/messaging/outbox.ts), [enrollment.worker.ts](../../services/catalog-service/src/infrastructure/jobs/enrollment.worker.ts), [notification-events.service.ts](../../services/platform-service/src/notification/notification-events.service.ts) | Exact producer/consumer code. Event existence does not prove delivery or all retry paths passed in current runtime |
| Payment and enrollment authority | [schema.prisma](../../services/payment-service/prisma/schema.prisma) models `Order`, `OrderLine`, `OrderEvent`; [schema.prisma](../../services/learning-service/prisma/schema.prisma) `Enrollment`; [enrollment.controller.ts](../../services/learning-service/src/modules/enrollment/enrollment.controller.ts) | Owner storage and source handlers; event-derived projection does not reassign source-of-truth ownership |

## 9. Evidence limits for downstream drafting

- No services, databases, Kong, Kafka, Redis, browser or provider were started/called for this research. Do not describe this as a runtime or E2E acceptance.
- Source and docs were reviewed in a checkout with substantial pre-existing dirty files, including Admin dashboard, service, Prisma, configuration and test files. This research only changed this research artifact; verify final diff before producing or publishing a presentation.
- A 06/12 plan describes fresh read-only DB snapshots, but this task did not rerun those queries. Counts in plan sections are date-scoped evidence, not current values.
- The exact latest unified-AI execution ledger, provider settlement and AI local DB cutover should be reconciled before any claim that AI inference is currently live or that every database remains on Neon.
- Mermaid blocks are editable text models, not rendered/visual-QA-checked figures. Use them as drafting sources; readability and semantics must be checked after rendering into the presentation format.



## Unified AI — bản trình chiếu chính

Sơ đồ dưới là overview cho slide 16:9. Sơ đồ hybrid chi tiết ở phần kế tiếp dùng làm dự phòng: nó thể hiện nhiều đường xử lý nên không nên thu nhỏ toàn bộ vào một slide.

```mermaid
flowchart TB
  U["Learner · /ai"] --> M["Main · hội thoại và chọn intent"]
  M --> C["Context có quyền · nguồn hiện hành"]
  M --> S["Study Coach · phiên luyện tập"]
  M --> A["Knowledge Analyst · phân tích"]
  C --> O["Catalog / Learning APIs"]
  M --> P["CPM · route / bounds / usage"]
  S --> P
  A --> P
  M --> H["Proposal → xác nhận chính xác"]
  H --> O
  O --> R["Receipt + authenticated readback"]
```

**Mục đích và flow:** Main sử dụng context đã lọc, tự trả lời hoặc giao tác vụ chuyên môn. Model execution dùng CPM; thay đổi nghiệp vụ cần proposal và owner confirmation. Sơ đồ lược Web/BFF/Kong, journal và worker; các lớp đó vẫn tồn tại trong đường chạy chi tiết.

**Kỹ thuật và trade-off:** orchestration hybrid, context engineering, typed intent, provider governance và human-in-the-loop giữ quyền ghi tại owner; đổi lại nhiều guard và trạng thái cần phối hợp. **Slide copy:** “Một AI hỗ trợ học tập; model đề xuất, owner quyết định.” **Talking point:** chỉ lần lượt một câu hỏi, một phiên Coach và một đề xuất; không nói mọi request đều chạy cả ba vai trò. **Nguồn/trạng thái:** các source Unified Companion, Study, Knowledge Analyst, CPM và checkpoint 05/12 được dẫn đầy đủ trong phần AI chi tiết kế tiếp; SOURCE và HISTORICAL VERIFIED, không có runtime verification mới.


## Kiến trúc AI và các workflow kỹ thuật

> **Ngày đối chiếu:** 06/12/2026. **Mục đích:** chuẩn bị nội dung slide và lời trình bày, không phải đặc tả thay thế, nghiệm thu mới hay nhật ký triển khai. Nguồn hiện hành cuối cùng đã tìm thấy là Unified AI Master Plan và continuation ngày **05/12/2026**. Không có kiểm tra runtime/provider mới trong lượt biên soạn này.

## 1. Phạm vi và cách đọc trạng thái

NexEdu đang hội tụ về một **AI Learning Assistant** dùng Main Agent, một số vai trò con có phạm vi, các workflow xác định và các API nghiệp vụ do service sở hữu. Đây là kiến trúc hybrid: LLM hỗ trợ hiểu/diễn đạt/chọn intent; mã nghiệp vụ kiểm quyền, đọc dữ liệu, giữ trạng thái, yêu cầu xác nhận và ghi hiệu ứng. “Multi-agent” không có nghĩa mỗi câu hỏi đều tạo nhiều agent.

Tài liệu tách ba lớp bằng chứng để không biến kiến trúc đích hoặc tài liệu cũ thành mô tả sai của runtime:

| Lớp | Điều có thể nói | Giới hạn |
| --- | --- | --- |
| **PO direction / thiết kế đích, 03/12** | Một sản phẩm AI; Main + Study Coach + Knowledge Analyst; workflow bất đồng bộ và owner tools. Chi tiết ở [Architecture Standards §11](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#11-unified-ai-learning-assistant--po-direction-2026-12-03) và [Unified AI Master Plan](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md). | Quyết định sản phẩm không tự chứng minh mọi nhánh đã được triển khai hoặc nghiệm thu. |
| **Source hiện hành** | Có Unified Companion orchestration, context packet, lexical catalog grounding, preferences/history, delegated Study/Analysis, operator/task flows, AI PostgreSQL journal, CPM/provider registry, và các API owner. Xem source được dẫn ở §9. | Đọc source xác nhận có code/call path; không tự xác nhận cấu hình đang chạy, quyền provider, chất lượng mọi câu trả lời hoặc đầy đủ runtime acceptance. |
| **Evidence gần nhất, 05/12** | Latest continuation ghi Development Demo handoff **ready with documented limits**, kết thúc bounded qualification; PO evaluation là bước kế tiếp. | Đây không phải Production acceptance, không phải đánh giá hiệu quả học tập bởi người dùng, và không xoá các lỗi/phần hạn chế đã lưu. Không có quyền hoặc lý do để chạy lại LIVE trong task nghiên cứu này. |

Một số đoạn cũ trong Unified AI Master Plan ghi handoff `PARTIAL`/`NOT DEMO READY`. Đó là checkpoint **04/12 trước continuation cuối**; banner và mục **“Final optimization closure — 05/12/2026”** ở cuối §18.9 là disposition mới hơn. Bảo toàn các lỗi và giới hạn cụ thể của checkpoint cũ như lịch sử bằng chứng, nhưng dùng disposition 05/12 khi nói trạng thái hiện tại. Nguồn AI mới hơn 05/12 chưa được tìm thấy trong authority đã rà soát; các thay đổi worktree ngày 06/12 liên quan AI usage history không được xem là bằng chứng nâng cấp kiến trúc hay nghiệm thu assistant.

## 2. Tóm tắt kiến trúc và lý do lựa chọn

- **Một điểm vào hội thoại:** `/ai` và Unified Companion tiếp nhận câu hỏi, giữ continuity, tạo context có nguồn và định tuyến câu hỏi đơn giản, đọc dữ liệu, hành động hoặc ủy quyền nội bộ.
- **Tác vụ con có mục tiêu hẹp:** Study Coach phục vụ buổi học hình thành kiến thức; Knowledge Analyst phục vụ phân tích nhiều nguồn. Main vẫn có thể tự trả lời. Tác vụ con trả kết quả có định danh/nguồn/giới hạn; không có quyền ghi nghiệp vụ.
- **Retrieval tái sử dụng catalog hiện có:** tìm theo từ khóa, alias/domain cues, điểm phù hợp và các quan hệ catalog đã được đọc/xác minh. Quyền, freshness, actor và source provenance được kiểm tra riêng. Không thấy bằng chứng triển khai vector database, embeddings, reranker hay semantic RAG trong baseline được duyệt; không nên đưa các công nghệ đó vào sơ đồ “đang chạy”.
- **Owner giữ quyền tác động:** AI có thể tạo bản nháp/đề xuất và gọi bước prepare. Learner xem nội dung, xác nhận chính xác; Learning owner kiểm tra quyền/phiên bản/fence, commit idempotent, phát receipt và cho phép đọc lại trạng thái đã xác thực. LLM không tự xác nhận hoặc tự ghi Roadmap.
- **Provider dùng chung một cổng quản trị:** Unified workflow gọi Central Provider Manager (CPM) và Registry. CPM kiểm capability/consent/admission, reservation, physical attempts, usage settlement và certainty. Adapter lo giao thức nhà cung cấp. Route logic hiện được plan chốt là PRIMARY DeepSeek `deepseek-v4.1-flash` và SECONDARY Groq `openai/gpt-oss-120b`; đây là binding/config hiện hành được ghi nhận, không phải cam kết availability, tự động failover hay model vĩnh viễn.
- **Durability nằm trong hệ thống NexEdu:** PostgreSQL/Prisma giữ request, attempt, run/task, checkpoint, lineage và trạng thái; outbox/Kafka đánh thức worker; Redis giữ permits/capacity. LangGraph có mặt cho một số orchestration nghiên cứu, nhưng checkpointer bị tắt trên ResearchGraph; plan không chọn thêm một persistent state authority song song.

### Sơ đồ 1 — Kiến trúc hybrid: hội thoại, workflow và quyền sở hữu

**Mục đích:** trình bày ranh giới giữa Main/agent con, runtime AI, provider và domain owners. Sơ đồ là cấu trúc hiện hành cộng hướng hợp nhất; các agent con không phải service nghiệp vụ độc lập.

```mermaid
flowchart LR
  U[Learner] --> W[Web workspace /ai]
  W --> M[AI Service<br/>Main / Unified Companion]
  M --> CTX[Context resolver<br/>actor + source + rights + freshness]
  CTX --> L[Learning owner APIs<br/>read / prepare / confirm / readback]
  CTX --> CAT[Catalog owner APIs<br/>public knowledge and relations]
  M --> D{Main chọn intent}
  D -->|Answer / clarify| A[Bounded answer]
  D -->|Owner read| CTX
  D -->|Study| SC[Study Coach child]
  D -->|Deep analysis| KA[Knowledge Analyst child]
  D -->|Action draft| OP[Operator workflow]
  SC --> J[AI durable journal]
  KA --> J
  OP --> J
  M --> CPM[Central Provider Manager + Registry]
  SC --> CPM
  KA --> CPM
  CPM --> AD[Provider adapter]
  AD --> P1[PRIMARY: DeepSeek]
  AD --> P2[SECONDARY: Groq]
  J <--> DB[(AI PostgreSQL)]
  J --> OB[Transactional outbox]
  OB --> K[Kafka wakeup / delivery]
  K --> WK[Worker + lease / CAS]
  WK <--> RD[(Redis permits / capacity)]
  WK --> J
  OP -->|typed request only| L
  L -->|receipt + authenticated readback| OP
  A --> W
  L --> W
  SC --> W
  KA --> W
```

**Luồng và kỹ thuật:** Web đi vào AI Service. Main lập intent; context resolver hỏi Catalog/Learning qua owner APIs và lọc theo actor/source. Các tác vụ dài lưu journal/outbox, được worker tiếp tục; lời gọi model đi qua CPM và adapter. Kết quả nghiệp vụ vẫn lấy từ owner.

**Đánh đổi:** journal/outbox/worker làm tăng số thành phần và độ trễ, nhưng tạo điểm khôi phục và chống trùng ở tầng ứng dụng. Dùng một CPM tránh mỗi agent tự ghi ledger/quota khác nhau. Kiến trúc hybrid giảm việc ép mọi câu hỏi qua agent con, nhưng cần typed contracts và kiểm tra freshness khi nối artifact với Main.

**Slide copy:** “Một AI, nhiều workflow chuyên môn; dữ liệu và quyền tác động vẫn thuộc service nghiệp vụ.”

**Talking points:** “Main là nơi giữ mạch hội thoại và quyết định có cần chuyên môn sâu hay không. Study Coach và Knowledge Analyst không có quyền ghi Roadmap. AI Service lưu trạng thái; Kafka chỉ đánh thức công việc, còn PostgreSQL/CAS mới quyết định task nào đang hợp lệ. Catalog, Learning và provider đều có ranh giới riêng.”

### Sơ đồ 2 — Delegation đa tác tử và hợp nhất kết quả

**Mục đích:** cho thấy điều kiện delegation, trạng thái durable và quyền hạn của tác vụ con. Sơ đồ mô tả hợp đồng hybrid đã chốt; mức hoàn thiện từng journey phải đối chiếu checkpoint, không suy từ sơ đồ.

```mermaid
sequenceDiagram
  autonumber
  actor Learner
  participant Main as Main / Unified Companion
  participant Ctx as Context + owner readers
  participant DB as AI PostgreSQL journal
  participant Out as Outbox / Kafka
  participant Worker as Child worker
  participant CPM as CPM / provider
  participant Owner as Learning or Catalog owner

  Learner->>Main: Câu hỏi + context được chọn
  Main->>Ctx: Resolve actor, source, rights, freshness
  Ctx-->>Main: Context packet + omissions
  Main->>Main: Chọn trả lời trực tiếp hoặc DELEGATE
  alt Main trả lời trực tiếp
    Main->>CPM: Bounded inference theo task class
    CPM-->>Main: Settled answer / typed failure
    Main-->>Learner: Answer, nguồn hoặc giới hạn
  else Cần Study Coach hoặc Knowledge Analyst
    Main->>DB: Lưu child, context hash, revision, budget và outbox
    DB-->>Main: Accepted task identity
    Main-->>Learner: Task accepted, conversation tiếp tục
    Out->>Worker: RUN child (có thể giao trùng/thứ tự khác)
    Worker->>DB: Đọc durable authority, kiểm lease/CAS/consent
    Worker->>Owner: Đọc lại nguồn hiện hành nếu cần
    Owner-->>Worker: Source snapshot / unavailable
    Worker->>CPM: Inference trong allocation của parent
    CPM-->>Worker: Result + measured usage / uncertainty
    Worker->>DB: Checkpoint kết quả, hash và trạng thái terminal
    DB-->>Main: JOIN event / kết quả sẵn sàng
    Main->>DB: Kiểm owner, revision, source, task status
    Main-->>Learner: Artifact/summary + citations + limitations
  end
```

**Luồng và kỹ thuật:** Main kiểm actor/source/purpose trước khi chọn direct answer hay delegation. Tác vụ con gắn parent, revision, hashes và allocation; event có thể lặp lại nên worker xác nhận trạng thái trong PostgreSQL bằng lease/CAS. JOIN kiểm lại chủ sở hữu, nguồn và trạng thái trước khi hiển thị. Child output là đề xuất/kết quả, không phải command/confirmation.

**Đánh đổi:** background task có thể tiếp tục khi learner rời trang và chịu được delivery trùng; đổi lại người dùng thấy accepted/poll thay vì mọi thứ hoàn tất đồng bộ. Child artifact cần provenance và expiry, nếu không thì kết quả cũ có thể lấn topic mới hoặc dùng nguồn đã revoked. Budget của child lấy từ parent, không tạo quota độc lập.

**Slide copy:** “Delegation chỉ dùng khi cần; child trả artifact có nguồn, Main nối lại trong đúng conversation.”

**Talking points:** “Câu hỏi ngắn không cần chạy nhiều agent. Buổi học dùng Coach; phân tích nhiều nguồn dùng Analyst. Task nền có ID và checkpoint riêng. Kafka có thể giao một event hơn một lần, vì vậy worker phải kiểm tra DB trước khi chạy; kết quả cũng được kiểm tra lại trước khi nối vào hội thoại.”

### Sơ đồ 6 — Background job retry và checkpoint recovery

**Mục đích:** tách retry việc giao/claim background job khỏi việc gửi lại inference. Trạng thái dưới đây là `AiAgentJobOutbox.deliveryState`; trạng thái target (Companion turn, Operator task, Research task) được kiểm tra riêng.

```mermaid
stateDiagram-v2
  [*] --> PENDING: outbox ghi cùng transaction nhận việc
  PENDING --> DELIVERED: dispatcher gửi event
  PENDING --> CLAIMED: worker nhận / claim trực tiếp
  DELIVERED --> CLAIMED: worker claim với revision và lease
  RETRY_WAIT --> CLAIMED: nextAttemptAt đến hạn

  CLAIMED --> COMPLETE: target terminal và durable result đã được đọc lại
  CLAIMED --> RETRY_WAIT: recovery chứng minh failure an toàn / NOT_SENT
  CLAIMED --> RETRY_WAIT: capacity hoặc lease cần chờ
  RETRY_WAIT --> DEAD_LETTER: bounded delivery attempts đã hết

  state "Recovery inspection\n(decision step, không phải deliveryState lưu riêng)" as Inspect
  CLAIMED --> Inspect: worker/lease hết hạn
  Inspect --> COMPLETE: target đã hoàn tất, không chạy lại
  Inspect --> COMPLETE: target UNKNOWN, giữ uncertainty
  Inspect --> RETRY_WAIT: target còn hợp lệ và dispatch chắc chắn NOT_SENT
  Inspect --> DEAD_LETTER: safe retry hết lượt
  Inspect --> Inspect: trạng thái mâu thuẫn / chưa đủ chứng cứ, HOLD

  note right of COMPLETE
    COMPLETE chỉ đóng delivery.
    Target vẫn có thể UNKNOWN.
    Không đồng nghĩa inference thành công.
  end note
```

**Luồng và kỹ thuật:** outbox được ghi trong transaction cùng target; dispatcher/Kafka có thể redeliver hoặc đảo thứ tự. Worker claim bằng delivery revision và lease/writer generation. Recovery đọc lại target/journal, lease, request/attempt certainty trước khi quyết định. Chỉ failure an toàn đã chứng minh (ví dụ NOT_SENT) mới vào `RETRY_WAIT`; completed target trở thành no-op. SENT/UNKNOWN giữ trạng thái bất định và được đánh dấu delivery đã xử lý để tránh phát lại mù. Hết bounded execution attempts mới vào `DEAD_LETTER`.

**Đánh đổi:** readback/CAS/recovery phức tạp hơn xử lý “nhận event thì chạy”, nhưng giữ được một kết quả bền vững khi process chết hoặc broker gửi lặp. Delivery retry không phải provider retry. Checkpoint/lease có thể cần chờ, và trạng thái HOLD/UNKNOWN có thể trì hoãn kết luận thay vì báo thành công sớm.

**Slide copy:** “Retry job chỉ khi an toàn; UNKNOWN được tra cứu từ journal, không phát lại model call.”

**Talking points:** “Kafka delivery at-least-once không bảo đảm chỉ chạy một lần. Vì vậy worker claim bằng revision và lease, rồi hỏi database xem target đã hoàn tất chưa. Chỉ khi biết chắc request chưa gửi mới có thể retry execution. Nếu provider đã nhận nhưng phản hồi mất, job delivery có thể kết thúc trong khi target vẫn UNKNOWN; đây là hai trạng thái khác nhau.”

**Nguồn code:** [outbox](../../services/ai-service/src/learning-operator/jobs/background-job-outbox.ts), [worker](../../services/ai-service/src/learning-operator/jobs/background-job-worker.service.ts), [recovery](../../services/ai-service/src/learning-operator/jobs/background-job-recovery.service.ts), [claim/lease](../../services/ai-service/src/learning-operator/jobs/background-job-claim.ts), [job source plan §9](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md#9-syncasync-execution-events-và-reliability).

### Sơ đồ 3 — Retrieval có kiểm chứng quyền và nguồn (bản kỹ thuật dự phòng)

**Bố cục trình chiếu:** đây là pipeline chi tiết để đọc/phóng to khi phản biện. Trên slide chính dùng bốn bước: **Nguồn hiện hành → Quyền và chọn passage → Context có provenance → Generation và kiểm citation**. Không thu toàn bộ pipeline dài vào một slide. Pipeline nguồn ngoài kế tiếp cũng là bản chi tiết dự phòng.

**Mục đích:** thể hiện đường grounding thấy trong code hiện tại: catalog search/alias, điểm phù hợp trên metadata và passage, owner reads, quyền xuất, packet có locator và citations. Đây không phải tuyên bố recall/precision đã đạt chuẩn benchmark.

```mermaid
flowchart LR
  Q[Query + selected refs] --> IN[Infer query purpose<br/>detect topic change]
  IN --> AR[Resolve selected refs<br/>authenticated owner readers]
  AR -->|private / unavailable| OM[Record omission or LOCAL_ONLY]
  AR -->|public eligible refs| LEX[Catalog lexical search<br/>tokens, aliases, domain cues]
  LEX --> CAND[Rank candidate Roadmaps / Items]
  CAND --> PASS[Rank passages<br/>summary, scope, core ideas, examples]
  PASS --> RIGHTS[Check source-use basis<br/>export policy + provider profile]
  RIGHTS -->|not eligible / stale| OM
  RIGHTS -->|eligible| PACK[Context packet<br/>hash, locator, owner, rights, expiry]
  OM --> PACK
  PACK --> CPM[CPM validates task route / consent]
  CPM --> MODEL[Bounded inference]
  MODEL --> VAL[Validate output and citation refs]
  VAL --> RESP[Answer with citations / caveat]
  OM --> SAFE[Clarify, safe partial or no-source answer]
  SAFE --> RESP
  VAL -->|invalid refs / stale packet| STOP[Withhold or safe failure]
```

**Luồng và kỹ thuật:** `companion-grounding.ts` tách scoring query/item khỏi việc kiểm tra quyền nguồn. `unified-companion.service.ts` hợp context được chọn, search catalog và owner state vào context packet; packet giữ hash, locator, rights, expiry, policy/consent. Trước khi dùng lịch sử hoặc artifact, code kiểm tra packet/source còn hiện hành. Citation trỏ về passage có nguồn chứ không chỉ URL do model tự sinh.

**Không gắn nhãn sai:** source đang dùng lexical scoring, alias, domain rules và metadata/content hiện có. Trong baseline được rà soát không có tích hợp FTS index, embeddings, vector database, reranker hay GraphRAG. “RAG” có thể dùng như mô tả khái quát việc retrieve-then-generate nếu được định nghĩa rõ; trên slide nên gọi cụ thể là **lexical catalog grounding** để tránh ngụ ý có semantic vector retrieval.

**Đánh đổi và giới hạn:** ít hạ tầng, dễ giải thích nguồn và phù hợp corpus có cấu trúc; có nguy cơ bỏ sót diễn đạt đồng nghĩa hoặc đưa gợi ý liên quan quá rộng. Checkpoint gần nhất ghi broad secondary suggestions và bounded history/excerpts; một lỗi ranking từng dùng fallback score khiến passage không khớp vượt passage khớp, đã được sửa và có regression. Bằng chứng 5 truy vấn trên snapshot ký xác nhận chỉ là kiểm tra hẹp, không phải benchmark 8+4 hoặc phép đo tổng quát.

**Slide copy:** “Tìm trên tri thức có cấu trúc; kiểm quyền và độ mới trước khi gửi nguồn cho model.”

**Talking points:** “Retriever tìm ứng viên theo từ khóa, alias và domain cue; sau đó chọn passage. Đọc được một nguồn không đồng nghĩa được phép gửi nó cho provider. Mỗi passage được gắn locator, hash, quyền và thời hạn. Khi nguồn không đủ quyền hoặc đã cũ, hệ thống phải loại hoặc trả thiếu bằng chứng. Vector search là hướng nâng cấp có điều kiện, không phải năng lực được xác nhận hiện tại.”

### Sơ đồ 7 — External research giới hạn theo publisher và quyền nguồn

**Mục đích:** trình bày nguồn web ngoài có allowlist trong source hiện hành, cùng các giới hạn cần nói rõ. Đây là luồng retrieval hiện có khi workflow gọi đúng tool/điều kiện; không phải quyền fetch URL tùy ý hay general web search. Sơ đồ bố trí trái-sang-phải, phù hợp overview 16:9.

```mermaid
flowchart LR
  U[Learner brief / URL] --> M[Main tool hoặc Analyst workflow]
  M -->|explicit search/read| X[unified-external-acquisition]
  X --> MATCH{Có URL seed hoặc publisher family được duyệt?}
  MATCH -->|URL seed| CAND[Publisher index search<br/>seed, không cần index GET]
  MATCH -->|Publisher family| INDEX[Approved publisher index<br/>tối đa 2 index GET]
  MATCH -->|Không có approved match| OMIT[Unsupported / no-match observation]
  INDEX --> CAND
  CAND --> RANK[Match publisher/path + rank candidates]
  RANK --> FETCH[Publisher reader<br/>tối đa 4 source GET]
  FETCH --> SAFE[HTTPS pinning, no redirects<br/>MIME/byte/time bounds]
  SAFE --> EX[Extract bounded excerpt<br/>tối đa 2,400 ký tự/source]
  EX --> RIGHT[Check publisher export right<br/>freshness + run expiry]
  RIGHT -->|đủ quyền| P[Passage: URL + locator + hash<br/>rights + fetched/expiry]
  RIGHT -->|thiếu quyền / hết hạn| OMIT
  P --> PACK
  PACK --> CPM[CPM consent/profile admission]
  CPM --> MODEL[Bounded inference]
  MODEL --> CITE[Validate citation refs]
  CITE --> OUT[Answer with cited evidence / limitations]
  OMIT --> OBS[Record unsupported / no-match observation]
  OBS --> SAFEOUT[Clarify / partial / safe no-match]
  SAFEOUT --> OUT
```

**Luồng và kỹ thuật:** Main có tools `search_approved_external`/`read_approved_external`; Analyst có thể gọi cùng helper trong workflow khi cần nguồn ngoài. `unified-external-acquisition.ts` nhận diện URL seed hoặc publisher family, `publisher-manifest.ts` giới hạn host/path/rights, rồi dùng `searchPublisherIndex`/`collectResearchEvidence` từ Research publisher reader. Reader kiểm HTTPS/host pin, từ chối redirect và MIME ngoài văn bản, giới hạn bytes/time; helper áp max 2 index GET, max 4 source GET, timeout 6 giây và excerpt 2.400 ký tự. Passage được bind vào context packet bằng normalized URL, locator, content fingerprint, rights reference, fetchedAt và expiry. CPM vẫn phải duyệt purpose/profile/consent trước khi export sang provider.

**Hiện có và không có:** publisher manifest V2 cùng bounded acquisition là code path hiện hành; checkpoint gần nhất có một số external-source journeys cụ thể, không phải xác nhận general web coverage. Chỉ nguồn publisher được allowlist và có `allowProviderExport` mới được gửi model. URL khác bị ghi unsupported/omitted; private My Roadmap read qua external tool bị từ chối nếu không có quyền export riêng. Không có “browser tự do”, arbitrary HTTP fetch, unrestricted URL crawler, hay bằng chứng native provider web-search đã qualify trong sơ đồ này.

**R8/R9:** [Product Master Plan §10](../roadmap/MASTER-PRODUCT-PLAN.md#10-phases- triển khai-and-exit-checkpoints) định nghĩa R8 “AI Help” và R9 “Personal Roadmap Agent” thành các phase với riêng điều kiện technical acceptance. Unified AI Development demo handoff ngày 05/12 **không tự đóng R8/R9**, như Unified AI Master Plan §17.9 nêu rõ. Vì vậy external publisher flow có thể được mô tả là năng lực bounded trong source; không gọi đây là R8 PASS, R9 PASS, hay tổng thể phase đã mở/đóng. Đánh dấu R8/R9 là **separate product gates; completion not established by current AI handoff**. Đây khác với gọi acquisition helper “disabled”: helper code path có thật, nhưng phạm vi web/external export bị giới hạn.

**Đánh đổi:** publisher allowlist, URL validation, no redirects và excerpt bounds hạn chế SSRF/quyền xuất và giữ nguồn có thể kiểm chứng; đổi lại chỉ thu được phần nhỏ tài liệu chính thức, discovery có thể bỏ sót nguồn/chủ đề, và không tương đương search web mở. Quyền đọc public không tự suy ra quyền export cho model.

**Slide copy:** “Có đọc nguồn ngoài, nhưng chỉ qua publisher được duyệt, excerpt có giới hạn và quyền export được kiểm tra.”

**Talking points:** “External không đồng nghĩa truy cập Internet tự do. Hệ thống match nguồn theo publisher manifest, lấy một số index/source có giới hạn, loại redirect và dữ liệu không phải văn bản, rồi chỉ chuyển excerpt nếu quyền và freshness còn hợp lệ. R8/R9 là cổng sản phẩm riêng; demo handoff hiện tại không thay thế nghiệm thu các phase đó.”

### Sơ đồ 4 — HITL cho action: đề xuất, xác nhận, receipt và readback

**Mục đích:** phân biệt AI-assisted action với LLM tự tác động. Đường này áp dụng cho Roadmap/action thuộc Learning owner; chỉ thao tác nằm trong allowlist hiện hữu mới có thể tiến tới commit.

```mermaid
sequenceDiagram
  autonumber
  actor Learner
  participant Main as Main / AI Service
  participant Read as Learning owner read API
  participant UI as Trusted Web confirmation
  participant Own as Learning command owner
  participant DB as Owner state / receipt

  Learner->>Main: Yêu cầu tạo hoặc sửa Roadmap
  Main->>Read: Đọc target, actor ownership, revision, nguồn
  Read-->>Main: Current target / exact observed IDs
  Main->>Main: Tạo typed PREPARE intent, không commit
  Main-->>Learner: Preview chính xác + target/revision + thao tác
  Learner->>UI: Xác nhận chính xác thao tác đã xem
  UI->>Own: Command ID + hash + expected revision + owner ack
  Own->>Own: Reauthorize, validate allowlist, CAS/fence, idempotency
  alt Commit được xác nhận
    Own->>DB: Commit + receipt/proof trong owner protocol
    DB-->>Own: Receipt + committed revision
    Own-->>Main: Receipt + authenticated readback
    Main-->>Learner: Kết quả đã xác minh
  else Kết quả không chắc chắn / readback lệch
    Own-->>Main: UNKNOWN / stale / readback mismatch
    Main-->>Learner: Chưa xác định, tra cứu operation gốc
    Note over Main,Own: Không phát lại command, không tạo receipt giả
  end
```

**Luồng và kỹ thuật:** Main chỉ tạo intent đã được schema kiểm tra như `PREPARE_APPEND`, `PREPARE_CREATE`, `PREPARE_ITEM_EDIT` hoặc composition. Operator gọi owner read để bind target/IDs/revision. Web gửi confirmation tin cậy cho chính proposal/operation; Learning owner kiểm ownership, allowlist, revision, idempotency và fence rồi mới commit. AI Service chỉ báo thành công khi receipt và authenticated readback chứng minh kết quả.

**Đánh đổi:** một lượt xác nhận và readback làm chậm thao tác nhưng tránh việc model tự quyết định một thay đổi có hậu quả. Nếu kết quả gửi command không rõ (UNKNOWN), giao diện phải giữ uncertainty và tìm operation gốc; không được retry mù để có vẻ thành công. UI confirmation không phải quyền tự do cho mọi loại ghi.

**Slide copy:** “AI chuẩn bị; người học xác nhận; domain owner mới ghi và chứng minh kết quả.”

**Talking points:** “Model có thể đề xuất thay đổi nhưng không tạo quyền. Người học nhìn thấy target và nội dung trước. Sau xác nhận, Learning kiểm tra lại revision và quyền vì dữ liệu có thể đổi trong lúc chờ. Receipt là bằng chứng commit; readback xác nhận trạng thái hiện tại. UNKNOWN phải được tra cứu operation cũ, không gửi lại.”

### Sơ đồ 5 — CPM: route, accounting và xử lý UNKNOWN

**Mục đích:** mô tả vì sao tất cả Main/Coach/Analyst dùng cùng lớp provider thay vì mỗi agent tự gọi SDK.

```mermaid
sequenceDiagram
  autonumber
  participant Flow as Main / Coach / Analyst
  participant CPM as AiCapabilityService (CPM)
  participant Reg as Provider Registry
  participant DB as AI journal + attempt ledger
  participant Redis as Redis permits / capacity
  participant Adapter as Provider adapter
  participant API as Selected provider

  Flow->>CPM: Typed intent + purpose + route consent + bounds
  CPM->>CPM: Validate actor, purpose, profile, policy, deadlines
  CPM->>Reg: Select compatible eligible route
  Reg-->>CPM: Candidate and adapter profile
  CPM->>Redis: Check/claim permit and capacity
  Redis-->>CPM: Permit / unavailable
  CPM->>DB: Persist request and reserve bounded budget
  CPM->>DB: Mark physical attempt before external dispatch
  CPM->>Adapter: Canonical request + resolved route
  Adapter->>API: Provider protocol call
  API-->>Adapter: Response / error / transport ambiguity
  Adapter-->>CPM: Normalized result + usage + certainty
  alt Measured settled response
    CPM->>DB: Settle attempt and usage exactly once
    CPM-->>Flow: Result + provenance/usage state
  else Definitive failure before send
    CPM->>DB: Record NOT_SENT, release only permitted reservation
    CPM-->>Flow: Typed failure, eligible policy may decide next step
  else SENT or outcome UNKNOWN
    CPM->>DB: Retain original attempt, reservation and uncertainty
    CPM-->>Flow: BLOCKED_UNKNOWN / safe failure
    Note over Flow,DB: Reconcile original request, never blind-replay or refund
  end
```

**Luồng và kỹ thuật:** `AiCapabilityService` lấy candidates từ Provider Registry, kiểm route/profile/capability/admission, reserve capacity/budget và ghi attempt trước khi dispatch. Adapter chuẩn hóa response và usage. CPM settle theo dữ liệu đo thực tế. Phân loại `NOT_SENT`, `SENT`, `UNKNOWN` quyết định xử lý; không coi lỗi mạng là bằng chứng provider chưa xử lý.

**Đánh đổi:** thêm admission/journal/settlement tạo overhead và có thể từ chối tác vụ khi capacity hoặc dữ liệu chưa đủ chắc chắn. Đổi lại accounting không bị lệch bởi retry ẩn; route đổi không làm thay đổi quyền export hay consent. Primary/secondary là candidate routes, không chứng minh tự động failover; plan giữ ngoại lệ chuyển inference hẹp có versioned authority, không mở rộng sang Owner prepare/Apply.

**Slide copy:** “Một cổng quản trị cho mọi vai trò: route có điều kiện, usage được đo, uncertainty được giữ.”

**Talking points:** “CPM là điểm duy nhất chịu trách nhiệm route và usage. Provider adapter biết giao thức nhưng không quyết định nghiệp vụ. Request và attempt được ghi trước khi gọi ra ngoài. Khi provider đã nhận yêu cầu nhưng mất phản hồi, hệ thống giữ UNKNOWN và reservation để đối soát, không gửi lại tự động.”

## 3. Các kỹ thuật và trade-off cần diễn đạt chính xác

| Chủ đề | Cách diễn đạt phù hợp | Tránh diễn đạt |
| --- | --- | --- |
| Hybrid multi-agent | Main điều phối; Study Coach/Knowledge Analyst là vai trò nội bộ hẹp; workflow có thể trả lời thẳng hoặc delegate. | “Hệ thống có nhiều agent tự trị cùng ra quyết định” hoặc “mọi câu hỏi chạy qua nhiều LLM”. |
| Retrieval | Lexical/catalog grounding cộng owner reads, quyền nguồn, freshness, locator và citation validation. | “Vector RAG/semantic search đã được triển khai”; “mọi nguồn public đều được provider export”. |
| Memory/context | Working history, packet nguồn và learner preferences có xác nhận/TTL; kiểm revalidate khi dùng lại. | “AI nhớ mọi thứ” hoặc “model tự xây hồ sơ năng lực/mastery”. |
| HITL/action | AI tạo typed proposal; user xác nhận; owner service commit và phát receipt; readback xác minh. | “AI tự cập nhật lộ trình” hoặc “HTTP 200 đồng nghĩa action đã thành công”. |
| Provider routing | CPM + Registry + adapter, routes theo task/capability/consent/bounds, ghi usage theo attempt. | “Failover tự động không giới hạn”; “SECONDARY chắc chắn sẵn sàng”; “chi phí UNKNOWN bằng 0”. |
| Durability | PostgreSQL là authority cho journal/state; outbox/Kafka đánh thức worker; CAS/lease chống xử lý task lỗi thời. | “Kafka exactly-once provider call”; “LangGraph là hệ lưu trạng thái sản phẩm duy nhất”. |
| Retrieval upgrade | Thêm semantic/vector retrieval chỉ khi truy vấn thực cho thấy residual miss có ý nghĩa và đánh giá held-out chứng minh cải thiện; cần rights/freshness/deletion pipeline. | Đưa vector DB/embedding vào kiến trúc hiện tại chỉ vì đây là hệ AI. |

## 4. Latest status, evidence và blockers

### 4.1 Dòng trạng thái

| Mốc | Trạng thái và ý nghĩa |
| --- | --- |
| 03/12 | PO chọn direction “một NexEdu AI” hybrid. Standards và master plan vẫn mô tả một số phần là target/implementation planning; không dùng banner này để phủ nhận source/checkpoint mới hơn. |
| 04/12 | Audit và implementation theo authorization phát hiện nhiều gaps; LIVE bị dừng bởi PO sau một lỗi factual SQL. Handoff lúc đó PARTIAL/NOT DEMO READY là trạng thái lịch sử hợp lệ. |
| 05/12 | Final optimization continuation triển khai các sửa đổi được duyệt, thực hiện bounded Development journey, đóng window theo ledger và cập nhật trạng thái thành **DEVELOPMENT DEMO HANDOFF READY WITH DOCUMENTED LIMITS; PO evaluation next**. Đây là disposition mới nhất trong AI authority được rà soát. |
| 06/12 | Ngày biên soạn tài liệu. Không có fresh runtime/provider/browser verification trong task này và không suy trạng thái mới chỉ từ dirty working tree hoặc các tệp AI usage-history riêng. |

### 4.2 Bằng chứng được ghi ở checkpoint 05/12

- Source/code slices cho history provenance và forget, lost-ACK recovery, cleanup batch, Admin status/metrics, Preferences và public Item draft được cập nhật; một số vấn đề được tái hiện RED→GREEN và sửa tại boundary hiện có.
- Bounded tests/builds được ghi: AI build, Web production build/typecheck, affected suites, và browser/hook regression. Các integration skips được ghi là skips; không có tuyên bố full consumer/broker proof.
- Bounded provider qualification đóng sau **4 SETTLED GENERATE / 4 physical calls**, 16,086 input và 4,352 output token đo được; không có UNKNOWN mới. Số liệu là ledger của checkpoint, không phải phép đo của lượt nghiên cứu này. `COST=MISSING` vẫn là unknown, không tính 0.
- Journeys J2 topic switch, J3 preference update/forget và một số bằng chứng lịch sử về Coach, Analyst, relation và action được ghi PASS hoặc ACCEPTED_REUSED theo phạm vi cụ thể. Chỉ J1 có bằng chứng turn output riêng mới được ghi nhận; không nâng mọi journey lên PASS.

### 4.3 Giới hạn còn phải nêu khi thuyết trình

1. **Lỗi factual vẫn có trong lịch sử:** một câu trả lời trước đó ghép `GET` với `Hash/HSET`; một SQL answer giải thích `NOT IN (1, NULL)` không nhất quán trong cùng đoạn. Lỗi không bị xoá hoặc đánh giá lại sau khi dừng LIVE. Đây là lý do không gọi output model là luôn chính xác.
2. **Chất lượng retrieval chưa thành benchmark:** lexical ranking còn có gợi ý thứ cấp rộng; evidence 5 truy vấn là hẹp. Full 8-positive/4-negative real-owner matrix/citation acceptance chưa đóng ở checkpoint trước; continuation 05/12 không tuyên bố đã chạy benchmark hoặc embedding comparison.
3. **Evidence runtime có giới hạn:** final smoke là lượt kiểm tra hữu hạn, không phải SLO/soak test. Optional integration skips vẫn là skips; không có full consumer acceptance mới nếu phần đó không bị thay đổi.
4. **Human/product evaluation đang chờ:** “handoff ready” nghĩa PO có thể xem Development demo với các limit được công bố. Nó không chứng minh cải thiện kết quả học, mức hài lòng, production readiness hay mọi nội dung đúng.
5. **Provider và nguồn có điều kiện:** capacity/quota, consent, rights và route binding vẫn là điều kiện runtime. Không suy provider health từ cấu hình, và không gọi/retry provider trong tác vụ nghiên cứu.

## 5. Gợi ý dàn slide và kịch bản nói

### Slide 1 — Bài toán và nguyên tắc thiết kế

**Trên slide:** “Một trợ lý học tập thống nhất; hiểu câu hỏi, tìm nguồn, hướng dẫn và hỗ trợ hành động trong ranh giới an toàn.”

**Nói:** “Thay vì tách người học giữa các bot riêng, NexEdu gom trải nghiệm về một Main. Main có thể trả lời ngay hoặc giao một bài toán rõ cho Coach/Analyst. Cơ chế xác thực nguồn và quyền ghi vẫn được giữ trong các service nghiệp vụ.”

### Slide 2 — Kiến trúc hybrid

**Trên slide:** dùng Sơ đồ 1, nhấn Main, hai vai trò con, owner APIs, journal/outbox và CPM.

**Nói:** “Hybrid là kết hợp LLM với workflow xác định. Model hiểu intent và soạn nội dung; code đọc đúng owner, áp dụng bounds và kiểm tra trạng thái. Task dài sống qua PostgreSQL/outbox; Kafka chỉ chuyển tín hiệu công việc.”

### Slide 3 — Delegation có kiểm soát

**Trên slide:** dùng Sơ đồ 2; gắn nhãn Coach = formative learning, Analyst = multi-source analysis.

**Nói:** “Task con không phải agent tự trị. Nó nhận một mục tiêu và context đã bind, trả artifact có nguồn/giới hạn, rồi Main kiểm tra trước khi hiển thị. Nếu câu hỏi đơn giản thì không cần gọi child.”

### Slide 4 — Tri thức và grounding

**Trên slide:** dùng Sơ đồ 3; ghi rõ “lexical catalog grounding”, không có vector RAG trong baseline.

**Nói:** “NexEdu tận dụng Item/Roadmap có cấu trúc, alias và domain cues. Mỗi passage giữ locator, hash và quyền export. Bản hiện tại ưu tiên tính giải thích và kiểm soát nguồn; trade-off là semantic recall/ranking còn hạn chế.”

### Slide 5 — Action có người xác nhận

**Trên slide:** dùng Sơ đồ 4; tô rõ bước preview → user confirmation → owner receipt/readback.

**Nói:** “AI không commit thay người học. Trước tiên nó tạo proposal dựa trên dữ liệu hiện tại. Người học xác nhận nội dung cụ thể; Learning kiểm tra lại quyền và revision rồi trả receipt. Khi không rõ kết quả, hệ thống giữ trạng thái chưa xác định và tra command gốc.”

### Slide 6 — Provider governance

**Trên slide:** dùng Sơ đồ 5; note hai route là bindings hiện hành trong checkpoint, phụ thuộc config/consent/capacity.

**Nói:** “Dùng chung CPM giúp mọi vai trò được áp dụng cùng admission, reservation và metering. Điều này làm hệ thống có thêm bước trước/sau lời gọi, nhưng tránh retry ẩn hoặc accounting khác nhau ở từng agent. UNKNOWN không được xem như thất bại chắc chắn.”

### Slide 7 — Kết quả và giới hạn

**Trên slide:** “Development demo handoff: sẵn sàng cho PO đánh giá với giới hạn công bố. Không phải Production acceptance.” Liệt kê lexical retrieval, lỗi factual lịch sử, human validation pending.

**Nói:** “Checkpoint 05/12 ghi handoff Development ready sau một đợt sửa lỗi và kiểm chứng hữu hạn. Tuy vậy, đã có lỗi factual và gợi ý retrieval rộng nên không tuyên bố model luôn đúng hay chất lượng đã được benchmark. Bước tiếp theo là PO đánh giá trải nghiệm; trạng thái production và hiệu quả học tập cần bằng chứng riêng.”

## 6. Câu hỏi có thể gặp

**“Vì sao không dùng vector database ngay?”**  
Baseline hiện có catalog cấu trúc, search lexical/alias, owner reads và source lineage. Chỉ nên thêm semantic retrieval nếu truy vấn thực cho thấy lỗi bỏ sót còn lại, và benchmark held-out chứng minh cải thiện đủ lớn để bù chi phí index, freshness, xóa/revoke và vận hành.

**“AI có tự sửa lộ trình không?”**  
Không theo luồng an toàn đã mô tả. AI có thể đề xuất/prep; người dùng xác nhận chính xác; Learning owner kiểm tra lại và commit. Chỉ receipt cộng authenticated readback mới là bằng chứng kết quả.

**“Nếu provider timeout thì sao?”**  
Nếu xác định chưa gửi, request có thể được phân loại NOT_SENT theo policy. Nếu đã gửi hoặc chưa biết, attempt giữ SENT/UNKNOWN và usage uncertainty; hệ thống tra cứu request gốc thay vì tự gửi lại.

**“Tác vụ con có dùng provider riêng không?”**  
Không; workflow gửi typed intent qua CPM. Business role không pin SDK/model. Registry chọn route tương thích với task, quyền và cấu hình hiện thời.

**“Đã chứng minh hệ thống hiệu quả học tập chưa?”**  
Chưa. Checkpoint chứng minh một phần kỹ thuật và Development journeys có giới hạn. Tính hữu ích, kết quả học tập và acceptance sản phẩm còn cần PO/người học đánh giá.

## 7. Tài liệu tham chiếu

### Nguồn nội bộ NexEdu (bằng chứng mô tả hệ thống)

1. [Unified AI Learning Assistant Master Plan](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md), đặc biệt §1 (quyết định), §§5–10 (roles, context, retrieval, provider, execution), §17 (implementation evidence) và §18.9 (continuation/handoff cuối 05/12).
2. [Agent Architecture Standards §11](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#11-unified-ai-learning-assistant--po-direction-2026-12-03) — PO direction và invariants.
3. [Final optimization implementation plan](../superpowers/plans/2026-12-04-nexedu-ai-final-optimization-implementation-plan.md), final Development demo handoff, execution ledger và task status.
4. Source: [Unified Companion](../../services/ai-service/src/learning-companion/unified-companion.service.ts), [context packet](../../services/ai-service/src/learning-companion/unified-context.ts), [grounding/retrieval](../../services/ai-service/src/learning-companion/companion-grounding.ts), [bounded external acquisition](../../services/ai-service/src/learning-companion/unified-external-acquisition.ts), [publisher manifest](../../services/ai-service/src/learning-research/publisher-manifest.ts), [publisher reader](../../services/ai-service/src/learning-research/research-source-reader.ts), [Catalog client/source](../../services/ai-service/src/learning-companion/course-roadmap.source.ts), [remote owner context](../../services/ai-service/src/learning-companion/remote-companion-context.ts), [preferences/workspace](../../services/ai-service/src/learning-companion/unified-workspace.service.ts), [CPM](../../services/ai-service/src/capabilities/ai-capability.service.ts), [provider registry](../../services/ai-service/src/infrastructure/llm/provider-registry.ts), [Operator task](../../services/ai-service/src/learning-operator/operator-task.service.ts), [background outbox/worker/recovery](../../services/ai-service/src/learning-operator/jobs/background-job-recovery.service.ts), [Prisma schema](../../services/ai-service/prisma/schema.prisma), [ResearchGraph](../../services/ai-service/src/learning-research/research-graph.ts).

## 8. Tóm tắt status dùng trong báo cáo/slide

> **Cách diễn đạt đã hiệu chỉnh:** “NexEdu có source triển khai Unified AI workspace với Main orchestration, lexical catalog grounding, workflow Coach/Analyst, các action qua owner boundary và provider management tập trung. Checkpoint Development mới nhất ngày 05/12/2026 ghi demo handoff sẵn sàng cho PO đánh giá kèm giới hạn. Retrieval chưa phải vector RAG; một số output factual/ranking có hạn chế; human/product effectiveness và Production acceptance chưa được chứng minh.”

Không rút gọn thành “AI hoàn toàn tự trị”, “RAG vector đã triển khai”, “tự động failover”, “action an toàn tuyệt đối”, “mọi test pass” hoặc “production-ready”.


## Core Technologies & Engineering Solutions


### Slide tổng hợp — sáu nhóm giải pháp

| Nhóm | Nội dung đưa lên slide | Giá trị với NexEdu |
|---|---|---|
| Software Architecture | Sáu domain owners; API contracts; HTTP + Kafka | Publication, learning evidence, financial facts và AI execution có authority riêng |
| AI Engineering | Hybrid orchestration; typed tools/outputs; bounded context; lexical grounding; CPM | Chọn workflow, giữ provenance và kiểm soát provider execution |
| Security | JWT + RBAC + ownership; signed internal ingress; source/export rights; exact confirmation | Kiểm quyền tại owner, không giao authority cho model hoặc nguồn không tin cậy |
| Performance & Scalability | Redis cache/TTL; indexes; bounded concurrency; background work; context bounds | Quản lý workload và tài nguyên; không phải bằng chứng chịu tải |
| Data Integrity & Reliability | Outbox; idempotency; revision/CAS; immutable snapshots; lease/checkpoint/recovery | Chống effect trùng, giữ lịch sử và outcome UNKNOWN |
| Software Quality & Observability | Unit/integration/browser; trace/metrics/logging; evaluation theo scope | Truy vết và kiểm tra theo phạm vi; chưa phải full monitoring/SLO/human validation |

Bảng bằng chứng dưới đây giải thích nơi dùng, vấn đề và giá trị của từng kỹ thuật. Slide 16:9 giữ sáu dòng này; bảng chi tiết dùng làm speaker notes hoặc tài liệu phản biện.

Ngày đối chiếu: 06/12/2026 (ICT). Phạm vi: source, cấu hình, test hiện có và các checkpoint mới nhất trong checkout. Đây là nội dung nguồn cho slide, không phải xác nhận vận hành hay nghiệm thu toàn hệ thống.

## Nội dung đề xuất cho slide

### Core Technologies & Engineering Solutions

**Nền tảng:** Next.js 16 / React 19 → BFF → Kong Gateway → sáu dịch vụ NestJS (Auth, Catalog, Learning, Payment, Platform, AI); PostgreSQL với Prisma theo miền sở hữu; Kafka cho sự kiện liên dịch vụ; Redis cho cache và phối hợp runtime.

**Giải pháp kỹ thuật:**

- **Bảo vệ API theo lớp:** Kong xác thực JWT và chuyển tiếp danh tính; service tiếp tục kiểm tra vai trò, tài nguyên thuộc actor và các quyền nội bộ.
- **Nhất quán nghiệp vụ bất đồng bộ:** transactional outbox, consumer idempotent, retry/DLQ và cơ chế đối soát giúp giữ lại trạng thái cần khôi phục khi phụ thuộc lỗi.
- **AI có kiểm soát:** Central Provider Manager ràng buộc consent, route, giới hạn thực thi và accounting; thao tác ghi dữ liệu đi qua owner flow và xác nhận riêng.
- **Quan sát có giới hạn dữ liệu:** OpenTelemetry tạo metric/trace đã lọc; cấu hình hiện có nối Collector → Prometheus và Jaeger. Telemetry được thiết kế best-effort, không chặn nghiệp vụ.

**Chân trang:** Thiết kế ưu tiên phân tách quyền sở hữu, kiểm soát tác dụng phụ và khả năng truy vết. Mức chịu tải/SLO chưa được kết luận từ cấu hình hoặc các lượt demo giới hạn.

### Gợi ý bố cục

Đặt sơ đồ đường đi chính ở nửa trên: `Web → BFF → Kong → Owner services → PostgreSQL` và một nhánh ngang `Owner outbox → Kafka → Consumer`; nối `AI service ↔ CPM / Redis` ở dưới. Nửa dưới dùng bốn thẻ ngắn: **Security**, **Reliability**, **AI governance**, **Observability**. Dùng mũi tên nét liền cho lời gọi đồng bộ, nét đứt cho sự kiện; không vẽ Grafana dashboard như năng lực đã được nghiệm thu.

## Bảng đối chiếu: vấn đề, giải pháp, giá trị và bằng chứng

| Vấn đề kỹ thuật | Giải pháp thấy trong source | Giá trị có thể khẳng định | Nguồn đối chiếu | Trạng thái / giới hạn |
|---|---|---|---|---|
| API cần xác định danh tính và quyền trên mọi ranh giới | Kong JWT plugin xác thực token, loại header danh tính do client gửi và đặt `x-user-id` / `x-user-role`; service guards xử lý đăng nhập, role và internal scope. Nhiều service còn kiểm tra ownership trong handler/domain flow. | Tách xác thực ở gateway khỏi phân quyền nghiệp vụ tại owner service; giảm nguy cơ tin trực tiếp identity header do client giả mạo. | [`kong.local.yml`](../../kong.local.yml), [`auth.guard.ts`](../../packages/nestjs-common/src/guards/auth.guard.ts), [`roles.guard.ts`](../../packages/nestjs-common/src/guards/roles.guard.ts), [`internal.guard.ts`](../../packages/nestjs-common/src/guards/internal.guard.ts), [kiến trúc](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md). | **Đã có trong source/config mẫu.** Không phải kết quả kiểm thử bảo mật toàn diện; config mẫu cần được render với cấu hình cục bộ phù hợp trước khi dùng. |
| Dữ liệu nhiều miền dễ bị ghép chặt hoặc truy cập chéo | Sáu owner service có Prisma schema riêng; quy tắc kiến trúc cấm service đọc DB của service khác, dùng API/sự kiện qua owner boundary. | Giữ quyền sở hữu dữ liệu và migration theo miền; giảm phụ thuộc schema xuyên service. Đổi lại, truy vấn liên miền cần API/event và phải xử lý trạng thái phân tán. | [`services/*/prisma/schema.prisma`](../../services/), [Service Ownership](../architecture/SERVICE-OWNERSHIP.md), [Backend Architecture Standards](../architecture/BACKEND-ARCHITECTURE-STANDARDS.md), [`AGENT-POLICY.md` §Kiến trúc](../../AGENT-POLICY.md#kiến-trúc). | **Cấu trúc source hiện hữu.** Không suy ra HA, độc lập hạ tầng hay zero cross-service coupling; chưa kiểm tra topology triển khai trong lượt này. |
| Ghi DB rồi phát sự kiện có thể tạo trạng thái lệch khi broker gián đoạn | Payment có owner outbox được enqueue cùng transaction; dispatcher claim/publish/retry và đánh dấu trạng thái. Kafka client có retry/DLQ topics; consumers cần idempotency theo hợp đồng owner. | Ghi nhận ý định phát sự kiện bền vững cùng nghiệp vụ và cho phép xử lý/đối soát sau lỗi broker. Cơ chế không biến Kafka thành exactly-once end-to-end. | [`payment-service/src/lib/outbox.ts`](../../services/payment-service/src/lib/outbox.ts), [`payment-service/src/sepay/sepay.controller.ts`](../../services/payment-service/src/sepay/sepay.controller.ts), [`packages/kafka-client/src/index.ts`](../../packages/kafka-client/src/index.ts), [`dlq.controller.ts`](../../services/learning-service/src/infrastructure/recovery/dlq.controller.ts). | **Đã có trong source.** Không chạy broker hay test luồng tại audit này; không khẳng định mọi consumer/owner đều có cùng mức parity hoặc throughput. |
| Gọi dịch vụ phụ thuộc có thể timeout, lỗi tạm thời hoặc trả kết quả không chắc chắn | Shared dependency policy đo attempts/failures/timeouts/retries/breaker; có deadline, retry giới hạn và giữ outcome `UNKNOWN` khi không chứng minh được request chưa tới đích. | Hạn chế retry vô hạn và tránh gửi lặp tác dụng phụ khi kết quả mơ hồ; lỗi có trạng thái để client/owner xử lý an toàn. | [`dependency-policy.ts`](../../packages/nestjs-common/src/http/dependency-policy.ts), [`dependency-metrics.ts`](../../packages/nestjs-common/src/http/dependency-metrics.ts), [Payment reconciliation](../../services/payment-service/src/reconciliation/reconciliation.service.ts). | **Đã có các primitive và luồng owner cụ thể.** Không đồng nghĩa mọi HTTP client dùng chung policy hoặc mọi UNKNOWN đã được đối soát. |
| AI có thể phát sinh chi phí, gửi dữ liệu ra ngoài hoặc đề xuất tác dụng phụ | AI Service dùng CPM cho admission/provider routing, consent/profile/terms, bounds, reservation/settlement và certainty; thay đổi dữ liệu học tập đi qua owner prepare/confirm/apply/receipt. | Giữ provider execution tách khỏi owner write; có cơ sở truy dấu accounting và tránh replay mù. | [`ai-capability.service.ts`](../../services/ai-service/src/capabilities/ai-capability.service.ts), [Unified AI Master Plan](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md#final-optimization-closure--05122026-ict), [Agent Architecture Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md). | **Cơ chế và demo handoff đã có bằng chứng phạm vi hẹp.** Checkpoint 05/12/2026 ghi “Development Demo handoff ready with documented limits”, không phải production acceptance. Admin local AI reporting / FROZEN bootstrap còn là công việc đồng thời; chưa có inference acceptance mới từ đợt đó. |
| Cần giữ lịch sử nội dung đã công bố và tránh ghi đè nháp của người khác | Catalog lưu publication snapshots theo `pathId + revision` với unique key; chỉnh sửa nháp dùng `expectedRevision`, khóa hàng trong transaction và trả conflict khi revision cũ. | Hỗ trợ đọc lại đúng phiên bản đã công bố và phát hiện cập nhật cạnh tranh trước khi ghi. | [`schema.prisma`](../../services/catalog-service/prisma/schema.prisma) (`CreatorLearningPathPublication`), [`creator-path-governance.service.ts`](../../services/catalog-service/src/modules/creator-path/application/creator-path-governance.service.ts), [`course-authoring-command.ts`](../../services/catalog-service/src/modules/curriculum/application/course-authoring-command.ts). | **Đã có trong schema/service flow.** Không suy rằng mọi model/document đều bất biến hoặc mọi write path đều áp dụng revision guard; không benchmark overhead của khóa. |
| Dữ liệu đọc lặp lại và context lớn có thể tăng độ trễ/chi phí | Shared Redis cache-aside có TTL, invalidation và fallback khi Redis lỗi; AI còn cache snapshot Catalog trong process 60 giây. PostgreSQL schema khai báo index/unique theo truy vấn; AI context giới hạn lịch sử, refs, passages, bytes/token, corrective rounds, child depth/concurrency và deadline. | Giảm một số lần đọc nguồn lặp, tránh cache làm sập luồng khi Redis gián đoạn, và đặt trần cho lượng context/công việc AI. | [`packages/cache/src/index.ts`](../../packages/cache/src/index.ts), [`course-roadmap.source.ts`](../../services/ai-service/src/learning-companion/course-roadmap.source.ts), [`catalog-service/schema.prisma`](../../services/catalog-service/prisma/schema.prisma), [`learning-companion.ts`](../../packages/types/src/learning-companion.ts), [`unified-ai.ts`](../../packages/types/src/unified-ai.ts). | **Cơ chế có trong source/config.** TTL có thể làm snapshot trễ tối đa theo chính sách cache; index không chứng minh query nhanh nếu chưa đo; bounds có thể cắt coverage. Không có load test/SLO mới. |
| LLM output có thể sai định dạng, gọi năng lực ngoài phạm vi hoặc bị ảnh hưởng bởi nội dung nguồn độc hại | Provider function calls được giới hạn vào capability/tool allowlist; arguments/decisions qua Zod schemas và source/owner validation. Prompt yêu cầu coi context, history, source text và tool results là dữ liệu không tin cậy; backend tự xác minh quyền, nguồn và confirmation. | Giảm lỗi parse và ngăn model tự đặt actor/ID hoặc tự ghi native data; tách nội dung đọc từ nguồn khỏi quyền thực thi. | [`ai-companion.provider.ts`](../../services/ai-service/src/learning-companion/providers/ai-companion.provider.ts), [`capability-definitions.ts`](../../services/ai-service/src/agent-core/tools/capability-definitions.ts), [`unified-companion.service.ts`](../../services/ai-service/src/learning-companion/unified-companion.service.ts), [Unified AI Master Plan §17.5](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md#175-provider-configuration-và-nativestructured-function-calling). | **Validation/allowlist đang có; không gọi đây là prompt-injection-proof.** Đánh giá tấn công adversarial đầy đủ và một số negative retrieval/rights cases còn thiếu; function calling/JSON schema không tự chứng minh factual correctness. |
| Cần biết chất lượng trả lời có ổn định trên nhiều chủ đề hay không | Repo có Zod/contract regressions, fixed-case qualification artifacts, retrieval/citation tests và demo case ledger; checkpoint mới nhất ghi nhận case pass lẫn fail. | Có thể nêu những luồng cụ thể đã kiểm chứng và lỗi còn lại; không biến một demo thành số đo chất lượng tổng quát. | [Unified AI Master Plan §§17.11–18.7, §Final optimization closure](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md#final-optimization-closure--05122026-ict), [`qualification/`](../../services/ai-service/src/qualification/). | **Đánh giá chất lượng còn giới hạn.** 05/12 handoff ready with documented limits; J1 giữ lỗi factual SQL, đề xuất thứ cấp còn rộng, fixed retrieval rubric 8+4 và một số stability/review gates còn thiếu. Không có Recall@k/generalization/SLO claim hoặc xác nhận human usefulness. |
| Hiệu năng và lỗi phụ thuộc khó phát hiện từ giao diện nghiệp vụ | Có metrics request duration/active requests/errors, dependency duration/failure, outbox và Kafka activity; các lời gọi có thể giới hạn retry/deadline. | Tạo dữ liệu để tìm nghẽn và quan sát xu hướng khi stack telemetry bật; không tự chứng minh độ trễ thấp hay năng lực chịu tải. | [`logging.middleware.ts`](../../packages/nestjs-common/src/middleware/logging.middleware.ts), [`dependency-metrics.ts`](../../packages/nestjs-common/src/http/dependency-metrics.ts), [`owner-outbox-metrics.ts`](../../packages/nestjs-common/src/observability/owner-outbox-metrics.ts), [`kafka-client`](../../packages/kafka-client/src/index.ts). | **Instrumentation có trong source.** Không có benchmark tải/SLO mới trong lượt này; các timing từ demo trong checkpoint là mẫu hẹp, không đại diện toàn hệ thống. |
| Cần truy dấu request qua HTTP và Kafka mà không thu thập payload nhạy cảm | Logger/OTel hỗ trợ W3C trace context, HTTP spans, Kafka producer/consumer spans, sampling và attribute allowlist; Collector cấu hình lọc thuộc tính, Prometheus scrape metric, Jaeger dùng Badger ephemeral TTL 24h. | Có nền tảng quan sát metric/trace với giới hạn dữ liệu và lưu trữ ngắn trong cấu hình Development. | [`telemetry.ts`](../../packages/logger/src/telemetry.ts), [`logging.middleware.ts`](../../packages/nestjs-common/src/middleware/logging.middleware.ts), [`kafka-client`](../../packages/kafka-client/src/index.ts), [`otel-collector.yaml`](../../observability/otel-collector.yaml), [`prometheus.yaml`](../../observability/prometheus.yaml), [`jaeger.yaml`](../../observability/jaeger.yaml). | **Code/config tồn tại; dashboard hợp nhất và demo Explore đang ở plan PAUSED, chưa triển khai/acceptance.** G2 historical trace/readback có gap; không gọi hệ thống “observability complete”. |
| Cần kiểm chứng thay đổi ở nhiều lớp trước phát hành | Root scripts có unit, architecture/tooling, smoke và Playwright E2E; package tests dùng Vitest và service scripts. Checkpoint AI 05/12 ghi các lượt build/test/browser được chạy cho scope giới hạn, cùng skipped/filtered cases. | Có các tầng regression từ helper đến browser journey; cho phép dẫn chứng acceptance theo scope thay vì chỉ dựa vào build. | [`package.json`](../../package.json), [`apps/web-client/package.json`](../../apps/web-client/package.json), service `package.json` và `test/`, [Unified AI Master Plan §Final optimization closure](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md#final-optimization-closure--05122026-ict). | **Hạ tầng test có trong repo; lượt nghiên cứu này không chạy tests.** Các kết quả 05/12 là chứng cứ lịch sử được ghi theo suite/flow cụ thể, không phải full-repo PASS. |

## Caveats kiểm toán cho bản trình bày

- Working tree có thay đổi đồng thời ở UI Admin, service, schema, migration và tests. Mô tả source ở đây phản ánh checkout đọc ngày 06/12/2026, chưa được đóng thành một revision ổn định; không gán mọi diff đó cho một milestone đã nghiệm thu.
- [Observability plan](../roadmap/NEXEDU-OBSERVABILITY-AND-TECHNICAL-MONITORING-MASTER-PLAN.md) ghi rõ **PAUSED / plan finalization only**. Không mô tả Grafana dashboard thống nhất hoặc Admin monitoring section như đã triển khai. Metrics/tracing primitives có sẵn không đồng nghĩa collector đang chạy hay toàn bộ journey được nối trace.
- Collector config hiện đặt transform `error_mode: ignore`; plan yêu cầu kiểm tra failure path vì chưa chứng minh transform lỗi sẽ fail-closed. Do đó slide chỉ nói có allowlist/filter trong cấu hình, không cam kết redaction bất biến ở mọi lỗi.
- Có đoạn audit lịch sử trong observability plan dùng trạng thái G2/G3 cũ và nói checkpoint Agent sau này đã khôi phục một số functional flows. [Unified AI Master Plan, §Final optimization closure ngày 05/12](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md#final-optimization-closure--05122026-ict) là bằng chứng mới hơn cho Development demo handoff, gồm test/browser/runtime giới hạn và những lỗi còn lại. Dùng checkpoint mới hơn cho trạng thái AI demo; không dùng nó để nâng observability, whole-repo, performance hoặc production acceptance.
- [Admin & Demo Data Plan §10](../roadmap/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md) cùng dirty source cho thấy local AI reporting và FROZEN bootstrap đang ở work-in-progress. Kế hoạch yêu cầu AI HTTP/read/reporting không dispatch; provider inference acceptance được ghi rõ là **unverified**. Không biến số liệu history nhập báo cáo thành accounting đang hoạt động.
- Audit này không gọi service/provider, không đọc dữ liệu người dùng, không chạy test hay workload. Trạng thái triển khai dựa trên source/config và checkpoint được ghi trong repository; mọi tuyên bố về vận hành hiện thời ngoài các checkpoint đã nêu cần xác minh riêng.


## Kịch bản trình chiếu và live demo

### Bộ slide chính, khoảng 18–22 phút

| Thứ tự | Nội dung | Thao tác demo và thông điệp |
|---|---|---|
| 1 · 1 phút | Bài toán và Business Flow | Nêu Guest khám phá, Learner học theo My Roadmap, Creator cung cấp Content, Admin quản trị; giới thiệu vòng học thay vì đọc stack |
| 2 · 2 phút | System Architecture overview | Chỉ một request Web/BFF → Kong → owner; chỉ ranh giới sáu database và một đường Kafka |
| 3 · 2 phút | Canonical Knowledge Model | Mở Roadmap/Skill/Item rồi My Roadmap; phân biệt định nghĩa chuẩn với placement/progress cá nhân và tài nguyên Creator |
| 4 · 3 phút | Unified AI overview | Mở `/ai`, chọn nguồn hiện hành và gửi câu hỏi trong phạm vi consent/quota thực tế; giải thích Main chọn capability, không phải mọi câu hỏi gọi tất cả subagents |
| 5 · 2 phút | Retrieval & grounding | Mở citation và nguồn gốc; chỉ source selection/rights/currentness và giới hạn lexical retrieval |
| 6 · 3 phút | Agent Action & HITL | Dùng fixture do người demo sở hữu: xem preview, giải thích revision/confirmation; chỉ Apply khi có quyền riêng hợp lệ. Reload để xem owner readback. Không lấy câu “OK” trong chat làm confirmation |
| 7 · 2 phút | Provider governance + background overview | Cho xem trạng thái task/usage đã có; giải thích reservation, settlement và UNKNOWN; không chủ động gây lỗi provider hoặc replay task cũ |
| 8 · 2 phút | Core Technologies & Engineering Solutions | Chọn 4–6 giải pháp nổi bật, mỗi giải pháp gắn một vấn đề cụ thể đã thể hiện trong demo |
| 9 · 1–2 phút | Kết quả và giới hạn | Tách technical/historical evidence, current readiness, human usefulness và production qualification |

### Sơ đồ kỹ thuật dự phòng khi phản biện

- Canonical model detailed: giải thích reuse Item, snapshot publication và progress ownership.
- HITL sequence: chứng minh model không trực tiếp sửa database; receipt/readback khác HTTP ACK.
- Provider routing/recovery: giải thích tại sao UNKNOWN không được retry tùy ý, chi phí thiếu không phải bằng không.
- Kafka/outbox/worker: phân biệt at-least-once delivery và idempotent effect; không tuyên bố exactly-once toàn hệ thống.
- Retrieval detailed: phân biệt nguồn nội bộ, nguồn bên ngoài, context packet và citation validation.
- Security/reliability table: dùng để trả lời câu hỏi ownership, giả mạo identity header, stale revision, prompt injection, thất bại giữa commit và publish.

### Chuẩn bị ngay trước buổi demo

1. Xác nhận owner runtime, Web/BFF/Kong và dữ liệu fixture hiện hành bằng quy trình Development đã được duyệt; tài liệu này không chứng minh readiness hiện tại.
2. Kiểm capability, provider availability/quota, route consent và quyền xuất nguồn; nếu lane đang FROZEN/no-dispatch thì trình bày saved output, không bật guard chỉ để demo.
3. Chuẩn bị hội thoại, Coach/Analyst artifact và receipt hợp lệ đã lưu, có thể reload; che tài khoản, thông tin riêng và mọi credential. Không dùng task lịch sử làm yêu cầu mới để né UNKNOWN.
4. Chỉ dùng fixture riêng cho thay đổi My Roadmap; Owner Apply cần quyền và xác nhận chính xác tại thời điểm đó. Không sửa nội dung đang học thật để minh họa.
5. Nếu request chậm/lỗi, giải thích trạng thái đúng, mở kết quả đã lưu và sơ đồ recovery. Không lặp submit mù hoặc gọi provider khác ngoài routing contract.

### Câu trả lời phản biện ngắn

**Vì sao microservices khi khóa luận có quy mô nhỏ?** Ranh giới publication, learning evidence, thanh toán và provider execution có quyền sở hữu khác nhau. Đổi lại phải xử lý eventual consistency, network failures, outbox và vận hành nhiều tiến trình; không khẳng định tách service tự làm nhanh hơn.

**Multi-Agent có thực sự cần thiết?** Main giữ hội thoại, Coach giữ phiên luyện tập, Analyst giữ công việc phân tích; tách khi có state/lifecycle và guard khác nhau. Không xem số agent là thước đo chất lượng, không tuyên bố thắng single-agent nếu chưa có đối chứng phù hợp.

**RAG có loại bỏ hallucination không?** Không. Source rights, context minimization, structured output và citation validation làm kết quả kiểm tra được; citation đúng cú pháp không tự chứng minh mọi lập luận đúng. Ledger demo vẫn giữ lỗi factual đã gặp.

**Kafka có bảo đảm chỉ thực thi một lần không?** Delivery có thể lặp. Idempotency key, trạng thái owner, transaction và CAS/fencing bảo vệ effect tại từng boundary; mất ACK vẫn cần lookup original operation.

**Đã chứng minh scale hoặc hiệu quả học tập chưa?** Có cơ chế workload management và kết quả kiểm tra trong phạm vi ghi nhận; chưa dùng chúng để tuyên bố throughput production, SLO, hiệu quả học tập hay mức hữu ích với người dùng thật.

## Phạm vi kiểm tra tài liệu

Kiểm tra tài liệu ngày 06/12/2026: ba nhóm GPT-6 Luna High đối chiếu độc lập System/Data, AI và Security/Performance/Reliability. Review chéo đã sửa Platform ownership, placement relations, response routing, earning transaction/consumer và reservation wording. Renderer Mermaid CLI local compile thành công **14/14 block**; kiểm tra liên kết local không có đường dẫn hỏng. Đã xem ảnh render các overview và nhóm sơ đồ chi tiết; các pipeline dài được xếp vào dự phòng, không tuyên bố đã kiểm font/kích thước trên PowerPoint thực tế. Chưa có runtime/provider verification mới; source review không phải security audit toàn diện.

Các source references là đường dẫn repository-relative; mở từ root checkout. Những số đếm dữ liệu và kết quả test trong nguồn là snapshot lịch sử, có thể thay đổi cùng working tree. Không có benchmark hay nghiệm thu live mới trong task này. Khi xây PowerPoint, ưu tiên sơ đồ overview, giữ nhãn protocol và owner, giảm nội dung mỗi slide trước khi giảm cỡ chữ; sơ đồ chi tiết dùng slide dự phòng. Mermaid source là nội dung canonical của deliverable này, các ảnh render kiểm tra là artifact tạm.
