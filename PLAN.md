# NexEdu — Master improvement plan sau rà soát trạng thái hiện tại

## 1. Kết luận: ưu tiên chất lượng learning loop trước mở rộng tính năng

**NexEdu đã có nhiều thành phần đúng hướng, nhưng chưa đủ căn cứ để coi sản phẩm đã hoàn thiện đến Phase 19.** Vấn đề chính hiện nay là tính nhất quán giữa content, evidence, knowledge state và hành động learner thực sự có thể làm.

Rà soát này dựa trên source tại `HEAD 2fad2bf`, tài liệu và artifact hiện có. Working tree sạch tại thời điểm kiểm tra. Không chạy runtime, test, build hoặc browser; vì vậy các nhận xét UI dưới đây là phân tích cấu trúc và behavior trong source, chưa phải đánh giá thị giác trên website đang chạy.

Theo lựa chọn **Learning value**, hướng cải thiện chính là:

> **Giúp người đã biết code hiểu đúng một vấn đề công nghệ, học đúng phần cần thiết, kiểm chứng được cách suy luận và áp dụng lại khi gặp tình huống khác.**

Giữ bốn trụ sản phẩm. **Phase 19 tiếp tục là phase cuối của roadmap hiện tại.** Các nhóm cải tiến bên dưới là workstream/backlog, không phải phase mới.

### Những gì nên giữ

- Published goal pack, learning unit và requirement pinning.
- Shared deterministic policies cho knowledge state, path và next action.
- Assessment, practical review và retrieval đã có producer riêng.
- Measurement có cutoff, provenance, missingness và sanitized bundles.
- Separate Learner/Creator/Admin accounts.
- Creator approval một lần; approved Creator tự publish.
- Discovery đã có owner workflow, filters và database pagination.
- Interactive retry lab và transcript pipeline hiện có.
- Topology, Kong và database ownership hiện tại.

### Các vấn đề cần xử lý

| Ưu tiên | Finding từ source hiện tại | Hệ quả |
|---|---|---|
| **P0** | Knowledge policy coi đồng thời có kết quả pass và fail là conflict; bất kỳ evidence stale nào cũng có thể làm claim stale. | Learner đã sửa sai hoặc kiểm chứng lại vẫn có thể bị giữ ở trạng thái không đạt. |
| **P0** | `allPassed` xét toàn bộ criteria, gồm retrieval; adapter retrieval không cung cấp numeric score nhưng pack seed đặt `minScore` cho retrieval. | Một số requirement có nguy cơ không bao giờ đạt dù learner trả lời đúng; demonstration và delayed verification bị trộn. |
| **P0** | Projection dùng fingerprint không bao gồm thay đổi do thời gian, rồi `upsert` cập nhật record cũ. | Freshness có thể đổi kết quả mà revision không đổi; chưa bảo đảm lịch sử quyết định như tài liệu mô tả. |
| **P0** | Publish validation kiểm tra reference có chuỗi, chưa chứng minh item/rubric/retrieval definition thực sự tồn tại. | Pack có thể publish nhưng thiếu hoạt động để learner đạt goal. |
| **P0** | Revision task được tìm theo goal category; `nextKnowledgeCheck` có trong resolver nhưng chưa được cấp từ journey service. | Action có thể thiếu bước check hoặc kéo task thuộc pack khác cùng category. |
| **P0** | Creator eligibility đang được kiểm tra cả trong generic course update. | Pending Creator có thể bị chặn sửa draft, trái product rule. |
| **P0** | Publish pack mới retire bản cũ; snapshot API chỉ trả bản `PUBLISHED`. | Learner pin bản cũ có thể mất journey chỉ vì Creator cập nhật nội dung. |
| **P1** | Onboarding ưu tiên category và nhiều input; learner navigation vẫn ưu tiên course/certificate; unit check completion chưa nối sang next action tại chỗ. | Goal-oriented capability tồn tại nhưng learner vẫn phải tự ghép hành trình. |
| **P1** | Ba pack mở rộng dùng nhiều câu mẫu chung và assessment references dạng blueprint. UI dịch các placeholder thành câu dễ đọc hơn. | Content nhìn hoàn chỉnh hơn khả năng giảng giải và kiểm chứng thực tế. |
| **P0** | Phase 19 evaluator chỉ so boolean và kiểm tra `artifactRef` khác rỗng; một số E2E chấp nhận cả success và forbidden hoặc chỉ kiểm tra `body` hiển thị. | `8/9` chưa phải thước đo đáng tin cho mức hoàn thiện sản phẩm. |

