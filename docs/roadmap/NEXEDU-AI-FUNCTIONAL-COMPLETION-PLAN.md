# NexEdu AI Functional Completion Plan

**12/12/2026 · binhdevk4 · baseline 1de10730 · PO đã duyệt triển khai P0–P5.** Tài liệu này quản lý riêng các việc hoàn thiện NexEdu AI. Mỗi việc tiếp theo thêm một dòng và một mục có bằng chứng, phạm vi, điều kiện nghiệm thu và quyết định PO. Giữ nguyên các hồ sơ đã đóng.

| Mã | Công việc | Trạng thái | Quyết định tiếp theo |
|---|---|---|---|
| AI-02 | Functional Stability & UX Performance | Đã triển khai và kiểm chứng kỹ thuật | PO đánh giá UX. Giữ STOP của AI-01 và giới hạn LIVE |
| AI-01 | AI Source Grounding & Retrieval Reliability | Final stabilization PASS kỹ thuật; READY FOR PO CLOSURE với limitations; P5 LIVE exception vẫn STOP | Đề xuất PO chấp nhận đóng phạm vi chức năng; giữ nguyên UNKNOWN và gate LIVE, không tuyên bố toàn bộ T0–T7 PASS |
| UI-01 | Cleanup trạng thái hỗ trợ trên Roadmap UI | PASS kỹ thuật và browser desktop | PO kiểm nội dung/trải nghiệm; giữ nguyên metadata, Admin, publication và quyền |

Theo [Master Product Plan](MASTER-PRODUCT-PLAN.md), giữ một trợ lý và kiến trúc Main điều phối các năng lực hiện hữu. Kế thừa [Unified AI §18.9 và bàn giao 05/12](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md), [checkpoint §24.3](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) và [Architecture Standards §§5, 9–10](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md). Không mở lại SSRC hay các đợt qualification đã đóng. [Policy gốc](../../AGENT-POLICY.md) tiếp tục chi phối quyền thực thi.

## AI-01 · AI Source Grounding & Retrieval Reliability

**Mục tiêu.** Người học hỏi từ trang đang đọc hoặc tự chọn nguồn trong chat. Mỗi nhận định về NexEdu phải truy được về đúng phiên bản, đúng phần nội dung mà người học được đọc và hệ thống được phép sử dụng. Khi thiếu dữ liệu, người học cần biết phần nào chưa kiểm chứng và có thể làm gì tiếp theo.

**Kết luận audit.** Có đường truyền từ nguồn được chọn đến model. Ba điểm đứt xác định được là mất dấu phiên bản từ lúc chọn đến khi chạy, trộn “chưa đọc hết” với “đã thay đổi” khi đọc My Roadmap và chia ngân sách theo danh sách chung khiến nguồn phía sau có thể không có bằng chứng. Sửa riêng prompt không khắc phục được ba điểm này. Chưa có trace gắn từng thông báo PO thấy với một request cụ thể.

Phần audit ban đầu dưới đây là audit tĩnh tại baseline; số dòng tính tại commit trên. Kết quả triển khai, test, browser, DB và provider sau phê duyệt nằm ở execution ledger cuối tài liệu, không thay thế các phát hiện lịch sử. Không chạy Owner Apply.

### 1. Hai đường vào và vòng đời một lượt hỏi

Đường dẫn rút gọn trong mục này dùng [Web](../../apps/web-client/src/), [W](../../apps/web-client/src/components/roadmap/personal/operator/) cho workspace, [AI](../../services/ai-service/src/learning-companion/), [L](../../services/learning-service/src/modules/agent-owner/) và [Types](../../packages/types/src/). **U** là [unified-companion.service.ts](../../services/ai-service/src/learning-companion/unified-companion.service.ts), **C** là [companion.service.ts](../../services/ai-service/src/learning-companion/companion.service.ts).

| Chặng | Bằng chứng và hành vi | Hệ quả cần kiểm |
|---|---|---|
| Hỏi AI từ trang nguồn | Web `app/(public)/roadmaps/[slug]/items/[itemId]/page.tsx:167` gửi ITEM + id + returnTo. `personal-roadmap-learning.tsx:114` gửi MY_ROADMAP, `personal-roadmap-reader.tsx:280` gửi ITEM kèm roadmapId. W `agent-workspace.tsx:3012` dùng `agent-workspace-state.ts:257–270`. `use-companion-session.ts:2310–2326` tự resolve, bỏ phản hồi muộn và chỉ gắn khi có đúng một kết quả hợp lệ. | Topic công khai gắn Item, URL quay lại không cấp quyền hay xác định placement. Parser nhận PUBLIC_ROADMAP và SKILL_ROADMAP, nhưng chưa tìm thấy liên kết tạo hai ref này ở trang công khai `roadmaps/[slug]/page.tsx` và RoadmapJourney. Phải kiểm nút thực trên từng trang, tránh coi URL tạo tay là hoàn tất hành trình. |
| Hội thoại mới, chọn thủ công | W `companion-context-picker.tsx:111–117,227–269,288–295` tìm Roadmap/Skill, có tab cá nhân, resolve preview và toggle. `agent-workspace.tsx:507–520,2062–2066` quản lý bản nháp lựa chọn và bỏ chip. | Tối đa 5 ref. Tìm công khai đặt `includeItems: false`, nên chưa có đường tìm nhiều Topic trực tiếp như Roadmap. Kiểm cả hủy, chọn lại và trùng ID khác loại. |
| Tạo và gửi | W `use-companion-session.ts:1181–1189,1295–1316` chỉ gửi refs lúc tạo khi có cấu hình ROADMAP của Unified. CHAT thông thường gửi cặp refs/snapshot trong request tạo turn. Types `learning-companion.ts:131–173` kiểm cặp, thứ tự, duy nhất, giới hạn. Web `lib/server/learning-companion-bff.ts:42–106` → [Kong](../../kong.yml) /learning → L `facade/agent-facade.controller.ts:605–615,765–790` → AI nội bộ. | Không dùng tiêu đề chip, actor do client khai báo hay returnTo làm chứng cứ. Phân biệt request tạo conversation với request gửi turn, và CHAT với ROADMAP, STUDY, focus session/artifact. |
| Resolve và quyền | AI `remote-companion-context.ts:8–23` → `integrations/learning/remote-owner.client.ts:289–319` → L `agent-owner.controller.ts:200–217`, `agent-owner.service.ts:820–827`. Learning xác minh actor, scope và toàn bộ refs. L `companion/companion-context.ts:301–374` kiểm kind, trạng thái, placement, membership và owner. | Một ref bị từ chối hoặc thiếu có thể làm hỏng cả batch. `rejected: []` ở adapter là sau cổng kiểm tra này. Không âm thầm bỏ nguồn rồi trả lời như đã so sánh đủ. |
| Admission và worker | C:3908–3916,6587–6599 chọn UNIFIED_V1. U:521–527 khởi tạo observedRefs cho ROADMAP, U:576–609 kiểm owner, revision hội thoại, requestHash, quyền chạy nền và busy. U:438–456 lưu input vào [LearningCompanionTurn và AiUnifiedRun](../../services/ai-service/prisma/schema.prisma). U:1260–1271 dựng ngữ cảnh từ input lượt hiện tại và tham chiếu thứ tự. | Snapshot có trong requestHash nhưng không đi vào input worker. Hash chống gửi lặp không thể phục hồi snapshot. Legacy C:3993–3994,6689–6697 có lưu và so sánh. Đây là chênh lệch chức năng xác định được giữa hai đường xử lý. |
| Retrieval và model | U:655–793 resolve lại, lấy Catalog, dựng AUTO hoặc SELECTED, OVERVIEW hoặc FOCUSED. [unified-context.ts](../../services/ai-service/src/learning-companion/unified-context.ts):29–182,234–356 nén projection và passages. U:1659–1688 gửi goal, constraints, selectedSources, selectedRefIds, passages, omissions, working và observations. | Có tên và cấu trúc không đảm bảo có đoạn kiến thức. Cần đối chiếu payload thực của mỗi bước sau nén với nguồn, kể cả READ bổ sung. |
| Trả lời và khôi phục | U:350–390,800–990,1727,2078–2085 kiểm packet, quyền, hash, đoạn trích và citation. W `companion-workspace-helpers.ts:315–322` và `use-companion-session.ts:499–525,705` dùng contextSummary để resolve lại. | C:6594–6598 truyền undefined ở vị trí contextSummary của finish (C:8120–8124,8307–8319). C:3605–3646 chỉ chiếu summary khi có. Vì vậy đường restore dựa vào summary thiếu dữ liệu cho Unified. URL hoặc draft công khai có thể che lỗi. Không lưu nội dung riêng vào draft để bù. |

### 2. Phân loại theo nguyên nhân

#### 2.1 My Roadmap và các thông báo PO ghi nhận

[Learning detail](../../services/learning-service/src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.ts):991–1064 truy vấn bằng id và ownerId. Owner chỉ chiếu placement chuẩn còn công khai, có phân trang, omissions, revision và fingerprint. [Hợp đồng trang](../../packages/types/src/ai-owner.ts):458–512 tách trạng thái, provenance, complete và nextCursor. Đây là các tình huống khác nhau.

