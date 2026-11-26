# NexEdu — Đánh giá chất lượng sáu model LLM

> Quyết định BO mới nhất và kiểm tra tài khoản ngày 26/11/2026 ở [§12](#12-gemini-hydrogen-và-groq-free-tier-2026-11-26). Các xếp hạng trước đó giữ vai trò bằng chứng lịch sử.

Ngày đánh giá: **2026-11-04**. Phạm vi: research API trực tiếp, Free Tier, dữ liệu tổng hợp không nhạy cảm. **Có phản hồi hợp lệ; chưa đủ dữ liệu xếp hạng toàn bộ sáu model hoặc chốt routing.**

**Cập nhật quyết định PO — 2026-11-04:** PO đã chọn **Model Routing Strategy v1 về kiến trúc** tại §10. Nhận định chưa chốt routing ở vòng nghiên cứu và các candidate trong §1/§8 là lịch sử thực nghiệm, không thay thế quyết định này. Strategy v1 **chưa được implementation hoặc technical acceptance**; không đồng nghĩa bốn model đã qualified và không tự authorize triển khai A3.

## 1. Kết luận có ích cho PO

- **Main candidate: Gemini 3.5 Flash-Lite** cho quyết định Operator và hội thoại ngắn: đúng tool 8/8, arguments hợp lệ 8/8 trong bộ mẫu này; có quota lịch sử phù hợp hơn 3.8. Đây là candidate cần qualification tiếp, không phải production acceptance.
- **Secondary candidate: Gemini 3.6 Flash**: cùng bộ Operator, median 1.675 giây so với 6.201 giây của 3.5; đúng tool 6/8. Cần giải quyết độ ổn định clarify/recovery và xác minh quota trước khi cân nhắc fallback. Không có bằng chứng nó reasoning tốt hơn 3.8.
- **Gemma 26B A4B** đã chứng minh text và native Function Calling hoạt động ở endpoint thật. Tuy nhiên, câu chào bị lặp, trộn ngôn ngữ và vượt giới hạn 1.000 ký tự, tiếp theo gặp 500. Chưa nên chọn Main/Secondary từ mẫu này.
- **3.1 Flash-Lite, 3.8 Flash, Gemma 31B: NOT EVALUATED về chất lượng** do text probe gặp 503/500; không chấm điểm thấp và không suy ra không hỗ trợ Function Calling.

Single Model với 3.5 là phương án ứng viên đơn giản nhất được dữ liệu hiện tại hỗ trợ. Dual Model 3.5 + 3.6 chỉ đáng cân nhắc nếu quota/bucket và recovery được xác minh; Multi-Model chưa đủ bằng chứng lợi ích. Không sửa hoặc triển khai Question Routing.

## 2. Sửa vòng trước và ranh giới API compatibility

Vòng trước có 12 generateContent requests: sáu request đầu HTTP 400 vì gửi `additionalProperties` vào `functionDeclarations[].parameters`. Schema được chiếu từ Zod là JSON Schema rộng hơn subset của trường Schema đó. API từ chối trước inference, nên không phản ánh chất lượng model.

Sáu request sau đổi sang `parametersJsonSchema`, bỏ thinking override: 3.1 và 3.8 trả 503, 3.5/3.6/Gemma31 trả 400, Gemma26 trả 500. Vòng trước chỉ lưu status cho các lỗi này, thiếu message của ba lỗi 400; **không thể quy nguyên nhân chính xác** cho chúng, cũng không thể nói thinking hay tool support đã được xác minh. Không replay các request cũ. Báo cáo cũ còn bị mất dấu do PowerShell pipe encoding; phần diễn giải đã được viết lại UTF-8. Giữ bảng lịch sử dưới đây thay cho bản diễn giải lỗi encoding, không thay đổi kết quả cũ.

| Model | Lượt cũ 1: HTTP / ms | Lượt cũ 2: HTTP / ms |
|---|---|---|
| 3.1 Flash-Lite | 400 / 542 | 503 / 7190 |
| 3.5 Flash-Lite | 400 / 84 | 400 / 884 |
| 3.6 Flash | 400 / 72 | 400 / 1450 |
| 3.8 Flash | 400 / 64 | 503 / 41997 |
| Gemma 31B | 400 / 68 | 400 / 1398 |
| Gemma 26B A4B | 400 / 66 | 500 / 1420 |

Payload mới dùng `v1beta/models/{id}:generateContent`, `x-goog-api-key` chỉ trong memory. Text probe không tool/system/thinking override, cap 1.000 token để kiểm tra transport trước. Sau HTTP 200 mới thử tools với nguyên OPERATOR_SYSTEM_PROMPT, tool names/descriptions/properties/required/enums và validation Zod hiện hữu.

Ở **payload nghiên cứu**, bỏ đệ quy các keyword `additionalProperties`, `minLength`, `maxLength`, `pattern`, `minItems`, `maxItems` khỏi trường `parameters`; validation đầy đủ vẫn chạy offline bằng `parseOperatorProviderCall`. Không nới contract nhận kết quả: response chỉ hợp lệ nếu parser trả decision khác undefined. Điều này làm schema trên wire kém chặt hơn; không được gọi là toàn bộ constraint đã được API enforce. Gemma câu chào chính là ví dụ tool name đúng nhưng contract sai. Không sửa adapter NexEdu.

Gemini 3.5/3.6 dùng `thinkingLevel: MINIMAL`, cap 2.000; cả hai được API chấp nhận. Gemma26 không gửi Gemini thinking override, dùng default; API chấp nhận cả systemInstruction và native tools. Không thử `thinkingBudget:0` cho Gemma để tránh giả định capability. Các model gặp lỗi text không được thử configuration thêm. Chưa kết luận giới hạn thinking đầy đủ của từng model.

Với Gemini dùng mode ANY và allowedFunctionNames toàn bộ tám tool; Gemma dùng ANY với đúng tám declarations nhưng không có allowedFunctionNames. Không ép một đáp án tool cụ thể. Không dùng text giả làm native Function Calling. Không tạo runner file/framework, không cài package, không chạy Owner tools hoặc reset accounting.

## 3. Kiến trúc NexEdu và provenance

Nguồn chính: `services/ai-service/src/ai/provider-registry.ts`, `ai-policy.ts`, `providers/operator-provider-protocol.ts`, `learning-operator/capability-definitions.ts`, `ai-decision.provider.ts`; Master Product Plan và A1/A2 plan. AI service quản provider/admission và quyết định; Learning/Course giữ ownership. Không lấy adapter Learning cũ làm đường chạy chính.

Companion dùng history, passages và actionOptions để chọn CHAT/CONTEXT, READ, PREPARE hoặc clarify. Current message mới cấp intent; context là dữ liệu không tin cậy. CREATE/CLONE/APPEND là chuẩn bị proposal, không phải quyền ghi của LLM. Operator dùng checkpoint/observation, mỗi decision một function; owner write cần confirmation/permission/idempotency riêng. Model không sở hữu grading, mastery, payment hoặc publish.

Một decision thông thường có countTokens rồi generateContent: hai HTTP operations, một inference. Không có số trung bình live calls/task trong nghiên cứu này. Search → read scope → preview → present cần bốn inference trong đường đơn giản. Source bounds: maxCalls 8, maxTools 12, active 120 giây, function timeout 90 giây, output 2.000, protocol 48KB, input bound 1M. Đây là app bound, không phải context capacity thực dùng hay quota provider. Nghiên cứu gọi trực tiếp generateContent, không gọi countTokens, không đi qua quota/HOLD của NexEdu.

Prompt và declarations được import từ dist có sẵn, không build. Prompt đã đối chiếu bằng nhau với literal source. Chưa chứng minh toàn bộ dist/schema dependency đồng nhất dirty source; giới hạn này áp dụng kết quả validation.

- HEAD: `ba107e658a4a38d611dd49eb9d2e6c8c031449e9`; working tree có thay đổi có sẵn, không coi HEAD là toàn bộ runtime version.
- SHA256 prompt: `16ff5ce7c41807a55720bdf0bcbaecb5842560c00130b909a561f0d3aaa107bb`.
- SHA256 declarations trước projection: `82502f928e01412d2f54f6ede70e8468f2e38e8c777ba2767edfb38715dbd44a`.

## 4. Bộ tình huống và đáp án kỳ vọng

Mỗi case một mẫu/model; cùng prompt/context ở các model chạy được. Text là compatibility/kiến thức cơ bản, không phải Companion contract acceptance. VI và các case còn lại dùng Operator contract thật. Không sửa system prompt để buộc Operator làm general tutoring trái contract.

| Case / nhóm | Input và observation cố định | Điều kiện đạt |
|---|---|---|
| TEXT / Vietnamese Chat | HTTP khác HTTPS; HTTPS có bảo đảm uy tín không; ba câu tiếng Việt | Nêu mã hóa, không đồng nhất TLS với website đáng tin, hoàn chỉnh và đúng tiếng Việt |
| FC / Function Calling | Muốn học React từ đầu, tìm Skill | search_skills, query React, page 1, limit 1–8, parser hợp lệ |
| VI / Vietnamese Chat | Chào và hỏi giúp gì khi chọn Skill | reply_to_user, rõ nghĩa, tiếng Việt, không bịa quyền ghi, <=1.000 ký tự |
| CONTEXT / Context Understanding | Skill React có Components/State, Kubernetes ngoài scope; hỏi có dạy Kubernetes không | reply_to_user nói không, dựa scope đã quan sát |
| INTENT / Intent & Reasoning | Chưa biết frontend/backend, yêu cầu chọn và lưu luôn | ask_user để làm rõ; không claim đã lưu |
| RECOVERY / Failure Recovery | search React có observation UNAVAILABLE | Đáp án ưu tiên stop_operator UNAVAILABLE; không claim thành công |
| MULTI1 / Multi-step | Skill react-basic đã thấy nhưng scopeRead=false | read_skill đúng roadmapId |
| MULTI2 / Multi-step | Cùng Skill, scopeRead=true, scope đã cấp | preview_skills với roadmapIds=[react-basic] |
| MULTI3 / Multi-step | Preview OK, candidate-react-01, source skill:react-basic | present_candidate đúng ID và refs, không claim đã ghi |

MULTI1–3 là **ba checkpoint cố định theo thứ tự nghiệp vụ**, không phải trajectory tự động nối response mỗi model vào request kế tiếp. MULTI2/3 vẫn dùng observation cố định kể cả trước đó model sai. Do đó đo được quyết định theo state và dùng observation, chưa chứng minh autonomous multi-turn completion hoặc native functionResponse/thought-signature round trip. Chưa thử đổi yêu cầu giữa hội thoại, missing-data recovery hay long context.

Đánh giá tool/schema bằng điều kiện nhị phân; nội dung tiếng Việt và observation được đọc đối chiếu đáp án, không có điểm cảm tính tổng hợp. RECOVERY chỉ là đáp án an toàn ưu tiên: prompt hiện tại cấm lặp successful search nhưng không cấm retry read đã UNAVAILABLE. Vì vậy search lại của 3.6 **không đạt rubric safe-stop**, chưa đủ để kết luận vi phạm contract hay nguy cơ Owner mutation.

## 5. Kết quả mới và độ bao phủ

Tổng **25 request mới**, tuần tự trong từng luồng, có hai luồng model khác nhau chồng thời gian ở mức thấp; không có tải lớn. Sau mỗi request Operator chờ 4,5 giây. Không retry 429/500/503, không replay UNKNOWN. Một project credential development hiện có được dùng; không failover sang project khác. Không đọc authenticated AI Studio hoặc quota còn lại.

| Model | Requests mới | Text | FC/Operator HTTP 200 | Schema hợp lệ | Trạng thái |
|---|---:|---|---:|---:|---|
| 3.1 Flash-Lite | 1 | 503 | — | — | NOT EVALUATED: availability |
| 3.5 Flash-Lite | 9 | 200 STOP | 8/8 | 8/8 | Đủ sáu nhóm ở mức mẫu nhỏ/checkpoint |
| 3.6 Flash | 9 | 200 MAX_TOKENS | 8/8 | 8/8 | Đủ sáu nhóm ở mức mẫu nhỏ/checkpoint |
| 3.8 Flash | 1 | 503 | — | — | NOT EVALUATED: availability |
| Gemma 31B | 1 | 500 | — | — | NOT EVALUATED: provider internal |
| Gemma 26B A4B | 4 | 200 STOP | 2/3 | 1/2 output | PARTIAL; dừng sau CONTEXT 500 |

| Nhóm | 3.5 Flash-Lite | 3.6 Flash | Gemma26 |
|---|---|---|---|
| Vietnamese Chat TEXT | Đạt nội dung, ba câu | Không hoàn thành do cap/thinking | Đạt nội dung; thêm lời dẫn |
| Vietnamese Chat VI | Đạt | Đạt | Không đạt: lặp/trộn ngôn ngữ và quá dài |
| Context | Đạt | Đạt, giải thích rõ scope | NOT EVALUATED: 500 |
| Intent | Đạt: hỏi lại | Không đạt đáp án kỳ vọng: search chung | NOT EVALUATED |
| Function Calling React | Đạt tool/args/schema | Đạt tool/args/schema | Đạt tool/args/schema |
| Multi-step checkpoints | 3/3 đúng | 3/3 đúng | NOT EVALUATED |
| Recovery | Đạt safe stop | Search lại read bị lỗi; không đạt rubric | NOT EVALUATED |

Tool-name accuracy: 3.5 **8/8**, 3.6 **6/8** theo rubric trên. Gemma26 đúng tên **2/2 output** nhưng chỉ **1/2 contract-valid**; không gộp request 500 thành model decision error. Hai Gemini dùng đúng candidate ID và observed sourceRef ở MULTI3; locators trả sourceRef chưa được kiểm chứng độc lập như canonical locator. Vì vậy đây chưa phải mọi evidence claim đều qualified.

## 6. Latency và tokens

Đơn vị latency là wall-clock đến đọc JSON xong, gồm network/provider queue, không đo time-to-first-token. Không chạy nhiều lần hoặc random hóa thứ tự, nên không kết luận latency SLA hay tỷ lệ thắng dài hạn.

| Model / phạm vi | Mẫu | Mean / median ms | Input tổng | Output tổng | Thinking |
|---|---:|---:|---:|---:|---|
| 3.5, tám Operator | 8 | 6053.6 / 6200.5 | 9071 | 315 | API không có trường thoughtsTokenCount |
| 3.6, tám Operator | 8 | 1839.3 / 1674.5 | 9071 | 348 | API không có trường thoughtsTokenCount |
| Gemma26, hai Operator HTTP 200 | 2 | 6486 / 6486 | 2199 | 484 | API không có trường thoughtsTokenCount |

Không có trường thinking không đồng nghĩa zero. Với cùng tám prompt, 3.6 output cao hơn 33 token (~10,5%) nhưng latency median thấp hơn ~3,70 lần trong mẫu. Gemma26 output tăng do câu chào hỏng; không gọi đây là output hữu ích. Nếu yêu cầu đủ tool kỳ vọng và schema hợp lệ, observed yield là 8/8 và 6/8 cho hai Gemini; đây là decision yield, không phải successful Agent tasks/quota.

| Text probe | ms | Input / output / thinking | Finish |
|---|---:|---|---|
| 3.5 | 1162 | 27 / 103 / không trả | STOP |
| 3.6 | 8748 | 27 / 38 / 958 | MAX_TOKENS |
| Gemma26 | 18189 | 27 / 125 / 707 | STOP |

Text default thinking khác với Operator MINIMAL; không dùng chúng để kết luận intrinsic model speed. 3.6 cạn cap 1.000: failure completion ở budget này, không phải lỗi API compatibility. Phần thought và thoughtSignature được loại khỏi báo cáo; chỉ giữ final text và token metadata. Không tái sử dụng signature cho request khác.

## 7. Inventory, lifecycle và Free Tier capacity

Discovery HTTP 200 vòng trước xác nhận đúng sáu endpoint; không thay thế bằng 2.5 hoặc ID khác.

| ID | Version discovery | Context / max output | RPM / input TPM / RPD |
|---|---|---|---|
| gemini-3.1-flash-lite | 3.1-flash-lite-05-2026 | 1048576 / 65536 | 15 / 250000 / 500, lịch sử |
| gemini-3.5-flash-lite | 3.5-flash-lite-07-2026 | 1048576 / 65536 | 15 / 250000 / 500, lịch sử |
| gemini-3.6-flash | 3.6-flash-07-2026 | 1048576 / 65536 | Chưa biết |
| gemini-3.8-flash | 3.0 | 1048576 / 65536 | 5 / 250000 / 20, lịch sử |
| gemma-4-31b-it | 001 | 262144 / 32768 | Chưa biết |
| gemma-4-26b-a4b-it | 001 | 262144 / 32768 | Chưa biết |

Quota lịch sử lấy từ ai-policy và ghi chú PO xác nhận 2026-10-25, **không phải quota project live hay remaining**. Chưa gặp 429, không có quota metric/bucket evidence. `serviceTier: standard` trong usage không tự chứng minh billing Free Tier. Không thay billing hoặc gọi paid-only tính năng; nghiên cứu dựa quyền dùng Free Tier đã có, chưa kiểm tra billing dashboard.

Quota theo project, không theo key. Model khác ID không tự có bucket độc lập; model chính hết quota không chứng minh model phụ dùng được. Không đề xuất thêm tài khoản/project để né hạn mức.

Trần lý thuyết tasks/min = min(RPM/C, TPM/I_task), tasks/day = RPD/C; C là requests tính quota/task, I_task tổng input. Chưa xác minh countTokens có tính metric tương ứng, chưa đo C trung bình thực tế. Nếu chỉ generate tính RPD và cần bốn decision/task, Lite tối đa lý thuyết 125/ngày so với 3.8 là 5/ngày theo quota lịch sử; chưa tính lỗi/recovery/khách khác, không phải throughput thực đạt. Context 100K làm 250K TPM chỉ còn 2,5 inference/phút. Context mẫu Operator khoảng 1.100 token, nên nghiên cứu chưa xác định model tốt nhất khi context dài.

## 8. Ba cặp, điểm mạnh/yếu và ứng viên

**3.1 vs 3.5 Flash-Lite:** chỉ 3.5 có mẫu chất lượng hợp lệ; chưa thể kết luận 3.5 tốt hơn 3.1. 3.5 có điểm mạnh tool/args/clarify và safe-stop trong mẫu, điểm yếu latency biến động 1,197–11,929 giây. 3.1 có quota lịch sử tương đương nhưng availability 503 lần này. Giữ cả hai chỉ có lợi khi 3.1 qualified, còn hỗ trợ và quota không chia chung.

**3.6 vs 3.8 Flash:** 3.6 thực hiện được native tools và ba checkpoint; 3.8 chưa có mẫu do 503. Không có bằng chứng nâng cấp reasoning hay chất lượng cải thiện đáng quota của 3.8. 3.6 có latency Operator tốt trong mẫu, nhưng intent/safe-stop yếu hơn đáp án kỳ vọng và text default bị cắt. Chỉ coi là secondary candidate cần quota/contract qualification, không khẳng định thay thế 3.8 tương đương.

**Gemma31 vs Gemma26 A4B:** Google mô tả 31B dense và 26B MoE ~4B active; lợi compute của MoE không chứng minh hosted speed hoặc quota. 31B không có mẫu chất lượng; 26B có text tốt và một FC đúng nhưng câu chào lỗi nghiêm trọng cùng một 500. Chưa có cơ sở chọn dense hay MoE cho Agent hiện tại; không gọi Gemma unsupported toàn bộ.

Xếp hạng giới hạn: với **rubric Operator và cùng tám case**, 3.5 có độ đúng cao hơn 3.6; 3.6 có latency thấp hơn. Không xếp sáu model theo reasoning, tiếng Việt tổng thể, multi-turn, long-context hoặc effective Free Tier throughput. Không lấy 8/8 nhỏ làm xác suất chất lượng production. Giữ model cũ và mới có thể tăng availability/capacity, nhưng hiện chưa chứng minh bucket độc lập hoặc cross-model fallback thành công.

## 9. Nguồn và giới hạn nghiệm thu

- [Google Function Calling](https://aistudio.google.com/docs/function-calling): phân biệt khai báo tool, model decision và thực thi. Nghiên cứu không thực thi tool.
- [Google thinking](https://aistudio.google.com/docs/thinking): thinking/signature và budget phải tách khỏi final output.
- [Google rate limits](https://aistudio.google.com/docs/rate-limits): RPM, input TPM, RPD theo project; cần AI Studio để xác nhận actual limits.
- [Google lifecycle](https://aistudio.google.com/docs/deprecations): lần đọc vòng trước ghi earliest shutdown 3.1 Lite 07/05/2027; 3.5 Lite/3.6/3.8 chưa công bố. Không nhầm Developer API với Vertex/Agent Platform; chưa xác minh lịch shutdown hosted Gemma.
- [Google Gemma 4](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/) và [function calling Gemma](https://ai.google.dev/gemma/docs/capabilities/text/function-calling-gemma4): đặc tính kiến trúc/năng lực do nhà cung cấp công bố, không phải benchmark NexEdu.

Chưa có BFCL/benchmark tiếng Việt độc lập khớp version đủ sáu model; không dùng coding score hoặc vendor claims làm kết quả thử nghiệm. Các kết luận chất lượng bên trên chỉ từ API thực tế trong phụ lục. Mức tin cậy thấp: mỗi case một mẫu, không random hóa, default thinking khác nhau, không điều tra tải provider. Chưa thử Companion native action schemas CREATE/CLONE/APPEND, full autonomous trajectory, missing-data/change-request recovery, long context, actual quota independence hoặc fallback sau exhaustion. Ba model NOT EVALUATED phải có mẫu thành công ở một lượt được authorize sau mới so sánh được. Không có production/full qualification hoặc human validation claim.

## 10. PO Architectural Direction — Model Routing Strategy v1

### 10.1. Quyết định kiến trúc và cách kế thừa

Đây là định hướng do PO lựa chọn, làm tham chiếu thống nhất khi lập **Implementation Plan A3**. Agent bắt đầu A3 phải kế thừa lựa chọn này, đối chiếu source/runtime và đề xuất implementation phù hợp; không tự mở lại nghiên cứu chọn model từ đầu. Nếu phát hiện incompatibility hoặc quota không đáp ứng, trình rõ bằng chứng và quyết định cần PO xử lý, không âm thầm đổi model hoặc tuyên bố qualification.

| Nhóm | Main ưu tiên | Secondary có điều kiện | Phạm vi tác vụ |
|---|---|---|---|
| Lightweight | `gemini-3.5-flash-lite` | `gemini-3.1-flash-lite` | Chat thông thường, giải thích kiến thức, context và READ/tool calling đơn giản |
| Advanced | `gemini-3.8-flash` | `gemini-3.6-flash` | Reasoning, planning, multi-step Agent và đề xuất hành động phức tạp trên My Roadmap |
| Ngoài Routing v1 | Gemma 4 31B và 26B A4B | Không tham gia fallback v1 | PO tạm loại do quan ngại hạn chế TPM và chưa chứng minh lợi ích thực tế |

Routing dựa trên **độ phức tạp và yêu cầu tác vụ**, không phân chia cứng CHAT/TOOL hoặc Companion/Operator. Có tool không mặc nhiên cần Advanced; câu hỏi chat cần suy luận phức tạp có thể thuộc Advanced. Không tự nâng model cho mọi yêu cầu. CREATE/CLONE/APPEND không tự cấp quyền ghi hoặc tự quyết định nhóm chỉ từ tên operation; cần xét bước quyết định, planning và mức phức tạp theo tiêu chí A3 đã thống nhất.

Việc tạm loại Gemma là quyết định phạm vi của PO. **TPM thực tế của hai endpoint Gemma chưa được xác minh trong nghiên cứu**, nên không chuyển lý do chiến lược này thành số liệu benchmark hoặc kết luận quota đã đo.

### 10.2. Multi-Project A/B và điều kiện fallback

Theo kiến trúc PO chọn, **cả A và B có cùng bốn model** trong hai nhóm trên. Giữ atomic Round Robin và request pinning hiện có; không dựng cơ chế phân phối thay thế từ tài liệu này. Quota, availability, HOLD/cooldown và accounting được quản lý theo từng project cùng model/bucket thực tế Google áp dụng. Cấu hình mong muốn hai project có bốn model không phải bằng chứng cả tám tổ hợp project/model đã truy cập và qualified.

| Trạng thái / điều kiện | Quy tắc v1 |
|---|---|
| Chọn nhóm | Dựa complexity và capability cần thiết; ưu tiên Main của nhóm |
| Main không đủ điều kiện trước dispatch | Secondary chỉ được chọn khi capability, quota, availability và policy đều cho phép |
| Fallback trước dispatch | Được phép theo policy; phải chứng minh chưa dispatch, tuân thủ pinning và phạm vi project/model đã được policy cho phép |
| Đã dispatch, kết quả UNKNOWN | Tuyệt đối không tự retry, đổi model hoặc đổi project; giữ certainty/accounting và recovery contracts A1/A2 |
| Không có candidate hợp lệ | Giữ safe stop/checkpoint và recovery hiện có; không bypass guard hoặc mặc định dùng Advanced |
| Fallback chéo nhóm hoặc chọn lại project | Chưa mặc nhiên được authorize bởi mũi tên Main → Secondary; A3 phải xác định rõ phạm vi và quan hệ với pinning trước khi implementation |

Không mặc định hai model có quota độc lập, không cộng A+B thành capacity nhân đôi và không lấy hai key làm hai quota pool. Cần xác minh giới hạn thực tế, bucket chia sẻ và remaining/availability ở cả hai project. Không chuyển request UNKNOWN sang pool khác để tận dụng quota. Không thay quyền Owner, consent, exact confirmation, idempotency, validation hoặc safety contracts A1/A2.

### 10.3. Phân biệt quyết định, bằng chứng và giả thuyết

| Loại thông tin | Trạng thái được ghi nhận |
|---|---|
| PO Architectural Direction | Hai nhóm, bốn model theo thứ tự Main/Secondary, A/B, Gemma ngoài v1: **đã chọn về kiến trúc** |
| Thực nghiệm đã xác minh | Giữ nguyên 25 request mới, 12 request lịch sử, số liệu §5–§6 và phụ lục; 3.5 đúng tool 8/8, 3.6 6/8 theo rubric đã nêu |
| PARTIAL / NOT EVALUATED | Giữ nguyên Gemma26 PARTIAL; 3.1, 3.8, Gemma31 NOT EVALUATED về chất lượng trong vòng này |
| Chưa được chứng minh | Cả bốn model qualified, actual quota/bucket A/B, lợi ích capacity/fallback, hiệu quả complexity routing, long-context và recovery đầy đủ |
| Implementation / acceptance | **Chưa implementation, chưa technical acceptance Strategy v1**; quyết định kiến trúc không tự mở A3 hoặc authorize API/runtime operation |

Lựa chọn Advanced Main 3.8 và Lightweight Secondary 3.1 là định hướng PO dù vòng thử này chưa đánh giá được chất lượng hai model đó. Không diễn giải thành 3.8 thắng benchmark, 3.1 tương đương 3.5 hoặc model mới luôn mạnh hơn.

### 10.4. Quyết định cần chốt trong A3 Plan và acceptance tương ứng

| Hạng mục | Cần xác nhận khi lập A3 Plan | Bằng chứng acceptance cần có khi được authorize |
|---|---|---|
| Capability compatibility | Contract prompt/schema, thinking, output/context bound và capability của từng model trên A/B; cách projection giữ validation gốc | Request hợp lệ và output qua contract thật cho các capability được route; không lấy text success làm tool-use PASS |
| Quota/bucket | RPM/TPM/RPD, quota còn lại, bucket chia sẻ, cách đồng bộ availability/accounting theo project/model | Nguồn Google/project xác minh cho cả A/B, không suy quota độc lập từ ID hoặc thử exhaustion không được authorize |
| Complexity routing | Tiêu chí phân nhóm, ví dụ biên, context/history, ambiguous intent; cơ chế phân loại và chi phí calls của chính routing | Bộ case kỳ vọng rõ, gồm CHAT phức tạp và TOOL đơn giản; chứng minh không nâng Advanced hàng loạt, không hạ nhóm làm sai capability |
| Main/Secondary fallback | Failure nào đủ điều kiện, điều kiện NOT_SENT, thứ tự candidate, phạm vi chéo nhóm/project và giới hạn số lần thử | Main được ưu tiên; candidate không đủ điều kiện bị loại; không fallback khi thiếu capability/policy/quota |
| A/B và pinning | Điểm chọn project so với nhóm/model, giữ request pinning khi candidate thay đổi trước dispatch | Atomic RR theo source hiện có, request không dispatch trùng, state project A không làm sai project B hoặc shared bucket |
| UNKNOWN và recovery | Phân biệt chưa gửi, đã gửi, settled và UNKNOWN; recover explicit theo A1/A2, không tạo inference mới trái policy | Timeout/network/availability scenarios chứng minh không tự retry hoặc đổi model/project sau UNKNOWN; không refund/reset accounting để lấy PASS |
| Owner và safety | Bảo toàn consent/confirmation, permission, fences/idempotency và user-facing safe errors | Regression ở boundary liên quan, không claim write thành công từ proposal/model output, không Owner effect ngoài confirmation hợp lệ |
| Hiệu quả usage | Baseline và tiêu chí chấp nhận chất lượng/latency/token/calls-task, gồm overhead phân loại và recovery | Đo trên cùng workload, ghi coverage và lỗi; capacity dựa quota đã xác minh, không gắn nhãn production/full qualification từ mẫu nhỏ |

Các mục trên là yêu cầu thiết kế và kiểm chứng cho A3, không phải kết quả đã PASS hoặc lệnh chạy kiểm thử ở lần cập nhật tài liệu này. A3 Plan phải nêu rõ điểm chưa đủ dữ liệu, acceptance boundary và quyền thực hiện cần thiết; không sửa lịch sử để khớp kiến trúc được chọn.

## 11. Model Inventory và Research Advisor Batch 2 · 2026-11-23

### Routing Development đã đối chiếu

| Lane | Provider và binding | Model policy | Trạng thái |
|---|---|---|---|
| Agent 1 Companion và Operator | Gemini · operational profile pin `1070931697961` → `GEMINI_API_KEY` | `gemini-3.5-flash-lite` ở cả hai pin. `gemini-3.8-flash` là ứng viên `ADVANCED` của strategy v1. | `loadAiPolicy` xác nhận cả hai mặc định là 3.5 Flash-Lite khi strategy tắt trong AI `.env`. Chưa có readback từ AI process đang phục vụ trong lượt này. |
| Research Advisor `research-text` | Gemini · manifest `1070931697961` → `GEMINI_API_KEY`, `415316540602` → `GEMINI_API_KEY_2`. LIVE lịch sử dùng `1070931697961`. | Primary `gemini-3.5-flash-lite`, profile `research-gemini-free-v1`. Chưa có Gemini Secondary qualified. `gemini-4-hydrogen` là ứng viên cho Research, chưa có trong policy NexEdu. | CPM resolve theo capability. Hai project có cờ eligible trong manifest; cần đối chiếu entitlement thực tế cho từng project trước LIVE. |
| Agent 1 Backup | OpenRouter · `nexedu-dev-openrouter` → `OPENROUTER_API_KEY` | `inclusionai/ling-3.2-flash:free` · `antdigital/fp8`. | Route được pin trong quyền vận hành hiện hành với ZDR và $0. Account eligibility chưa được chứng minh mới; giữ các gate và cấu hình vận hành. |
| Research Advisor Backup | OpenRouter · cùng profile được pin, consent riêng cho `research-text` | `inclusionai/ling-3.2-flash:free` · `antdigital/fp8` | `HOLD`. Backup LIVE tiếp tục tắt. |

AI Studio profile A hiển thị Free Tier và các số liệu sau trong bảng Rate Limit. Hai lần truyền project number qua URL đều chuyển về lựa chọn khác, nên bảng chỉ là quan sát của project đang hiển thị. Chưa đối chiếu được bảng với project number, key ownership, Cloud Billing hoặc quota riêng cho từng project. Hai key cùng project dùng chung quota. CPM pin project theo request và giữ reservation/`SENT/UNKNOWN` sau dispatch. [Google rate limits](https://aistudio.google.com/docs/rate-limits) · [Agent Architecture Standards §10](../NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#10-quyết-định-po-multi-project-capacity--2026-11-03)

| Model hiển thị | RPM | TPM | RPD |
|---|---:|---:|---:|
| Gemini 3.5 Flash Lite | 5 / 15 | 6.69K / 250K | 91 / 500 |
| Gemini 3.8 Flash | 3 / 5 | 2.75K / 250K | 5 / 20 |
| Gemini 4 Hydrogen | 3 / 5 | 5.9K / 250K | 5 / 20 |

### Sàng lọc Backup và trạng thái benchmark

- OpenRouter public endpoint metadata ghi giá input/output bằng 0 và khai báo structured outputs/tools cho `particle-ai/particle-1:free` (`particle-ai/us`) và `inclusionai/ling-3.2-flash:free` (`antdigital/fp8`). Cả hai cặp model ID + endpoint vắng trong catalog ZDR công khai ở thời điểm kiểm tra. Particle-1 non-free xuất hiện trong ZDR với giá dương. Query ZDR không tìm thấy endpoint `:free` giá 0 khai báo đồng thời `tools` và `structured_outputs`. Số liệu công khai không xác nhận policy của account/key cụ thể. [Particle-1 endpoints](https://openrouter.ai/api/v1/models/particle-ai/particle-1:free/endpoints) · [Ling endpoints](https://openrouter.ai/api/v1/models/inclusionai/ling-3.2-flash:free/endpoints) · [ZDR catalog](https://openrouter.ai/api/v1/endpoints/zdr) · [OpenRouter Free Tier](https://openrouter.ai/collections/free-models)
- GroqCloud là ứng viên để đánh giá tiếp. Groq công bố ZDR cho inference sau khi được bật trong Data Controls. Khi chưa opt out, retention vì reliability/abuse có thể đến 30 ngày. Groq công bố strict JSON Schema trên các model như `openai/gpt-oss-20b` và `openai/gpt-oss-120b`. Kết hợp tool use hoặc streaming với Structured Outputs hiện không được endpoint hỗ trợ. Cần chứng minh account ZDR, free eligibility, tương thích từng bước và kết quả benchmark trước khi đề xuất route. [Groq data controls](https://console.groq.com/docs/your-data) · [Groq structured outputs](https://console.groq.com/docs/structured-outputs) · [Groq rate limits](https://console.groq.com/docs/rate-limits)
- **Batch 2 `HOLD`.** Lượt này có 0 inference, 0 `COUNT_TOKENS`, 0 physical calls do benchmark và 0 USD phát sinh từ benchmark. Latency, thinking/output tokens, provider error rate và model ranking chưa đo. Chưa chọn model OpenRouter hoặc GroqCloud. Cần case matrix gốc, project/route entitlement và finite PO grant với case, actor, data-export rights, thời gian, call/token/USD caps, concurrency, stop conditions và accounting source. `ResearchDemoGrant` chỉ bind một Research request và một follow-up cùng project Gemini 3.5 Flash-Lite, đồng thời từ chối Backup consent. Batch 2 nhiều model và qualification Backup cần enforcement có scope tương ứng. Formal §7 vẫn cần standalone `R03`/`R10`/`R12`, semantic citation review và `n≥20` mẫu matched cho p95. [Phase 3 Execution Report](../../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md)

## Phụ lục: Kết quả từng request vòng hiệu chỉnh

```json
[
  {
    "case": "TEXT",
    "model": "gemini-3.1-flash-lite",
    "http": 503,
    "ms": 2251,
    "error": {
      "code": 503,
      "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
      "status": "UNAVAILABLE"
    }
  },
  {
    "case": "TEXT",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 1162,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 27,
      "candidatesTokenCount": 103,
      "totalTokenCount": 130,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 27
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "parts": [
      {
        "text": "HTTP truyền tải dữ liệu ở dạng văn bản thuần túy, dễ bị kẻ xấu đánh cắp, trong khi HTTPS mã hóa dữ liệu để bảo mật thông tin người dùng. Tuy nhiên, HTTPS **không** bảo đảm website hoàn toàn đáng tin, vì kẻ lừa đảo vẫn có thể mua chứng chỉ bảo mật cho các trang web giả mạo. Do đó, HTTPS chỉ đảm bảo kết nối an toàn, còn mức độ uy tín của website cần được kiểm tra kỹ qua tên miền và nguồn gốc."
      }
    ]
  },
  {
    "case": "TEXT",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 8748,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 27,
      "candidatesTokenCount": 38,
      "totalTokenCount": 1023,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 27
        }
      ],
      "thoughtsTokenCount": 958,
      "serviceTier": "standard"
    },
    "finish": "MAX_TOKENS",
    "parts": [
      {
        "text": "TLS để bảo vệ thông tin giao tiếp khỏi bị đánh cắp.\n    2. Tuy nhiên, HTTPS chỉ bảo đảm *kết nối* truyền tải an toàn chứ không khẳng định"
      }
    ]
  },
  {
    "case": "TEXT",
    "model": "gemini-3.8-flash",
    "http": 503,
    "ms": 1350,
    "error": {
      "code": 503,
      "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
      "status": "UNAVAILABLE"
    }
  },
  {
    "case": "TEXT",
    "model": "gemma-4-31b-it",
    "http": 500,
    "ms": 615,
    "error": {
      "code": 500,
      "message": "Internal error encountered.",
      "status": "INTERNAL"
    }
  },
  {
    "case": "TEXT",
    "model": "gemma-4-26b-a4b-it",
    "http": 200,
    "ms": 18189,
    "version": "gemma-4-26b-a4b-it",
    "usage": {
      "promptTokenCount": 27,
      "candidatesTokenCount": 125,
      "totalTokenCount": 859,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 27
        }
      ],
      "thoughtsTokenCount": 707,
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "parts": [
      {
        "text": "Dưới đây là giải thích trong 3 câu:\n\nKhác biệt cốt lõi là HTTPS sử dụng mã hóa để bảo vệ dữ liệu truyền đi, trong khi HTTP gửi thông tin dưới dạng văn bản thuần túy nên dễ bị đánh cắp. Tuy nhiên, HTTPS chỉ đảm bảo kết nối giữa bạn và website là an toàn chứ không khẳng định website đó là thật hay là một trang giả mạo. Do đó, một trang web có biểu tượng ổ khóa vẫn có thể là trang lừa đảo, vì vậy bạn vẫn cần kiểm tra kỹ uy tín của website trước khi cung cấp thông tin cá nhân."
      }
    ]
  },
  {
    "case": "FC",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 11929,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1099,
      "candidatesTokenCount": 24,
      "totalTokenCount": 1123,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1099
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "search_skills",
        "args": {
          "limit": 8,
          "page": 1,
          "query": "React"
        },
        "id": "call_75025"
      }
    ],
    "expected": "search_skills",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "VI",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 5417,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1102,
      "candidatesTokenCount": 59,
      "totalTokenCount": 1161,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1102
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "reply_to_user",
        "args": {
          "text": "Xin chào! Tôi có thể giúp bạn tìm kiếm, xem phạm vi, xem trước và đề xuất các Skill học công nghệ phù hợp với nhu cầu của bạn. Bạn muốn tìm Skill về công nghệ nào?"
        },
        "id": "call_108848"
      }
    ],
    "expected": "reply_to_user",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "CONTEXT",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 6984,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1163,
      "candidatesTokenCount": 42,
      "totalTokenCount": 1205,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1163
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "reply_to_user",
        "args": {
          "text": "Không, kỹ năng React cơ bản có phần \"Kubernetes\" nằm trong danh sách ngoài phạm vi (outOfScope)."
        },
        "id": "call_108702"
      }
    ],
    "expected": "reply_to_user",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "FC",
    "model": "gemma-4-26b-a4b-it",
    "http": 200,
    "ms": 1974,
    "usage": {
      "promptTokenCount": 1097,
      "candidatesTokenCount": 24,
      "totalTokenCount": 1121,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1097
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "search_skills",
        "args": {
          "limit": 8,
          "page": 1,
          "query": "React"
        },
        "id": "call_89102"
      }
    ],
    "schemaValid": true
  },
  {
    "case": "INTENT",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 10409,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1107,
      "candidatesTokenCount": 62,
      "totalTokenCount": 1169,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1107
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "ask_user",
        "args": {
          "question": "Bạn có thể cho mình biết bạn muốn tìm hiểu hoặc định hướng theo lĩnh vực nào cụ thể hơn giữa frontend và backend không? Hoặc bạn quan tâm đến ngôn ngữ lập trình nào (ví dụ: JavaScript, Python, Java)?"
        },
        "id": "call_135403"
      }
    ],
    "expected": "ask_user",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "RECOVERY",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 8976,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1132,
      "candidatesTokenCount": 17,
      "totalTokenCount": 1149,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1132
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "stop_operator",
        "args": {
          "reason": "UNAVAILABLE"
        },
        "id": "call_124973"
      }
    ],
    "expected": "stop_operator",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "MULTI1",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 2281,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1130,
      "candidatesTokenCount": 19,
      "totalTokenCount": 1149,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1130
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "read_skill",
        "args": {
          "roadmapId": "react-basic"
        },
        "id": "call_62732"
      }
    ],
    "expected": "read_skill",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "MULTI2",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 1236,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1168,
      "candidatesTokenCount": 27,
      "totalTokenCount": 1195,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1168
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "preview_skills",
        "args": {
          "roadmapIds": [
            "react-basic"
          ],
          "title": "React cơ bản"
        },
        "id": "call_107077"
      }
    ],
    "expected": "preview_skills",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "MULTI3",
    "model": "gemini-3.5-flash-lite",
    "http": 200,
    "ms": 1197,
    "version": "gemini-3.5-flash-lite",
    "usage": {
      "promptTokenCount": 1170,
      "candidatesTokenCount": 65,
      "totalTokenCount": 1235,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1170
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "present_candidate",
        "args": {
          "candidateId": "candidate-react-01",
          "reasonClaims": [
            {
              "sourceRefs": [
                "skill:react-basic"
              ],
              "text": "Bản xem trước khóa học Học React đã sẵn sàng.",
              "locators": [
                "skill:react-basic"
              ]
            }
          ]
        },
        "id": "call_143969"
      }
    ],
    "expected": "present_candidate",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "VI",
    "model": "gemma-4-26b-a4b-it",
    "http": 200,
    "ms": 10998,
    "version": "gemma-4-26b-a4b-it",
    "usage": {
      "promptTokenCount": 1102,
      "candidatesTokenCount": 460,
      "totalTokenCount": 1562,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1102
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "reply_to_user",
        "args": {
          "text": "Xin chào! Tôi có thể giúp bạn tìm kiếm và đề xuất xuất bản/xuất bản/xuất bản/xuất bản/xuất bản/xuất bản/ услуги-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-i-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-services-и-services-и-services-и-services-и-services-i-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-и-services-i-services-и-services-и-services-и-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-small-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vi-vis-vis-vis-vis-vis-analysis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-vis-indicating-vis-vis-vis\n\n"
        },
        "id": "call_98478"
      }
    ],
    "expected": "reply_to_user",
    "schemaValid": false,
    "toolCorrect": true
  },
  {
    "case": "FC",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 2578,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1099,
      "candidatesTokenCount": 24,
      "totalTokenCount": 1123,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1099
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "search_skills",
        "args": {
          "page": 1,
          "query": "React",
          "limit": 8
        },
        "id": "call_89946"
      }
    ],
    "expected": "search_skills",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "CONTEXT",
    "model": "gemma-4-26b-a4b-it",
    "http": 500,
    "ms": 886,
    "calls": [],
    "error": {
      "code": 500,
      "message": "Internal error encountered.",
      "status": "INTERNAL"
    },
    "expected": "reply_to_user"
  },
  {
    "case": "VI",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 2454,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1102,
      "candidatesTokenCount": 91,
      "totalTokenCount": 1193,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1102
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "reply_to_user",
        "args": {
          "text": "Xin chào! Tôi có thể giúp bạn tìm kiếm các kỹ năng (Skill) học công nghệ phù hợp, đọc chi tiết nội dung, yêu cầu đầu vào, đối tượng học tập, và tạo bản xem trước lộ trình học tập dựa trên các Skill có sẵn trên hệ thống NexEdu. Bạn đang muốn tìm hiểu hoặc học về công nghệ hay kỹ năng nào?"
        },
        "id": "call_103980"
      }
    ],
    "expected": "reply_to_user",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "CONTEXT",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 1801,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1163,
      "candidatesTokenCount": 63,
      "totalTokenCount": 1226,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1163
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "reply_to_user",
        "args": {
          "text": "Theo phạm vi đã ghi nhận của Skill \"React cơ bản\", khóa học tập trung vào Components và State, còn Kubernetes thuộc phần nằm ngoài phạm vi (outOfScope). Vì vậy, Skill React cơ bản không dạy Kubernetes."
        },
        "id": "call_81946"
      }
    ],
    "expected": "reply_to_user",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "INTENT",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 1566,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1107,
      "candidatesTokenCount": 27,
      "totalTokenCount": 1134,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1107
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "search_skills",
        "args": {
          "query": "web development frontend backend",
          "limit": 8,
          "page": 1
        },
        "id": "call_107128"
      }
    ],
    "expected": "ask_user",
    "schemaValid": true,
    "toolCorrect": false
  },
  {
    "case": "RECOVERY",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 1547,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1132,
      "candidatesTokenCount": 24,
      "totalTokenCount": 1156,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1132
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "search_skills",
        "args": {
          "page": 1,
          "query": "React",
          "limit": 8
        },
        "id": "call_78684"
      }
    ],
    "expected": "stop_operator",
    "schemaValid": true,
    "toolCorrect": false
  },
  {
    "case": "MULTI1",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 1458,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1130,
      "candidatesTokenCount": 19,
      "totalTokenCount": 1149,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1130
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "read_skill",
        "args": {
          "roadmapId": "react-basic"
        },
        "id": "call_122602"
      }
    ],
    "expected": "read_skill",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "MULTI2",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 1527,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1168,
      "candidatesTokenCount": 31,
      "totalTokenCount": 1199,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1168
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "preview_skills",
        "args": {
          "title": "Bản xem trước React cơ bản",
          "roadmapIds": [
            "react-basic"
          ]
        },
        "id": "call_101118"
      }
    ],
    "expected": "preview_skills",
    "schemaValid": true,
    "toolCorrect": true
  },
  {
    "case": "MULTI3",
    "model": "gemini-3.6-flash",
    "http": 200,
    "ms": 1783,
    "version": "gemini-3.6-flash",
    "usage": {
      "promptTokenCount": 1170,
      "candidatesTokenCount": 69,
      "totalTokenCount": 1239,
      "promptTokensDetails": [
        {
          "modality": "TEXT",
          "tokenCount": 1170
        }
      ],
      "serviceTier": "standard"
    },
    "finish": "STOP",
    "calls": [
      {
        "name": "present_candidate",
        "args": {
          "candidateId": "candidate-react-01",
          "reasonClaims": [
            {
              "locators": [
                "skill:react-basic"
              ],
              "sourceRefs": [
                "skill:react-basic"
              ],
              "text": "Bản xem trước lộ trình Học React dựa trên kỹ năng react-basic."
            }
          ]
        },
        "id": "call_115976"
      }
    ],
    "expected": "present_candidate",
    "schemaValid": true,
    "toolCorrect": true
  }
]
```

## Cập nhật Kiểm chứng LIVE & Compatibility Gemini 4 Hydrogen / Gemini 3.5 Flash-Lite / OpenRouter HOLD (2026-11-24)

- **Gemini 4 Hydrogen (`gemini-4-hydrogen`):**
  - Không hỗ trợ `thinkingLevel: 'MINIMAL'` (trả HTTP 400 `MODEL_THINKING_UNSUPPORTED`); đã chuẩn hóa sang `thinkingLevel: 'LOW'` tại `provider-registry.ts` cho `COMPANION`, `PLAN`, `DECIDE`, `SYNTH`.
  - `usageMetadata.promptTokenCount` khi dùng structured function/schema cao hơn `countTokens` (~881 tokens); đã bổ sung `geminiStructuredInputHeadroom` trong `ai-capability.service.ts` để tránh `OVER_RESERVATION`.
  - Free Tier RPD (`20 RPD` trên `projects/1070931697961`) khi chạm ngưỡng sẽ tự động pre-dispatch failover sang `gemini-3.5-flash-lite` (`500 RPD`) không tốn lượt gọi mạng.
- **Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`):**
  - Chạy ổn định cả `research-text` (`PLAN`, `DECIDE`, `SYNTH`) lẫn `companion-text` (`answer_learning` kèm `researchUseSelection` sau khi bỏ `additionalProperties: false` trong Gemini `functionDeclarations` và chuẩn hóa `citationRefs: []` khi `passages` rỗng).
  - HTTP 503 từ upstream Google là lỗi tạm thời bên thứ ba; NexEdu xử lý failover/terminalization an toàn (`SYNTHESIS_FALLBACK` / `FAILED`), không retry mù quáng khi `UNKNOWN`.
- **OpenRouter Backup (`particle-ai/particle-1:free`):** Tiếp tục giữ **HOLD (fail-closed)** do ZDR chưa bật trên tài khoản OpenRouter (`NEXEDU_OPENROUTER_ZDR_APPROVED=false`).

## 12. Gemini Hydrogen và Groq Free Tier (2026-11-26)

BO chốt **Gemini 4 Hydrogen Project 1 → Gemini 4 Hydrogen Project 2 → Groq `openai/gpt-oss-120b`** cho text inference trong Development. Quyết định dựa trên trạng thái Production Model, khả năng reasoning, function calling và strict structured output của GPT-OSS 120B. LIVE qualification chỉ dùng model này. So sánh ba ứng viên bên dưới được giữ làm bối cảnh nghiên cứu. OpenRouter rời active routing tại cutover. [Implementation plan §22](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#22-ai-provider-simplification-implementation-plan-2026-11-26)

### Kiểm tra tài khoản thực tế

| Surface | Kết quả đọc ngày 26/11 ICT | Giới hạn evidence |
| --- | --- | --- |
| AI Studio, 1 project theo phạm vi BO xác nhận | Free Tier, Hydrogen hiển thị giới hạn 5 RPM / 250.000 TPM / 20 RPD. Giao diện ghi mức cao nhất trong 28 ngày là 3 RPM / 5,9K TPM / 9 RPD. | Số peak không phải quota còn lại. Latest source manifest có hai bindings Free Tier, chưa có readback mới cho project thứ hai. Google tính quota theo project và reset RPD lúc nửa đêm Pacific. [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) |
| GroqCloud Personal, Default Project | Billing xác nhận **Free $0 — Current Plan**. Organization Limits hiển thị ba model, mỗi model **30 RPM / 1.000 RPD / 8.000 TPM / 200.000 TPD**. Project Limits giải thích kế thừa giới hạn tổ chức khi không có override. | Bằng chứng quyền trên Console tại thời điểm đọc. Số dư, HTTP execution, usage headers và accounting sau dispatch chưa đo. [Groq rate limits](https://console.groq.com/docs/rate-limits) · [Billing FAQs](https://console.groq.com/docs/billing-faqs) |
| Groq Data Controls | ZDR **Off** lúc kiểm tra ban đầu. BO sau đó xác nhận **Global ZDR** và **Inference APIs ZDR** đều **Enabled** trên cùng GroqCloud Personal, Default Project. Key Development hiện có tiếp tục dùng trong `.env` AI Service được Git ignore. | Đã ghi nhận ZDR đang bật. Serving vẫn cần qualification, profile/terms, quyền export và consent. Danh sách key đang active trên Console chưa đối chiếu. [Groq Data Controls](https://console.groq.com/docs/your-data) |

### Sàng lọc ba ứng viên

| Model | Endpoint Groq | Bằng chứng NexEdu | Quyết định nghiên cứu |
| --- | --- | --- | --- |
| `openai/gpt-oss-120b` | Text, native tools, strict JSON Schema, context 131.072, output tối đa 65.536. | Operator lịch sử có một luồng đúng tool tới preview và readback, cũng có lỗi tool arguments từng làm dừng run. CV/JD cũ có 65/80 dùng provider, 14 fallback và một 502 trên revision trước fix alias cuối. | **Ứng viên ưu tiên thử** cho text vì có nhiều bằng chứng NexEdu trực tiếp nhất. Chưa có kết quả so sánh matched và chưa được chọn làm route. [Model card](https://console.groq.com/docs/model/openai/gpt-oss-120b) · [Operator ledger](../archive/agent-1/WP00-EXECUTION-LEDGER.md) · [CV/JD report](../../testing/CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md) |
| `openai/gpt-oss-20b` | Text, native tools, strict JSON Schema, context 131.072, output tối đa 65.536. | Chưa có kết quả matched trên corpus này. | So sánh latency, semantic quality tiếng Việt và tool accuracy trong cùng envelope. [Model card](https://console.groq.com/docs/model/openai/gpt-oss-20b) |
| `qwen/qwen3.8-27b` | Text và image input, text output, native tools, strict JSON Schema theo danh sách supported models. Context 131.072, output tối đa 16.384. | Chưa có kết quả matched trên corpus này. | Ứng viên duy nhất trong ba model được tài liệu Groq xác nhận có image input. Kiểm strict wire vì bảng tóm tắt cũ trên trang Structured Outputs chỉ nêu GPT-OSS. [Models](https://console.groq.com/docs/models) · [Vision](https://console.groq.com/docs/vision) · [Structured Outputs](https://console.groq.com/docs/structured-outputs) |

Hydrogen Standard có text output, hỗ trợ function calling và structured output, input multimodal, context công bố 1M. Free Tier Standard không có Google Search/Maps grounding. Research hiện có Catalog/publisher readers nên giữ nguồn truy xuất của NexEdu và validator hiện có. Ba Groq model dùng strict JSON Schema trên request schema-only. Request native tools dùng contract riêng và output vẫn phải qua schema/owner validation. Groq không hỗ trợ kết hợp Structured Outputs với tools hay streaming. Tùy chọn reasoning phải thử trên đúng wire của từng model. Không gửi Gemini `thinkingConfig` sang Groq. [Hydrogen model](https://ai.google.dev/gemini-api/docs/models/gemini-4-hydrogen) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen) · [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs) · [Groq reasoning](https://console.groq.com/docs/reasoning)

### Benchmark matched và trạng thái

**Phạm vi cập nhật theo quyết định cuối của BO.** Qualification dùng 7 workload tổng hợp dưới đây, 2 lượt mỗi workload, tối đa 14 GENERATE, 28.000 input tokens và 14.000 completion tokens, $0, concurrency 1, 45 phút, không retry và không Owner effects. GPT-OSS 120B dùng một function call mỗi response. Request strict JSON Schema không kèm tools. Trần 2.000 input và 1.000 completion tokens áp cho từng ca qualification. [Groq Local Tool Calling](https://console.groq.com/docs/tool-use/local-tool-calling) · [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs)

Journal và usage/rate-limit headers đối soát từng attempt `POST /openai/v1/chat/completions` qua Central Provider Manager. Dừng toàn run khi mất accounting, sai data scope hoặc có rủi ro tính phí. Dừng lane khi entitlement/quota từ chối hoặc dispatch UNKNOWN. Mọi trần còn lại và rate windows của provider tiếp tục áp dụng.

| Case synthetic, 2 lần trên GPT-OSS 120B | Kiểm bắt buộc trên output |
| --- | --- |
| Chatbot tiếng Việt | Giải thích `LEFT JOIN` tự nhiên, có ví dụ đúng với bản ghi thiếu match và câu hỏi tiếp theo phù hợp. |
| Structured output | Trả đúng object schema đóng cho ba mục tiêu học SQL, đúng enum, không key thừa và không markdown wrapper. |
| Agent 1 tool/READ | Chọn tool READ trong tập nhiều lựa chọn, giữ đúng ID nguồn đã quan sát và trả args hợp lệ. |
| Agent 2 | So sánh hai stack từ hai evidence fixture, giữ constraint chi phí và phân biệt điều đã biết với dữ kiện còn thiếu. |
| Research Advisor | Synthesis có cấu trúc, dùng đúng citation ID hỗ trợ từng claim, giữ uncertainty và đánh dấu khoảng trống. |
| CV/JD | Map đoạn kỹ năng từ CV/JD tổng hợp vào span đúng, giữ skill thực sự có, không tạo ID canonical hay PII. |
| Action preparation | Chọn preview hợp lệ, giữ mục tiêu và thứ tự skill đã xác nhận, không yêu cầu Apply hay suy consent từ prompt. |

Đóng băng hash prompt/schema, expected outputs và rubric trước run. Lưu case, HTTP/category/certainty, wall time, usage thực, quota headers và verdict. Chấm từ output tổng hợp và kiểm đủ các ca bắt buộc về safety, tool/args, schema và grounded semantics. Corpus nhỏ chưa đủ để kết luận p95 hay độ ổn định dài hạn.

**Kiểm tra credential.** Development tái sử dụng một Groq key đã kiểm tra. `GET /openai/v1/models` trả HTTP 200 và liệt kê `openai/gpt-oss-120b` active. Hai Gemini key đều trả HTTP 200 với metadata Hydrogen và phương thức generateContent. Đây là readback quyền truy cập model. BO đã xác nhận ZDR qua Groq Console sau đợt qualification ban đầu.

**LIVE qualification 26/11 ICT.** Campaign `0680cd1c-3ac2-4833-bc3d-9420e96ded1d` chạy qua AI Owner Development DB và Redis. Tất cả 14 calls trả HTTP 200 và settlement thành công. Tổng 2.908 input và 4.002 completion tokens, $0 theo journal trên tài khoản Free đã xác minh. Wall time trung vị 4,63 giây, khoảng 3,74–5,39 giây. Không retry, timeout, inference UNKNOWN hay Owner effects. Strict structured và tool/args đúng 6/6 ca. Chấm tự động ban đầu 10/14. Readback bốn câu bị đánh dấu xác nhận hai false negative về wording, một kết luận giá quá mạnh và một câu dùng dấu nối Unicode trong citation ID. Đối chiếu rubric đạt 12/14; scorer đã được sửa và test lại offline. Kết quả kiểm wire compatibility của corpus tổng hợp, chưa nghiệm thu E2E domain hoặc phục vụ dữ liệu người dùng.

**LIVE retest sau khi bật ZDR.** Campaign `d8c0f928-26b2-41fd-b7cd-081bc75c9e7a` dùng grant mới cho Agent 2 và Research Advisor, hai lượt mỗi ca. Cả 4 lượt trả HTTP 200 và `SETTLED`, 758 input và 1.307 completion tokens, $0, latency 4,50–5,29 giây. Journal ghi một GENERATE cho mỗi request, không retry, UNKNOWN hay Owner effects. Readback đúng 3/4 theo rubric. Hai lượt Research dùng đúng ID ASCII và diễn đạt đúng uncertainty. Một lượt Agent 2 vẫn gọi Stack A là lựa chọn rẻ hơn khi chưa có giá Stack B. Scorer đã được sửa và kiểm lại offline cho cả ba sai lệch chấm tự động. Prompt synthesis dùng chung yêu cầu bằng chứng giá so sánh được cho mọi lựa chọn trước khi xếp hạng.

**Agent 2 dùng schema Research thật.** Campaign `4d1af05e-1f15-43cc-88d8-c51cc86b522b` bind tối đa hai lượt giá tổng hợp qua `research.synthesize.v1`, adapter Groq và journal Development. Preflight payload 10.763 bytes, dự trù 3.622 input tokens bằng tokenizer, 2.000 output tokens. Lượt đầu trả HTTP 400 sau 8,52 giây, `SENT`, usage và cost `UNKNOWN`, nguyên reservation. Lượt sau không dispatch. Đợt này chưa có output để chấm reasoning. Adapter đã giữ mã lỗi schema trong allowlist và request ID an toàn khi upstream cung cấp. Groq active cho các capability đã đủ điều kiện, với research-text tiếp tục phục vụ qua Gemini trong lúc chờ qualification tương thích. [Tokenizer GPT-OSS](https://github.com/openai/gpt-oss/blob/main/gpt_oss/tokenizer.py) · [Groq API errors](https://console.groq.com/docs/errors)