Các điểm domain chính nằm trong [knowledge policy](F:/khoaluan_final/nexedu/packages/types/src/knowledge-state.ts:103), [knowledge-state service](F:/khoaluan_final/nexedu/services/learning-service/src/foundation/knowledge-state.service.ts:184), [journey service](F:/khoaluan_final/nexedu/services/learning-service/src/foundation/goal-journey.service.ts:116) và [pack publish validation](F:/khoaluan_final/nexedu/services/course-service/src/goal-pack/goal-pack.controller.ts:280).

Các giới hạn acceptance thấy trực tiếp trong [engineering evaluator](F:/khoaluan_final/nexedu/packages/types/src/engineering-evaluation.ts:33) và [browser suite](F:/khoaluan_final/nexedu/tests/e2e/phase18-acceptance.spec.ts).

**Không kế thừa nguyên xi finding cũ:** objective adapter hiện đã map item theo criterion; shared policy đã kiểm tra `minScore`. Không nên tiếp tục mô tả hệ thống chỉ dùng tổng điểm. Phần còn thiếu là coverage đầy đủ, temporal semantics và producer compatibility.

---

## 2. Research direction và lựa chọn kỹ thuật

### Những pattern đáng học, có chọn lọc

| Pattern/research | Áp dụng cho NexEdu | Không mặc định kế thừa |
|---|---|---|
| **Assessment → targeted learning**, như Pluralsight liên kết skill gap tới video clips cụ thể. | Chẩn đoán ngắn rồi mở đúng unit hoặc đoạn nội dung. | Percentile, “Skill IQ” hoặc proficiency score khi chưa có item calibration và population phù hợp. |
| **Interactive, contextual learning**, như Brilliant. | Dự đoán → thao tác → quan sát → giải thích, feedback ngay tại activity. | Mọi unit phải có animation hoặc simulator. |
| **Evidence-Centered Design** của ETS. | Thiết kế claim → evidence cần quan sát → task/rubric → nội dung hỗ trợ. | Đếm đủ trường metadata là content có chất lượng. |
| **Retrieval practice** trong nghiên cứu học tập. | Khuyến khích learner tự nhớ lại, giải thích và suy luận trước khi xem phản hồi. | Exact string matching đại diện cho hiểu biết khái niệm. |