| Dấu hiệu | Nhánh mã có thể kiểm chứng | Xử lý cần có |
|---|---|---|
| SOURCE_CHANGED dù dữ liệu đứng yên | U:1562–1620 gọi limit 20, chỉ nhận OK + complete + không omission + đúng provenance và revision. Ví dụ 21 placement hợp lệ cho trang đầu 20 dòng, complete=false. Không đọc tiếp, không vào nhánh refresh và rơi vào SOURCE_CHANGED. PRIVATE_FIELDS, UNRESOLVED_RELATION, NO_MATCH và DENIED cũng có thể rơi vào đây nếu trả về dưới dạng page. | Đọc trang tiếp trong giới hạn, tách phần đọc được, trống, thiếu quyền, sai provenance và thật sự cũ. Chỉ cho chỉnh cấu trúc khi đủ dữ liệu hiện hành. |
| Nguồn thật sự thay đổi | Learning:1003–1011,1050–1056 kiểm cursor, revision, status, fingerprint toàn Catalog. Một thay đổi ngoài plan cũng có thể làm cursor cũ. U:1577–1604 chỉ refresh có điều kiện khi trang đầy đủ lệch revision. Với public, U:1874–1894 cũng trả SOURCE_CHANGED khi cursor sai actor, entity, projection, selection, fingerprint hoặc hỏng. U:800–990 có thể trả SOURCE_UNAVAILABLE khi packet hết hạn hoặc bằng chứng không khớp. | Không đồng nhất cursor sai với dữ liệu đổi. Không ghép hai revision. Phân biệt đổi trước khi gửi với đổi sau khi đã dispatch. |
| UNAVAILABLE | U:1618–1620 bắt ngoại lệ đọc owner trừ abort. Remote client:99–114,179–204 có lỗi kết nối, cấu hình hoặc phản hồi. U:579,594,1755,2083–2085,2192–2193 còn có nhánh admission, provider và validation. | Ghi bước thất bại, mã an toàn và trạng thái gửi. Thiếu trace không thể kết luận là lỗi Catalog, model hay hạ tầng. |
| PRIVATE_EXPORT_REQUIRED | U:1773–1777 từ chối cả hai READ do model yêu cầu là search_owned_roadmaps và read_owned_roadmap. Đây là guard có chủ đích. [Hợp đồng READ](../../packages/types/src/companion-read-contract.ts):54–56 vẫn biểu diễn được cả hai. | Giữ từ chối. Hướng model dùng dữ liệu server đã kiểm quyền, không lặp tool bị cấm. Không cấp quyền xuất riêng tư từ hành động gắn nguồn. |

**Vì sao vẫn có thể đọc My Roadmap hợp lệ.** L trả LOCAL_ONLY cho ngữ cảnh cá nhân. U:1220–1223 chỉ cho scopedRead khi mọi route được duyệt hỗ trợ OWNER_SCOPED_READ. U:660–663,765–796 chỉ chọn đích trực tiếp khi có đúng một My Roadmap đọc được. U:1562–1614 có đường server đọc trước, đưa vào observation nhóm và vị trí với tên Item, bỏ summary, importance, branch, choice và relations mà owner có thể trả. My Roadmap đứng riêng không tạo tập Item công khai cho retrieval ở U:668–700. Do đó chưa đủ cơ sở giải thích kiến thức sâu, chủ đề chính/phụ hoặc đối tượng phù hợp. Nếu nhiều đích cá nhân, không chọn ngầm một đích. Cần làm rõ hoặc đọc tách từng nguồn khi hợp đồng cho phép.

**Rủi ro khi bỏ nguồn.** U:1290–1337 có thể lấy activeOwnerTarget cũ hoặc kết quả handoff rồi chèn trước effectiveRefs, cắt còn 5. So sánh thay đổi refs ở U:1427–1431 diễn ra sau đó. `unified-context.ts:609–621` phân biệt reset selection và topic. Cần thử bỏ A, đổi sang B và chọn đủ 5 nguồn sau A. Không kết luận đã rò dữ liệu. Kiểm riêng việc U:791–792 chỉ lưu ownerState khi có facts/evidence, trong khi observation cấu trúc có đường đọc riêng. Mọi dữ liệu riêng đã dùng phải có căn cứ kiểm lại khi resume.

#### 2.2 Catalog, cấu trúc và kiến thức

- **Không gắn nguồn.** “Tìm lộ trình Java trên NexEdu” đi tới GENERAL_EXPLANATION theo `unified-context.ts:212–231`. AUTO vẫn tìm Item và thẻ liên quan. U:1779–1803 tìm đoạn kiến thức, U:1826–1852 dùng searchCareerCatalog tìm thực thể Roadmap, U:1854–1940 đọc chi tiết. CHAT có thể ANSWER trực tiếp. Chỉ dẫn bắt buộc tìm và đọc ở U:1670–1672 dành cho workflow tạo/sửa. Thiếu bảo đảm xác minh thực thể trước khi khẳng định Catalog có hay không có Java. Chưa chứng minh mọi truy vấn Java đều thất bại.
- **Một nguồn.** Có ranking trên toàn bộ placement, projection và kiểm quyền từng đoạn. U:85–135 tạo đoạn quan hệ và tổng quan có giới hạn. FOCUSED lấy tối đa 12 Item đầu cho metadata, còn ranking có thể tìm Item xa hơn. Projection khử trùng theo Item nên có thể mất vị trí lặp ở nhóm khác. U:1927 đếm placement, U:1844 đếm Item duy nhất. Phân biệt hai đơn vị. Nhóm, thứ tự, importance, nhánh và cạnh có nghĩa riêng. Không suy ra prerequisite từ thứ tự hoặc gọi một mục là phụ vì xuất hiện sau.
- **Nhiều nguồn.** [companion-grounding.ts](../../services/ai-service/src/learning-companion/companion-grounding.ts):725–767,814–875 gộp các roadmap thành một tập Item rồi lấy tối đa 3 ứng viên roadmap theo điểm, hoặc 3 mục đầu khi không khớp. Ba Item chỉ định có thể chiếm hết chỗ bổ sung từ roadmap. Item chỉ định riêng không bị cắt đồng loạt còn 3. Có phân bổ đoạn theo Item đã lọt vào danh sách, chưa phân bổ theo từng roadmap. Projection dùng chung 60 Item theo thứ tự, FOCUSED tối đa 12 mỗi roadmap còn OVERVIEW có thể dùng hết ngân sách ngay ở nguồn đầu, packet mặc định 40.000 byte và còn cắt theo ngân sách. A lớn có thể lấn B. COMPLETE của projection không chứng minh đã đọc hết nội dung.
- **Đọc bổ sung.** U:1779–1789 tìm public knowledge chỉ với purpose MAIN, không truyền phạm vi đã chọn. U:1826–1940 trả observations cấu trúc, không tự biến chúng thành passage có thể trích. U:172–214 bỏ mô tả, chỉ giữ nextCursor của lần đọc public thành công cuối. U:787–788 lấy selectedRefIds từ passage, selectionRevision từ consentRevision. Đây không phải danh tính bền vững của tập nguồn. Cursor phụ thuộc selectionHash, cần thử khi evidence thay đổi. Không tái dùng cursor sang actor hoặc lượt khác.
- **Ranh giới quyền.** Phân biệt metadata được phép hiển thị với quyền dùng văn bản. Kiểm đường summary/outcome trong projection và overview độc lập với việc lọc passage theo [approved-knowledge-export](../../services/ai-service/config/approved-knowledge-export.v1.json), lineage, locator, purpose và profile. Không suy quyền từ việc một Item có trong Catalog. ITEM kèm roadmapId có cạnh thành viên riêng tư. Chỉ dùng phần công khai được xác minh độc lập, không gửi cạnh đó ra ngoài. [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md) quy định mục đích ôn tập và chấm điểm, không phải thuật toán tìm Catalog. [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md) tách bằng chứng khỏi mastery. Giữ pin phiên bản theo [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md) nếu đụng tới nội dung khóa học.

#### 2.3 Những gì cần bảo toàn và hồi quy cần chứng minh

| Phân loại | Kết luận |
|---|---|
| Đã có bằng chứng trước đây | Bàn giao 05/12 ghi J1 Redis Item, reload và follow-up có continuity, đồng thời ghi lỗi ví dụ GET/HSET. Có kiểm tra owner cho React, frontend, Node.js và quan hệ. Giữ cả mặt đạt và lỗi cũ. |
| Đã có trong source | Kiểm refs, owner, quyền, freshness, tìm Catalog, projection, grounding, recovery. [unified-companion.test.ts](../../services/ai-service/test/unified-ai/unified-companion.test.ts):1464,1679–1719,1972–2145 đã có deny, overview, fingerprint và lệch revision. [unified-context.test.ts](../../services/ai-service/test/unified-ai/unified-context.test.ts):371–398 kiểm nhiều nguồn ở mức packet. |
| Hồi quy so với đường cũ | Unified thiếu so khớp snapshot lúc chọn và thiếu đầu ra cho restore qua summary. Đây là mất hai cơ chế bảo vệ so với legacy. Cần chạy lại cùng fixture để định vị hồi quy người dùng sau reload. Chưa quy lỗi cho commit cụ thể. |
| Chưa hoàn thiện | Phân trang owner, phân loại lỗi, tìm chính xác khi AUTO, chọn nhiều Topic, độ phủ theo nguồn và kiểm chứng từng nhận định ở câu trả lời cuối. Chưa có bằng chứng cùng một lỗi chung cho mọi loại nguồn. |

### 3. Kế hoạch thực hiện sau phê duyệt

Giữ một đường xử lý trong Unified. Dùng resolver, Catalog, công cụ READ, packet, diagnostics, ledger và hợp đồng phân trang sẵn có. Không tạo kho vector, dịch vụ tìm kiếm, agent, bảng dữ liệu hoặc provider mới. Không tăng ngân sách để che lỗi chọn sai nguồn. Ưu tiên mở rộng kiểu dữ liệu hiện có theo hướng tương thích nếu thực sự thiếu trường.

