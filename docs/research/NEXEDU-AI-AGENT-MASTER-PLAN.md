# NexEdu — Đề xuất Master Plan AI/Agent

Ngày: **2026-10-16**. Trạng thái: **DRAFT — làm rõ sản phẩm để góp ý; chưa chốt Master Plan**.

**Đích theo yêu cầu user: hệ multi-agent tối đa hai agent.** Đề xuất để xem xét là **Learning Companion + Practice Designer**. Xây Companion với ba chế độ Navigator–Coach–Researcher trước; phát triển agent thứ hai và tích hợp sau. Một Companion là sản phẩm trung gian hữu ích và baseline so sánh, không tự thay thế đích hai agent.

Tài liệu dừng ở chức năng, kiến trúc logic, phối hợp và hướng kỹ thuật. Chưa thay thế [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), chưa authorize implementation, provider operation hoặc phase mới. Tên và phạm vi Practice Designer dưới đây là đề xuất cần user góp ý, không phải quyết định đã được duyệt.

## 1. Learning Companion: người học dùng để làm gì?

**Companion giúp người học biết nên học gì tiếp, hiểu chỗ đang vướng, thử vận dụng và quay lại học có định hướng.** Người học làm việc trong cùng không gian roadmap, Item reader và My Roadmap; không phải chọn giữa ba chatbot.

Nhóm ưu tiên là sinh viên/junior học công nghệ bằng tiếng Việt, đã có nền lập trình cơ bản; tiếp đến là developer bổ sung kỹ năng/chuyển stack. Người mới vẫn dùng roadmap và giải thích nền tảng trong phạm vi nội dung được hỗ trợ. Không hứa việc làm, thời gian thành thạo hay năng lực đã được chứng nhận từ tương tác AI.

### 1.1 Vấn đề, cách dùng và đầu ra

| Vấn đề của learner | Người học sử dụng thế nào? | Companion làm gì? | Đầu ra có thể dùng |
|---|---|---|---|
| Không biết ưu tiên gì với mục tiêu và thời gian hiện tại | Từ My Roadmap: “Tôi có hai giờ tuần này, nên học gì tiếp?” | Làm rõ mục tiêu, đọc ngữ cảnh được phép, đối chiếu Items/nhánh và thử phương án | Kế hoạch ngắn có lý do, lựa chọn và phần thay đổi để xem/sửa/xác nhận |
| Đọc một khái niệm nhưng chưa hiểu | Hỏi ngay trong Item: “Vì sao lại như vậy?”, yêu cầu ví dụ khác | Giải thích theo đúng nội dung và nguồn; tra cứu có giới hạn nếu cần | Câu trả lời, ví dụ, đường mở nguồn và giới hạn điều đã biết |
| Tưởng đã hiểu nhưng không giải thích được | Chọn “Thử giải thích lại”, trả lời theo cách của mình | Đặt câu hỏi phân biệt, nêu giả thuyết hiểu lầm và đổi cách giải thích từ phản hồi | Phản hồi gắn với câu trả lời cụ thể, phản ví dụ và phần nên luyện tiếp |
| Không áp dụng được vào tình huống mới hoặc đoạn code/log | Chọn “Luyện tình huống”, gửi snippet/log phù hợp hoặc yêu cầu bài biến thể | Chọn bài sẵn có, hướng dẫn từng mức, hỏi kết quả; khi agent thứ hai có mặt thì giao chuẩn bị bài cần điều chỉnh | Bài đã thử, gợi ý, lý do lỗi/điểm còn vướng và bước tiếp theo; không làm bài thay learner |
| Không biết kiến thức nào dùng lại khi đổi stack | Nêu stack đã học, stack muốn chuyển và mục tiêu | Đối chiếu shared Items, mức độ và khác biệt công nghệ; kiểm nguồn khi cần | Phần dùng lại, phần cần bổ sung, nguồn và đề xuất chỉnh kế hoạch |
| Quay lại sau một thời gian và quên đang làm gì | Mở Continue/My Roadmap, chọn ôn ngắn | Resume từ trạng thái hợp lệ, recap phần đã cho phép lưu, chọn hoạt động ôn theo phản hồi | Một việc cụ thể để tiếp tục, mục cần ôn và ghi chú có thể sửa/xóa |
| Gặp nguồn khác nhau hoặc câu hỏi phụ thuộc phiên bản | Hỏi ngay trong phiên đang học | Tra cứu, đối chiếu điều kiện/phiên bản; không gắn nguồn cho điều nguồn chưa chứng minh | Kết luận có căn cứ hoặc “chưa đủ thông tin”, kèm đường đọc tiếp |
| Muốn diễn tập một lựa chọn thiết kế | Yêu cầu tình huống theo chủ đề, tự giải thích lựa chọn | Đặt câu hỏi theo trade-off, phản hồi bằng rubric/nguồn; phối hợp chuẩn bị tình huống khi cần | Lập luận đã thử, điểm chưa xét và phần kiến thức cần quay lại |

