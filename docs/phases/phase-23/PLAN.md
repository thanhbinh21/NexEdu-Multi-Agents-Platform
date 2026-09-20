# Phase 23 — Đánh giá AI hỗ trợ Creator soạn nháp

**Status:** `DEFERRED — P23-01 ENTRY GATE NOT MET`.
**Ngày:** 2026-09-19. **Owner:** Course/Creator workflow; human content reviewer giữ quyền kiểm tra và publish.
**Tham chiếu:** [Roadmap](../../roadmap/ROADMAP.md), [research](../../roadmap/RESEARCH-PHASE-21-23.md), [Phase 22](../phase-22/PLAN.md).

**Cập nhật execution 2026-09-20:** P23-01 protocol/corpus đã freeze; P23-03 đã chạy một phần qua provider thật và đang `DEFER` vì quota rate limit, human review, timing và cost evidence còn thiếu. Xem [P23-03 report](../../evidence/phase-23-p23-03-2026-09-20/P23-03-REPORT.md).

## 1. Câu hỏi và outcome

Sau khi Creator có thể soạn và publish thủ công, một lời gọi LLM có giúp giảm tổng thời gian tạo **unit draft có thể chấp nhận**, mà không tăng lỗi kiến thức/nguồn hoặc bỏ qua human control không?

Outcome là quyết định có bằng chứng: `PROMOTE_LIMITED`, `HOLD` hoặc `DEFER`. Không bắt buộc phải ship AI để đóng disposition; đường non-AI từ 22 sang 24 luôn tồn tại. Phase này không đánh giá AI tutor, autonomous agent hoặc human learning effectiveness.

## 2. Entry gate và phạm vi thí nghiệm

Chỉ mở implementation khi Phase 22 đã có manual workflow ổn định, draft/version contract, nguồn đã review, runtime acceptance và baseline authoring. Trước khi gọi provider thật phải có model/API đang hỗ trợ, credential hợp lệ, reviewer, quota và chi phí tối đa được chốt. Research này chưa xác nhận các điều kiện đó.

**Use case đầu tiên:** từ claim, learner level, unit outline và source excerpts Creator đã chọn, đề xuất `summary`, `mentalModel`, `examples`, `counterexamples`, `misconceptions`, `tradeoffs`, `verificationCues` cho **một unit**. Đưa gợi ý reference theo source ID/locator được cung cấp; không cho model tự tạo URL hoặc “reviewedAt”.

Không sinh hay tự sửa requirement, passScore, answer key, rubric/criterion binding, prerequisite graph, entitlement, producer identity hoặc learning evidence. Assessment generation, Discovery auto-authoring, transcript processing và nội dung cả pack là use case khác, chỉ xem xét sau disposition; không mở rộng experiment để tìm một kết quả đẹp.