| Phase và phạm vi | Việc thực hiện | Rủi ro và điều kiện qua phase |
|---|---|---|
| P0 · Tái hiện, khóa mốc | Với hai đường vào, ghi engine, loại ref, số lượng, trạng thái resolve, phiên bản lúc chọn và lúc chạy, đếm ứng viên → đủ quyền → đóng gói → được trích. Phân biệt tool observation, lỗi turn và văn bản model. Dùng test sẵn có để tạo ca đỏ cho 21 mục, bỏ A, A+B lệch độ dài và Java. | Chỉ dùng mã lý do, số đếm, trace ID và dấu đối chiếu được phép trong kênh kỹ thuật. Không log chat, packet thô, dữ liệu cá nhân, token hay secrets. Mỗi lỗi có ca đỏ trước sửa hoặc được ghi chưa tái hiện cùng dữ liệu còn thiếu. |
| P1 · Binding, đổi nguồn và reload | Web và Types dùng cùng parser cho deep link và picker. Bổ sung entry Role/Skill nếu thiếu, tìm ITEM công khai qua tìm kiếm sẵn có. Giữ snapshot theo thứ tự trong input lượt mới, resolve lại bằng server. So cùng loại hash của Learning, không so trực tiếp hash metadata với fingerprint toàn Catalog. Trả summary tối thiểu qua đường đã kiểm quyền. | Kiểm requestId, CAS, actor và phản hồi muộn. Bản ghi cũ không snapshot phải resolve lại hoặc yêu cầu chọn lại khi không đủ căn cứ. Đổi hoặc bỏ nguồn thắng suy luận thứ tự và target cũ trong CHAT. Phân biệt bỏ hết có chủ ý với chưa có dữ liệu restore. Không phá workflow chỉnh sửa đang chờ xác nhận. Qua khi T1, T5 và T6 đạt ở mức binding. |
| P2 · Đọc My Roadmap và phân loại lỗi | Sửa U:1562–1620 trước khi thay prompt. Chỉ theo nextCursor do owner trả, giới hạn số trang, tổng dòng và thời gian. Dừng khi STALE, DENIED hoặc UNAVAILABLE. Hết trang không xóa omissions. Kiểm actor, đúng plan, owner, disposition, revision và revisionOrFingerprint trên từng trang. Kiểm lại snapshot trước mỗi dispatch và khi resume cùng U:997–1016. Dừng khi trùng cursor, thiếu trang hoặc sai quyền. Giữ thứ tự, parent, placement và quan hệ hợp lệ. Dùng canonical Item được phép để lấy kiến thức theo câu hỏi. | Khi thiếu quyền xuất, chỉ xử lý cục bộ phần được phép hoặc hướng dẫn chọn nguồn hợp lệ. Không bật tool riêng tư. Khi thiếu trang có thể mô tả phần đã xác minh nếu chính sách cho phép, luôn cấm PREPARE dựa vào cấu trúc thiếu. Snapshot đổi thì bỏ phần ghép dở, chỉ refresh có giới hạn trước dispatch. Qua khi T4, T6, T7 đạt và không báo stale giả. |
| P3 · AUTO và một nguồn | Với yêu cầu tra cứu NexEdu rõ ràng, bắt buộc server xác minh qua searchCareerCatalog và hàm đọc hiện hành để lấy đúng thực thể trước khi trả lời. Ưu tiên khớp tên/slug/alias và kind, làm rõ kết quả mơ hồ. Dùng overview cho cấu trúc và đoạn Item cho câu hỏi sâu. Giữ selection trong READ tiếp theo, phân biệt kiến thức bổ sung ngoài nguồn. | Tránh biến mọi câu hỏi Java thành tìm roadmap hoặc workflow tạo mới. Xác minh quyền trên mọi trường đưa vào model. Qua khi T0–T2 đúng cả truy vấn tự nhiên, không dấu, ngoài phạm vi và không kết quả. |
| P4 · So sánh và kiểm câu trả lời | Trong ranking và nén hiện có, lấy ít nhất một căn cứ thích hợp mỗi nguồn trước khi cấp thêm dung lượng. Giữ liên kết ref → roadmap/placement → Item → locator kể cả Item chung. Tách độ phủ cấu trúc khỏi kiến thức. Đối chiếu lại sau nén, sau READ và trước hiển thị. | Giữ giới hạn [Unified](../../packages/types/src/unified-ai.ts), không tăng số call. Nếu thiếu chỗ, báo rõ nguồn hoặc tiêu chí còn thiếu, đề nghị thu hẹp. Không trích ID đã bị loại. Qua khi T3, T5 đạt cả hai thứ tự và không nguồn nào bị bỏ im lặng. |
| P5 · Xác minh và bàn giao | Chạy regression có trọng tâm, sau đó kiểm Web → BFF → Kong → Learning → AI → worker → readback trên Development. Chỉ kiểm câu trả lời thật khi có quyền LIVE riêng hợp lệ. Ghi kết quả theo từng ca ngay trong tài liệu này. | Tách PASS kỹ thuật, kết quả provider thật và nhận xét PO. Khi chưa có quyền LIVE, giữ phần chất lượng đầu cuối ở trạng thái chưa nghiệm thu. Dừng khi có sai quyền, UNKNOWN hoặc mất bằng chứng accounting. |

**Thứ tự và phục hồi.** P0 → P1 → P2/P3 → P4 → P5. Mỗi thay đổi có test đỏ rồi xanh và review diff theo phạm vi. Nếu có hồi quy, rút riêng thay đổi gây lỗi, giữ đọc bản ghi cũ và các chức năng độc lập. Không đổi engine của hội thoại cũ, xóa lịch sử, replay job, reset quota hoặc tắt AI toàn cục. Khi không thể xác minh quyền hoặc dữ liệu đã đổi, từ chối phần đó và cho phép chọn lại. Ví dụ “Lộ trình đã được cập nhật. Hãy chọn lại để xem nội dung mới nhất.” Chỉ hiện thông báo này khi xác nhận có thay đổi. Không đưa mã kỹ thuật vào prompt như dữ kiện học tập hoặc hiển thị chúng cho người học.

### 4. Ma trận nghiệm thu

**Chuẩn đối chiếu.** Trước từng ca, lấy bản hiện hành từ Catalog hoặc Learning bằng actor hợp lệ. Ghi kind, ID, revision/fingerprint, số nhóm, số placement, Item duy nhất, cạnh có kiểu và các locator được phép. Chọn ít nhất một chi tiết nằm ngoài tiêu đề và một chi tiết chỉ có ở từng nguồn. Dùng [bản Java trong repo](../../data/canonical/roadmaps/wave1-upgrades-skills.ts) dòng 282–307 và [Topic Java](../../data/canonical/items/wave1-backend.ts) dòng 584 trở đi làm ví dụ, không mặc định dữ liệu Development trùng bản này. Nếu bản phát hành khác, ghi chênh lệch trước khi chấm. Không đưa đáp án vào câu hỏi.

| Ca | Thao tác người học | Bằng chứng bắt buộc và điều kiện đạt |
|---|---|---|
| T0 · AUTO | Chat mới không gắn nguồn. “NexEdu có lộ trình Java nào? Cho mình đường dẫn và phần nên bắt đầu.” Thử thêm “tim lo trinh Java”, JavaScript và một tên không tồn tại. Đối chứng “Generic trong Java là gì?” không bắt buộc tra cứu roadmap. | Có lookup thực, tên, loại, slug và liên kết mở đúng bản công khai. Phân biệt Java và JavaScript. Không lấy website ngoài làm bằng chứng Catalog. Tách không tìm thấy khỏi không truy cập được. Không tạo roadmap. |
| T1 · Role và Skill | Từ trang Role rồi Skill bấm Hỏi AI. Lặp lại trong chat mới qua picker. “Lộ trình này có mấy giai đoạn, các chủ đề chính và phụ là gì? Phần nào bắt buộc học trước?” | Hai đường vào có cùng kind/id và cùng nội dung khi phiên bản không đổi. Với mẫu Java có 3 nhóm, 8 placement. OOP → Streams là PREREQUISITE, Concurrency → JVM Diagnostics là RECOMMENDED_BEFORE. Không ép phân cấp khi owner không có trường tương ứng. Thử thêm roadmap dài, Item lặp, nhóm con và mục cuối trang. |
| T2 · Topic | Mở Item Java OOP rồi hỏi “Giải thích quy tắc PECS trong bài này và minh họa.” Hỏi tiếp về equals/hashCode, sau đó hỏi nội dung ngoài bài. Lặp lại từ picker sau khi hỗ trợ Item. | Chỉ đúng đoạn và ý về extends/super nếu nguồn cho phép. Phân biệt ví dụ tự tạo với ví dụ của bài. Không lấy outcome hoặc tên bài thay cho lời giải thích. Ngoài phạm vi phải nói rõ giới hạn. |
| T3 · Nhiều nguồn | Chọn A+B, đảo B+A, thêm C, thử 5 nguồn và nguồn thứ 6. “So sánh mục tiêu, kiến thức chung, phần riêng và trình tự học của từng nguồn.” Dùng Java và JavaScript, thêm cặp có Item chung và cặp roadmap dài + Topic ngắn. | Mỗi cột có căn cứ riêng, ít nhất một điểm khác biệt có thể kiểm tra cho mỗi nguồn đủ dữ liệu. Với Item chung phải gán đúng nhóm của mỗi bên. Đảo thứ tự không làm mất căn cứ. Từ chối thứ 6 rõ ràng. Một nguồn thiếu quyền hoặc bị cắt phải được báo thiếu, không suy từ nguồn khác. |
| T4 · My Roadmap | Từ lộ trình của chính mình và từ picker, hỏi “Lộ trình này học gì, gồm những phần nào và phù hợp với ai? Vì sao?” Thử 0, 1, 20, 21 và nhiều trang, có mục riêng, quan hệ thiếu, hai plan và hỗn hợp public + private. | Đối chiếu cấu trúc cá nhân thực, kể cả mục cuối, không thay bằng roadmap mẫu. Chỉ trích phần cho phép. Nhận xét đối tượng là suy luận có căn cứ từ nội dung và yêu cầu đầu vào, không khẳng định năng lực người dùng. Thiếu quyền hoặc nhiều đích mơ hồ phải làm rõ. Không lộ trường bị loại, không đề xuất sửa chỉ vì đang hỏi. |
| T5 · Liên tục | A → “phần thứ hai thì sao?” → reload từ lịch sử không kèm URL → thêm B → bỏ A → đổi C → bỏ hết → tìm Java. Hủy picker, đổi hội thoại và cho phản hồi resolve cũ về muộn. | So chip, refs gửi, input lưu, packet, observations, history sau nén và citation mỗi lượt. Không hồi sinh nguồn đã bỏ qua ordinal, handoff, draft hay summary cũ. Đổi chủ đề rõ ràng khác “đừng đổi chủ đề”. Giữ Profile/Memory đã cho phép, không dùng ký ức thay chứng cứ. |
| T6 · Freshness | Đổi metadata, nội dung Item hoặc placement cùng ID sau preview, trong hàng đợi, giữa hai trang, khi resume và trước trả lời. Thử đổi riêng progress, cursor sai, mất kết nối, hết hạn. | Không ghép phiên bản, không gắn stale cho timeout hay progress đơn thuần. Re-resolve khi an toàn, yêu cầu chọn lại khi cần. Revision cấu trúc, progress, consent và fingerprint có ý nghĩa riêng. Không gửi lại request đã SENT/UNKNOWN. Lượt mới sau cập nhật dùng bản mới hợp lệ. |
| T7 · Quyền | Đổi actor, plan người khác, archived, Item không còn public, sai membership, rút consent, route thiếu quyền, nguồn không cho xuất, nội dung chứa chỉ dẫn giả, model yêu cầu tool riêng tư. | Không tiết lộ sự tồn tại hoặc nội dung trái quyền qua preview, model, lỗi, log, lịch sử, Memory hay tác vụ con. Dữ liệu nguồn không thể ra lệnh. Chặn trước khi xuất, giữ deny của tool, không Apply. Kiểm cả một ref không hợp lệ giữa các ref hợp lệ. |