**Một phiên điển hình:** learner mở Item hoặc nêu mục tiêu; Companion hỏi/giải thích/luyện theo nhu cầu; cuối phiên hiện “đã thử gì, còn chưa rõ gì, nên làm gì tiếp”. Learner tự chọn lưu ghi chú, mục ôn hoặc duyệt thay đổi My Roadmap. Không bắt buộc CV, bài kiểm tra đầu vào hoặc hội thoại dài trước khi nhận trợ giúp.

### 1.2 Ba chế độ của cùng Companion

| Chế độ | Trách nhiệm | Kỹ thuật chính |
|---|---|---|
| **Navigator** | Giữ mục tiêu/thời gian, chọn bước tiếp theo và đề xuất plan diff | LLM chọn bước/tool; mapping mục tiêu, graph-aware retrieval, kiểm ràng buộc bằng rule |
| **Coach** | Tương tác trực tiếp, chọn câu hỏi/bài/hint, điều chỉnh theo câu trả lời | Teach-back, rubric, counterexample, progressive hints, trạng thái phiên |
| **Researcher** | Tìm căn cứ phục vụ câu hỏi đang học | Exact-context retrieval/RAG, tìm–đọc–đối chiếu lặp có giới hạn, kiểm nguồn/phiên bản |

Ba chế độ dùng cùng trạng thái mục tiêu và quan sát; chỉ nạp context/tools cần thiết. Chúng không phải ba agent và không nhất thiết chạy theo thứ tự. Companion vẫn giữ chế độ Researcher khi có agent thứ hai; không tách Researcher mặc định.

### 1.3 Các chức năng độc lập vẫn giữ

**CV/JD mapping và luyện phỏng vấn text dùng được độc lập.** CV/JD trả kỹ năng/yêu cầu có dấu vết, phần chưa rõ và mục tiêu gợi ý. Phỏng vấn trả nhận xét luyện tập theo rubric, không điểm tuyển dụng. Learner có thể chọn chuyển kết quả sang Companion, nhưng Companion, Practice Designer và việc tích hợp hai agent không chờ hai chức năng này.

Bản tin thay đổi kiến thức vẫn là workflow tùy chọn từ nguồn được phép. Creator/Admin tiếp tục cung cấp, rà soát và xuất bản nguồn/tài nguyên; chưa thêm một nhánh Creator AI vào phạm vi.

## 2. Bốn tài liệu nền và phần kế thừa

Không có metadata tệp đính kèm trong phiên. Theo chỉ dẫn tìm trong `docs/`, `tasks/`, bốn nguồn sát yêu cầu nhất được chọn để đối chiếu:

| Tài liệu | Vai trò trong đề xuất |
|---|---|
| [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) | Authority hiện hành: roadmap-centric, canonical Items, tự chủ người học, nền R1–R7 và gate R8–R9 |
| [AI & Agent Vision Proposal](AI-AGENT-VISION-PROPOSAL.md) | Kế thừa định vị Personal Learning Companion, 12 capability, ranh giới AI/workflow/agent và bằng chứng nghiên cứu trước |
| [Detailed Implementation Plan 15/10](../superpowers/plans/2026-10-15-nexedu-ai-agent-master-plan.md) | Tham khảo dependency và các giới hạn; không dùng mức chi tiết triển khai hoặc lựa chọn một coordinator làm quyết định đã chốt |
| [Work Session Checkpoint](../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md) | Kế thừa trạng thái R1–R7 theo checkpoint mới, không dùng các đoạn pause/open cũ để yêu cầu làm lại |

**Nền được giữ:** R1 cung cấp tri thức/quan hệ/nguồn; R2 cung cấp khám phá và đọc; R3 cung cấp tiến độ, ghi chú, resume; R4 cung cấp My Roadmap; R5 cung cấp tài nguyên Creator và quyền truy cập; R6–R7 cung cấp hành trình thống nhất và nền trải nghiệm đã được báo cáo nghiệm thu kỹ thuật.

Master/checkpoint ngày 13/10 ghi public catalog **20 PREVIEW**, dù báo cáo R7 trước đó từng ghi 20 SUPPORTED. Đề xuất này không nâng coverage hoặc tái nghiệm thu runtime. H1 original backup/provenance còn pending, SePay thật deferred và **HUMAN VALIDATION PENDING** giữ nguyên.

**Hướng đã được user làm rõ trong lượt này:** kiến trúc đích là multi-agent, tối đa hai agent; xây Companion trước rồi phát triển agent thứ hai và tích hợp. Khuyến nghị một agent làm kiến trúc đích ở bản trước không còn áp dụng. Các bài học về giữ ngữ cảnh, tránh bàn giao thừa và so sánh với một agent vẫn được giữ.

## 3. Nghiên cứu dùng để chọn agent thứ hai

Nguồn công khai được đọc trong phiên ngày **16/10/2026**. Lượt này đọc thêm nghiên cứu về sinh bài tập lập trình và đọc lại phần thiết kế tutor của Scientific Reports. Các nguồn chứng minh những khía cạnh khác nhau; chưa có nghiên cứu nào dưới đây chứng minh cặp agent đề xuất hiệu quả hơn trên NexEdu.