Nguồn: [Pluralsight Focused Learning](https://help.pluralsight.com/hc/en-us/articles/24420144243604-Taking-a-Skill-IQ), [Brilliant learning model](https://brilliant.org/faq/), [ETS Evidence-Centered Design for Learning](https://www.ets.org/research/policy_research_reports/publications/report/2011/imbu.html), [Karpicke & Blunt](https://pubmed.ncbi.nlm.nih.gov/21252317/). Đây là căn cứ chọn pattern; không phải bằng chứng NexEdu đã đạt hiệu quả tương đương.

### Các lựa chọn công nghệ chính thức

| Capability | Chọn cho baseline | Chỉ xem xét khi có evidence |
|---|---|---|
| Knowledge state | Pure TypeScript policy + producer adapters + explicit version compatibility. | BKT/IRT/knowledge tracing khi có item bank, lịch sử và dữ liệu calibration. |
| Diagnostic | Branching theo criterion coverage; quyền chọn “chưa biết”; stopping rule được curate. | Computerized adaptive testing khi đo được uncertainty và chất lượng item. |
| Minimal path | Prerequisite closure, topological ordering, deterministic pruning. | Optimization khi có nhiều unit thay thế cùng claim và baseline tạo học thừa thực sự. |
| Next action | Eligibility trước, pedagogical priority sau; đúng target và context. | Learned ranking khi có outcome labels đáng tin. |
| Retrieval | Fixed scheduler hiện có, sửa grading/purpose trước. | `ts-fsrs` cho training schedule sau khi có review history và đối chiếu baseline. |
| Search | Metadata filters + PostgreSQL full-text ranking; xử lý thuật ngữ Anh/Việt. | Embeddings/hybrid retrieval nếu tập query thực chứng minh lexical search thiếu recall. |
| Web | Server Components cho initial reads, client islands cho interaction, Server Actions cho mutations. | Thêm state/cache framework chỉ khi stack hiện có không giải quyết được vấn đề cụ thể. |
| AI/LLM | Bounded contextual hint/feedback, structured output, offline evaluation. | RAG khi context đã curate không còn đủ nhỏ hoặc lookup có vấn đề được đo. |

`ts-fsrs` là lựa chọn thư viện có sẵn, nhưng scheduling và mastery là hai bài toán riêng. PostgreSQL đã có text ranking; Next.js có pattern rõ cho reads và mutations. Không cần tự xây infrastructure tương đương. [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs), [PostgreSQL text search](https://www.postgresql.org/docs/current/textsearch.html), [Next.js fetching](https://nextjs.org/docs/app/getting-started/fetching-data), [Next.js mutations](https://nextjs.org/docs/app/getting-started/mutating-data).

---

## 3. Master improvement backlog

**P0:** correctness hoặc acceptance đang cản trở baseline đáng tin.  
**P1:** cải thiện trực tiếp learning value và khả năng vận hành.  
**P2:** mở theo evidence; không chặn Phase 19.

### A. Knowledge state phản ánh được quá trình học — P0

**Problem/current gap:** hệ thống lưu evidence nhưng chưa phân biệt tốt “từng làm sai”, “đang có mâu thuẫn”, “đã sửa sai” và “cần kiểm chứng lại”.

**User value:** learner thấy tiến bộ thật; không bị giữ lại bởi lịch sử lỗi đã giải quyết, cũng không được công nhận từ evidence thiếu.

**Proposed direction:**

- Tách criterion phục vụ **demonstration** khỏi criterion phục vụ **verification**.
- Requirement xác định rõ loại evidence và pass condition; không bắt mọi claim dùng cùng một bộ ba producer.
- Resolve correction chain trước; sau đó diễn giải các assessment occasions theo thời gian.
- Phân biệt disagreement trên cùng submission với kết quả thay đổi sau học và làm lại.
- Một lần pass mới không tự xóa mọi failure; phải là evidence thay thế hợp lệ theo requirement.
- Kiểm tra đủ **toàn bộ references bắt buộc**, không chỉ subset có result.
- Freshness áp dụng trên evidence đang được dùng cho quyết định hiện hành; historical stale evidence vẫn giữ trong history.
- Thay đổi state do correction hoặc freshness phải có decision revision truy vết được.
- Retrieval dùng pinned attempt/definition provenance; kiểm tra độc lập cả item family và exposure, không chỉ cùng `itemId`.

**Dependency:** published requirements và producer lineage hiện có; bổ sung contract tại owner khi thiếu, không tạo evidence database song song.

**Expected outcome/acceptance:**

- Sai → học lại → evidence hợp lệ mới có thể phục hồi state.
- Disagreement chưa giải quyết vẫn được thể hiện.
- Objective/practical đạt nhưng chưa tới delayed check vẫn có trạng thái demonstration đúng.
- Correction, stale và version change tạo quyết định giải thích được.
- Không false-ready và không false-gap trên bảng tình huống chuẩn đã khóa trước execution.

**Risk:** policy quá bảo thủ làm learner mắc kẹt; policy quá dễ tạo false-ready. Giảm bằng case ledger do curator/reviewer xác định, không dùng output của engine làm expected result.

### B. Content và assessment đủ để hoàn thành goal — P0/P1

**Problem/current gap:** pack structure hiện tốt hơn content depth; references có thể tồn tại trên giấy nhưng chưa có activity tương ứng.

**User value:** mỗi unit giúp learner giải quyết một vấn đề cụ thể và có cách kiểm tra mình hiểu đúng.

**Proposed direction:**

- Giữ bốn domain đã chọn; hoàn thiện backend flagship trước, dùng ba pack còn lại để chứng minh khả năng tái sử dụng.
- Mỗi unit gồm: tình huống → mental model → worked example → phản ví dụ → tự giải thích/kiểm chứng.
- Viết ví dụ thật, output thật hoặc trace có chủ đích; bỏ placeholder và logic frontend “làm đẹp” nội dung thiếu.
- Blueprint được chuyển thành objective items, practical criteria và delayed definitions thực sự.
- Publish validation resolve references qua owner contracts; thiếu definition thì báo đúng vị trí.
- Tách “bài viết/unit có thể đọc độc lập” khỏi “goal pack đủ điều kiện kích hoạt hành trình kiểm chứng”.
- Dùng stable manifest identity và content digest để seed phát hiện drift; không chỉ kiểm tra số unit.
- Tận dụng transcript/captions hiện có: Creator chỉnh, duyệt transcript; deep link đoạn cần học khi nội dung video phù hợp.

**Dependency:** A cho interpretation contract; Creator authoring hiện có.

**Expected outcome/acceptance:**

- Mọi claim của bốn pack truy được tới nội dung và activity thực thi được.
- Không goal nào thiếu cách tạo evidence bắt buộc.
- Curator review nội dung theo rubric chất lượng, không chỉ schema validation.
- Setup tái tạo được; fixture history tách system content; không seed achievement.

**Risk:** mở rộng bốn domain làm loãng chất lượng. Giữ nguyên engine, nhưng chỉ quảng bá pack đã đạt content-readiness; không tăng số pack trong backlog này.

### C. Goal-first learner workspace và diagnostic có ích — P0 cho lỗi flow, P1 cho trải nghiệm

**Problem/current gap:** learner chọn category trước outcome; learning, practice và feedback còn phân tán; nhiều reads độc lập có thể tạo context không nhất quán.

**User value:** biết mình đang muốn làm được gì, cần học phần nào và có thể tiếp tục ngay.

**Proposed direction:**

- Onboarding bắt đầu bằng outcome cụ thể, ví dụ: **“Thiết kế retry mà không tạo giao dịch trùng.”**
- Hiển thị prerequisite, nội dung sẽ kiểm chứng và workload ước lượng trước activation.
- Diagnostic là tùy chọn: learner có thể kiểm tra kiến thức hiện tại hoặc bắt đầu học; self-report chỉ hỗ trợ placement.
- Chọn câu hỏi tiếp theo bằng uncovered criteria và prerequisite relevance; dừng khi đã đủ thông tin hoặc hết workload cho phép. Phần chưa biết giữ `UNKNOWN`.
- Một learner workspace gồm mục tiêu, primary next action, activity hiện tại, feedback và phần đã chứng minh.
- Sau check/practice/review, refresh canonical journey; phân biệt save thành công với refresh thất bại.
- Bỏ legacy path reads khỏi canonical flow; response cũ không được ghi vào goal mới.
- Sửa action selection theo pack/requirement, có target chính xác cho check, task, submission và retrieval.
- Giữ course/orders/certificates trong thư viện hoặc tài khoản.
- Mobile drawer dùng focus trap hiện có; chuẩn hóa keyboard, loading, error, retry và reduced motion.

**Dependency:** A và một pack đạt B. Sửa target/context bugs có thể bắt đầu ngay.

**Expected outcome/acceptance:**

- Learner hoàn thành learn → check/practice → feedback → next action tại một flow.
- Hai trạng thái knowledge khác nhau dẫn tới phần học khác nhau có lý do.
- Unknown không bị diễn đạt thành “bạn yếu”.
- Không yêu cầu nhập ID; không dùng policy/revision/reason code trong learner copy.
- Verify keyboard, reflow, focus, contrast và video alternatives theo [WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/).

**Risk:** diagnostic thành bài thi dài; redesign chỉ đổi màu mà không giảm friction. Giới hạn câu hỏi theo goal và đo task completion, unnecessary steps, recovery success.

### D. Practice tạo năng lực suy luận và kiểm chứng — P1

**Problem/current gap:** text submission và exact-match retrieval chưa đủ biểu đạt explanation, debugging và trade-off.

**User value:** hiểu và kiểm tra được code, đặc biệt code do AI tạo ra.

**Proposed direction:**

- Tổ chức practice theo chuỗi **Predict → Explain → Observe → Debug → Transfer**.
- Phát triển retry lab hiện có thành hoạt động dự đoán timeline và side effects, rồi giải thích sai khác.
- Thêm task đọc code, tìm invariant bị phá, chọn tín hiệu debug và thiết kế cách kiểm chứng.
- Feedback nêu criterion nào chưa đạt, dẫn đúng đoạn nội dung và cho phép revise.
- Exact matching chỉ dùng cho câu trả lời đóng phù hợp; thêm accepted variants được curate khi cần.
- Câu trả lời mở dùng rubric/human review. AI feedback nếu có thuộc F bên dưới.
- Training retrieval có feedback; independent verification và held-out tasks có exposure policy riêng.
- Personal flashcards vẫn hữu ích cho học tập nhưng không là mastery proof.

**Dependency:** A, B, C và reviewer flow.

**Expected outcome/acceptance:**

- Mỗi pack có task đòi hỏi suy luận, không chỉ nhớ tên khái niệm.
- Learner có thể đi từ feedback tới revision đúng submission.
- Có task transfer khác bối cảnh training.
- Lab interaction hoặc hint usage không tự cấp mastery.

**Risk:** chi phí review tăng. Dùng rubric theo criterion và feedback templates; chỉ mở reviewer assistance khi đo được workload thực.

### E. Creator credibility và vòng cải thiện nội dung — P0 cho boundary, P1 cho vận hành

**Problem/current gap:** draft eligibility sai ở một số command; credibility và content quality chưa thành vòng phản hồi rõ ràng.

**User value:** Creator tạo và duy trì nội dung thuận tiện; learner biết cơ sở để tin và cách báo lỗi.

**Proposed direction:**

- Pending Creator tạo/sửa/preview draft; approved Creator tự publish qua validation.
- Admin duyệt hồ sơ lần đầu, xử lý restriction/report; không duyệt từng nội dung.
- Phân biệt hồ sơ đã xét, proof-of-work do Creator cung cấp và chất lượng của một content cụ thể.
- Không dùng GitHub stars, followers hoặc account approval làm “điểm chuyên môn”.
- Studio hiển thị coverage còn thiếu, lỗi publish đúng field, resume draft và thay đổi giữa versions.
- Tách **superseded** khỏi **withdrawn/unsafe**: bản cũ hợp lệ vẫn phục vụ learner đã pin; bản bị thu hồi có recovery rõ.
- Tận dụng Q&A/support cho report gắn unit/criterion; Creator xử lý → publish correction → thông báo learner bị ảnh hưởng.
- Attention list dựa vào bài chờ review, unresolved revision và lỗi criterion lặp lại; luôn kèm denominator.
- Revenue tiếp tục theo Payment records, không suy từ lượt xem/preview.

**Dependency:** B và owner authorization hiện có; version continuity phối hợp A/C.

**Expected outcome/acceptance:** pending edit được, approved publish được, other-owner bị chặn; sửa nội dung không âm thầm đổi requirement của learner; report có vòng xử lý kết thúc.

**Risk:** credibility bị trình bày như bảo chứng. UI phải phân biệt thông tin đã kiểm tra và thông tin tự khai; giữ audit correction.

### F. AI/LLM hỗ trợ đúng lúc — P2, có gate riêng

**Problem/current gap:** learner có thể mắc ở một cách hiểu cụ thể; hints cố định không bao phủ mọi cách diễn đạt.

**User value:** nhận gợi mở phù hợp với bài đang làm, không phải mở chatbot và giải thích lại toàn bộ ngữ cảnh.

**Candidate được đề xuất trước:** **contextual practice hint**, trong một pack.

- Input từ server: published unit/task, allowed hint material, learner attempt và context được phép.
- Một LLM request tạo hint hoặc câu hỏi gợi mở; learner chủ động yêu cầu.
- Structured output gồm feedback ngắn, reference hợp lệ và trạng thái không đủ ngữ cảnh.
- Server kiểm tra references và purpose; không đưa answer keys của verification/held-out vào context.
- Không tự chấm, đổi mastery, đổi goal, publish hoặc thực hiện action khác.
- Khi lỗi/timeout, trở về curated hint hoặc reviewer support.
- Log model/prompt/content version, hint exposure, latency và cost; tránh lưu submission nhạy cảm không cần thiết.

Structured output giúp giữ shape nhưng không bảo đảm nội dung đúng. Cần evaluation riêng với cases bình thường, misconception, thiếu context, yêu cầu làm hộ và prompt injection. [Structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [evaluation practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices).

**Dependency:** A–D ổn định; có curated baseline và measurement phân biệt assisted/unassisted attempts.

**Expected outcome/acceptance:**

- Expert review đối chiếu hint với rubric và nguồn.
- Không có leakage/false mastery trên bộ critical cases.
- Đo helpfulness, unsupported claims, answer leakage, cost và latency.
- Chỉ claim cải thiện học tập khi có independent task sau hỗ trợ; offline evaluation chỉ mở gate thử nghiệm giới hạn.

**Risk:** learner hoàn thành bài nhờ AI nhưng không tự làm được. Nghiên cứu về AI tutoring cho thấy kết quả phụ thuộc thiết kế và bối cảnh: có RCT ghi nhận lợi ích, nhưng cũng có nghiên cứu cho thấy hỗ trợ không có guardrail làm suy giảm kết quả khi bỏ AI. Không ngoại suy trực tiếp sang học lập trình. [Kestin và cộng sự](https://doi.org/10.1038/s41598-025-97652-6), [Bastani và cộng sự](https://doi.org/10.1073/pnas.2422633122).

**Candidate tiếp theo:** Creator drafting feedback/hints từ nội dung đã có, luôn review trước publish. Chưa mở đồng thời với learner hint experiment.

**Không đưa Agent, MCP, tool integration, autonomous workflow, fine-tuning hoặc vector infrastructure vào backlog này.**

### G. Technology Discovery dẫn tới learning opportunity — P2

**Problem/current gap:** Discovery hiện chủ yếu lọc metadata và sắp theo ngày; chưa chứng minh relevance theo nhu cầu learner.

**User value:** biết thay đổi nào đáng quan tâm và cần bổ sung đúng kiến thức nào.

**Proposed direction:**

- Opportunity phải trả lời: thay đổi gì, ảnh hưởng ai, prerequisite nào, học/kiểm tra phần nào.
- Phân biệt news/update với evergreen note; nguồn và ngày nguồn tách ngày publish NexEdu.
- Search kết hợp goal, concept, technology, level và Creator; lexical ranking trước semantic search.
- Ranking ưu tiên mapping tới active goal và content khả dụng, sau đó source freshness phù hợp.
- Thêm lưu để học sau; chuyển goal luôn là hành động có chủ đích.
- Content bị thu hồi không tiếp tục được trình bày như activity khả dụng.
- Trending chỉ mở khi có activity thật và quy tắc chống fixture/self-traffic.

**Dependency:** B, C, E và measurement đủ nghĩa.

**Expected outcome/acceptance:** query set có relevance labels; đo top-result relevance và tỷ lệ opportunity mở đúng activity, không chỉ click-through.

**Risk:** freshness lấn át kiến thức nền, popularity lấn át chất lượng. Baseline dùng rule giải thích được; chưa ML ranking.

### H. Acceptance, measurement và performance đáng tin — P0 cho closure

**Problem/current gap:** có artifact nhưng gate chưa xác minh artifact đúng scenario, đúng revision và đúng cấp bằng chứng.

**User value:** các cải thiện được kiểm chứng; đội phát triển không mất thời gian tối ưu điều chưa đo đúng.

**Proposed direction:**

- Tách expected ledger khỏi observed results; observed được thu từ runner/owner response thực.
- Evaluator kiểm tra artifact tồn tại, digest, source/content/policy identity và coverage bắt buộc.
- Manual inspection có reviewer, rubric và evidence riêng; không giả thành automated observation.
- Không tăng mẫu số bằng các scenario nhỏ để làm tỷ lệ PASS đẹp hơn.
- E2E assert chính xác outcome; trường hợp chưa setup phải blocked/fail rõ, không chấp nhận đồng thời `200/403`.
- Fixture isolation theo identity; không revoke tài khoản demo chung hoặc fallback sang course đầu tiên.
- Kế thừa measurement CLI, bổ sung successful delayed/held-out/reviewer observations và các negative cases.
- Benchmark cùng dataset/environment; đo query fan-out trước khi thêm index/cache.
- Loại duplicate journey reads; scope evidence query theo requirements; tránh quét lịch sử retrieval lồng nhau.
- Giữ owner services và Neon; chưa cần analytics stack hoặc distributed cache.

**Dependency:** bắt đầu sửa evidence contract ngay; final acceptance sau A–E và scope Discovery hiện hữu.

**Expected outcome/acceptance:** tái tạo được report; artifact tampering/missing/version mismatch bị phát hiện; full learner/reviewer/Creator/Admin journey có evidence tương ứng; không còn critical integrity/authorization defect.

**Risk:** chỉ tối ưu để test pass. Expected cases phải được xác định trước, bao gồm tình huống bất lợi; automation không thay manual accessibility hoặc human learning evaluation.

---

## 4. Thứ tự thực hiện và ranh giới Phase 19

```text
Chốt baseline và expected ledger
             ↓
A: Knowledge correctness
             ↓
B: Flagship content + producer completeness
             ↓
C: Journey/workspace + D: Practice/revision
             ↓
E: Creator/version continuity + hoàn thiện ba pack còn lại
             ↓
H: Full acceptance + measurement + engineering evaluation
             ↓
Đóng Phase 19 theo scope đã khóa
```

Các nhánh cải tiến có điều kiện:

```text
Content + learner flow + measurement ổn định
       ├─ G: Discovery relevance/search
       └─ F: Một contextual LLM hypothesis
```

Đây là dependency, không yêu cầu chạy song song.

### Bắt buộc để hoàn thiện roadmap hiện tại

- Correctness của evidence, knowledge state, path/action và access/version.
- Bốn pack có activities thực thi được theo scope đã chốt.
- Core learner/reviewer/Creator/Admin UI journey.
- Measurement và engineering evaluation tái lập.
- Current documentation thống nhất với evidence.

### Không được biến thành điều kiện mới để trì hoãn đóng Phase 19

- AI hint.
- FSRS, knowledge tracing, learned recommendation.
- Semantic search nâng cao.
- Marketplace/career/community expansion.
- Human effectiveness study.

Phase 19 vẫn kết thúc bằng **engineering evaluation**. Human usability và learning effectiveness tiếp tục ghi đúng trạng thái chưa được đánh giá nếu chưa có người tham gia.

### Interface direction

- Shared discriminated contracts cho action/target; Web không tự tạo biến thể tên target.
- Requirement phân biệt demonstration/verification và producer references.
- Knowledge decision có context, effective evidence và revision/history đúng nghĩa.
- Publish-readiness phân biệt schema hợp lệ với learning pack thực thi được.
- Lifecycle phân biệt phiên bản được thay thế với nội dung bị thu hồi.
- AI feedback là advisory output riêng, không đi vào assessed evidence.
- Measurement gắn assistance/exposure với outcome; không gọi engagement estimate là thời gian học chính xác.

Giữ `ApiResponse<T>`, Kong, internal authentication và database ownership. Schema/API cụ thể được lập detailed plan tại workstream sở hữu trước implementation.

---

## 5. Cách mở việc tiếp theo và quản lý “done”

**Bước tiếp theo nên mở: baseline/evidence contract + knowledge progression correctness.** Chưa mở đồng thời redesign lớn, FSRS và AI.

Trong lượt implementation sau, tạo tasks theo thứ tự:

1. **Khóa finding và scenario ledger:** mỗi finding có owner, expected behavior và artifact cần có.
2. **Sửa requirement/evidence interpretation:** coverage, demonstration/verification, correction và temporal semantics.
3. **Sửa projection/context consistency:** freshness revision, goal isolation, action targets và knowledge-check selection.
4. **Hoàn thiện backend flagship:** references thực, nội dung thật, practical/retrieval hoạt động được.
5. **Verify capability rồi mới mở workstream kế tiếp.**

Mỗi workstream dùng tài liệu owner hiện có:

- `PLAN`: problem, technical approach, dependency, non-scope và gate.
- `TASKS`: owner, expected behavior, verification và artifact.
- `WALKTHROUGH`: thay đổi, thao tác thực tế, kết quả và limitation.
- `README`: current status trên bốn trục implementation/runtime/product/research.

Canonical roadmap chỉ giữ thứ tự và dependency. Finding/capability register giữ trạng thái hiện hành. Historical records được bảo toàn nhưng không dùng các correction nối dài để thay cho một bảng current status rõ ràng.

**Điều kiện đóng công việc:** capability đạt outcome đã chốt và có evidence đúng cấp. Test pass, UI render, content publish, usability và learning effectiveness là các kết luận khác nhau.

**Defaults của master plan:**

- Ưu tiên Learning value cho người đã biết code.
- Hoàn thiện bốn pack hiện có; không mở thêm domain.
- Course tiếp tục là content/commercial container.
- Creator approval một lần, không per-content Admin approval.
- AI/LLM là nhánh thử nghiệm có ích và có giới hạn; không là điều kiện tốt nghiệp Phase 19.
- Không tạo phase mới, service mới hoặc infrastructure mới trong đề xuất baseline.
- Lượt này chỉ research và lập plan; chưa thay đổi repository hoặc chạy kiểm chứng runtime.