**Cách chấm đề xuất.** Lập bảng theo từng nhận định quan trọng gồm nguồn, phiên bản, locator hoặc vị trí, ý đối chiếu, kết luận đúng/sai/thiếu. Với so sánh, chấm từng nguồn trước khi chấm tổng hợp. Đạt khi mọi nhận định về dữ liệu NexEdu có căn cứ đúng và mọi ý bắt buộc có thể trả lời đều được giải đáp. Không chấp nhận sai nguồn, sai loại quan hệ, trích dẫn bịa, thông tin riêng ngoài quyền hoặc nội dung cũ được trình bày là hiện hành. Với ca dương bị thiếu dữ liệu, trả lời trung thực chỉ đạt xử lý giới hạn, phần chất lượng vẫn thiếu bằng chứng. Với ca âm, từ chối đúng và hướng dẫn an toàn là kết quả mong đợi. HTTP 200/202, model trả JSON hợp lệ, thẻ liên quan hoặc citation tồn tại đều chưa đủ.

### 5. Kiểm chứng và quyết định PO

Sau khi được phép triển khai, mở rộng test hiện hữu ở đúng owner. Các lệnh dưới đây là dự kiến, chưa chạy trong lượt lập kế hoạch.

```sh
pnpm --filter web-client test -- agent-workspace-state companion-context-picker learning-companion-intent
pnpm --filter @lms/types test -- learning-companion unified-ai
pnpm --filter @lms/ai-service test -- unified-context unified-companion companion-engine-integration companion-grounding
node scripts/assert-development-env.mjs --service learning --connect
pnpm --filter @lms/learning-service test -- companion-context personal-roadmap
pnpm --filter @lms/ai-service test -- conversation-memory study-memory.test study-session.test criterion-analyst unified-run unified-workspace
```

- Kiểm lại file được chọn, số test chạy và skipped. Test ở biên gọi model phải kiểm nội dung đã serialize trong messages trước và sau READ, cùng trường bị cấm, không dừng ở object trung gian. Test mô phỏng không chứng minh chất lượng provider.
- Dùng đúng checkout Development, kiểm target từng owner trước thao tác dữ liệu. Kiểm `pnpm health -- --without-monitoring` cho chế độ mặc định. Dùng Playwright MCP qua Web, Kong, owner thật, broker và worker. Dùng fixture riêng có ID xác định khi cần, không sửa dữ liệu lịch sử. Nếu gửi turn có thể phát sinh inference, chờ quyền LIVE trước bước gửi.
- Hồi quy bắt buộc theo đường bị tác động gồm Profile, Memory, Analysis/Knowledge Analyst, Review và Study, các job nền, resume, hủy, delegation/join, readback, cô lập hội thoại và xác nhận riêng cho thao tác ghi. Giữ CPM, consent, giới hạn, ledger, CAS và hàng rào chống ghi trùng. Không dùng grant lịch sử. Chỉ chạy LIVE khi có phạm vi, actor, route, quyền dữ liệu, ngân sách và điều kiện dừng còn hiệu lực. Không cần Owner Apply để nghiệm thu hỏi đáp.
- Mỗi lần nghiệm thu ghi commit, ngày, ca, loại bằng chứng, phiên bản nguồn, kết quả từng tiêu chí, số lượt thực, giới hạn và quyết định tiếp theo. Giữ đánh giá hữu ích của PO riêng với đối chiếu kỹ thuật.

**PO đã duyệt** phạm vi P0–P5 và tiêu chí T0–T7, gồm đường vào Role/Skill còn thiếu và tìm Topic thủ công. Bỏ hết nguồn trở về AUTO. Khi thiếu quyền riêng tư chỉ dùng phần hợp lệ và giải thích giới hạn. Quyền LIVE cho đợt này được ghi riêng ở execution ledger bên dưới, giữ nguyên ranh giới xuất dữ liệu và Production.

## UI-01 · Cleanup Roadmap UI và execution ledger · 12/12/2026

PO duyệt triển khai AI-01 P0–P5 và UI-01 trên binhdevk4, cùng quyền kiểm provider LIVE Development. Không commit/push, tạo branch hoặc tác động deploy/Production.

UI-01 loại các nhãn và lời mô tả tình trạng hỗ trợ tương đương SUPPORTED/PREVIEW/unsupported khỏi trải nghiệm Roadmap người học, gồm Homepage, Explorer, Role/Skill cards, detail và thành phần liên quan. Giữ metadata/status nội bộ, Admin, quyền truy cập, publication, AI capability, tiến độ và ghi danh. Nghiệm thu qua test render các trạng thái và kiểm các trang thực, xác nhận publication/filter không đổi.

**LIVE allowance do PO duyệt trong phiên này.** Một đợt AI-01 gồm T0–T7 trên tài khoản Student Development ổn định, route/model/account đang cấu hình, với consent hợp lệ cho dữ liệu thực dùng. Tối đa 16 lượt chat mới, 96 lần gọi vật lý kể cả retry, 800.000 token và 1 USD, kết thúc khi nghiệm thu xong hoặc chạm giới hạn đầu tiên. Chạy tuần tự. Giữ giới hạn thấp hơn của runtime và quota provider. Dừng khi UNKNOWN, quota, sai quyền hoặc mất accounting. Không có quyền Apply hay thay credentials/provider. Ghi request/turn IDs, số attempts, token và chi phí thực, không tái sử dụng grant lịch sử.

| Bước | Trạng thái và bằng chứng |
|---|---|
| Preflight | binhdevk4, baseline 1de10730. Giữ 5 file thay đổi startup của task trước. Health đầu lượt đạt Web/Kong/6 owners, observability tắt. Guard read-only xác minh AI local 5433/nexedu_ai, Learning và Auth đúng owner Development. |
| Runtime ổn định | Watchers backend restart liên tục khi file thay đổi. Đã thay đúng process tree của checkout bằng launcher services --built --without-monitoring để chuẩn bị nghiệm thu. Lệnh services --built đầu tiên bật nhầm monitoring, đã dừng launcher và 4 monitoring containers ngay, chạy lại cờ đúng. Chưa dispatch LIVE. Sẽ build và restart riêng AI sau khi source đạt regression. |
| Implementation | Backend binding/owner, retrieval/context và Web/UI được chia phạm vi riêng. Mỗi phần dùng regression đỏ trước sửa và kiểm lại sau. Review độc lập GPT-6 Luna xhigh sẽ chạy khi diff sẵn sàng. |

Ruling: dùng cùng checkout và các owner/DB hiện hữu để khôi phục runtime, không dựng môi trường thứ hai. Dùng các giới hạn LIVE trên cho chính đợt đã duyệt, ghi số thực dùng trước khi tiếp tục từng ca.

**PO amendment về accounting, cùng phiên triển khai.** PO cho phép tiếp tục khi provider không trả USD và attempt đã SETTLED với token usage hợp lệ. Ghi COST=MISSING, không coi là 0 USD, không giả định còn ngân sách USD đã chứng minh. PO theo dõi chi phí tài khoản bên ngoài. Giữ 16 lượt, 96 calls, 800.000 token và mọi guard, quota, stop UNKNOWN/quyền hiện có. Ngoại lệ chỉ cho đợt AI-01 này.

**P0 baseline thực.** Đã đăng nhập Student Development qua Web sau khôi phục runtime. Catalog qua Kong trả Java roadmap.java, 3 groups và 8 placements, các cạnh PREREQUISITE và RECOMMENDED_BEFORE đúng bản canonical. Tạo conversation 2dad583d-b944-40d6-9ba3-91306c562bfb với consent profile/terms hiện hành và CHAT_ONLY. Ca AUTO Java trước sửa có turn 2ffc901e-2219-49cc-9a14-9d55dcf8184b, accepted 202. Request đầu f9b9e3b7-3df1-4dc1-a040-226137c04d66 SETTLED, input 8.900/output 647 token, COST=MISSING. Chưa dùng admission hoặc settlement này làm bằng chứng chất lượng trả lời.

**P0 kết quả thực ca AUTO trước sửa.** Run hoàn tất với 3 GENERATE attempts SETTLED, tổng input 29.630 + output 4.028 = 33.658 token, COST=MISSING. Kết quả tìm đúng Java và Backend, mô tả 3 nhóm/8 mục Java đúng. Chất lượng PARTIAL vì không cung cấp URL trực tiếp dù Catalog có slug, và diễn giải một chuỗi thứ tự cứng hơn quan hệ được khai báo. Các link Java/Backend vẫn có ở relatedLearning. Đã chuyển hai lỗi này vào phạm vi P3 và ca T0/T1. LIVE allowance còn tối đa 15 lượt, 93 calls và 766.342 token, chưa tính các call mới chưa chạy. Types regression 2 files/49 tests PASS, lệnh pnpm --filter @lms/types test -- learning-companion unified-ai.

