# NexEdu — Đánh giá chất lượng sáu model LLM

> Quyết định BO mới nhất và kiểm tra tài khoản ngày 26/11/2026 ở [§12](#12-gemini-hydrogen-và-groq-free-tier-2026-11-26). Các xếp hạng trước đó giữ vai trò bằng chứng lịch sử.
> Kết quả nghiên cứu bổ sung theo yêu cầu BO về reliability của Hydrogen và khả năng hoàn thành Agent 2 bằng Groq ở [§13](#13-hydrogen-reliability-và-groq-deep-research).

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

## 13. Hydrogen reliability và Groq Deep Research

**26/11/2026 ICT · Nghiên cứu và kế hoạch.** Đối chiếu source tại `33daa9f4`, telemetry đã ghi trong repository, phản hồi BO và nguồn công khai. Kế hoạch đề xuất ở [Unified MVP Plan §22.9](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#229-agent-2-deep-research-qua-nhiều-cửa-sổ-groq). Lượt này cập nhật tài liệu, với 0 cuộc gọi inference mới.

### 13.1 Hydrogen trên Gemini Developer API

| Chế độ | Điều xác minh được | Hàm ý cho NexEdu |
| --- | --- | --- |
| **Free Tier Standard** | Hydrogen có Free Tier trên Developer API. BO quan sát timeout, 503 và overload, chưa thấy tài khoản dùng hết rate limit. Ảnh chụp §12 cho một project có các đỉnh 3/5 RPM, 5,9K/250K TPM, 9/20 RPD trong 28 ngày. | Dữ liệu ủng hộ ưu tiên phân tích overload và deadline. Các đỉnh là tổng hợp theo khoảng thời gian và một project, chưa đối chiếu từng request hay cả hai project. [Pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen) · [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) |
| **Paid Standard** | Billing áp dụng cho project. Hydrogen vẫn chạy Standard với các giới hạn và giá theo tier. Google ghi actual capacity có thể thay đổi. Tài liệu đã kiểm tra thiếu số liệu hoặc cam kết giảm 503/timeout của riêng Hydrogen khi bật billing và giữ cùng chế độ Standard. | **Chưa đủ bằng chứng Free Tier thường gặp 503/timeout hơn Paid Standard.** Cũng chưa đủ dữ liệu để nói Paid Standard thường xuyên gặp lỗi hay hai tier có tỷ lệ bằng nhau. Giữ Free Tier theo tiêu chí BO. [Billing](https://ai.google.dev/gemini-api/docs/billing) · [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits#current-rate-limits) |
| **Paid Priority Inference** | Google công bố cơ chế ưu tiên hàng đợi cho Hydrogen trong preview. Developer API yêu cầu chọn `service_tier: priority` trên Interactions API. Mặc định là Standard. Tải tràn có thể xuống Standard, xác nhận tier phục vụ bằng `x-gemini-service-tier`. Cookbook ghi Priority dành cho Tier 2–3, cần xác minh entitlement thực tế nếu xem xét sau. | Có cơ sở kỳ vọng cơ chế ưu tiên hữu ích khi nghẽn, còn thiếu tỷ lệ lỗi đối chứng và kết quả cho workload NexEdu. Transport hiện gọi `generateContent`, nên chỉ bật billing sẽ không chuyển sang Priority. [Priority Inference](https://ai.google.dev/gemini-api/docs/priority-inference) · [Google Cookbook](https://colab.research.google.com/github/google-gemini/cookbook/blob/main/quickstarts/Inference_tiers.ipynb) · [Transport](../../../services/ai-service/src/infrastructure/llm/gemini-transport.ts#L320) |

**Chất lượng bằng chứng công khai.** Rà ngày 26/11 theo exact model ID, `generateContent` / Interactions, API billing tier, 503, timeout và Priority. Nguồn trực tiếp gần nhất với NexEdu là các tái hiện Free Tier bằng REST `generateContent`, gồm một ca prompt ngắn trả 503 do high demand và một project báo 503 gián đoạn trong nhiều ngày. Không có nhóm Paid Standard, mẫu đại diện hoặc denominator đáng tin cậy để suy ra chênh lệch. Một thread Free Tier trên GitHub Actions dùng Interactions ghi nhận mất kết nối chờ trong khi Google có kết quả, nhưng không khóa các biến môi trường và model ở mọi lần gọi. [Tái hiện REST](https://zenn.dev/mckosei/articles/202611-gemini-4-hydrogen-free-tier?locale=en) · [Forum REST](https://discuss.ai.google.dev/t/urgent-persistent-http-503-errors-for-5-days-gemini-api-generatecontent-project-specific-issue/205516) · [Forum CI](https://discuss.ai.google.dev/t/http-503-from-github-actions-but-gemini-3-8-flash-works-in-ai-studio/203537)

Reddit và Google AI Developers Forum có người dùng Google AI Pro gặp lỗi Hydrogen trong AI Studio Playground. Ca đối chiếu rõ nhất ghi cả hai thông tin “không chọn API key” và project còn Free Tier. GitHub có telemetry Hydrogen qua Antigravity với cutoff ở client/proxy, khác Developer API cả đường gọi lẫn timeout. Các quan sát này hữu ích khi xác định lớp lỗi, nhưng không cung cấp mẫu Paid Standard Developer API. Artificial Analysis có benchmark Hydrogen theo mức reasoning và đo lỗi endpoint, gộp lỗi, rate limit và timeout trong số liệu công khai. Không tìm thấy cặp Free/Paid Standard cùng endpoint, cỡ request, workload và điều kiện chạy. Benchmark Google và model khác cũng thiếu phép so sánh này. [Forum Playground](https://discuss.ai.google.dev/t/google-ai-pro-account-stuck-with-persistent-http-503-grpc-14-in-ai-studio-playground-while-free-account-works-at-the-same-minute/204857) · [Reddit](https://www.reddit.com/r/Bard/comments/1y3jvdk/google_ai_studio_model_isnt_available_right_now/) · [GitHub telemetry](https://github.com/router-for-me/CLIProxyAPI/issues/7768) · [Artificial Analysis](https://artificialanalysis.ai/providers/google#reliability) · [Google model evaluation](https://storage.googleapis.com/deepmind-media/gemini/gemini_4_hydrogen_model_evaluation.pdf)

| Tín hiệu | Cách quy nguyên nhân khi đọc telemetry |
| --- | --- |
| **Upstream HTTP 503** | Đọc HTTP status từ transport trực tiếp đến Google, mã `UNAVAILABLE` và reason được allowlist. High demand hỗ trợ kết luận model/provider overload. HTTP 503 chung còn có thể do gián đoạn dịch vụ. HTTP 503 do Kong/BFF cần trace riêng. |
| **Upstream timeout** | Có phản hồi từ Google với `504/DEADLINE_EXCEEDED` hoặc dữ liệu provider xác nhận. Kiểm tra deadline do client gửi và thời điểm dispatch vì 504 cũng có thể phản ánh deadline được đặt từ phía gọi. Mất phản hồi sau khi gửi vẫn giữ certainty/accounting theo journal. |
| **Deadline NexEdu hoặc lỗi mạng** | Phân biệt hết giờ trước dispatch, `LOCAL_DEADLINE_EXCEEDED`/caller abort sau dispatch, hết lease, timeout proxy và transport loss. Agent 2 có deadline tổng 180s, riêng PLAN/DECIDE/SYNTH có 45s/20s/60s. Correlate timestamp queue/dispatch/response và budget còn lại. Khi chưa rõ phía nào hoàn tất, giữ `UNKNOWN`. |
| **Quota exhaustion** | Tách HTTP 429 kèm quota reason và dimension đã xác minh khỏi quota guard/cooldown trước dispatch. Đếm `NOT_SENT` riêng với upstream 429. Dùng journal gốc vì status rút gọn có thể gom nhiều loại. |

[Google API errors](https://ai.google.dev/gemini-api/docs/api-errors) · [Failure diagnostics](../../../services/ai-service/src/capabilities/ai-capability.service.ts#L98) · [Gemini transport](../../../services/ai-service/src/infrastructure/llm/gemini-transport.ts#L280) · [Research bounds](../../../packages/types/src/learning-research.ts#L25)

**Điều kiện xem xét lại billing.** Chỉ dùng dữ liệu đối chứng có tier được xác nhận hoặc, nếu BO sau này cấp quyền, cùng Hydrogen trên `generateContent` cho Free vs Paid Standard. Xen kẽ request cùng thời điểm và nhiều khung tải, dùng cùng egress, endpoint, workload, kích cỡ/thinking/tool/schema/timeout và concurrency dưới quota. Cố định hoặc hoán đổi project giữa các đợt để giảm nhiễu project. Báo số lần thử, tỷ lệ 503 và timeout theo lớp, 429 riêng, p50/p95, chênh lệch và khoảng tin cậy. Chốt trước mức cải thiện có ý nghĩa với BO. Nếu đánh giá Priority, so với Standard trên cùng Interactions API và báo cả tier yêu cầu, tier thực tế và downgrade. Hai câu hỏi cần hai phép so sánh.

### 13.2 Groq Free Tier và nút thắt của Agent 2

- **Bằng chứng sản phẩm.** BO kiểm thử 5 lượt Deep Research và cả 5 đều chỉ hoàn thành một phần. Checkpoint riêng của team cũng ghi một lượt LIVE `PARTIAL` trong 27 giây, có ba nguồn xác minh và PDF tải được. Báo cáo không có trace riêng đủ để quy nguyên nhân cho từng lượt BO hoặc xác định lượt team có trùng mẫu BO. Lượt `COMPLETED` deterministic và PDF 200 không chứng minh Deep Research hoàn chỉnh. [Unified Plan §§22.7–22.8](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#228-final-ai-product-stabilization--intelligent-request-optimization-checkpoint)
- **Bằng chứng model.** Qualification §12 có 14/14 HTTP 200, 12/14 đúng rubric. Một đợt dùng schema Research thật từng gặp HTTP 400 với estimate 3.622 input + 2.000 output, nên lỗi schema là một lớp riêng. Sau sửa wire và prompt, benchmark giá có 2/2 SETTLED, $0. Đây là bằng chứng hữu ích cho từng request có cấu trúc. Đánh giá E2E phải có đủ plan, evidence, synthesis, validate và readback. [Benchmark §12](#12-gemini-hydrogen-và-groq-free-tier-2026-11-26) · [Unified Plan §22.7](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#227-final-ai-product-stabilization--ux-completion-checkpoint)
- **Nút thắt có trong source.** Manager cộng actual usage hoặc reservation của các lượt trong 60 giây, gồm quota dùng chung với capability khác. Khi thiếu, nó từ chối trước dispatch bằng lỗi quota chung. Runner/graph có thể terminalize `PARTIAL` hoặc `FAILED` dù đã lưu checkpoint và còn các bước có thể làm khi capacity trở lại. Groq transport đã đọc `Retry-After` cho 429 và journal giữ cooldown, nhưng request đã gửi thiếu usage authoritative vẫn là `UNKNOWN`. Đây là hai nhánh cần xử lý riêng. [Admission](../../../services/ai-service/src/capabilities/ai-capability.service.ts#L2755) · [429 journal](../../../services/ai-service/src/capabilities/ai-capability.service.ts#L3405) · [Graph synthesis](../../../services/ai-service/src/learning-research/research-graph.ts#L942) · [Runner terminalization](../../../services/ai-service/src/learning-research/research-runner.service.ts#L1857)

**Một key có thể đủ về capacity cho tác vụ hữu hạn.** Groq công bố GPT-OSS 120B Free Plan có **8.000 TPM, 200.000 TPD, 30 RPM và 1.000 RPD**, khớp readback lịch sử ở §12. Limit còn lại phụ thuộc toàn organization và workload cùng model. Nếu từng request vừa một cửa sổ trống, tổng nhiều request có thể trải qua nhiều cửa sổ. Ví dụ minh họa, ba bước dự trù 5.500 + 5.500 + 6.000 = 17.000 token, cần ít nhất ba cửa sổ tương đương khi tính theo 8.000 TPM. Với mỗi lượt chờ khoảng một phút tối đa trong điều kiện không cạnh tranh và không có cooldown dài, thời gian khoảng hai phút chờ cộng thời gian đọc nguồn và inference. Đây là tính toán, chưa phải latency quan sát. Với 17.000 token thực tính quota mỗi báo cáo, 200.000 TPD cho tối đa 11 báo cáo/ngày ngay cả khi không có traffic khác. Số thực tế phải tính theo usage, cache, reservation và tải của Agent 1/CV/JD/Creator. Khi chạm TPD hoặc hết ngân sách task thì qua cửa sổ phút tiếp theo vẫn chưa đủ điều kiện chạy. [Groq rate limits](https://console.groq.com/docs/rate-limits) · [NexEdu quota accounting](../../../services/ai-service/src/capabilities/ai-capability.service.ts#L2755)

**Request riêng lẻ quá lớn cần chia nhỏ.** Nếu input thực tế cộng output/reasoning cần dự trù đã vượt sức chứa cửa sổ trống, chờ thêm cũng không giúp. Giảm phần schema theo mode, rút gọn input đúng bằng chứng liên quan, chia theo câu hỏi hoặc section và tổng hợp từ kết quả có cấu trúc. Giữ headroom cho schema, tool/template overhead và reasoning. Context window của model là giới hạn khác. GitHub có tái hiện GPT-OSS 120B trả HTTP 413 với thông tin TPM 8.000. Bên triển khai cần phân loại 413 theo body đã lọc hoặc preflight, vì 413 cũng có thể do giới hạn kích thước HTTP. 400 schema, JSON lỗi, output bị cắt và citation sai cần kiểm wire, schema và evidence tương ứng. [Groq model card](https://console.groq.com/docs/model/openai/gpt-oss-120b) · [Structured Outputs](https://console.groq.com/docs/structured-outputs) · [GitHub OpenClaw](https://github.com/openclaw/openclaw/issues/147644) · [GitHub codex-router](https://github.com/duolahypercho/codex-router/issues/449)

### 13.3 Phạm vi quota và giá trị của thêm key

| Phạm vi | Kết luận |
| --- | --- |
| API key | Credential thuộc project, hữu ích khi phân quyền, theo dõi hoặc thay key bị thu hồi. Hai key trong một project dùng cùng budget. |
| Project | Kế thừa limits organization hoặc đặt trần thấp hơn theo model. Có thể phân bổ tải hợp lệ giữa các ứng dụng trong trần chung. |
| Organization và model | Groq tính quota tại organization theo model. Cùng GPT-OSS 120B trong hai project vẫn chia sẻ 8.000 TPM theo entitlement hiện tại. Một số org có ITPM/OTPM riêng cần đối chiếu Console. |
| Account | User/account dùng để truy cập membership và quản trị organization. Tài liệu xác định organization là đơn vị rate limit. Không có bằng chứng thêm user hoặc account sẽ tăng capacity hợp lệ cho workload này. |

[Groq rate limits](https://console.groq.com/docs/rate-limits) · [Groq projects](https://console.groq.com/docs/projects)

Key dự phòng chỉ cải thiện khả năng vận hành khi lỗi nằm ở credential riêng và đã xác minh route dự phòng có quyền, ZDR, profile và accounting cùng pool. Nó không xử lý TPM/TPD chung, provider overload hay kết quả dispatch bất định. NexEdu tiếp tục dùng một key hiện có. Đề nghị tăng capacity chỉ khi quyền và giới hạn mới được provider xác nhận và BO phê duyệt, trong phạm vi $0.

### 13.4 Các phương án

| Phương án | Hoàn thành, chất lượng và citations | Token và thời gian | Phục hồi, độ phức tạp, chi phí |
| --- | --- | --- | --- |
| Giữ fast-fail hoặc thêm sleep trong runner | Fast-fail đã cho `PARTIAL`. Sleep có thể qua một cửa sổ nếu request vừa, nhưng giữ nguyên rủi ro schema, evidence coverage và một request quá lớn. | Ít thay đổi. Sleep giữ worker slot và tiêu deadline 180s. | Không có lịch resume bền vững khi quá tải hoặc restart. $0 nhưng không đạt yêu cầu. |
| **Checkpoint/resume G3 + synthesis nhỏ theo câu hỏi** | Có thể hoàn thành với repo nguồn hiện có và workload vừa giới hạn. Từng claim gắn evidence ID/locator, validator xác minh trước khi ghép và xuất PDF. | Thêm bước tổng hợp nếu payload lớn. Chỉ gửi phần liên quan, dùng lại kết quả đã lưu. Chấp nhận chờ nhiều phút. | Dùng lại LangGraph, task/outbox PostgreSQL, Redis permit và Manager. Công việc chính là phân loại capacity, resume an toàn, schema nhỏ và nghiệm thu. Mục tiêu $0. |
| Đưa vào framework durable hoặc nhóm agent mới | Có thêm công cụ orchestration. Chất lượng vẫn phụ thuộc schema, bằng chứng, quota và thuật toán tổng hợp. | Có thể lặp prompt và cạnh tranh cùng pool khi chạy song song. | Tăng nơi lưu state, chi phí tích hợp và đối soát. Chưa có gap bắt buộc thay G3. |
| Tạm ẩn entry point Deep Research theo quyết định BO | Không có báo cáo mới cho người dùng. Giữ giá trị của báo cáo đã lưu và có thể đưa lại sau khi đạt gate. | Không có inference mới cho lane đã ẩn. | Phương án có thể đảo ngược nếu thử nghiệm không đạt, theo scope sản phẩm BO duyệt. |

**Kinh nghiệm áp dụng.** LangGraph mô tả resume từ checkpoint và lưu riêng kết quả cho bước có side effect/nondeterminism để tránh chạy lại khi khôi phục. NexEdu đã quản lý durable state trong G3, nên dùng pattern đó với journal hiện tại. Open Deep Research lưu bằng chứng ra ngoài prompt và nén findings trước khi viết. STORM dùng truy xuất cùng dàn ý để tạo báo cáo có nguồn. LangChain cũng ghi nhận viết section song song từng làm báo cáo rời rạc. Áp dụng theo tuần tự, dùng outline và claim đã xác minh để ghép báo cáo, thêm bước rà soát ngắn chỉ khi đo được lợi ích. Các hệ thống này chứng minh pattern thực tế, chưa chứng minh chất lượng GPT-OSS 120B trên quota của NexEdu. [LangGraph.js Durable Execution](https://docs.langchain.com/oss/javascript/langgraph/durable-execution) · [Open Deep Research](https://github.com/langchain-ai/open_deep_research) · [LangChain context management](https://www.langchain.com/blog/context-management-for-deepagents) · [STORM](https://github.com/stanford-oval/storm)

**Prompt caching là tối ưu bổ sung.** Groq hỗ trợ cache tự động exact-prefix cho GPT-OSS 120B. Cache hit không tính vào quota theo tài liệu, nhưng credit đến sau xử lý và hit không bảo đảm. Admission phải tính như cache miss. Có thể xem `usage.prompt_tokens_details.cached_tokens` và quota headers trong grant sau để đo tác động thực tế trên route Free đã bật ZDR. Giữ instruction/schema chung ở prefix, thay phần evidence theo bước. PostgreSQL giữ artifacts hoàn thành để bỏ cả lượt inference khi resume. [Groq prompt caching](https://console.groq.com/docs/prompt-caching) · [Data Controls](https://console.groq.com/docs/your-data)

### 13.5 Quyết định đề xuất cho BO

1. **Gemini billing.** Chưa có đủ bằng chứng Paid Standard giảm 503/timeout của Hydrogen so với Free cùng điều kiện. Paid Priority áp dụng cơ chế ưu tiên riêng và cần đánh giá riêng. Giữ billing hiện tại.
2. **Một key Groq 8.000 TPM.** Đủ về nguyên lý cho các bước được chia nhỏ qua nhiều cửa sổ, với điều kiện tổng usage, deadline, rights và ngân sách còn đủ. Chưa chứng minh hoàn thành Research qua nhiều cửa sổ trên LIVE. Giữ một key.
3. **Phương án NexEdu.** Tái sử dụng G3/LangGraph, checkpoint theo bước, chờ bằng outbox, synthesis từ evidence có cấu trúc và kiểm claim/citation ở cuối.
4. **Agent 2.** Ưu tiên tái cấu trúc và nghiệm thu lại Deep Research trước khi coi đạt yêu cầu BO. Nếu báo cáo hoàn chỉnh và có nguồn vẫn không đạt trên Free Tier sau pilot có giới hạn, trình BO tạm ẩn entry point Deep Research. Chưa có cơ sở loại bỏ Agent 2. [Implementation plan §22.9](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#229-agent-2-deep-research-qua-nhiều-cửa-sổ-groq)

### 13.6 Phạm vi cập nhật theo quyết định BO

Agent 2 cần hoàn thành cùng một workflow bằng Hydrogen, GPT-OSS 120B hoặc phối hợp theo bước. Giữ kết luận về billing ở §13.1 và bằng chứng 5 lượt BO `PARTIAL` ở §13.2. §13.7–13.10 mở rộng hướng đã chọn ở §13.5 cho cả hai provider. Mặc định khởi đầu đề xuất Gemini khi healthy, chọn Groq sớm nếu Gemini đang nghẽn và route Groq đủ điều kiện. Năng lực chạy đủ workflow trên Groq là điều kiện để ưu tiên Groq khi tải chuyển sang đó. Ưu tiên Groq lâu dài chỉ khi có bằng chứng vận hành về tỷ lệ báo cáo hữu ích, chất lượng citation và headroom cho các capability khác. [Thiết kế §22.9](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#229-agent-2-deep-research-qua-nhiều-cửa-sổ-groq)

### 13.7 Tương thích provider và reasoning

| Yêu cầu theo bước | Gemini 4 Hydrogen qua `generateContent` | Groq GPT-OSS 120B qua Chat Completions | Quyết định |
| --- | --- | --- | --- |
| Output có cấu trúc | JSON Schema theo tập keyword hỗ trợ, cộng parse/Zod. | `response_format: json_schema`. Strict mode hỗ trợ GPT-OSS 120B, yêu cầu objects đóng và mọi trường có mặt. Các schema Research hiện hành có trường optional và dùng `strict: false`. | Project schema theo mode và bước. Giữ v1 đang phục vụ. Cho contract mới đủ nhỏ, dùng struct đóng và explicit nullable chỉ khi Zod, adapter và exact wire đã xác minh. Giữ app validation cho cả hai. |
| Tools | Có function calling. Nếu dùng vòng native tool riêng, signature thuộc đúng call/provider và phải giữ theo contract Google. | Native tools và schema-only là chế độ riêng. Groq Structured Outputs loại trừ tool use và streaming. | Deep Research mới dùng JSON plan/action để owner chạy readers hiện có, không thêm native-tool round trip. Giữ compatibility native tools cho capabilities khác. Không bật Google Search paid hoặc Groq built-in search. |
| Reasoning | `LOW/MEDIUM/HIGH/XHIGH`, mặc định upstream `HIGH`. `MINIMAL` không hợp lệ. Source Research đang đặt `LOW`. | `low/medium/high`, mặc định model `medium`. Adapter đặt `low` cho schema và tools. Completion budget gồm reasoning. | Policy nội bộ chọn mức dựa theo độ khó, adapter map chính tả và giới hạn. Không yêu cầu hoặc lưu thought summaries, raw reasoning hay signature trong Research state. |
| Accounting | COUNT preflight riêng, prompt/thought/candidate/cached counters từ `usageMetadata`; thoughts được tính vào output trong registry hiện tại. | Ước lượng payload cục bộ, settle từ input/completion thực, reasoning và cached tokens là các trường con nếu upstream có. | Giữ physical call, gross input/output và reservation. Thu riêng cached/reasoning totals để phân tích, tránh cộng reasoning hai lần. Không mặc định cache hit để dispatch. |

[Gemini thinking](https://ai.google.dev/gemini-api/docs/thinking?generate-content=true) · [Gemini Structured Outputs](https://ai.google.dev/gemini-api/docs/structured-output?generate-content=true) · [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling?generate-content=true) · [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs) · [Groq reasoning](https://console.groq.com/docs/reasoning) · [Groq adapter](../../../services/ai-service/src/infrastructure/llm/groq-provider.ts#L244) · [Gemini usage mapping](../../../services/ai-service/src/infrastructure/llm/provider-registry.ts#L677)

**Mức khởi đầu để Gemini triển khai.** PLAN đơn giản và DECIDE cần model dùng LOW/low. Retrieval, dedupe, trích quote, kiểm phiên bản và ghép citations ưu tiên code. ANALYZE so sánh/mâu thuẫn và SYNTH cần dung hòa nhiều kết luận dùng MEDIUM/medium, còn synthesis có outline và claims đã xác minh bắt đầu LOW/low. Chỉ dùng HIGH/high cho ca phức tạp có evidence đối chiếu và ngân sách đủ visible output lẫn reasoning. Không escalation chỉ do timeout, evidence thiếu hoặc JSON invalid. Giữ XHIGH ngoài pilot vì tăng rủi ro truncation và timeout. Chọn mức thấp nhất đạt rubric sau khi đo usage, latency và useful output theo bước. [Gemini thinking levels](https://ai.google.dev/gemini-api/docs/thinking?generate-content=true#understanding-thinking-levels) · [Groq reasoning](https://console.groq.com/docs/reasoning)

### 13.8 Token và caching trên wire

**Đo offline mới.** Chạy trực tiếp `AiProviderRegistry.prepare` / `GroqProviderAdapter.prepare` từ TypeScript với `node --import tsx -`, thay `fetch` bằng hàm từ chối, chỉ dùng fixture synthetic `TECH_DECISION`. Dùng `js-tiktoken` hiện có với `o200k_base` cho JSON messages/schema. Harmony dùng cùng BPE text và có special tokens khác. Tổng dự trù dùng đúng heuristic đang có (1,15 × messages/tools có framing + nửa schema tương ứng + 450, cộng output cap). Đây là phép đo wire và reservation cục bộ, chưa đo token Groq thực hoặc token Gemini theo số byte. [Groq adapter](../../../services/ai-service/src/infrastructure/llm/groq-provider.ts#L326) · [OpenAI tokenizer](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py) · [Harmony format](https://github.com/openai/harmony/blob/main/docs/format.md)

| Bước | Groq wire bytes | Messages / schema (ước lượng token) | Groq dự trù input + output cap | Gemini wire bytes |
| --- | ---: | ---: | ---: | ---: |
| PLAN | 3.102 | 246 / 434 | 970 + 1.200 = 2.170 | 3.016 |
| DECIDE | 3.085 | 308 / 379 | 1.014 + 300 = 1.314 | 3.073 |
| SYNTH, 1 evidence | 7.951 | 748 / 1.022 | 1.841 + 4.500 = 6.341 | 7.588 |
| SYNTH, 8 evidence | 15.518 | 2.288 / 1.022 | 3.612 + 4.500 = 8.112 | 15.155 |

Ở fixture 1 evidence, PLAN + DECIDE + SYNTH dự trù 9.825 token nhưng từng request vừa cửa sổ trống. Pacing giải quyết phần vượt tổng. Fixture 8 evidence cần giảm payload/bound có căn cứ hoặc chia section vì 8.112 token vượt guard ngay khi cửa sổ trống. Tám evidence là hai kích thước đầu vào của cùng hình dạng schema, không phải benchmark chất lượng hoặc đề xuất giảm số nguồn. Cần giữ discriminators, provenance, constraint và quote đủ ngữ cảnh. Chỉ gửi excerpt sát question và tiêu chí, loại trùng exact hash/locator và các field server tự hydrate. Giữ objective, version, date, đơn vị và phản chứng. Tránh lặp schema trong prompt, chuyển instructions ổn định lên đầu, giới hạn enum/field theo mode. Dùng draft nhỏ có claims và anchors, lắp ghép theo outline với URL/labels từ server. Conversation chỉ cung cấp objective/constraints đã chuẩn hóa, nguồn có quyền và tham chiếu được phép. [NexEdu payload builder](../../../services/ai-service/src/infrastructure/llm/provider-registry.ts#L1095)

**Gemini COUNT và accounting.** Hiện mỗi generation có COUNT journal riêng rồi GENERATE. `countTokens` báo input, miễn phí và có quota riêng theo Google. NexEdu không trừ nó vào inference quota Hydrogen, còn physical calls và deadline vẫn tính. PLAN trước đây có +881 prompt tokens quan sát so với COUNT khi structured. Source hiện giữ headroom theo payload, 1.500–6.000. Giảm COUNT bằng cách bỏ lượt trên nhánh deterministic, kiểm eligibility/cooldown và budget trước COUNT, dùng lại kết quả của attempt settled cùng payload/pin khi API contract và guard cho phép. Chỉ cân nhắc memo exact wire hash + model/project/profile/serializer/schema/hardened estimator, TTL ngắn, khi trace chứng minh COUNT bị lặp và permit accounting giữ nguyên. Schema/payload thay đổi hoặc sát trần phải count lại. Không lấy byte hay cached tokens làm COUNT thay thế. [Gemini tokens](https://ai.google.dev/gemini-api/docs/tokens?generate-content=true) · [Billing FAQ](https://ai.google.dev/gemini-api/docs/billing#is-gettokens-billed) · [Headroom](../../../services/ai-service/src/capabilities/ai-capability.service.ts#L268)

| Cơ chế | Điều kiểm chứng được | Áp dụng và giới hạn |
| --- | --- | --- |
| **Groq Automatic Prompt Caching** | GPT-OSS 120B được liệt kê. Exact prefix trong volatile memory, hết hạn sau 2 giờ không dùng. Groq Trust Center xác nhận bật ZDR vẫn giữ cache này vì prefix không được lưu at rest. Docs chỉ công bố ngưỡng theo model trong khoảng 128–1.024 token. `prompt_tokens_details.cached_tokens` là subset của `prompt_tokens`. Groq nói cached tokens được loại khỏi rate limits sau xử lý, nên vẫn có thể gặp 429 khi burst. | Caching tự động và không có phụ phí, tài liệu không nêu yêu cầu nâng plan. Với NexEdu, giữ instruction, ví dụ ngắn hoặc schema cùng step family ổn định. Chỉ lặp evidence thật sự cần, đúng rights/version/scope. Không padding hoặc priming request. Ngưỡng riêng của 120B, hit rate và hiệu ứng riêng trên TPM/TPD của Free route hiện chưa đo. Đo usage, headers/Console, `prompt_time` và end-to-end latency trong grant hợp lệ. Admission tính gross cache miss, ledger giữ cả gross và cached thực nhận. |
| **Gemini implicit cache** | Hydrogen Standard Free pricing ghi cache miễn phí, chỉ implicit. Ngưỡng 4.096 token, prefix chung gần nhau. Gemini 4 có quy tắc thêm 2.050 token cho full replay cache ở multi-turn. `generateContent` báo `usageMetadata.cachedContentTokenCount`. | Thụ động theo dõi trên request hợp lệ. Cache-hit rate, retention hiệu dụng và quota credit của Free route chưa đo. Không tạo cache resource, không kéo dài prompt chỉ để đạt ngưỡng. Không đưa dữ liệu trái terms vào prefix, Free Tier Google có điều khoản data-use riêng. |
| **Redis exact-match response cache** | Cache câu hỏi GENERAL độc lập theo policy hiện tại của Agent 1, hit bỏ inference cả lượt. | Giữ scope/TTL hiện tại. Research tiến hành từ bước chưa xong, giữ artifact theo task/owner. |
| **PostgreSQL checkpoint** | Lưu domain state, settled artifact và checkpoint theo task. | Đây là nguồn khôi phục và tránh chạy lại bước đã hoàn thành qua restart/provider switch. Không phụ thuộc provider cache, Redis response cache hoặc conversation history. |

[Groq caching](https://console.groq.com/docs/prompt-caching) · [Groq Trust Center FAQ về cache và ZDR](https://trust.groq.com/faq?s=eq3eiww1l37u836jt4dxc) · [Gemini caching](https://ai.google.dev/gemini-api/docs/caching?generate-content=true) · [Hydrogen pricing và data use](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen) · [Gemini Developers Forum](https://discuss.ai.google.dev/t/gemini-4-hydrogen-does-implicit-caching-hit-when-independent-requests-share-the-same-large-prefix/200820)

### 13.9 Routing, tải đồng thời và tính khả thi

| Chính sách | Lợi ích và chi phí vận hành | Kết luận |
| --- | --- | --- |
| Gemini Primary → Groq backup kiểu cả tác vụ | Tiết kiệm pool Groq khi Hydrogen khỏe, nhưng pin provider cho phần còn lại và có thể mất lượt/giây thử Gemini lúc đã cooldown. | Kế thừa thứ tự ưu tiên ở điều kiện normal. Thay cơ chế chọn cho Research mới bằng per-step. |
| Groq luôn Primary | Tận dụng model đã có wire success, nhưng 8.000 TPM/200.000 TPD làm dễ nghẽn synthesis và tranh capacity với Agent 1, CV/JD, Creator. Chưa có completion-rate và semantic quality matched để biện hộ. | Chỉ cân nhắc sau evidence vận hành và quyết định BO. |
| Gemini preferred khi khỏe, Groq preferred khi Gemini suy giảm | Skip cooldown không tốn generation. Cho phép quan sát phục hồi qua learner work hợp lệ. | Chọn làm policy mặc định cho pilot theo bước, với health scope đúng và không tự thay `ENABLED`. |
| Chọn route theo capacity từng bước | Xử lý được khi pool này hết quota, pool kia vừa request hoặc vừa hồi phục. | Kết hợp với hàng trên. Lọc qualification/consent/schema trước, rồi chọn route có budget và capacity, thứ tự ưu tiên ổn định. Chưa cần weighted scoring. |

**Throughput minh họa, chưa phải đo tải thật.** Với mỗi tác vụ gọi (g) generation và dùng (t) token gross hoặc dự trù đồng nhất, giới hạn trên trong một cửa sổ là giá trị nhỏ hơn giữa phần request còn lại chia (g) và phần token còn lại chia (t). Đây là throughput dài hạn, nhiều tác vụ có thể nằm vắt qua cửa sổ. Tính sau traffic, headroom và các reservation cùng pool của Agent 1/CV/JD/Creator. Với Groq Free, 4 generation / 12.000 token gross tương đương trần lý thuyết **16 tác vụ/ngày** khi rảnh. Nếu traffic khác và headroom dùng 50.000 TPD thì còn **12**, dù public RPD 1.000. 8.000 TPM chỉ cho 0,67 tác vụ/phút theo token trung bình khi pool rảnh, với điều kiện từng call vừa cửa sổ và không bị overhead xếp lịch. Concurrency cao hơn không nhân quota.

Với **một** Gemini project đã readback 5 RPM/250.000 input TPM/20 RPD, nếu 4 generation/tác vụ và task dùng khoảng 12.000 input thì RPD cho tối đa **5 tác vụ/ngày** khi rảnh. Nếu project thứ hai được xác minh có 20 RPD độc lập và đủ rights, hai project tối đa **10** theo cùng giả định, trước lưu lượng khác. COUNT vẫn tốn thời gian/physical calls. Trong vận hành Gemini TPM dễ ít ràng buộc hơn RPD tại cỡ payload này, còn cả hai dự báo phải giảm theo 503/timeout, unknown debit, mức hữu dụng, quyền route và competing workloads. Một restart hay nửa đêm không đảm bảo capacity. [Readback §12](#12-gemini-hydrogen-và-groq-free-tier-2026-11-26) · [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

**Đo route theo kết quả.** Thu step/case mode, policy version, route và effort, physical requests, outcome/certainty, reason đã lọc, raw-to-reserved margin, gross/usage/reasoning/cache counts, wait và provider time, completion rate và claim support. Đo hàng đợi/sự suy giảm Agent 1/CV/JD/Creator cùng thời điểm. So sánh primary policy bằng cùng corpus, mục tiêu báo cáo, scope nguồn và workload, giữ riêng lỗi schema và authorization. Pilot 5 ca chỉ đủ xác minh khả năng chạy và đọc lại. Quyết định đổi primary cần cửa sổ quan sát và tiêu chí do BO chốt sau pilot.

### 13.10 Technology disposition

| Quyết định | Công nghệ/pattern | Lý do |
| --- | --- | --- |
| KEEP | LangGraph.js StateGraph, Zod, provider manager và journal/accounting, deterministic intent và Redis exact-match | Giữ engine và contracts có sẵn. Tách G3 persistence khỏi graph runtime. |
| REUSE | PostgreSQL `ResearchTask.usageJournal`, G3 Kafka/outbox, Redis permits/quota/cooldown, approved readers và renderer | Đã có durable owner, job delivery, source boundary và render canonical. Mở rộng hẹp version JSON và giao diện. |
| ADAPT | LangGraph durable execution, Open Deep Research và STORM | Checkpoint theo boundary, giữ kết quả nondeterministic đúng step. Nén findings theo question, tạo outline theo evidence và synth tuần tự. Open Deep Research ghi nhận parallel section writing có thể làm báo cáo rời rạc. Nhánh nguồn/claims ở NexEdu cần cùng một outline và validator. |
| SIMPLIFY | TF/keyword và token overlap để chọn excerpt, decode provider wire | Dùng metadata/locator/hash và comparator deterministic trước. Bỏ Gemini wire làm IR cho Research mới. Giữ helpers hiện có và native tools của lanes khác. |
| ADD IF NECESSARY | Tokenizer Harmony đầy đủ, count memo, một lượt reconcile báo cáo | Chỉ thêm khi fixture/telemetry chứng minh lỗi estimate, duplicate COUNT hoặc cohesion còn thiếu. Reuse tokenizer đang có cho lexical sizing, giữ headroom và ghi nhận settlement. |
| REJECT | Checkpointer thứ hai, framework durable mới, multi-agent fan-out, semantic cache, vector DB, nhiều key để tăng quota, paid grounding | Không cần để giải quyết quota wait, state portability và trích dẫn. Tăng complexity, cạnh tranh quota hoặc thay đổi quyền sử dụng. |

[LangGraph Durable Execution](https://docs.langchain.com/oss/javascript/langgraph/durable-execution) · [Open Deep Research](https://github.com/langchain-ai/open_deep_research) · [Bài viết của nhóm Open Deep Research](https://www.langchain.com/blog/open-deep-research) · [LangChain context management](https://www.langchain.com/blog/context-management-for-deepagents) · [STORM paper](https://arxiv.org/abs/2402.14207) · [Reddit developer workload](https://www.reddit.com/r/AI_Agents/comments/1wvy6b7/multiagent_system_burns_45_llm_calls_per_task_and/) · [GitHub Groq 413](https://github.com/openclaw/openclaw/issues/147644)

### 13.11 Chất lượng và giới hạn evidence

Validator hiện tại kiểm ID/URL, version và lexical overlap. Nó có thể hạ claim thiếu citation thành `INSUFFICIENT` nhưng v1 vẫn giữ status báo cáo `COMPLETE`, như regression test hiện hành. Kiểm allowed question IDs cũng chưa chứng minh tất cả câu hỏi bắt buộc đã được trả lời. Cổng V2 phải kiểm coverage và material claim support trước terminalization. Với positive pilot, reviewer đối chiếu kết luận với excerpt/locator/version và phản chứng trong bộ gold, kể cả citation ID thật nhưng trích sai ý. Test v1 tiếp tục giữ ý nghĩa lịch sử. [Validator](../../../services/ai-service/src/learning-research/research-validator.ts#L240) · [Regression v1](../../../services/ai-service/test/learning-research/research-foundation.test.ts#L844) · [STORM evaluation](https://aclanthology.org/2024.naacl-long.347/)

PDF và Agent 1 handoff là hai readback cần kiểm claim, caveat và citation. PDF signature/link hiện đủ để kiểm file format, chưa chứng minh nội dung khớp. Handoff hiện tạo summary giới hạn 4.000 ký tự có thể cắt danh sách nguồn. Plan yêu cầu xác minh provenance khi handoff dài và kiểm nội dung trích từ PDF với cùng canonical result. [PDF tests](../../../services/ai-service/test/learning-research/research-pdf-renderer.test.ts#L134) · [Handoff source](../../../services/ai-service/src/learning-research/research-handoff.service.ts#L123)

Về preflight, đã xác nhận ba nhánh đọc khác nhau. Agent 2 phụ thuộc `primary.available` ở cả form và payload. Agent 1 tổng hợp authority/worker/capacity và có nhánh Groq chỉ đo Redis khả dụng. CV/JD dùng snapshot capability lấy khi actor đổi và có fallback theo code. Các nhánh này giải thích vì sao UI có thể báo sớm và khác admission, còn thiếu trace đã đối chiếu để quy một nguyên nhân chung cho từng lượt BO. [Trace và phương án §22.9.4](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#2294-availability-trước-luồng-gửi-yêu-cầu)

## 14. Vibi VNAI Pro: DeepSeek-V4-Flash và Qwen3.8-Flash

**26/11/2026 · Hai lần thử LIVE trên Creator metadata tổng hợp.** Một lượt đọc `/v1/models` trả HTTP 200 trong 575 ms với 34 ID, gồm `deepseek-v4-flash`, `deepseek-v4.1-flash` và `qwen3.8-flash`. Vibi công bố Chat Completions và Responses tại `https://vibi.top/v1` và yêu cầu kiểm tra tính năng theo model, key và upstream channel. [Vibi Client Tools](https://vibi.top/docs-setup/en/docs/clients) · [Vibi API keys](https://vibi.top/docs-setup/en/docs/api-keys)

| Khả năng cho NexEdu | DeepSeek `deepseek-v4-flash` | Qwen `qwen3.8-flash` | Trạng thái Vibi |
| --- | --- | --- | --- |
| ID/version và context | API trực tiếp của DeepSeek định tuyến tên cũ sang DeepSeek-V4.1-Flash-1017 (`deepseek-flash`), context 1M, output tối đa 384K. | Context 1M, input tối đa 991.808 (983.616 thinking), output tối đa 131.072. | Cả hai ID có trong catalog. Snapshot upstream và effective context của Vibi chưa xác nhận. |
| Structured decision và tool calls | Upstream công bố JSON output và tool calls. | Upstream công bố function calling và JSON Schema. | DeepSeek qua Vibi hoàn tất case JSON đơn giản. Tool choice, tool arguments, streaming, strict JSON Schema và Responses chưa kiểm chứng. |
| Capacity/latency | Direct API: input cache miss $0.15 off-peak / $0.30 peak, output $0.60 / $1.20, cache hit $0.003 / $0.006 per 1M; concurrency 2.500. | Direct Model Studio Global: CNY 0.8 input / 2.7 output; Singapore International: CNY 1.094 / 3.427 per 1M. Region/deployment changes price. | Vibi `/api/pricing` + `/api/status` list China `group_ratio=0.9`, `quota_per_unit=500000`; raw model ratios: DeepSeek `.625` / completion `1.8` / cache `.02`; Qwen `.65` / `2.923076923077` / `.115384615385`. Applying NewAPI's $2/M base-rate formula gives inferred input/output/cache-hit $1.125/$2.025/$0.0225 and $1.17/$3.42/$0.135 per 1M respectively. Separate `deepseek-v4.1-flash` ratio `37.5` implies $67.50/$67.50/M. These are ratio-derived estimates, not measured charges; account overrides, actual model/channel mapping, quota conversion and settlement remain unknown. Vibi limits, throughput and p50/p95 remain unknown. |
| Source safety / privacy | Direct DeepSeek policy mô tả input retention/use; downstream app phải thông báo và có quyền gửi dữ liệu. | Alibaba ZDR áp dụng theo workspace/API path cụ thể, với ngoại lệ cho metadata và safety logs. | Chưa tìm thấy Vibi retention/DPA/subprocessor, residency, training/use, deletion hoặc upstream-routing commitments. Chặn mọi dữ liệu NexEdu private cho tới khi xác minh data-flow, contract và export rights. |

Từ bảng giá Vibi, chi phí input ước tính bằng $2/M × model ratio × group ratio. Output nhân thêm completion ratio và cache hit nhân thêm cache ratio. Tài khoản có thể có hệ số riêng. Hai ID DeepSeek trong catalog cần đối chiếu chính xác với model và channel khi lặp lại phép đo. [Vibi pricing](https://vibi.top/api/pricing) · [Vibi status](https://vibi.top/api/status) · [NewAPI ratio rules](https://docs.newapi.pro/en/docs/guide/console/settings/rate-settings)

Nguồn upstream cho context, API và quyền xử lý dữ liệu. [DeepSeek model/pricing](https://api-docs.deepseek.com/quick_start/pricing/) · [Qwen3.8-Flash](https://help.aliyun.com/en/model-studio/qwen3-8-flash) · [Qwen function calling](https://help.aliyun.com/en/model-studio/qwen-function-calling) · [Qwen structured output](https://help.aliyun.com/en/model-studio/qwen-structured-output) · [Alibaba retention/ZDR](https://www.alibabacloud.com/help/en/model-studio/data-retention-policy.md) · [DeepSeek Open Platform terms](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html)

DeepSeek hoàn tất Creator metadata trong 4,22 giây. Vibi ghi nhận 74 input token, 28 output token và $0,000140. JSON chứa hai chủ đề SQL JOIN và UNION. Qwen trả HTTP 503 sau 2,92 giây trên cùng workload. Ledger giữ `UNKNOWN`, reservation $0,011070 và cooldown. Grant dừng ở 2/16 lần gửi và 1 ca settled. Trang Check usage chỉ ghi nhận lượt DeepSeek tại thời điểm đối soát. Cỡ mẫu này chưa đủ để xếp hạng độ ổn định, tiếng Việt, reasoning, tỷ lệ cache hit hay p50/p95. [Vibi Check usage](https://vibi.top/docs-setup/en/usage) · [Unified Plan §22.12](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#2212-vibi-provider-qualification--2026-11-26)

Giữ trạng thái ứng viên cho cả hai model. DeepSeek được ưu tiên kiểm tiếp nhờ ca Creator đã settle và dự toán thấp hơn trong nhóm `model - china`. Pilot trước có Gemini Hydrogen 2/2 HTTP 503 và Groq 11/11 HTTP 200, với giới hạn Groq 8.000 TPM và chờ qua nhiều cửa sổ. Khi có đủ evidence về workload và quyền export, ứng viên phù hợp là định tuyến theo capability/capacity. Groq Free xử lý ca vừa cửa sổ đã đủ chuẩn, Vibi chỉ nhận ca đủ quyền khi cần capacity khác hoặc payload lớn. [Unified Plan §22.11](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#2211-live-pilot-qualification-results-grant-9bced20b--post-live-root-cause-stabilization)

## 15. Phép thử Development sau cutover

BO chọn Groq GPT-OSS 120B cho luồng tương tác thông thường và DeepSeek V4 Flash qua Vibi cho Research có quyền export. Chính sách giữ Groq 8.000 TPM, không áp cửa sổ này cho Vibi. Vibi rate-limit thực tế theo key chưa được công bố hoặc quan sát đủ trong các lượt thử. Qwen kết thúc đánh giá. [Vibi client documentation](https://vibi.top/docs-setup/en/docs/clients)

| Research V2 fixture | Journal và chất lượng | Chi phí |
| --- | --- | --- |
| LEFT JOIN và UNION ALL, hai seed PostgreSQL công khai | 2 lượt settled. ANALYZE chạm `max_tokens=1800`, báo cáo `PARTIAL` và PDF 68.830 byte. 2.585 input và 2.396 output. | Ledger ước tính $0,007761. Vibi ghi khoảng $0,00776 khi trừ lượt Creator đã đối soát. |
| UNION và UNION ALL, sắp xếp kết quả PostgreSQL 16, prompt ANALYZE gọn | 6 lượt settled trên PLAN, 4 ANALYZE và SYNTH. 10.107 input, 3.677 output, 1.920 cached, reasoning reported 0. Hai finding có citation hợp lệ, hai finding thiếu nguồn. Báo cáo `PARTIAL`, PDF 58.530 byte. | Vibi Check usage tăng đúng 6 lượt, 10.107 input, 3.677 output và khoảng $0,01670. Ledger ước tính $0,016704. |

Cả hai ca đi qua Development Web, BFF, Kong, AI và durable worker. Ledger trong phép thử ghi 0 lượt Gemini, 0 lượt Qwen, 0 `UNKNOWN` mới. Bằng chứng này xác nhận đường đi, settlement và PDF của Vibi DeepSeek trên dữ liệu công khai. Chất lượng chưa đạt báo cáo `COMPLETE`, chưa đủ mẫu p95 hoặc throughput, và quyền xử lý dữ liệu riêng tư ở upstream vẫn chưa có bằng chứng. [Vibi Check usage](https://vibi.top/docs-setup/en/usage) · [Unified Plan §22.13](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#2213-final-development-provider-cutover)

Groq LIVE trả 200 ở Chat tiếng Việt về LEFT JOIN, Operator chuẩn bị roadmap SQL tới `WAITING_CONFIRMATION`, và CV/JD giả lập có `provider.status=USED`. Creator qua Kong và Course Owner tạo proposal `PROPOSED`, đọc lại title và description đúng hai trường theo yêu cầu. Mỗi ca dùng đúng một `GENERATE` và ledger ghi $0. Response xác nhận giới hạn 8.000 token. Native Apply không thuộc lượt thử này.

Lượt CLI bổ sung cho Vibi tool calling và CV/JD dừng trước khi gửi request đầu tiên. Ledger chứng minh `NOT_SENT` và Check usage không đổi. Nguyên nhân là trần chi phí của grant mới dùng chung counter ngày với các ca Research đã hoàn tất. Counter qualification đã được chuyển sang đúng grant ID. Ledger và reservation cũ vẫn giữ nguyên. Chưa có thêm evidence LIVE cho Vibi tool calling hoặc CV/JD sau bản sửa này.

## 16. Context engineering và chất lượng đầu ra

### Agent 2 sau cutover

Hai ca ở §15 cho thấy hai vấn đề khác nhau. Ca đầu hết output ở ANALYZE. Ca sau hoàn tất sáu lượt và có hai kết luận dẫn nguồn, nhưng hai kết luận khác thiếu bằng chứng. Sáu lượt settle, HTTP 200 và PDF xác nhận đường thực thi và readback. Chất lượng báo cáo cần bằng chứng riêng theo từng câu hỏi.

| Phát hiện từ source | Hệ quả đối với chất lượng |
| --- | --- |
| Sau PLAN, `runGraphV2` truy xuất một đợt khi chưa có evidence và observation. Search đọc index theo publisher và duyệt liên kết có giới hạn. Không có nhánh quay từ coverage hoặc synthesis về discovery. | Có thể khởi chạy với zero seed trên catalog nguồn hiện có. Khi đợt đầu bỏ sót một phần câu hỏi, workflow thiếu cơ chế tìm tiếp theo đúng khoảng trống. [Runner V2](../../../services/ai-service/src/learning-research/research-runner.service.ts#L2448) · [Source reader](../../../services/ai-service/src/learning-research/research-source-reader.ts#L462) |
| Observation ban đầu gán mọi question ID thành supported nếu tìm thấy bất kỳ evidence nào. Ranking gộp token từ nhiều câu hỏi. Reader có thể ghép nhiều đoạn nhưng chỉ ghi locator chính. ANALYZE và SYNTH dùng các lớp cắt khác nhau. | Có thể mất câu quyết định, sai locator hoặc dồn nguồn cho câu hỏi dễ. Cần truy vết candidate → đoạn trích → prompt → artifact → citation để phân biệt lỗi tìm nguồn, cắt đoạn, phân tích và tổng hợp. Chưa đủ evidence để quy hai kết luận thiếu nguồn của pilot cho một tầng cụ thể. [Observation](../../../services/ai-service/src/learning-research/research-runner.service.ts#L2543) · [Excerpt](../../../services/ai-service/src/learning-research/research-source-reader.ts#L297) · [Prompt inputs](../../../services/ai-service/src/infrastructure/llm/provider-registry.ts#L1598) |
| Strict V2 kiểm nguồn, version và finding có citation cho câu hỏi bắt buộc khi gắn `COMPLETE`. Kết quả `PARTIAL` hợp lệ có thể đi thẳng tới terminal. Nhánh repair sửa output từ artifacts/evidence hiện có. | Giữ validator. Tách lỗi trình bày hoặc schema, có thể sửa từ nguồn cũ, khỏi thiếu hỗ trợ thực tế, cần tìm thêm. ID hợp lệ và trùng từ chưa xác nhận đoạn trích hỗ trợ kết luận. [Validator](../../../services/ai-service/src/learning-research/research-validator.ts#L351) · [Repair và terminal](../../../services/ai-service/src/learning-research/research-runner.service.ts#L2864) |
| Application bounds V2 hiện có 6 GENERATE, 24.000 input và 9.000 output tổng, với ANALYZE 1.800 và SYNTH 3.600 output. Dispatch lấy giới hạn thấp hơn với grant. Groq TPM là kiểm tra riêng. | Vòng lặp phải giữ ngân sách cho tổng hợp và đánh giá gói lớn trước khi gửi. Việc nới application bounds cần quy định theo workload và quyền của từng run. [Bounds](../../../packages/types/src/learning-research.ts#L67) · [Dispatch budget](../../../services/ai-service/src/capabilities/ai-capability.service.ts#L4021) |

### Đối chiếu hướng triển khai

| Nguồn tham khảo | Áp dụng cho NexEdu |
| --- | --- |
| Open Deep Research tách câu hỏi làm rõ, brief nghiên cứu, vòng tìm kiếm, nén findings và báo cáo. STORM khai thác nhiều góc nhìn để tăng độ bao phủ trước khi lập outline. | Chọn vòng lặp một agent theo các câu hỏi có trọng số. Dùng nhiều góc nhìn để tạo truy vấn hoặc tìm phản chứng cho câu hỏi hiện có. Dùng checkpoint và lease hiện hành của NexEdu. [Open Deep Research source](https://raw.githubusercontent.com/langchain-ai/open_deep_research/main/src/open_deep_research/deep_researcher.py) · [STORM](https://aclanthology.org/2024.naacl-long.347/) · [LangGraph persistence](https://docs.langchain.com/oss/javascript/langgraph/persistence) |
| Anthropic mô tả chọn context theo lượt và ghi chú có cấu trúc. Lost in the Middle cho thấy vị trí thông tin có thể ảnh hưởng khả năng sử dụng context. | Tạo gói nhỏ theo câu hỏi và theo tool, luôn giữ mục tiêu, constraint, locator và phản chứng. Dùng artifact lưu bền để gọn context nhưng có thể lấy lại đoạn nguyên văn. Đo recall của dữ kiện bắt buộc khi đánh giá compaction. [Context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) · [Lost in the Middle](https://aclanthology.org/2024.tacl-1.9/) |
| Brave Web Search trả kết quả gồm URL và snippet. STORM và Open Deep Research cho thấy giá trị của tìm thêm theo khoảng trống. | Bắt đầu với manifest, index reader và Catalog hiện hữu. Nếu phép đo zero-seed cho thấy không tìm được tài liệu chính thức dù tài liệu tồn tại, thử một adapter HTTP search làm nguồn **candidate URL** qua cổng query egress và duyệt publisher. Fetch và verify bằng reader NexEdu. Snippet chỉ hỗ trợ xếp hạng. Tìm kiếm học thuật chuyên biệt chỉ cần khi corpus yêu cầu nguồn học thuật mà đường trên bỏ sót. [Brave Web Search](https://api-dashboard.search.brave.com/app/documentation/web-search/get-started) |
| ALCE đo correctness và chất lượng citation độc lập. | Gán nhãn câu hỏi bắt buộc, material claim, nguồn chấp nhận và đoạn chứng minh trước khi chấm. Chấm citation precision và claim coverage riêng với độ dài báo cáo. Điểm từ model chấm chỉ hỗ trợ reviewer. [ALCE](https://aclanthology.org/2023.emnlp-main.398/) |

Chọn index theo publisher và lexical ranking theo câu hỏi làm baseline vì có sẵn quyền nguồn, reader an toàn và chi phí tích hợp thấp. Search API thêm độ phủ nhưng mang chi phí, điều khoản và egress của query. Vector index, mạng agent và framework mới cần bằng chứng cải thiện trên cùng corpus trước khi đưa vào lộ trình. [Kế hoạch Research theo từng bước](../../superpowers/plans/2026-11-22-nexedu-agent-2-langgraph-implementation-master-plan.md#8-addendum-autonomous-deep-research)

### Các capability còn lại

Pilot Chat tiếng Việt, Operator preview, CV/JD và Creator metadata ở §15 xác nhận các đường thực thi có trả kết quả. Điểm chất lượng còn mở ở ba lớp. Agent 1 cần kiểm referent và revision qua nhiều lượt và chấm Roadmap theo mức phù hợp mục tiêu. CV/JD cần adjudicate holdout theo đúng role hoặc canonical Item, rồi đo riêng priority, negation, scope và tính hữu ích của Personal Roadmap. Creator cần chấm riêng title và metadata, đối chiếu claim với brief, trường được chọn và revision. Dùng các cohort, bộ tiêu chí và Owner tests ở Unified §23 làm bằng chứng tiếp theo. [Kế hoạch chung](../AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#23-final-ai-agent-quality-and-context-engineering-plan)