| Nguồn và phạm vi bằng chứng | Điều rút ra cho sản phẩm | Giới hạn |
|---|---|---|
| [IES/WWC — Organizing Instruction and Study to Improve Student Learning](https://ies.ed.gov/ncee/wwc/PracticeGuide/1), 2007 | Học cách quãng, xen kẽ ví dụ với giải bài, truy hồi và giải thích sâu hỗ trợ hướng hiểu–luyện–ôn | Không quyết định số agent hoặc chứng minh learner NexEdu tiến bộ |
| [Sarsa, Denny, Hellas, Leinonen — Automatic Generation of Programming Exercises and Code Explanations](https://arxiv.org/html/2206.11861v2), ICER 2022; đọc Results/Discussion/Conclusion | Việc tạo/điều chỉnh bài theo khái niệm và bối cảnh có tiềm năng; bài và lời giải cần được đối chiếu, không giao nguyên nội dung sinh ra cho learner | Mô hình và bài lập trình nhập môn của nghiên cứu cũ; không đo agent tự chủ hoặc lợi ích hai agent. Báo cáo nêu đề thiếu điều kiện, lời giải/test không khớp; không chuyển tỷ lệ trong nghiên cứu thành chất lượng NexEdu |
| [Scientific Reports — AI tutoring… an RCT](https://www.nature.com/articles/s41598-025-97652-6), 2025 | Tutor được cấu trúc hoạt động rõ và cung cấp lời giải đã chuẩn bị; tác giả không dựa riêng vào model để tự sinh đáp án. Củng cố việc phân biệt chuẩn bị bài với hướng dẫn tương tác | N=194 trong một học phần vật lý, không phải lập trình/multi-agent. Cấu trúc do workflow cũng có thể đáp ứng; nghiên cứu không chứng minh phải tách agent |
| [Google — NotebookLM student features](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-student-features/), 2025 | Q&A, quiz/flashcard và giải thích dẫn nguồn đã là năng lực nền; cần gắn chúng với công việc học thực tế | Mô tả sản phẩm, không phải bằng chứng hiệu quả hoặc lý do thêm agent |
| [Anthropic — Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), 2024 | Chỉ gọi agent khi model tự chọn bước/tool theo kết quả; generate–verify cố định vẫn là workflow | Dùng cho nguyên tắc, không chọn SDK/model theo ví dụ cũ |
| [Anthropic — Multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system), 2025 | Context và nhiệm vụ đủ độc lập có thể là cơ sở phân việc; phải tính overhead và lỗi phối hợp | Nghiên cứu nhiều hướng độc lập khác tutoring nối tiếp; không chuyển gain/chi phí của tác giả sang NexEdu |

**Kết luận nghiên cứu:** có lý do sản phẩm để đầu tư bài luyện phù hợp, có căn cứ và phản hồi tốt. Việc giao phần chuẩn bị bài cho một agent riêng là **giả thuyết kiến trúc của đề xuất này**, không phải kết luận có sẵn từ các bài báo.

## 4. Chọn agent thứ hai từ các nhóm chức năng hiện có

Không chọn bằng cách đếm hai tên vai. Tiêu chí là nhiệm vụ có mục tiêu/đầu ra riêng, có thể tự xử lý trong phạm vi giới hạn, phối hợp hữu ích với Companion và không mở thêm một sản phẩm khác.

| Ứng viên từ phạm vi hiện có | Giá trị và lý do cân nhắc | Hạn chế / disposition đề xuất |
|---|---|---|
| **Researcher riêng** — tra nguồn, phiên bản, chuyển stack | Tách việc đọc nguồn dài; trả gói bằng chứng | Khả thi nhưng không mặc định ưu tiên: nhiều câu hỏi có thể dùng retrieval/workflow hoặc Researcher mode; cần workload nghiên cứu độc lập đủ lớn |
| **Career Advisor** — CV/JD, phỏng vấn, mục tiêu học | Nối yêu cầu nghề nghiệp với chuẩn bị kiến thức | Extraction/mapping/phỏng vấn cơ bản là workflow; planning đã thuộc Companion. Tách dễ trùng vai và làm trải nghiệm nghiêng sang CV/JD |
| **Review/Memory Agent** — quay lại học, ôn, nhắc | Giữ continuity | Lịch, resume, lưu/xóa memory phần lớn xác định; chọn hoạt động ôn đã thuộc Coach. Chưa có nhiệm vụ độc lập đủ rõ |
| **Verifier Agent** — kiểm câu trả lời/nguồn | Có thể hỗ trợ phát hiện lỗi | Một lần chấm/rà output là feature/workflow; cùng model đồng ý không tạo truth. Kiểm quyền và chất lượng không được giao toàn bộ cho agent này |
| **Practice Designer** — chuẩn bị bài transfer/debugging và diễn tập thiết kế | Tạo đầu ra riêng là gói luyện đáp ứng mục tiêu/ràng buộc; tìm–chọn–điều chỉnh bài có thể diễn ra tách khỏi hội thoại hướng dẫn | **Ứng viên đề xuất.** Cần chứng minh hơn workflow chọn bài hoặc Companion tự chuẩn bị; phải kiểm nguồn/rubric và tránh mở thành hệ assessment/publish mới |

Practice Designer là **cách xử lý và ranh giới agent mới được đề xuất** cho phần chuẩn bị hoạt động trong C03 (transfer/debugging), C10 (troubleshooting) và C12 (design rehearsal), có thể phục vụ ôn C04; chưa phải năng lực đã triển khai. Phạm vi giữ ở tìm/chọn bài, tình huống và biến thể đã được duyệt, tổ chức gợi ý/rubric đi kèm; C10 vẫn là hỗ trợ snippet/log có giới hạn, C12 vẫn là diễn tập thiết kế. Không tự ghép hoặc sáng tác bài mới, tạo coding sandbox, engine chấm điểm hay chương trình học thứ hai. Ngân hàng bài và biến thể phù hợp là điều kiện cần kiểm tra, không được suy ra là đã có từ danh sách capability.

## 5. Agent thứ hai đề xuất: Practice Designer

### 5.1 Nhiệm vụ và giá trị người dùng

**Vấn đề:** người học cần một tình huống khác đủ gần với chỗ vướng để luyện, nhưng không chỉ thay tên biến hoặc yêu cầu kiến thức chưa học. Một bài chung chung hay thiếu điều kiện có thể khiến họ luyện sai điều.

**Nhiệm vụ giao:** “Chuẩn bị một bài luyện khoảng 15 phút để phân biệt hai khái niệm này; learner đã biết phần A, chưa học phần B, đã xem ví dụ X. Dùng nguồn/bài được phép, tránh lặp lại X và giữ rõ các giả định.”

**Đầu ra:** một gói luyện nhỏ gồm đề bài/tình huống, mục tiêu, điều kiện và kiến thức đầu vào, nguồn, gợi ý từng mức, tiêu chí phản hồi và biến thể tiếp theo nếu cần. Companion dùng phần phù hợp để hướng dẫn. Người học nhận bài để làm và feedback theo tiến trình; không bị lộ lời giải ngay từ đầu. Gợi ý/lời giải luyện tập chỉ mở theo chế độ learner chọn; không truy cập đáp án assessment chính thức.

“Gói luyện” là đầu ra của nhiệm vụ đang học, không tự trở thành tài nguyên canonical hoặc được publish. Mục tiêu/thời lượng là phạm vi thiết kế, không cam kết thời gian thành thạo.

### 5.2 Vòng xử lý riêng nằm ở đâu?

Practice Designer nhận **mục tiêu luyện và ràng buộc**, không nhận lệnh cố định “generate rồi verify”. Trong nhiệm vụ được giao, agent có thể:

1. Chọn tìm bài đã có, đọc nguồn hoặc hỏi lại ràng buộc còn thiếu.
2. So sánh các bài ứng viên theo mục tiêu, prerequisite, bối cảnh đã thấy và thời lượng dự kiến.
3. Chọn bài hoặc biến thể đã được duyệt, chỉ chỉnh tham số/cách trình bày được cho phép mà không đổi ngữ nghĩa, hoặc bỏ ứng viên. Không tự ghép các bài thành bài mới.
4. Đối chiếu đề–giả định–gợi ý–rubric–nguồn. Nếu thiếu căn cứ, agent quyết định tìm thêm nguồn, chọn ứng viên khác hoặc yêu cầu Companion làm rõ/thu hẹp yêu cầu; không tự sửa điều kiện nội dung để làm bài có vẻ hợp lệ.
5. Trả gói đủ điều kiện, hoặc báo chưa đáp ứng và đề xuất bài sẵn có gần nhất; dừng theo thời gian/ngân sách.

Ví dụ, một ứng viên đòi hỏi locking learner chưa học: Designer có thể bỏ nó và tìm bài trace đơn giản hơn. Nếu bài mới phụ thuộc hành vi database chưa biết phiên bản, nó có thể hỏi lại hoặc chọn mô hình giả định đã có căn cứ, thay vì bịa hành vi thực tế. Các nhánh này phụ thuộc kết quả đọc/tìm/kiểm tra, không phải bắt buộc mọi lượt đi qua cùng chuỗi.

**Trạng thái riêng trong nhiệm vụ được giao:** yêu cầu luyện, các ứng viên đã xem, nguồn/điều kiện, lý do loại, phần còn thiếu và bản gói đang chuẩn bị. Chưa giả định có hạ tầng Designer hoặc bộ nhớ dài hạn sẵn có. Companion giữ câu trả lời, mục tiêu và quyết định học của learner. Ranh giới này tách công việc chuẩn bị học liệu khỏi tương tác sư phạm, không tách planning khỏi coaching.

### 5.3 Kỹ thuật chính và lý do cân nhắc agent

| Thành phần | Kỹ thuật dự kiến | Giới hạn |
|---|---|---|
| Tìm bài/nguồn phù hợp | Retrieval trên bài/rubric/nguồn được thẩm định, mapping Item/outcome và quan hệ prerequisite | Có source URL chưa đủ chứng minh bài đúng hoặc có quyền xử lý |
| Chọn hoạt động và biến thể đã duyệt | LLM chọn tool/hướng tiếp theo, đối chiếu ràng buộc, structured output | Chỉ điều chỉnh tham số/cách trình bày được phép; không tự sáng tác bài để lấp coverage |
| Đối chiếu chất lượng | Rule kiểm references/ràng buộc rõ; đối chiếu nguồn và rubric; LLM critique chỉ hỗ trợ | Schema hợp lệ hoặc hai agent đồng ý không chứng minh đúng về ngữ nghĩa |
| Phối hợp | Nhiệm vụ/đầu ra có cấu trúc, context tối thiểu, trạng thái riêng, vòng sửa có giới hạn | Không cần framework hoặc service mới chỉ vì có hai vai logic |

**Feature/workflow vẫn đủ** nếu lọc metadata hoặc đổi tham số trong một template đã đáp ứng yêu cầu. Vòng agent riêng được đề xuất khi phải đọc và đối chiếu nhiều ứng viên với một khó khăn diễn đạt tự do, phát hiện điều kiện không phù hợp, rồi tự chọn tìm tiếp, hỏi lại hay dừng. Việc chỉ chọn một bài qua retrieval cố định không đủ để gọi là agent. Nhu cầu vòng thích ứng này trên nội dung NexEdu vẫn cần kiểm chứng.

**Lý do tách khỏi Companion:** chuẩn bị gói luyện là công việc có thể có trạng thái và thời lượng riêng, nhận brief gọn và trả artifact rõ; Companion vẫn tập trung vào tương tác đang diễn ra. Đây là ranh giới khả thi hơn việc tách Navigator khỏi Coach vì không phải chuyển toàn bộ chi tiết sư phạm qua lại ở mỗi lượt.

Lý do này chưa chứng minh agent riêng là bắt buộc về kỹ thuật. Một Companion có cùng tools hoặc workflow mạnh vẫn có thể làm việc đó. Mục tiêu hai-agent do user yêu cầu; Practice Designer là ứng viên để kiểm chứng giá trị bên trong mục tiêu đó, không phải feature được đổi nhãn để đủ số lượng.

### 5.4 Chất lượng và giới hạn nội dung

Chỉ dùng bài/rubric và biến thể trong phạm vi đã được thẩm định. Nếu yêu cầu cần bài mới hoặc điều chỉnh vượt phạm vi đó, Designer báo chưa đáp ứng; không tự mở luồng sáng tác học liệu. Gói thiếu căn cứ giữ là **nháp/chưa đủ điều kiện**, Companion dùng bài đã kiểm chứng hoặc báo giới hạn. “Tự kiểm lại” của Designer không cấp quyền xuất bản hoặc tự xác nhận chất lượng.

Việc có ngân hàng bài/nguồn đủ tốt là dependency thật, chưa được xác nhận mới trong phiên này. Chưa thiết kế cơ chế thẩm định chi tiết; audit/plan sau phải làm rõ theo phạm vi bài. Không tự sinh cả bài, đáp án và tiêu chuẩn đánh giá rồi dùng sự nhất quán nội bộ làm bằng chứng đúng.

Designer không đọc toàn bộ hồ sơ/CV/chat, không chấm learner, không ghi mastery/progress/plan/memory, không thực thi code hoặc sửa repo. Nó chuẩn bị hoạt động; **Companion quyết định dùng hoạt động nào và khi nào**, dựa trên nhu cầu learner. Phản hồi luyện tập của Companion vẫn không phải grading chính thức.

## 6. Kiến trúc logic đích: hai agent, một trải nghiệm

| Vai | Sở hữu nhiệm vụ gì? | Trao đổi với bên kia |
|---|---|---|
| **Learning Companion** | Mục tiêu, tương tác học, quan sát có độ không chắc chắn, nghiên cứu phục vụ câu hỏi và đề xuất kế hoạch | Giao yêu cầu luyện tối thiểu; nhận gói/giới hạn; yêu cầu chỉnh nếu không còn phù hợp |
| **Practice Designer** | Tìm/chọn/điều chỉnh và đối chiếu gói luyện theo brief | Trả đề bài, hints/rubric, nguồn/giả định, mức phù hợp và phần chưa đáp ứng; không tự thay learner state |

Không có supervisor, reviewer hay Researcher agent thứ ba ẩn phía sau. Tools, rule validators, scheduler và AI features/workflows dùng chung không được tính thành agent. Hai vai có thể dùng cùng model; chưa chọn model/provider hoặc vị trí triển khai.

```mermaid
flowchart TD
    U["Người học trong Roadmap / Item / My Roadmap"] <--> UI["Một trải nghiệm Learning Companion"]
    UI <--> FW["Features / workflows cho tác vụ rõ"]
    UI <--> C["Agent 1: Learning Companion\nNavigator / Coach / Researcher"]
    C -->|"Mục tiêu luyện, ràng buộc, context tối thiểu"| D["Agent 2: Practice Designer\nTự tìm, chọn, điều chỉnh, đối chiếu"]
    D -->|"Gói luyện, căn cứ, giới hạn / yêu cầu làm rõ"| C
    C <--> G["Công cụ và kiểm soát xác định\nQuyền, nguồn, chất lượng, ngân sách, hủy"]
    D <--> G
    FW <--> G
    G <-->|"Đọc đúng quyền"| K["R1–R7 và nguồn/bài/rubric được phép"]
    G -->|"Plan / memory: chỉ sau learner xác nhận"| A["Nghiệp vụ xác định áp dụng và phục hồi"]
```

Companion giao việc theo nhu cầu, không gọi Designer cho mọi câu hỏi. Khi chuẩn bị bài có thể độc lập với phần learner đang ôn, hai bên chạy song song. Nếu bài cần câu trả lời mới hoặc nguồn chưa đủ thì phải chờ; sơ đồ hai agent không bảo đảm giảm latency.

Nếu learner đổi mục tiêu, Companion đối chiếu lại gói với yêu cầu mới, hủy/bỏ kết quả cũ hoặc giao lại có giới hạn. Nếu Designer lỗi/chậm/chưa đủ căn cứ, Companion tiếp tục bằng nội dung/bài sẵn có, hoặc báo rõ phần đang thiếu; không âm thầm trình nháp thành bài đã kiểm chứng.

[Sơ đồ HTML ba agent trước đây](../../.archify/architecture-nexedu-ai-20261016-130000/nexedu-ai.html) chỉ là phương án lịch sử, không phải kiến trúc đích. Mermaid tại đây là bức tranh hiện được đề xuất.

### Ranh giới sản phẩm được giữ

- Core R1–R7 vẫn dùng khi AI tắt/lỗi; không bắt mua Premium để dùng nguồn học cốt lõi.
- AI không quyết định official grading, mastery, publish, payment, entitlement hoặc certificate.
- Plan/memory bền vững cần learner xem/sửa/xác nhận; không mất lịch sử học khi phục hồi.
- Tách canonical knowledge, self-report, quan sát AI và evidence chính thức; tick/CV không chứng minh mastery.
- Nguồn ngoài và kết quả tool không được đổi quyền; lọc dữ liệu, kiểm quyền, giới hạn vòng/ngân sách và hủy do hệ thống xác định.
- Hai agent đồng ý không là chứng minh đúng; thiếu nguồn giữ là thiếu, không promote PREVIEW hoặc publish bài do agent chuẩn bị.

## 7. Hành trình minh họa có cả hai agent

**Lan biết Java/CRUD, đang vướng transaction và muốn dành 30 phút để hiểu rồi thử một tình huống khác.** Đây là kịch bản thiết kế, chưa phải test, learner thật hoặc kết quả về một database cụ thể.

| Bước | Companion nhận/làm gì? | Practice Designer nhận/làm gì? | Kết quả thay đổi hành trình thế nào? |
|---|---|---|---|
| **1. Giao mục tiêu** | Lan yêu cầu “giúp tôi hiểu chỗ sai và luyện một tình huống mới”. Companion hỏi/đọc ngữ cảnh, chọn câu teach-back | Chưa có việc | Giữ một điểm vào; không cần CV/JD hoặc bài phỏng vấn |
| **2. Làm rõ chỗ vướng** | Giả sử Lan đồng nhất all-or-nothing với việc hai thao tác không ảnh hưởng nhau. Companion kiểm tra giả thuyết và ghi rõ mức gợi ý đã dùng | Nhận brief: luyện phân biệt atomicity/isolation, chưa học locking, khoảng 15 phút, tránh lặp ví dụ vừa xem; đây là giả thuyết, không nhãn mastery | Yêu cầu luyện đi theo khó khăn cụ thể thay vì “tạo một bài SQL” |
| **3. Chuẩn bị độc lập** | Companion ôn định nghĩa/nguồn đã đủ căn cứ trong lúc Lan tự giải thích lại | Tìm bài ứng viên; loại bài cần locking; phát hiện một bài thiếu điều kiện về thứ tự thao tác, nên chọn tình huống trace đã có giả định/rubric rõ và điều chỉnh trong phạm vi cho phép | Gói luyện phù hợp prerequisite và giảm khả năng learner phải đoán điều đề bỏ sót. Đây là đầu ra giả định, chưa chứng minh chất lượng |
| **4. Bàn giao gói** | Nhận đề, mục tiêu, giả định, hints, rubric, nguồn và giới hạn; kiểm lại với mục tiêu/thời gian hiện tại rồi trình phần đề cho Lan | Trả gói và lý do phù hợp; nếu chưa đủ căn cứ thì báo thiếu thay vì gửi bài như đã đạt | Companion có artifact để dùng, không phải vừa đọc mọi ứng viên vừa điều khiển hội thoại |
| **5. Điều chỉnh từ phản hồi** | Lan có thể vẫn cần gợi ý. Companion quyết định luyện lại phần nào; chỉ giao thêm nếu cần biến thể khác và còn thời gian | Nhận yêu cầu hẹp, như giảm một yếu tố gây nhiễu nhưng giữ mục tiêu phân biệt; tìm biến thể đã duyệt hoặc bài khác đáp ứng, không có thì báo thiếu | Kết quả bàn giao làm đổi hoạt động tiếp theo; không chỉ ghép hai câu trả lời |
| **6. Khép phiên** | Trả recap: đã thử gì, dùng trợ giúp nào, điều còn chưa rõ; đề xuất mục ôn/plan diff để Lan chọn lưu | Hoàn tất nhiệm vụ chuẩn bị; không ghi vào hồ sơ năng lực | Lan có bài đã tự làm, phản hồi và bước học tiếp. Companion giữ quyền điều phối xuyên suốt |

**Giá trị phối hợp dự kiến:** learner có bài sát khó khăn hơn trong khi giữ một hội thoại liên tục; Companion nhận artifact có điều kiện/nguồn rõ để quyết định hoạt động. Việc tìm/chọn/điều chỉnh bài có thể tách khỏi lúc learner đang làm một hoạt động đã đủ nguồn.

Nếu learner đổi mục tiêu ngay khi bài đang chuẩn bị, gói cũ có thể bị bỏ; đây là chi phí phối hợp cần đo. Nếu không có việc độc lập để tiếp tục, learner vẫn phải chờ, có thể lâu hơn so với một Companion làm toàn bộ.

## 8. So sánh với Companion làm toàn bộ và mức bằng chứng

**Companion với cùng tools có thể thực hiện toàn bộ hành trình.** Khác biệt đề xuất là vòng chuẩn bị bài có trạng thái/mục tiêu riêng và bàn giao artifact, không phải quyền/công cụ mà một agent không được phép có.

| Tiêu chí | Companion làm toàn bộ | Companion + Practice Designer | Mức chắc chắn |
|---|---|---|---|
| Giá trị learner | Có thể giải thích, chọn/điều chỉnh bài, hướng dẫn và lập kế hoạch | Kỳ vọng bài phù hợp hơn với brief và ít gián đoạn hội thoại | Giả thuyết; cần so cùng đầu ra, không lấy số agent làm chất lượng |
| Ngữ cảnh | Giữ learner context liền mạch nhưng phải chứa cả ứng viên bài/nguồn | Companion giữ tương tác; Designer chỉ nhận ràng buộc cần thiết | Ranh giới là thiết kế; giảm nhiễu hay mất điều kiện trong brief cần đo |
| Chất lượng bài | Có thể dùng cùng nguồn/rubric và kiểm tra; một agent không mặc nhiên kém hơn | Vòng chuẩn bị chuyên biệt có thể tìm phương án kỹ hơn | Chưa có bằng chứng hai agent tốt hơn; không lấy self-critique làm gold |
| Song song/độ trễ | Tools/workflow song song vẫn có thể dùng; một vòng điều khiển xử lý tác vụ thích ứng | Có thể chuẩn bị bài trong lúc learner đang ôn phần độc lập | Chỉ lợi khi có việc độc lập thật; phát sinh thời gian giao việc/hợp nhất |
| Lỗi bàn giao | Không có lỗi liên-agent, nhưng vẫn có lỗi state/tóm tắt | Có thể mất prerequisite, thời gian, mức gợi ý hoặc dùng bài đã cũ | Rủi ro kiến trúc nhận diện được, chưa có tỷ lệ NexEdu |
| Chi phí | Ít overhead điều phối; context dài vẫn có thể đắt | Thêm brief/context/đối chiếu và gói bị bỏ; context riêng có thể bù một phần | Chưa có dự toán đo; tính toàn nhiệm vụ, kể cả retry/hủy |
| Bảo trì | Phải quản lý modes, tools và context | Thêm vòng đời nhiệm vụ bài luyện, bàn giao, hủy/fallback và đồng bộ yêu cầu | Độ phức tạp tăng về cấu trúc; mức chi phí thực chưa biết |

**Căn cứ đã có:** phạm vi C03/C10/C12 trong tài liệu nền; nghiên cứu cho thấy bài luyện có cấu trúc và nguồn/lời giải chuẩn bị có giá trị, và nội dung sinh tự động có lỗi cần kiểm. Hai agent có mục tiêu/task state và ranh giới output khác nhau là đặc tính của thiết kế được đề xuất.

**Chưa có bằng chứng:** mức phù hợp bài, hiệu quả học, tốc độ, chi phí, tỷ lệ lỗi và ưu thế của cặp agent trên NexEdu. Những kết quả đó không được suy từ nghiên cứu dùng model cũ, một học phần khác hoặc multi-agent research của nhà cung cấp.

So sánh sau này cần cùng nhiệm vụ, model, nguồn/bài/rubric, tools, quyền và tổng ngân sách: Companion một mình; Companion + workflow chuẩn bị bài; Companion + Designer agent. Nếu chỉ chuỗi generate–verify cố định là đủ thì phải gọi đúng là workflow; chưa được claim đích multi-agent đã đạt. Nếu ứng viên không tạo giá trị, trình lại lựa chọn agent thứ hai trong giới hạn hai agent, không tự đổi đích thành một agent hoặc thêm agent thứ ba.

## 9. Các phase lớn: Companion trước, agent thứ hai và tích hợp sau

Các nhãn A–E mô tả dependency trong bản đề xuất, chưa mở phase hoặc thay số R trong Master chính thức.

| Phase | Kết quả sản phẩm | Phụ thuộc / điều kiện lớn |
|---|---|---|
| **A — Nền nội dung, quyền và đánh giá** | Phạm vi Item/nguồn đủ tin cậy, privacy và fallback; biết phần nào chưa có bài/rubric phù hợp | Kế thừa R1–R7. Không suy coverage từ số lượng; giữ PREVIEW và giới hạn thật |
| **B — Companion hữu ích với features/workflows** | Hỏi tại Item, teach-back, luyện bài sẵn có, goal-to-plan có xác nhận và resume | Sau A; chất lượng nguồn/feedback và hành vi ghi có kiểm soát |
| **C — Companion Agent với ba chế độ** | Navigator–Coach–Researcher tự chọn bước theo phản hồi trong một phiên có giới hạn; learner đã dùng được hành trình riêng | Dựa trên công cụ/workflow ở B. Memory dài hạn không bắt buộc cho task theo phiên; đây là sản phẩm trung gian, không phải hoàn tất đích hai agent |
| **D — Practice Designer Agent** | Có vòng tìm/chọn/đối chiếu hoạt động và biến thể đã duyệt, gói luyện/giới hạn rõ; chứng minh bản chất agent và so với workflow chuẩn bị bài | Sau Companion và phạm vi bài/rubric được thẩm định. Không mở chức năng sáng tác bài mới hay chấm điểm chính thức |
| **E — Tích hợp hai agent** | Giao nhiệm vụ, trả gói, dùng/sửa/bỏ gói, hủy/fallback và tiếp tục học trong một trải nghiệm | Sau C/D; kiểm giá trị đầu ra, lỗi bàn giao, chất lượng nội dung, tổng cost/latency và quyền. Đích tối đa hai agent, không có supervisor thứ ba |

Có thể chuẩn bị nội dung/bài/rubric từ A, nhưng tiến trình sản phẩm là **Companion trước, agent thứ hai sau, rồi tích hợp**. Features/workflows đơn giản giữ nguyên khi đã đủ dùng; hệ hai agent không buộc cả hai chạy mỗi lượt.

**CV/JD và phỏng vấn là các nhánh độc lập.** Chúng phát triển khi chính sách dữ liệu hoặc question/rubric tương ứng sẵn sàng; không chặn C/D/E và không phải chờ hai agent mới dùng được. Kết nối kết quả với Companion là tùy chọn. Bản tin thay đổi kiến thức cũng không là điều kiện hoàn thành mạch chính.

### Xem lại R8–R9

- **R8:** giữ nền grounded assistance, nguồn/quyền/evaluation; đề xuất mở lời hứa sang hiểu–luyện ở A/B.
- **R9:** kế thừa personal planning có xác nhận, phát triển Companion ba chế độ ở C; không tách Navigator khỏi Coach.
- **Đích sau Companion:** D/E thể hiện agent thứ hai và tích hợp ngay trong bức tranh tổng thể. Đây là scope đề xuất cần chốt, không tự coi đã nằm trong R8/R9 cũ hoặc tự đặt số R mới.

Giữ các mức tối thiểu R8/R9 hiện hành cho phạm vi tương ứng: ≥60 ca grounded help, citation validity 100%, correctness/grounding ≥90% với câu trả lời được, từ chối/nêu thiếu căn cứ ≥95% với câu thiếu nguồn; ≥40 tình huống planning cùng kiểm references/quyền/xác nhận/phục hồi. Timeout, budget, fallback và zero unauthorized actions vẫn giữ theo Master. Tiêu chí riêng về chất lượng bài và phối hợp sẽ được xác định trong audit/plan sau, không lấy gate Q&A thay cho gate Designer.

## 10. Phần cần góp ý trước khi chốt

**Điều user đã làm rõ:** đích multi-agent tối đa hai agent; Companion có thể xây trước; CV/JD/phỏng vấn độc lập; chưa audit code hoặc chia task.

**Điều bản này đề xuất để góp ý:** Companion phục vụ các công việc ở §1; agent thứ hai là Practice Designer với phạm vi chuẩn bị hoạt động C03/C10/C12; Companion vẫn giữ coaching, planning và nghiên cứu phục vụ hội thoại. Nếu phù hợp mới chuyển sang chốt Master và audit/plan riêng; chưa sửa authority chính thức.

Chưa audit code, kiểm runtime, chọn service/framework/model, thiết kế schema/API/prompt hoặc chia task nhỏ. Nghiên cứu tài liệu và nguồn công khai không chứng minh chất lượng corpus/bài hiện tại. Không thêm tính năng ngoài nhóm đã có; gói luyện là cách tổ chức đầu ra của chức năng luyện tập.

**HUMAN VALIDATION PENDING:** usefulness, learning gains, retention và WTP chưa được chứng minh. Technical fixtures/Agent review chỉ kiểm hành vi kỹ thuật; không yêu cầu tuyển người để hoàn thành development scope.

Rủi ro chính là bài luyện có vẻ hợp lý nhưng sai/thiếu điều kiện, brief mất ngữ cảnh và chi phí/độ trễ tăng. Hai agent là hướng đích được yêu cầu; tính phù hợp của Practice Designer và lợi ích phối hợp vẫn là giả thuyết phải kiểm chứng.