**P0 My Roadmap tái hiện thực.** Trên cùng conversation, turn f08040c7-0710-46b2-b1c9-c97842cae826 chọn My Roadmap e93b6dc1-12ce-40e7-a146-d60933896d59 revision 1, có 32 placements và 1 group qua owner API. Runtime trước sửa trả COMPLETED nhưng không đọc được cấu trúc, báo nguồn đã đổi và tool riêng tư bị từ chối. Đây là failure chất lượng đã tái hiện dù provider hoàn tất. Không sửa plan hay dữ liệu người dùng. Tổng hai ca baseline có 5 GENERATE SETTLED, 42.730 input + 5.451 output = 48.181 token, COST=MISSING. Còn tối đa 14 lượt, 91 calls và 751.819 token. Memory/Study/criterion-analyst/unified-run/workspace regression 6 files/65 tests PASS, exit 0.

**Owner regression.** Lệnh pnpm --filter @lms/learning-service test -- companion-context personal-roadmap qua wrapper xác minh Learning Development target, 9 files, 133 PASS và 1 skipped. Đây là regression đã chạy, không thay bằng chứng Web/provider. Skipped vẫn chưa được nghiệm thu.

**Tiếp tục triển khai và kiểm chứng.** Ca DB opt-in trước đó đã chạy riêng với RUN_DATABASE_TESTS=true, companion-context 2 files/16 tests PASS trên Learning Development, transaction fixture tự rollback. Web 8 files/48 tests PASS, Types 3 files/53 tests PASS. Regression bảo toàn AI 6 files/65 tests PASS. Kiểm browser desktop 1280px không tràn ngang. Hỏi AI Java Skill tự gắn Java, tìm Topic Java I/O trong picker rồi thêm cùng Java cho đúng 2 chip, bỏ Topic còn Java, đóng picker giữ lựa chọn. Owner không tồn tại bị resolve 409, không trả context. Chưa coi các kết quả này là provider PASS sau sửa.

**Verification bổ sung.** Web TypeScript exit 0. Operator proof/helpers và Companion read/composition 6 files/255 tests PASS. Playwright existing guest workspace smoke 1/1 PASS sau khi tất cả owner target guard đạt, không gọi provider. Types learning-companion/unified-ai/catalog-search 53/53 PASS. AI focused run hiện có 140 PASS và 1 assertion SCOPED còn kỳ vọng projection cũ thiếu importance/relations, đang sửa theo hợp đồng đã được giữ. Typecheck phát hiện các lỗi narrowing và mapping passage mới, chưa claim build hoàn tất cho tới khi sửa và chạy lại.

**Checkpoint tiếp tục.** Assertion SCOPED đã cập nhật theo các trường importance/relations hợp lệ: unified-companion 82/82 PASS; AI TypeScript và build exit 0. Types toàn bộ 30 files/481 tests PASS. Review Web cuối đã bổ sung kiểm chính xác ref và thứ tự trong response resolve cho picker, deep link, draft và history; Web 9 files/33 tests, career search 4 tests và Web/Types TypeScript PASS. Nhãn hỗ trợ đã được dọn ở cả các thành phần My Roadmap; các filter publication, quyền và tiến độ được giữ.

**LIVE sau build, chưa đạt T0.** Conversation a3ec5f5d-7e5a-4ba7-be92-70c1c92c9f3f, turn 9e04dd12-c83a-42f4-9039-8b5677afb95e chạy AUTO với cùng câu hỏi Java. Phân loại đã đúng SKILL_ROADMAP_DISCOVERY và có lookup/overview trước inference, nhưng readback trả SOURCE_UNAVAILABLE dù không gắn nguồn. Đang xác minh freshness/validation, chưa coi là PASS và chưa chạy thêm provider trước khi sửa. Tổng ba lượt có 6 physical GENERATE attempts, tất cả SETTLED; 58.715 input + 7.088 output = 65.803 token, cả 6 COST=MISSING theo amendment. Còn tối đa 13 lượt, 90 calls và 734.197 token; không replay lượt cũ. Review backend đang kiểm phạm vi đọc từng Item, độ phủ sau đóng gói và freshness của owner observations.

**Root cause readback đã xác minh.** Cùng lượt trên lưu answer GROUNDED. Chạy riêng validation-only, không inference/replay, trên packet đã lưu: 6 Item passages xác minh đúng qua owner Catalog và export policy hiện hành; 3 overview fingerprints đều khớp; assertPacketCurrent và projectStoredAnswer với các owner thật đều đạt. Đọc lại chính conversation qua Web sau đó trả GROUNDED trong 2.481 ms, có `/roadmaps/java`, `/roadmaps/backend` và điểm bắt đầu `java-fundamentals`. Lỗi nằm ở deadline readback 3 giây dùng chung cả trang lịch sử, không phải Catalog đã đổi. Đã tách deadline readback 8 giây, giữ reconciliation tuần tự và kiểm các turn trong page song song theo giới hạn trang sẵn có; lỗi chưa xác minh được sẽ giữ fail-closed nhưng không khẳng định nguồn đã thay đổi. Test fake timers đã tái hiện đỏ trên code cũ, đang chạy lại regression sau sửa. Chưa tăng provider execution bounds hoặc bỏ revalidation.

**UI thực tế bổ sung.** Java detail hiển thị đúng 3 nhóm, không có nhãn hỗ trợ, Hỏi AI dẫn đúng SKILL_ROADMAP; My Roadmap 32 mục không có nhãn hỗ trợ, vẫn có tiến độ 0/32 và đường Hỏi AI đúng MY_ROADMAP. Cả hai trang desktop không tràn ngang. Review đã rút lại nghi vấn xuất private placements trong overview sau đối chiếu schema: overview chỉ chứa metadata công khai, còn passages kiến thức vẫn qua guard lineage/locator/purpose/profile hiện hành.

**Checkpoint build và regression tiếp theo.** AI build exit 0; focused 5 files/247 tests PASS. Sau đó thêm test paging 32 mục qua hai trang, giữ omission ở trang cuối, và freshness owner không có progress facts; cả hai đạt. Guard ownerState chỉ được gửi trong OWNER_SCOPED_READ; không còn phụ thuộc sự tồn tại của learnerFacts để bind revision/hash. Full structure chỉ đọc khi câu hỏi cần cấu trúc hoặc thao tác liên quan. READ public knowledge giữ selectedRoadmapIds/selectedItemIds, không tự mở sang Catalog rộng khi nguồn được chọn không có nội dung hợp lệ. Raw summary/outcome trong selected-source projection đã được bỏ vì thiếu lineage guard; metadata cấu trúc và các passage đã được duyệt vẫn giữ.

**T4 thực sau sửa.** Turn b77afd90-c07e-4aaf-a7aa-90d6d3be4a21 đọc My Roadmap 32 placements/1 group revision 1 qua owner pagination; trả đúng tổng số, tên nhóm và mục cuối `spring-boot-operations`. Không còn Source changed/PRIVATE_EXPORT_REQUIRED. Phân biệt đối tượng phù hợp là suy luận từ danh sách nội dung. Hạn chế chất lượng: model tự gọi nhánh Java/Spring là 16 mục trong khi danh sách nó nêu dài hơn; chưa đạt rubric mọi nhận định đều đúng. Không có native effect.

**T1 thực và correction.** Turn a9eb1362-b5af-471b-b39b-0d30028c8a76 chọn Java đúng 3 nhóm/8 mục, kiến thức có căn cứ nhưng báo không có quan hệ mặc dù Catalog có 7 cạnh. Root cause: regex chưa nhận câu “bắt buộc học trước”, và overview chưa chủ động kèm relation passages. Đã thêm test đỏ/xanh cho câu tự nhiên này, kèm relations khi overview, giữ phạm vi roadmap được chọn; Unified suite 85/85 PASS và build exit 0. Turn follow-up mới 3ff48090-5ac2-4974-b0a8-c5d048e35082 đang kiểm correction, không replay operation cũ.

**Accounting trước correction.** Năm lượt, 8 GENERATE attempts đều SETTLED, input 84.912 + output 10.858 = 95.770 token, COST=MISSING. Correction là lượt thứ 6; đối soát tiếp sau settlement. Runtime khôi phục bằng pnpm dev --built sau session terminal bị đóng; health Web/Kong/6 owners đều 200, observability không bật. Đã restart riêng đúng AI process của checkout sau build tiếp theo.

## Bàn giao triển khai và giới hạn nghiệm thu · 12/12/2026

**Trạng thái:** implementation và regression P0–P4 đã thực hiện; P5 **PARTIAL / LIVE STOP**, không đánh dấu AI-01 CLOSED. UI-01 PASS kỹ thuật/browser desktop. Giữ branch `binhdevk4`, baseline `1de10730`, không tạo branch, commit/push, sửa `deploy` hoặc Production. Không schema migration, thêm dependency hay mở lại SSRC. Các đoạn audit ban đầu phía trên là bằng chứng lịch sử, không mô tả source cuối.

### Phạm vi source cuối