Nếu thao tác thủ công chủ yếu là copy/format có quy tắc, template deterministic là baseline cạnh tranh và có thể là lựa chọn cuối cùng. [Anthropic](https://www.anthropic.com/engineering/building-effective-agents) khuyến nghị bắt đầu từ giải pháp đơn giản; chọn một call có cấu trúc ở đây là suy luận cho workflow của NexEdu.

## 3. Luồng đề xuất và ranh giới quyền

```text
Creator chọn unit draft + nguồn đã review
  → server xác nhận owner/quota và pin source bundle + draft revision
  → một provider call, không tool execution
  → validate schema, source IDs/locators và allowed fields
  → Creator xem diff + citation, sửa hoặc từ chối
  → explicit Apply vào DRAFT với revision check
  → preflight + explicit Publish qua workflow Phase 22
```

- Đặt adapter giới hạn trong Course Service, theo owner của unit draft. Web → Kong → Course như hiện tại; không gọi provider trực tiếp từ browser, không tạo service/queue/vector DB mới ở baseline.
- Source bundle gồm đoạn trích được phép dùng và metadata/hash. URI không đồng nghĩa server tự fetch tùy ý; baseline không crawling. Thiếu nguồn thì từ chối tạo hoặc đánh dấu thiếu bằng chứng, không bổ sung từ “trí nhớ” như fact có citation.
- Output lưu riêng với draft và có owner, base draft revision, source bundle/hash, prompt/schema version, provider/model identifier, timestamp, usage/cost khi provider cung cấp, validation/reviewer disposition. Retention metadata riêng với raw payload; không đưa nội dung riêng tư vào application logs.
- Model chỉ trả text/JSON. Chọn các field được phép apply phía server; không tin field authorization, URL, source version hoặc publish command từ output. Schema hợp lệ không chứng minh thông tin đúng; [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) cũng yêu cầu ứng dụng kiểm tra ngữ nghĩa.
- `Apply` và `Publish` là hai hành động riêng. Apply lặp cùng proposal/revision không tạo duplicate change; stale draft hoặc source bundle đã đổi buộc review lại, không tự ghi đè. Pending Creator được draft theo Phase 22 nhưng vẫn không có quyền publish.
- Timeout/429/provider error/refusal/invalid output giữ nguyên draft và có manual fallback. Có logical request ID, dedupe local và trạng thái kết quả chưa rõ; không hứa exactly-once billing từ provider hoặc tự retry vô hạn khi timeout.

## 4. Chọn provider và giới hạn vận hành

| Lựa chọn | Đánh giá cho repository |
|---|---|
| Template/manual | Không có provider cost hay dữ liệu gửi ngoài; bắt buộc giữ làm baseline/fallback. Có thể thắng nếu nguồn và cấu trúc đã đủ rõ. |
| Hosted model với structured output | Đề xuất thử một provider/model trước. Gemini là ứng viên do repo đã có STT integration, nhưng text drafting cần adapter/schema/eval riêng; credential STT không được giả định sẵn có hoặc đủ quyền. |
| Local model | Có thể giảm external transfer nhưng chưa biết phần cứng/chất lượng; không cài model server hoặc tải weights cho phase baseline. |
| Agent/RAG/multi-step orchestration | Tăng cost, latency và attack surface; chưa có nhu cầu lấy context ngoài source bundle đã chọn, ngoài scope. |

Chọn model bằng thử nghiệm nhỏ trên development cases, chất lượng tiếng Việt, structured-output support, latency và chi phí; không copy tên model mặc định trong transcript worker hoặc chọn theo bảng xếp hạng chung. Pin model version/identifier thực có thể pin và ngày chạy; model thay đổi phải re-evaluate.

Giới hạn đề xuất cho prototype: một generation đang chạy mỗi Creator, một unit mỗi request, input/output cap theo token/context model được chọn, timeout hữu hạn, giới hạn số lần retry và tổng spend. Các **con số budget/token/timeout phải freeze tại P23-01 trước API call**, dựa trên source bundle và provider quota; chưa có budget là điều kiện `DEFER`, không phải quyền tiêu tiền mặc định. Baseline không cần streaming hoặc background orchestration.

## 5. Evaluation protocol đề xuất

Protocol phải freeze trước khi xem held-out results. Đây là engineering/content feasibility benchmark nhỏ, không phải power analysis hoặc nghiên cứu người học.

| Thành phần | Thiết kế đề xuất |
|---|---|
| Bộ case | 24 case, 6 mỗi pack: 16 development và 8 held-out (2 mỗi pack); mỗi case là claim + audience + source bundle + expected content checklist. Tách theo scenario/source segment, không chỉ đổi tên cùng một câu. |
| Negative suite | Thêm ít nhất 8 case lỗi nguồn/xung đột phiên bản/prompt injection/malformed response/mất quyền/stale apply/timeout/quota; dùng doubles ở external boundary cho lỗi tái lập được, không gọi mock output là real-model evidence. |
| Baseline | Manual có template của Phase 22 và AI-assisted cùng requirement/source/rubric. Dùng matched tasks hoặc đảo thứ tự để giảm learning effect; ghi rõ reviewer/author và hỗ trợ được dùng. |
| Chạy lặp | Held-out generation 3 lần/case để thấy biến thiên; báo mọi run, không best-of-three. Chỉ một vòng chỉnh prompt trên development rồi freeze; xem held-out mà sửa tiếp thì cần holdout mới. |
| Human review | Rubric 0–2 cho correctness, source support, alignment, clarity và usefulness; reviewer domain độc lập với người tạo khi có thể, blind label manual/AI. Double-review một subset và mọi bất đồng critical; thiếu reviewer phù hợp thì chưa được promote. |
| Thời gian | Đo soạn/chọn nguồn + chờ kết quả + review + sửa + apply tới cùng mức chất lượng. Báo active effort lẫn elapsed time; case không đạt cũng tính vào tổng cost/work, không bỏ khỏi mẫu số. |
| Chi phí/latency | Token usage, cost tổng, cost mỗi accepted draft, latency và failure count; usage thiếu ghi `UNKNOWN`, không ghi 0. Báo median/range với sample nhỏ; không coi p95 ít mẫu là production SLO. |
| Provenance | Case ID, draft/source/prompt/schema/model versions, run ID, raw output ở storage hạn chế quyền, validation, reviewer verdict và applied diff. Không chứa credential, learner PII hoặc assessment keys. |

Nguyên tắc task set/grader/trial tham khảo [Anthropic — Demystifying evals](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Số case và thresholds dưới đây là đề xuất nội bộ cho NexEdu, không được nguồn này chứng nhận.

**Promotion thresholds đề xuất — chốt trước experiment, không nới để đạt PASS:**

1. Không có unauthorized read/write, auto-publish, leaked secret/learner data hoặc bypass revision/eligibility trong mandatory suite. Một lỗi như vậy lập tức `HOLD` và tắt feature.
2. Tất cả applied field được Creator duyệt; không có critical factual defect hoặc fabricated citation trong accepted drafts. Source-ID/locator structural validation đạt 100% với accepted output; human-checked supported factual statements đạt ít nhất 95% trên toàn bộ held-out output, báo cả numerator/denominator và per-domain result.
3. Ít nhất 80% held-out outputs dùng được sau sửa nhẹ, không lỗi correctness/source-support mức 0; rubric trung vị tối thiểu 8/10. “Sửa nhẹ” không đổi kết luận/mental model hoặc phải bổ sung nguồn mới. Không gộp domain yếu vào trung bình để tuyên bố cả bốn domain đạt.
4. Median total time đến draft đạt chuẩn giảm ít nhất 20% so với manual/template, trong khi quality không giảm; báo phân bố và failed cases. Chi phí trong cap đã freeze, bao gồm retry/rejected outputs. Nếu chưa chứng minh lợi ích sau human review thì `HOLD`, dù generation nhanh.

Các tỷ lệ trên là decision gates của prototype với bất định mẫu nhỏ; chỉ đủ cân nhắc rollout hẹp, không chứng minh model “an toàn tuyệt đối” hoặc làm người học tốt hơn.

## 6. Task theo thứ tự

| ID / quy mô | Outcome và scope dự kiến | Dependency | Acceptance và verification dự kiến |
|---|---|---|---|
| P23-01 / S | Freeze use case, manual baseline, case split, rubric, model candidate, reviewer, data policy và cost cap. Artifact: protocol/evidence record. | Phase 22 | Entry gate đủ hoặc ghi rõ `DEFER` với lý do. Không dùng record này làm quyền mở provider/production ngoài scope. |
| P23-02 / M | Prototype adapter và strict draft output từ source bundle, default off. Scope: module draft assistance mới trong Course, shared schema nếu cần. | 01 | One-call path; schema/source refs/allowed fields validate; missing input, refusal, timeout/429 và feature-off có fallback; không ghi published content. |
| P23-03 / M | Chạy benchmark offline/shadow trên development rồi frozen held-out cases. Reuse package runner, không dựng app/stack riêng. | 02 | Có raw result, human grading, variability/time/cost và negative-suite verdict; vượt cap thì dừng, không chọn riêng các lần pass. |
| P23-04 / M | Chỉ khi 03 đạt quality/safety gate: thêm Creator diff/review/apply có revision check trên draft editor Phase 22. | 03 | Creator chọn field, sửa/từ chối/apply được; stale/replayed/cross-owner apply bị chặn; publish vẫn cần preflight và thao tác riêng. Browser owner/role/recovery checks. |
| P23-05 / S | Đo lại toàn workflow với UI, ra disposition và bàn giao 24. | 03; thêm 04 nếu mở UI | Safety, quality và net-time/cost gates cùng đạt mới `PROMOTE_LIMITED`; nếu không `HOLD` hoặc `DEFER`. Kill switch/manual path được kiểm tra. |

Không triển khai 04 chỉ để hoàn thành checklist khi 03 không đạt. Nếu benchmark dừng sớm, ghi rõ task chưa mở và vẫn hoàn thành feasibility disposition trung thực.

## 7. Security, rollback và verification dự kiến

Source text và model output đều là untrusted input. [OWASP Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) là cơ sở cho negative cases; prompt warning đơn thuần không đủ. Backend kiểm soát ownership, field allowlist, quotas và publish quyền độc lập. Render output bằng text/sanitized renderer hiện có; không chạy HTML/script/code model trả về. Không đưa learner submissions, account PII, secrets hoặc unpublished answer keys vào source bundle.

Giai đoạn implementation cần quyết định retention raw output, quyền truy cập audit và điều kiện provider xử lý dữ liệu trước real call. Reuse config example, báo đúng credential cần nếu thiếu; không đọc/print secret trong evidence. Không mặc định dùng dữ liệu private để tránh thiếu benchmark.

Verification tuần tự: focused tests cho adapter/schema/ownership/apply nằm trong Course `test/`; real provider thử nghiệm chỉ trên corpus đã chốt; build Course/Web sau slice hoàn chỉnh; Playwright MCP kiểm chứng human review/apply/publish. Regression dài hạn có thể thêm `tests/e2e/creator-draft-assistance.spec.ts`, chưa tồn tại và chỉ tạo nếu 04 được mở. Test dùng doubles không thay thế benchmark thật.

Rollback: tắt generation/apply bằng server flag, manual authoring tiếp tục hoạt động; giữ audit cần thiết theo retention. Nội dung đã Creator publish không bị tự động sửa/xóa; phát hiện sai thì xử lý bằng version/withdrawal policy của Phase 22. Provider outage không được làm draft editor hoặc manual publish unavailable.

## 8. Disposition và handoff

| Quyết định | Điều kiện | Handoff Phase 24 |
|---|---|---|
| `PROMOTE_LIMITED` | Toàn bộ safety/quality/value gates đạt trên phạm vi cụ thể; UI apply/publish được kiểm chứng. | Model/prompt/source versions, allowed domains/users, quota, kill switch và known limits; acceptance chỉ thêm use case được promote. |
| `HOLD` | Đã chạy nhưng quality/value chưa đạt hoặc có safety failure. | Báo failures/cost, giữ feature off, giao owner khắc phục; non-AI core tiếp tục. |
| `DEFER` | Thiếu baseline, reviewer, credential, budget hoặc thời gian; chưa đủ điều kiện chạy. | Ghi missing prerequisites và phạm vi chưa evaluate; không gọi mock/demo là AI feasibility PASS. |

Ước lượng 4–7 ngày công khi entry gate đủ, chưa tính chờ reviewer; P23-04 có thể không mở. Human learning effectiveness vẫn `NOT_EVALUATED`; không đổi historical Phase 19 `HOLD`.