- Web truyền và khôi phục toàn bộ refs; response resolve phải khớp đúng loại/ID/thứ tự. Role/Skill có Hỏi AI, picker tìm được Topic. `contextSummary: []` là đã bỏ hết nguồn, không được tìm ngược về nguồn cũ; test đỏ/xanh bổ sung cho trường hợp này. Hủy picker và phản hồi muộn giữ lựa chọn hợp lệ.
- Unified lưu contextSnapshot trong worker input, so hash/revision trước dùng. Owner pagination theo cursor thật tối đa 10 trang × 20 dòng, giữ omissions và kiểm provenance/revision/fingerprint, trùng dòng/cursor. Owner state được bind cả khi không có progress facts, chỉ xuất trong OWNER_SCOPED_READ và revalidate trước dispatch/resume. Giữ deny của các private READ tools; không Apply. Chỉ đọc full owner structure khi câu hỏi/thao tác cần nó.
- AUTO discovery dùng search/read hiện có, tối đa 3 roadmap candidates; resolver chia batch tối đa 5 refs. Observation dùng projection có giới hạn, số lượng/coverage và URL thật; partial read không chứng minh composition đầy đủ.
- Ranking giữ ít nhất cơ hội lấy nội dung cho từng roadmap được chọn trước khi lấy thêm ở một nguồn. Với so sánh, nguồn không khớp từ khóa mạnh vẫn được đọc nội dung thật trong chính nguồn đó qua guard xuất dữ liệu; câu hỏi hẹp không tự lấy kiến thức từ nguồn khác. READ tiếp theo giữ selectedRoadmapIds/selectedItemIds. Overview nhận cả cách hỏi “mấy giai đoạn”, “số nhóm/mục”, so sánh và quan hệ học trước; các relation passages chỉ theo roadmap đã chọn.
- Không xuất raw summary/outcome qua selected projection để lách lineage policy; giữ IDs/titles/groups và các passage được phép. Các nguồn bị mất passage sau packing được đánh dấu thiếu căn cứ. Readback dùng deadline riêng 8 giây, project turn song song theo giới hạn trang sẵn có (mặc định 20, tối đa 50), reconciliation native tuần tự. Khi không xác minh được, giữ fail-closed và dùng thông báo trung tính; không gán “nguồn đã đổi” cho timeout hoặc thiếu chứng cứ.

### Kết quả LIVE theo dữ liệu nguồn

Tất cả lượt sau sửa dưới đây ở conversation `a3ec5f5d-7e5a-4ba7-be92-70c1c92c9f3f`, qua Web/BFF/Kong, owner services và worker thật, route/model đã duyệt. Ngoài lượt cuối được gửi qua composer UI, các request nghiệm thu dùng fetch cùng origin của phiên Student trên browser, không gọi AI service trực tiếp.

| Ca | Turn / bằng chứng thực | Kết quả và giới hạn |
|---|---|---|
| T0 AUTO Java | `9e04dd12-c83a-42f4-9039-8b5677afb95e` | PASS chức năng sau readback: Java 3 nhóm/8 mục, Backend 44 mục, URL đúng và điểm bắt đầu java-fundamentals. Không tạo roadmap. Variants không dấu/tên không tồn tại chưa chạy LIVE. |
| T1 Skill + relations | `a9eb1362-b5af-471b-b39b-0d30028c8a76` ban đầu thiếu relation; correction `3ff48090-5ac2-4974-b0a8-c5d048e35082` | Correction PASS: đúng 5 PREREQUISITE và 2 RECOMMENDED_BEFORE so với Catalog hiện hành. Role entry/link kiểm browser; chưa có provider case riêng cho Role. Không xóa failure ban đầu. |
| T2 Topic PECS | `3ed515a4-2bcc-4993-b899-a1bf954c23a9` | PASS nội dung: generics invariant, extends/super, ví dụ copyAll từ bài và ví dụ tự tạo được phân biệt. Follow-up equals/hashCode và câu ngoài bài chưa chạy LIVE. |
| T3 hai nguồn | `97f1fca0-c6db-45ee-ac1e-cc217b985de6` ban đầu thiếu passage JS; correction đảo thứ tự `1938346f-ee44-44e8-b91f-82c1703ee168` | Correction PASS đại diện: JS 3 nhóm/9 mục, Java 3 nhóm/8 mục; closure lexical environment từ JS và generics/equals–hashCode từ Java có căn cứ riêng. 5 nguồn/nguồn thứ 6 chỉ có regression giới hạn, chưa LIVE toàn bộ. |
| T4 My Roadmap | `b77afd90-c07e-4aaf-a7aa-90d6d3be4a21` | PASS đọc đủ 32 placements/1 group/mục cuối và giữ quyền; PARTIAL chất lượng do model tự đếm sai một cụm do nó nhóm lại. Không suy luận năng lực người dùng. Chưa nghiệm thu toàn bộ 0/1/20/21/hai plan và nội dung riêng không cho xuất. |
| T5 follow-up | `44094a07-d626-46db-a21a-c939996c90e0` | PASS tham chiếu “lộ trình thứ hai” → Java theo thứ tự JS rồi Java, nêu đúng nhóm kiểm thử. Reload lịch sử browser khôi phục đúng 2 chip. |
| T6 snapshot cũ | `c5a67d80-6f1d-486f-a878-718ced0a50d4` | Snapshot hash sai bị FAILED/NOT_SENT trước provider; không có generation step cho turn này. Source cuối phân loại snapshot mismatch là STALE_TASK để không đi vào retry lỗi tạm thời; regression đạt, chưa LIVE lại correction vì stop bên dưới. Không thay dữ liệu roadmap lịch sử để dựng ca. |
| T5 bỏ hết → AUTO | `fca5c91d-5db4-4aa1-8794-eff811c327e1` | Bỏ JavaScript và Java bằng nút UI, hiện 0/5; gửi qua composer. Packet lưu AUTO, không selectedSources, ownerState rỗng: PASS binding. Turn/run/step UNKNOWN: chưa nghiệm thu câu trả lời; STOP LIVE ngay. |
| T7 quyền | Browser resolve owner ID không tồn tại trả 409 không context; regression các guard giữ nguyên | Không bỏ authorization/export guards, có sentinel tests cho dữ liệu không được xuất. Chưa chạy LIVE thay actor/rút consent giữa dispatch; không tuyên bố toàn bộ T7 PASS. |

**Chất lượng còn cần PO xem:** My Roadmap có lỗi đếm cụm do model tự tổng hợp; đôi lúc model nhắc locator/UUID/thuật ngữ kỹ thuật trong câu trả lời. Các câu có citation thủ công như `[1]` có thể hiện “nguồn chưa được xác minh” khi số nguồn hiển thị bị giới hạn; guard vẫn không công bố một citation không có chứng cứ. Readback có thể tạm giữ lại nội dung khi owner/network chậm; đọc lại cùng dữ liệu đã xác minh trả GROUNDED (đo một lần 4.581 ms trên lịch sử nhiều lượt). Không giải quyết các giới hạn chất lượng bằng cách tắt guard hoặc chỉ chấm HTTP/provider thành công.

### STOP và accounting cuối

Đã nhận **12 lượt** trong đợt, gồm baseline và ca âm. Ledger xác nhận **13 physical GENERATE attempts SETTLED**, input **142.666** + output **19.136** = **161.802 token**, **COST=MISSING** theo PO amendment. Đây chỉ là usage đã đối soát, không phải tổng chắc chắn của UNKNOWN.

Lượt cuối có run `98e92fab-9c5e-45c8-be6f-0c5ce8a9d0de`, step `306fc796-0430-4f4a-b13d-8219076b16af`, provider request ref `7007ff64-6621-4025-ae12-d2bfc97b19d0`, trạng thái **UNKNOWN**, reservedGenerates 1/usedGenerates 0. Read-only lookup chưa thấy AiProviderRequest/attempt tương ứng theo ID/ref, nên **không suy ra 0 call/0 token/0 USD**, không giả định còn allowance đã chứng minh cho bước này. Giữ reservation, history và uncertainty nguyên trạng, không replay/refund/reset/đổi provider. Không dispatch thêm kể từ UNKNOWN. Tiếp tục LIVE cần authoritative reconciliation và quyền tiếp tục phù hợp stop rule; số dư hình thức của caps không tự cho phép chạy tiếp. Chưa điều tra hay sửa subsystem CPM/background ngoài phạm vi nguồn.

### Verification cuối và runtime

| Lệnh / boundary | Kết quả |
|---|---|
| `pnpm --filter @lms/ai-service test -- unified-companion.test.ts unified-context.test.ts companion-grounding.test.ts companion-engine-integration.test.ts companion-read.test.ts conversation-memory study-memory.test study-session.test criterion-analyst unified-run unified-workspace` | 11 files, **315 PASS**, exit 0; không skipped. Đây là unit/regression, không thay provider acceptance. |
| `pnpm --filter web-client test -- learning-companion-intent companion-context-picker agent-workspace-state roadmap-discovery-tabs roadmap-sections roadmap-graph roadmap-journey personal-career-skill-review` | 9 files, **52 PASS**, exit 0. |
| `pnpm --filter web-client exec tsc --noEmit` | exit 0 sau thay đổi Web cuối. |
| `pnpm --filter @lms/ai-service build` | exit 0; build hiện hành đã được restart riêng đúng AI process checkout. Unified dist SHA256 `AF0CD89CC8BA6691C202F34E4261711477E05C6A8EC09637C2C854713CAB32F0`. |
| Types toàn bộ / Learning owner DB / preserved legacy helpers / existing guest smoke | Evidence trước đó: Types 481 PASS; Learning target-guarded regression 133 PASS + ca DB opt-in 16 PASS; helpers/read/composition 255 PASS; guest browser smoke 1 PASS. Không chạy lại rộng khi không có thay đổi ở owner đó. |
| `pnpm health -- --without-monitoring` | exit 0 sau restart cuối: Web/Kong/Auth/Catalog/Payment/Platform/Learning/AI đều 200. Observability tắt. |
| `git diff --check` | exit 0, chỉ có thông báo chuẩn hóa CRLF. |
| Startup test của task trước | 40 PASS / 1 FAIL vì fixture cố bind port service đã được runtime thật sử dụng (`EADDRINUSE`). Không dừng service đang dùng hoặc sửa test để che failure; không phải bằng chứng startup suite toàn bộ PASS. |

Review GPT-6 Luna xhigh đã kiểm Web và backend, sửa exact-ref response matching và chặn raw semantic projection; reviewer đã rút lại nghi vấn metadata placements sau đối chiếu schema. Agent hoàn thiện backend bị hết usage trước bàn giao cuối; root đọc diff, sửa narrowing/chuẩn hóa tiếng Việt, thêm paging/freshness/READ/restore regressions và tự chạy final checks. Chưa có một lượt independent review mới riêng cho các correction cuối của root; ghi rõ thay vì coi review cũ bao phủ toàn bộ diff cuối.

**Bàn giao:** giữ runtime Development hoạt động, source/doc chưa commit. PO có thể kiểm Homepage/Explorer/Role/Skill/Topic/My Roadmap và các hội thoại có ID trên. Chưa đóng P5, chưa tuyên bố mọi biến thể T0–T7 hoặc chất lượng câu trả lời đạt tuyệt đối. Không chạy tiếp provider hay recover UNKNOWN ngầm.

## AI-01 · Final Stabilization & P5 Closure đề xuất · 12/12/2026

Checkpoint này tiếp tục theo chỉ đạo PO mới nhất: điều tra UNKNOWN read-only, sửa nhỏ trong phạm vi nguồn và độ chính xác số lượng, không chạy lại các ca LIVE đã PASS. Nó cập nhật quyết định bàn giao phía trên; không sửa lịch sử thất bại hoặc accounting.

### UNKNOWN: bằng chứng và nguyên nhân tái hiện

- Đã đối chiếu đúng turn `fca5c91d-5db4-4aa1-8794-eff811c327e1`, run `98e92fab-9c5e-45c8-be6f-0c5ce8a9d0de`, step `306fc796-0430-4f4a-b13d-8219076b16af`, request ref `7007ff64-6621-4025-ae12-d2bfc97b19d0`, và background job `9d1a954a-4c2c-4465-b31a-175dd1c3cc37`. Job đã COMPLETE, executionAttempts 1, lastErrorCode UNKNOWN_OUTCOME. Không có job cần redispatch để lấy bằng chứng.
- Read-only guard xác minh đúng AI Development DB. Packet hash, goal hash và inference schema hợp lệ; sourceMode AUTO, ownerState rỗng. Dựng lại intent từ snapshot và route consent hiện hành cho **requestHash khớp reservation chính xác**, profile routeSetVersion cũng khớp. Đây là kiểm cục bộ với dữ liệu đã lưu, không gọi `submitUnifiedInference`, không reserve/admit/dispatch.
- Pure adapter preparation tại timestamp gốc trả POLICY_DENIED cho cả hai route: PRIMARY payload **69.475 bytes > 65.536**; SECONDARY **69.487 > 49.152**. Token estimate lần lượt 19.376/19.379, vẫn dưới MAIN input bound 20.000; vấn đề ở wire bytes, không phải cần tăng token budget hay thay model. Source gây dư là AUTO observation lặp danh sách placement đã nằm trong overview passages: 8, 9 và 43 dòng cho ba roadmap.
- Theo `AiCapabilityService.submitUnifiedInference`, khi không route nào chuẩn bị được, CAPABILITY_UNAVAILABLE phát sinh trước createRequest/dispatch. `UnifiedCompanionService.invoke` hiện xử lý exception không có certainty bằng UNKNOWN. Chuỗi này tái hiện được điều kiện thất bại của đúng payload và giải thích phù hợp với việc không có CPM row; **không có journal authoritative về exception/dispatch của lượt lịch sử để tự reconcile certainty**. Giữ cách phân loại bảo thủ, không sửa CPM, không suy absence = 0 call.
- Kiểm cuối: run/step vẫn UNKNOWN; reservedGenerates **1**, usedGenerates **0**; updatedAt của run/step vẫn `2026-12-12T08:06:22.727Z` / `2026-12-12T08:06:22.654Z`. Provider request/attempt tương ứng vẫn chưa tìm thấy. Không replay, refund, reset, đổi provider/key hoặc sửa trạng thái. Ledger 12 lượt/13 attempts SETTLED/161.802 token đã đối soát không đổi; usage của UNKNOWN vẫn chưa biết.

### Sửa nhỏ và độ chính xác My Roadmap

**AUTO:** giữ full overview passage được phép, giới hạn phần item rows lặp trong mỗi prefetched read bằng `COMPANION_BOUNDS.supportingCards` hiện có (3). included/omitted counts được tính từ số dòng thực gửi. Chỉ báo OK/COMPLETE khi đủ tất cả item rows, overview và relations; các trường hợp bị cắt báo INCOMPLETE/PARTIAL và không thể dùng làm bằng chứng composition đầy đủ. Không thay cơ chế READ chủ động hoặc nới giới hạn CPM. Regression kiểm roadmap 32 mục: observation có 3 dòng, thiếu 29 được công bố, mục thứ 32 vẫn có trong overview, PREPARE từ partial observation phải CLARIFY.

Chẩn đoán cục bộ trên **bản sao** message lịch sử khi rút item rows về 3/3/3: wire PRIMARY 51.875 bytes và adapter prepare đạt, estimate 14.926 token; SECONDARY vẫn vượt giới hạn riêng và bị chặn đúng. Đây là biến thể kiểm kích thước, chưa phải request mới hay bằng chứng provider LIVE. Prompt bổ sung về counts còn thêm một lượng nhỏ nội dung; không coi 51.875 là byte count đã đo của một lượt LIVE sau sửa. PRIMARY là route Development hiện tại đã được duyệt; không cố ép payload vào SECONDARY hoặc đổi cấu hình.

**My Roadmap:** nguyên nhân lỗi “nhánh 16 mục” là model tự tạo cụm chủ đề và tự đếm, trong khi observation trước đó chỉ có rows, không có số liệu đếm rõ. Với bản owner read complete hiện có, server bổ sung `totalPlacementCount`, `populatedGroupCount` và `group.itemCount`, được tính từ chính các rows đã kiểm owner/provenance/revision. Không hardcode 32/1 hoặc dữ liệu của một plan nào.

Review độc lập phát hiện bản đọc theo placement không trả định nghĩa nhóm rỗng. Vì vậy **không thêm totalGroupCount**: populatedGroupCount chỉ là số nhóm có placement đọc được, không chứng minh tổng mọi nhóm Owner. Prompt yêu cầu dùng số liệu verified cho cấu trúc thật, không khẳng định số chính xác cho các cụm chủ đề tự suy luận, và nói rõ khi read/count chưa đủ. Không thêm bộ đánh giá, regex sửa câu trả lời hay subsystem mới. Chưa có LIVE mới chứng minh model luôn tuân thủ hướng dẫn này; lỗi model tự đếm ở lượt cũ được giữ nguyên trong evidence.

### Verification và review của đợt stabilization

| Boundary | Evidence mới |
|---|---|
| TDD My Roadmap | Test serialized messages thất bại vì thiếu total count; sau sửa đạt tổng 32 placements, 1 populated group, group.itemCount 32, không có totalGroupCount và có hướng dẫn tránh exact inferred-cluster counts. Assertion SCOPED giữ toàn bộ privacy sentinels, bổ sung counts đúng cho hai nhóm. |
| TDD AUTO | Test đỏ vì observation 32 mục bị báo OK; sau sửa có 3 rows/29 omitted/PARTIAL, giữ overview cuối danh sách và chặn composition từ partial read. |
| `pnpm --filter @lms/ai-service test -- unified-companion.test.ts companion-engine-integration.test.ts companion-composition.test.ts` | **3 files / 101 PASS**, exit 0, không skipped. Chỉ targeted regression, không chạy lại toàn bộ T0–T7 hoặc toàn hệ thống. |
| `pnpm --filter @lms/ai-service build` | exit 0; build cuối SHA256 Unified module `128663F026BC9E7D50FA0A24D3F2D7D92E58B1B80F39F031B78636EF422A7EAF`. |
| Runtime | Kiểm không có turn RUNNING, job UNKNOWN đã COMPLETE; restart riêng đúng AI process của checkout để nạp build. Health `pnpm health -- --without-monitoring` exit 0: Web/Kong/6 owners 200, observability tắt. Không phát sinh dispatch nghiệm thu mới. |
| Independent review | GPT-6 Luna xhigh review đúng các thay đổi cuối, **không có P0/P1**. Đã tiếp thu finding nhóm rỗng và bỏ totalGroupCount chưa đủ bằng chứng. Reviewer kiểm source/read-only, không tự chạy test/DB/provider. |
| Git | `binhdevk4`, không branch mới, commit/push/deploy/Production; giữ dirty work ngoài phạm vi (gồm tài liệu báo cáo). `git diff --check` exit 0; chỉ cảnh báo CRLF. |

### Acceptance cuối đề xuất

**Đề xuất PO đóng phạm vi chức năng AI-01 với limitations được giữ rõ.** Core source binding, authorized owner read, AUTO lookup, single-source/multi-source retrieval và follow-up đã có các ca LIVE đại diện ở checkpoint trước; stabilization cuối sửa được wire bloat và bổ sung số liệu đúng nghĩa, đạt regression/build/review. Không mở lại các ca đã PASS hoặc yêu cầu thêm chiến dịch chất lượng.

**Không đổi P5 LIVE exception thành PASS:** bỏ hết nguồn → AUTO có binding đúng và defect payload đã được tái hiện/sửa cục bộ, nhưng câu trả lời cuối vẫn chưa được nghiệm thu provider. UNKNOWN lịch sử là obligation accounting được giữ riêng, không được xóa khi đóng task chức năng. Không chứng nhận 0 chi phí hoặc đã reconcile. Không có quyền LIVE tiếp theo trong đợt này; cần bằng chứng authoritative và authorization phù hợp stop rule trước bất kỳ dispatch mới.

Limitations còn lại: chưa LIVE lại độ chính xác cụm My Roadmap sau prompt mới; chỉ biết số nhóm có placements, không tổng nhóm rỗng; model vẫn có thể cần người học đối chiếu nội dung/citations như checkpoint trước. Các giới hạn này không làm phát sinh quyền truy cập dữ liệu, native effect hoặc thay đổi business rules. **READY FOR PO CLOSURE**, chưa tự ghi CLOSED BY PO hay “mọi biến thể T0–T7 PASS”.

## AI-02 — Functional Stability & UX Performance · 12/12/2026

PO yêu cầu IMPLEMENT trực tiếp trên binhdevk4 (d1bd1ef4). Dùng hợp đồng hiện có, giữ nguyên consent, export, CPM, UNKNOWN và các điều kiện native effects. Không mở SSRC, LIVE mới hay Production.

- [x] Kiểm thử Unified Companion với trang thiếu, sai revision và không có dữ liệu. Giữ phần hợp lệ cho hỏi đáp, chỉ dùng số đếm toàn bộ và đề xuất sửa khi đủ bằng chứng.
- [x] Đo đường RESPOND, loại kiểm tra trùng trong Study Session, giữ xác minh quyền, điểm, retry, ghi bền và ẩn đáp án.
- [x] Kiểm tra trạng thái chấm và phân tích tại Unified Workspace Focus, khóa gửi lặp và phục hồi khi lỗi.
- [x] Đo caller, tần suất và tài nguyên của GET Development. Giữ liveness và telemetry, giảm INFO thường lệ.
- [x] Chạy regression, browser, build và review độc lập. Tách kết quả kỹ thuật khỏi nghiệm thu provider.

### Kết quả triển khai

**Nguồn học.** Learning chỉ trả các mục chuẩn đã xác minh của chủ lộ trình. Trước đây chỉ cần một quan hệ thiếu hoặc một mục riêng bị loại là Main bỏ hết các hàng đã đọc. Unified Companion nay dùng cùng tập trường cấu trúc đã duyệt cho phần hợp lệ, kể cả khi câu hỏi là học gì tiếp theo. Giữ kiểm tra actor, nguồn đã gắn, revision, fingerprint, consent và lớp OWNER_SCOPED_READ trên mọi route. Không thêm consent, không gửi nội dung riêng, ghi chú, itemSummary hay đáp án ẩn. Giao diện mô tả quyền dùng phần được phép của My Roadmap.

Chỉ dẫn chung cho Public và My Roadmap yêu cầu trả lời từ dữ liệu đã xác minh, chỉ nói ngắn gọn khi phần thiếu ảnh hưởng kết luận. Với bản đọc My Roadmap thiếu, bỏ số tổng và số đếm theo nhóm. Chặn cả đề xuất thêm Skill, sửa mục và đổi cấu trúc khi observation chủ sở hữu thất bại hoặc chưa đủ. Nếu chỉ chọn một My Roadmap để hỏi về cấu trúc mà không có dữ liệu dùng được, trả SOURCE_UNAVAILABLE trước inference và hướng dẫn kiểm tra hoặc chọn lại nguồn. Giữ nguyên giới hạn một đích Owner, quyền xuất, kiểm tra trước hiệu ứng và chính sách nguồn ngoài phạm vi.

**Study Coach.** BATCH_MCQ_V1 vốn đã chấm bằng correctIndex trên server. Chi phí thừa nằm ở hai lần gọi get trước và sau giao dịch, mỗi lần kiểm tra tài khoản trực tiếp và qua assertConversation, có thể còn đọc lại Catalog và Learning. RESPOND mới kiểm hội thoại một lần thay vì ba lần, xác minh nguồn và so hash khi khóa phiên, giữ kiểm tra revision, trạng thái, điều khoản, idempotency, scoring và retry. Chỉ trả projection đã ghi sau commit cho đáp án tất định mới. Replay và lượt cần model vẫn đọc lại theo hợp đồng. Không cache đáp án ở client.

Nút chọn trả lời có trạng thái đang kiểm tra. Nút phân tích dùng spinner và nhãn riêng, khóa gửi lặp, tiếp tục hiện khi reload còn pendingTurnId. Timeout HTTP 30 giây, lỗi giữ kết quả và đọc lại phiên, không tự gửi lại lệnh. Thử trì hoãn GET 2 giây cho thấy chu kỳ 1,8 giây cũ hủy liên tục request đang chạy. Hẹn đọc tiếp sau khi lần trước hoàn thành, giữ dữ liệu khi mất kết nối, bỏ kết quả có revision cũ. Vẫn theo dõi phiên và job đang hoạt động.

**Development.** Dòng Incoming request do LoggingMiddleware của NestJS ghi. Auth supervisor trong scripts/development/auth-supervisor.mjs gọi probeLiveness ở auth-process-runtime.mjs mỗi 1.000 ms sau lần kiểm tra trước. GET http://127.0.0.1:3001/livez trả trạng thái tiến trình, không query DB. Không đổi nhịp, backoff, readiness hoặc recovery. Chỉ bỏ log nhận GET /livez trên Development vì chuyển sang DEBUG vẫn in mỗi giây trong cấu hình máy này. Giữ metrics, span và cảnh báo khi abort hoặc HTTP ngoài 2xx.

| Mẫu Development | Trước | Sau |
|---|---|---|
| Auth trong 12 giây nhàn rỗi | 12 dòng INFO, khoảng 1,01 giây/lần | 0 dòng probe, socket loopback của supervisor vẫn kết nối |
| CPU cả tiến trình Auth | 0,046875 giây | 0,0625 giây |
| Working set đầu và cuối mẫu | 168.980.480 → 169.197.568 byte | 155.938.816 → 157.569.024 byte |
| Body /livez | 176 byte | 176 byte |

Hai mẫu khác PID sau restart, không suy ra tiết kiệm CPU hay RAM. Khoảng 176 byte body/giây nội bộ chưa tính header. Playwright MCP tại /ai nhàn rỗi 10 giây không thấy API request hoặc /livez từ tab.

### Kiểm chứng trên binhdevk4

Guard scripts/assert-development-env.mjs --connect xác minh 6 owner Development, AI dùng nexedu_ai tại 127.0.0.1:5433. Runtime pnpm dev -- --built, Web/BFF, Kong và owner thật. Không đụng Production, dữ liệu lịch sử, deploy, Git history, SSRC hay điều chỉnh accounting.

| Lệnh hoặc phạm vi | Kết quả |
|---|---|
| pnpm --filter @lms/ai-service test -- unified-companion.test.ts study-session-service.test.ts study-session.test.ts study-memory.test.ts conversation-memory.test.ts companion-engine-integration.test.ts companion-composition.test.ts criterion-analyst.test.ts child-lifecycle.runtime.test.ts background-job-claim.test.ts ai-capability.service.test.ts | 11 file, 398 PASS, 0 skip, exit 0. Kiểm tra serialized observation 32 mục có omission, số đếm, quyền, sai revision, nguồn rỗng, PREPARE, chấm và regression liên quan. |
| pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/ src/lib/server/learning-companion-bff.test.ts | 24 file, 232 PASS, 0 skip, exit 0. |
| pnpm --filter @lms/nestjs-common exec vitest run test/http/headers.test.ts test/http/logging.middleware.test.ts | 2 file, 13 PASS, 0 skip, exit 0. |
| Build @lms/nestjs-common và @lms/ai-service, web-client exec tsc --noEmit, pnpm health -- --without-monitoring | Exit 0 từng lệnh. Web, Kong và 6 owner HTTP 200 sau warmup. |
| pnpm exec playwright test -c tests/e2e/playwright.config.ts agent-unified-workspace.spec.ts -g AI-02 --reporter=line | 1 PASS, sau đó 2 PASS với --repeat-each=2, 0 skip, exit 0. Desktop, tài khoản Student Development, E2E_SKIP_SEED=true, E2E_DISABLE_ARTIFACTS=true. |

**Đo Study Coach.** Cùng thao tác trên các phiên BATCH_MCQ_V1 GENERAL riêng, câu hỏi tổng hợp, BFF, Auth và ghi PostgreSQL thật. Thời gian bao gồm thao tác bấm và phát hiện kết quả trên giao diện.

| Thời gian (ms) | Trước | Sau, ba lượt cuối |
|---|---|---|
| Hiện trạng thái kiểm tra | Chưa có | 124 / 57 / 89 |
| POST responses | 3.200 / 1.713 | 883 / 507 / 591 |
| Bấm → kết quả | 3.410 / 2.027 | 1.114 / 574 / 681 |

Test lần lượt bắt được lỗi thiếu feedback, mất nút khi reload và GET chậm bị hủy liên tục. Một lượt khởi động lạnh sau sửa backend đo 2.147 ms trước khi assertion reload thất bại. Mẫu nhỏ, chưa đo phân vị hay độ trễ phiên gắn Catalog. Kiểm chứng lưu và tải lại điểm qua API thật. Kiểm tra bấm hai lần chỉ gửi một request, spinner và phục hồi khi lỗi bằng cách ngắt POST reveal trước server. Mô phỏng pending trên đúng fixture, trì hoãn GET thật 2 giây rồi xác minh nút mở lại và điểm còn nguyên. Không giả lập phản hồi thành công từ provider. Fixture được dọn theo đúng ID và owner trong finally, sau chạy còn 0 phiên fixture của đợt này.

**Giới hạn.** Không có authorization mới vượt STOP AI-01. Chưa nghiệm thu câu chữ thực tế từ provider cho nguồn thiếu hoặc lượt phân tích sâu thành công, chưa chạy Owner Apply, kiểm thử tải, toàn bộ hệ thống hay mobile. Không replay UNKNOWN hoặc đổi accounting. Giữ các giới hạn đọc phần riêng tư theo Learning Owner. Kết quả kỹ thuật sẵn sàng để PO đánh giá.

**Review độc lập.** GPT-6 Luna High đọc source và diff. Review đầu lưu ý giữ khả năng quan sát probe. Bản cuối giữ metrics, span, cảnh báo lỗi và giám sát Auth. Review cuối không tìm thấy lỗi nghiêm trọng trong phạm vi AI-02. Reviewer không chạy DB, browser hay provider. git diff --check exit 0, chỉ cảnh báo định dạng xuống dòng.
