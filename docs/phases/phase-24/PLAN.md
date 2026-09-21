# Phase 24 — Final acceptance và pilot handoff

**Status:** `IMPLEMENTED — P24-01 COMPLETE; P24-02 PREPARED/NOT FROZEN; P24-03/P24-05 PARTIAL; FINAL ACCEPTANCE HOLD`.
**Ngày:** 2026-09-20. **Source baseline:** candidate revision `r1`, `36e0ea1` + working tree hiện tại; chưa freeze candidate để nghiệm thu.
**Owner:** người phụ trách acceptance tổng hợp bằng chứng; Web, Auth, Course, Learning và content reviewer chịu trách nhiệm theo capability.
**Authority:** [Roadmap](../../roadmap/ROADMAP.md). Dependencies: [Phase 20 record](../phase-20/README.md), [Phase 21 walkthrough](../phase-21/WALKTHROUGH.md), [Phase 22 walkthrough](../phase-22/WALKTHROUGH.md), [Phase 23 disposition](../phase-23/PROTOCOL.md).

## 1. Vấn đề và outcome

Các phase đã có code, test và một số browser slices nhưng chưa có một candidate thống nhất để tái lập toàn bộ sản phẩm và đưa ra quyết định cuối. Build pass, seed đầy đủ hoặc một journey thành công không chứng minh bốn pack, ba role, recovery và evidence integrity cùng hoạt động trên một baseline.

Phase 24 tạo **một acceptance record có thể kiểm tra lại**, kết luận `PROMOTE_DEV_BASELINE`, `HOLD` hoặc `REVISE`, cùng tài liệu bàn giao cho pilot có người giám sát. Quyết định chấp nhận development baseline không đồng nghĩa production launch, pilot đã chạy hoặc hiệu quả học tập đã được chứng minh.

Hướng hiện hành là **non-AI**: [ADR-017](../../decisions/ADR-017-defer-phase-23-ai-draft.md) đã chấp nhận `DEFER` cho Phase 23. Không cần mở lại AI để hoàn thành phase này; phải xác nhận manual path hoạt động độc lập với provider.

## 2. Hiện trạng và những gì chưa được suy diễn

| Bằng chứng đã đọc | Ý nghĩa cho Phase 24 |
|---|---|
| Phase 20 record/task registry | Core runtime/recovery gate còn mở; Phase 24 không tự chuyển thành PASS nhờ implementation của phase sau. |
| Phase 21 walkthrough và [navigation contract test](../../../tests/integration/phase21-goal-journey.test.ts) | Có source/static checks và unauthenticated smoke; test này chủ yếu kiểm tra helper/context identity, chưa chứng minh authenticated goal-switch race hoặc full accessibility. |
| Phase 22 walkthrough; [Course controller](../../../services/course-service/src/goal-pack/goal-pack.controller.ts), [retrieval definition controller](../../../services/learning-service/src/foundation/retrieval-definition.controller.ts) | Đã có Creator draft/edit/preflight, producer contract và reusable retrieval definition. Disposable browser slice có kết quả; editorial bốn pack và negative/race matrix vẫn chưa đủ. |
| Phase 22 migration handoff | Record báo Learning migration đã apply, Course còn migration trên DB thiếu file tương ứng trong repo. Đây là prerequisite phải điều tra, không tự sửa `_prisma_migrations`, tạo migration giả hoặc reset để lấy baseline sạch. |
| Phase 22 environment note và [root package](../../../package.json) | Record ghi lần chạy trước dùng Node 22.12.0, repo khai báo `^24.0.0`. Chưa kiểm tra runtime hiện tại trong phiên plan; candidate phải ghi toolchain thật và xử lý mismatch trước final acceptance, không tự đổi toolchain máy. |
| [Engineering evaluator](../../../packages/types/src/engineering-evaluation.ts), [runner](../../../services/learning-service/src/scripts/evaluate-phase19.ts) | Reuse status vocabulary và comparator. Hiện chỉ kiểm tra expected/actual, duplicate ID và artifactRef không rỗng; không tự xác minh artifact tồn tại/hash/coverage của manifest. |
| [E2E config](../../../tests/e2e/playwright.config.ts), [Phase 18 suite](../../../tests/e2e/phase18-acceptance.spec.ts) | Suite dùng một worker; một số scenario cũ cho phép nhiều HTTP status hoặc nhánh không chạy khi queue rỗng. Không dùng một suite xanh như bằng chứng tác vụ cụ thể đã thực hiện. |
| [Fixture seed](../../../scripts/seed-phase22-disposable.ts), [cleanup](../../../scripts/cleanup-phase22-disposable.ts) | Có khả năng tạo/xóa fixture theo ID/prefix, nhưng script dùng database URLs thực được cấu hình. Tên “disposable” không chứng minh target database disposable; cần xác minh target, fixture ownership và đủ cleanup coverage cho state phát sinh thêm. |

ADR/protocol Phase 23 còn diễn đạt structured authoring là phần chưa hoàn tất trong context quyết định; source và walkthrough Phase 22 mới hơn đã có editor/picker. Dùng source cho capability hiện có, giữ `DEFER` vì manual baseline/editorial/runtime đầy đủ vẫn thiếu; không viết lại historical rationale hoặc suy diễn AI đã được đánh giá.

## 3. Phạm vi và phương án chọn

| Phương án | Trade-off và quyết định |
|---|---|
| Freeze candidate, chạy journey có expected rõ, kiểm tra evidence và bàn giao | **Chọn.** Reuse stack, owner boundaries, fixtures và suites hiện hữu; đủ giải thích một quyết định sản phẩm với chi phí hữu hạn. |
| Chỉ tổng hợp báo cáo/test xanh từ các phase trước | Ít tốn công nhưng source/content versions khác nhau, thiếu coverage và khả năng tái lập; chỉ dùng làm input, không làm final acceptance. |
| Biến Phase 24 thành production launch hoặc effectiveness study | Cần deployment, vận hành, recruitment/protocol và dữ liệu riêng; mở rộng vượt roadmap, không chọn. |

In scope: bốn canonical packs, Learner/Creator/Admin, correctness/recovery/accessibility, content/source/producer lineage, reproducibility, support/rollback và pilot handoff. Giữ `ApiResponse<T>`, Web → Kong → owner services, internal secret và service database ownership.

Không thêm feature hoặc kiến trúc mới, AI/Agent, domain mới, load-testing platform, full security audit hoặc chứng nhận WCAG toàn site. Payment, media, notification chỉ vào mandatory matrix khi journey đã freeze thật sự phụ thuộc; nếu chọn free pack thì ghi rõ chưa nghiệm thu checkout/payment trong baseline này.

## 4. Entry gates và thứ tự thực hiện

```text
Inventory + xác định blocker/owner
  → owner phase đóng prerequisite còn thiếu
  → freeze candidate + mandatory scenario manifest
  → acceptance từng capability và integration qua UI
  → kiểm tra artifact/coverage + rehearsal tái lập
  → PROMOTE_DEV_BASELINE / HOLD / REVISE + pilot handoff
```

Có thể làm inventory và chuẩn bị manifest trong khi upstream còn mở. **Chưa mở final runtime run** cho đến khi owner cung cấp close evidence Phase 20–22, editorial sign-off bốn pack và target environment dùng được. Nếu các gate đó chưa đủ, ghi `HOLD`/blocker; không đánh dấu phase hoàn tất chỉ vì đã viết plan hoặc tạo fixture.

Các unknown cần giải quyết trước freeze: exact database target và quyền test, migration-history discrepancy, toolchain thực, người review nội dung, danh sách services cần chạy, nguồn/version bốn pack và approved role accounts. Chủ pilot, người support, quy mô và thời điểm pilot cần chốt trước khi bàn giao để mở pilot, không bắt buộc phải tuyển người trong Phase 24.

## 5. Candidate manifest và quy tắc bằng chứng

Candidate manifest cần ghi:

- Source commit; nếu working tree chưa commit thì thêm hash/danh sách các thay đổi **tracked và untracked liên quan** cùng snapshot có thể tái lập. Chỉ ghi `HEAD+dirty` không đủ. Không tự commit, không đưa `.env`, credential hoặc dữ liệu riêng tư vào snapshot.
- Node/pnpm/browser versions, lockfile hash, config flags không nhạy cảm, gateway route/config revision, owner migration status, environment identifier và các service cần thiết. Không lưu connection string hoặc token.
- Bốn pack keys/versions, course/lesson versions, claim/requirement hash, exact assessment/rubric/retrieval definition versions, knowledge/path/retrieval policy versions và source review record.
- Scenario manifest với ID duy nhất, role, pack, preconditions, expected result, mandatory/conditional classification, owner, bước reset có giới hạn và evidence cần thu. Freeze expected trước khi chạy.

Result row phải phân biệt `PASS`, `FAIL`, `BLOCKED`, `NOT_RUN`, `NOT_APPLICABLE`; row conditional chỉ `NOT_APPLICABLE` khi điều kiện không áp dụng đã ghi trước freeze. Không chuyển thiếu dữ liệu thành `actual=false`, không bỏ scenario khỏi mẫu số để làm pass. `actual` chỉ đưa vào comparator sau khi đã quan sát được.

Mỗi artifact phải tồn tại, đọc được và khớp run/candidate/scenario; lưu hash, thời điểm và đường dẫn tương đối ổn định. Một screenshot cần đi kèm action/result và lineage phù hợp; boolean do người chạy tự nhập không phải chứng cứ độc lập. Trace/cookies/network payload có thể chứa secret: chỉ lưu/share bản đã xử lý nhạy cảm, bản raw nếu cần phải có quyền truy cập và retention rõ.

Evidence cũ là reference; chỉ dùng lại một gate khi chứng minh source/content/config và dependency liên quan không đổi. Core integrated journeys của candidate cần fresh browser evidence. Thay code/content/expected sau freeze tạo candidate/run revision mới; giữ failure cũ, rerun scenario bị ảnh hưởng và một integrated smoke phù hợp, không sửa lịch sử để đổi kết quả.

## 6. Mandatory acceptance matrix

Các hàng là nhóm scenario; tách thành case có expected riêng trước freeze, không gộp nhiều kết quả thành một boolean.

| ID | Journey / coverage | Điều kiện đạt | Owner lỗi |
|---|---|---|---|
| A24-01 | Content và readiness: cả 4 canonical packs | Editorial review có người chịu trách nhiệm; nguồn hỗ trợ claim; mọi criterion resolve producer/version đúng. Local `READY` không thay producer/runtime proof. | Phase 22, Course/Learning/content |
| A24-02 | Learner mới: một complete journey mỗi pack | Qua UI chọn/activate goal → đúng unit → knowledge check → practical submit/human review → retrieval theo policy → state/next action đúng; không seed projection/achievement hay queue riêng thay normal provisioning. | Phase 20/22, Learning |
| A24-03 | Evidence/goal truth | Fail→retry→pass; correction/supersession giữ lịch sử; training/personal/self-report không cấp mastery; `DEMONSTRATED` khác `VERIFIED`; goal closure không dựa course completion. | Phase 20, producer owners |
| A24-04 | Goal switch/stale response | Request/mutation goal A hoàn tất muộn không đổi UI/context goal B; mỗi action mở đúng target hoặc recovery, không fallback item đầu tiên. | Phase 20/21 |
| A24-05 | Creator từ draft đến publish | Pending Creator chuẩn bị draft, chỉ eligible Creator publish của mình; save/resume/conflict/preflight/publish qua UI; Admin không phải thao tác bắt buộc cho mỗi pack. | Phase 22, Auth/Course/Web |
| A24-06 | Cross-owner/role/internal boundary | Account thứ hai không đọc/sửa draft, attempt, submission hoặc evidence không được phép; client headers không tự cấp quyền qua Kong; internal call thiếu/sai secret bị chặn. | Owner service/Kong |
| A24-07 | Publish/version lifecycle | Stale draft conflict, preflight unavailable, producer withdrawal, duplicate publish có outcome xác định; snapshot published immutable; pinned retired tiếp tục khi policy cho phép, withdrawn fail-closed. | Phase 20/22 |
| A24-08 | Network/session/access recovery | Double submit và response thất lạc không duplicate effect; input còn; re-auth return intent an toàn; revoked access và missing target có recovery, không false success. | Phase 20/21/22 |
| A24-09 | Discovery: cả 4 pack | Có source/version/review context và ít nhất một opportunity map đúng mỗi pack; filter/page/CTA/login return intent hoạt động; stale/dead mapping không đưa learner vào ngõ cụt. | Phase 22 |
| A24-10 | Accessibility role-complete | Learner/Creator/Admin hoàn thành tác vụ bằng keyboard; focus/error/status, screen-reader smoke, 320/768/1280 px và zoom 200% đạt matrix Phase 21; không còn task-blocking defect hoặc serious/critical axe finding. | Phase 21, Web |
| A24-11 | Provenance và đo lường trong baseline | Truy từ displayed state tới attempt/review/item/definition revision được; nếu dùng measurement export trong handoff thì kiểm tra purpose, hash/replay, missingness và FIXTURE classification. Không đưa fixture vào participant outcomes. | Learning/measurement owner |
| A24-12 | Reproducibility, performance và operations | Một rehearsal lặp có controlled starting state; artifacts truy cập được; không regression vượt budget freeze; support tìm được case bằng trace/version; cleanup có bằng chứng. | Acceptance + service owners |
| A24-13 | AI disposition | Với ADR-017 hiện tại: core manual flow không cần AI credential/provider call. Nếu sau này promote AI thì freeze lại scope, bổ sung safety/apply/publish/kill-switch cases từ Phase 23. | Phase 23 + Course/Web |

Delayed verification cần evidence cho cả điều kiện chưa đến hạn và chuyển đến hạn đúng scheduler. Fixture đã đến hạn có thể exercise grading/recovery nhưng không chứng minh thời gian retention; không đổi system clock hoặc sửa dữ liệu chia sẻ để làm PASS. Thiếu thời gian quan sát cần ghi missingness và `HOLD` phần mandatory liên quan.

Accessibility dùng target của Phase 21 và cả kiểm tra thủ công: công cụ tự động không tự xác định toàn bộ mức đáp ứng accessibility. [W3C WAI — Evaluating accessibility](https://www.w3.org/WAI/test-evaluate/).

## 7. Ordered tasks

Mọi task dưới đây là công việc tương lai, chưa thực hiện trong lượt lập plan.

| ID / quy mô | Outcome và phạm vi dự kiến | Dependency | Acceptance / verification dự kiến |
|---|---|---|---|
| P24-01 / S | Lập readiness/defect registry từ records 20–23, migration/toolchain notes, source và ADR-017. | Không; read-only | Mỗi blocker có owner, evidence cần đóng và status; cập nhật capability truth mà không xóa lịch sử. |
| P24-02 / M | Chốt target/fixture isolation và freeze candidate + scenario manifest trong `docs/phases/phase-24/`. | 01 + upstream close evidence | Reproduce được source/config/content; expected cụ thể, đủ mandatory IDs; script fixture/cleanup được review đúng target và state coverage. |
| P24-03 / M mỗi nhóm | Xác nhận bốn pack/producer rồi chạy từng learner/Creator/Discovery journey qua stack thực. Reuse `tests/e2e/`, service `test/` và Playwright MCP. | 02 | A24-01/02/05/09 có UI proof và owner lineage; chia tuần tự theo pack, không chạy nhiều worker. |
| P24-04 / M mỗi nhóm | Chạy evidence, authorization, version, race và recovery cases. | 03 | A24-03/04/06/07/08 có failure injection/preconditions rõ và expected exact; fix về owner phase, re-freeze nếu thay candidate. |
| P24-05 / M | Chạy accessibility, measurement cần dùng và performance trong điều kiện freeze. | 04 | A24-10/11 và performance A24-12 có artefact; chỉ số lab không được gọi field SLO hay learning effectiveness. |
| P24-06 / M | Rehearsal bàn giao/tái lập trên cùng candidate, kiểm tra coverage và artifact integrity trước comparator. | 05 | Người khác có thể làm theo runbook, hoặc self-rehearsal được ghi rõ giới hạn; mandatory pass ổn định, không dựa state sót lại; bảo toàn failures/retries. |
| P24-07 / S | Lập decision record, pilot handoff/runbook và residual owners; cập nhật roadmap/capabilities/findings theo đúng evidence. | 06; hoặc dừng sớm có blocker | Có quyết định và scope rõ; `PROMOTE` chỉ khi tất cả gate đạt; `HOLD/REVISE` có hướng mở lại, không claim acceptance thành công. |

Checkpoint sau 02: không chạy final matrix trên candidate chưa freeze. Sau 04: dừng mở rộng khi có integrity/authorization defect, trả owner sửa. Sau 06: chỉ chuyển sang decision khi artifact và coverage review hoàn tất. Task lớn tách theo scenario/pack; Phase 24 không trở thành phase sửa mọi backlog.

## 8. Chiến lược verification và resource budget

Đây là **lệnh/phương pháp dự kiến**, không chạy trong phiên plan:

1. Owner checks hẹp trước: Course goal-pack draft/preflight/controller và technology suites; Learning assessment/foundation/retrieval theo thay đổi; Web context helper regression. Ví dụ `pnpm --filter @lms/course-service test test/goal-pack/goal-pack-preflight.controller.test.ts`. Build/typecheck/lint package bị ảnh hưởng theo script thực có; không mặc định root build/test toàn workspace.
2. Xác nhận môi trường từ config example và sanitized inventory; chỉ start/reuse Web, Kong và services thực cần cho slice. `/health`/`readyz` chỉ chứng minh readiness, không thay learning journey. Không tự cài package/toolchain, chạy full Compose, apply migration vào shared target hoặc seed toàn bộ repo.
3. Playwright MCP dùng cho runtime inspection; regression chuẩn bổ sung/điều chỉnh trong `tests/e2e/` theo capability. File đề xuất `product-acceptance.spec.ts` chỉ tạo ở giai đoạn verification, chạy `pnpm test:e2e product-acceptance.spec.ts --workers=1 --retries=0`. Không cần runner/server/stack riêng cho Phase 24.
4. Kiểm tra user-visible result bằng role/label locators, preconditions cụ thể và web-first assertions; không dùng `expect([200, 404])` như final proof cho một scenario có expected duy nhất. Reuse nguyên tắc [Playwright best practices](https://playwright.dev/docs/best-practices); owner API thật không được mock để thay production path. Network failure injection được ghi rõ, không giả lập success response.
5. Final acceptance không che flaky case bằng retry. Khi fail: giữ attempt/trace, xác định nguyên nhân và chạy lại sau khi xử lý; phân biệt first-run pass và pass-after-retry theo [Playwright retries](https://playwright.dev/docs/test-retries). Rehearsal P24-06 là một lần tái lập có kế hoạch, không rerun đến khi xanh.
6. Performance chốt trước run: thao tác cần đo, environment, số mẫu, cold/warm state và regression budget so với baseline tương đương. Đề xuất bắt đầu 5 lần tuần tự cho dashboard/action/preflight, báo từng mẫu và median/range; không suy ra production p95/capacity từ sample này. Ngưỡng nội bộ chỉ freeze sau khi owner có baseline; chưa có baseline thì không claim performance gate đã pass.
7. Comparator hiện có có thể dùng qua `evaluate:phase19` với input/output **mới của Phase 24**, giữ nguyên artifacts Phase 19. Trước khi dùng phải kiểm tra schema, manifest completeness, artifact existence/hash và applicability bên ngoài comparator hoặc mở rộng check chung có test; không tạo một mô phỏng learning engine để tự chứng minh đúng.
8. Dừng các process do phiên verification khởi động; cleanup chỉ IDs/resources thuộc run sau khi bảo toàn evidence và xác minh exact target. Counter `remaining=0` chỉ có ý nghĩa với những bảng/state thực sự được kiểm kê; không xóa canonical packs hay evidence người dùng thật.

## 9. Quy tắc quyết định cuối

| Quyết định | Điều kiện | Hệ quả |
|---|---|---|
| `PROMOTE_DEV_BASELINE` | Upstream gates đóng; 4/4 pack đủ content/producer/runtime; mọi mandatory case PASS trên candidate đã freeze; evidence/coverage/rehearsal/handoff đầy đủ; không unresolved blocking defect. | Chấp nhận đúng development baseline và scope đã ghi, bàn giao chuẩn bị pilot. |
| `REVISE` | Đã quan sát sai mandatory contract, false-ready, lỗi ownership/integrity hoặc tác vụ bắt buộc không hoàn thành. | Trả owner sửa; giữ failed candidate, freeze candidate mới và rerun scope bị ảnh hưởng. Không hạ requirement để giữ scope PASS. |
| `HOLD` | Chưa có observed blocking failure nhưng thiếu môi trường, prerequisite, reviewer, artifact, scenario chưa chạy hoặc không tái lập được. | Chưa kết luận acceptance; ghi missing items và điều kiện mở lại. |

Nếu vừa có failure vừa thiếu evidence, báo **REVISE kèm danh sách missing evidence** trong quyết định tổng hợp. Comparator cũ ưu tiên `HOLD` khi thiếu artifact nên raw result có thể khác; lưu nguyên raw result và giải thích decision precedence, không sửa output lịch sử hoặc dùng comparator làm người phê duyệt tự động.

Không dùng tỷ lệ tổng pass để bù một mandatory failure. Conditional cases được ghi trước freeze, không cắt một pack khỏi acceptance sau khi nó fail rồi vẫn tuyên bố baseline bốn pack hoàn tất.

## 10. Pilot handoff và artifacts khi thực hiện

Không tạo evidence hoặc runbook “đã kiểm chứng” ở giai đoạn plan. Khi chạy Phase 24, bộ bàn giao cần:

| Artifact dự kiến | Nội dung tối thiểu |
|---|---|
| `docs/phases/phase-24/README.md` và `WALKTHROUGH.md` | Quyết định, scope, candidate, expected/actual summary, gate status và limitation; phân biệt `IMPLEMENTED`, `RUNTIME_ACCEPTED`, `PRODUCT_VALIDATION`, `RESEARCH_EVIDENCE`. |
| Candidate/scenario manifest trong phase record | Phiên bản source/content/config, mandatory cases và reset/preconditions; mọi thay đổi sau freeze có revision. |
| Evidence index và result bundle trong `docs/evidence/` | Scenario → artifact/hash → owner; raw failures/missingness, sanitized lineage, environment và cleanup result. |
| `docs/runbooks/pilot-handoff.md` | Chuẩn bị/start/stop theo workflow hiện hữu, account provisioning hợp lệ, bốn pack entry links, supported scenarios, known limits, tìm case bằng trace/version, xử lý retry/access/content withdrawal và escalation. Không chứa mật khẩu. |
| Residual registry và decision | Defect severity/impact, owner, bước tái hiện, evidence cần đóng; đối chiếu F1–F9 theo scope chứ không bulk-close. |

Pilot readiness ghi riêng: người điều phối, content reviewer/support, môi trường/access hợp lệ, cách ghi nhận phản hồi, consent/data handling nếu có người tham gia, support response window phù hợp năng lực và stopping rules. Nếu thiếu những điều kiện này thì `PILOT_READINESS=PENDING` dù development baseline được promote; Phase 24 không tự tuyển người hoặc mở pilot.

Stopping rules đề xuất: lộ dữ liệu/sai quyền, false mastery/grade, mất bài nộp, content sai nghiêm trọng hoặc tác vụ cốt lõi bị chặn → dừng journey/pack bị ảnh hưởng, lưu evidence, giao owner; không replay/regrade/grant access trực tiếp ngoài command có quyền. Rollback về source/config candidate đã biết hoạt động, khóa publish mới hoặc withdraw theo owner policy; không rollback bằng xóa learning history hay sửa migration history.

Nếu có formative observations từ Phase 21/22 thì bàn giao với số người/task/assistance và missingness thật. Chưa có thì ghi `PRODUCT_VALIDATION=PENDING`. **Phase 19 vẫn `HOLD`; `humanLearningEffectiveness=NOT_EVALUATED`**. Muốn chạy effectiveness study phải mở protocol/recruitment riêng từ Phase 18, không gọi engineering fixture là participant evidence.

## 11. Rủi ro, ước lượng và giới hạn phiên plan

- Dirty working tree có thay đổi từ công việc khác: inventory theo file/hash, không overwrite hoặc tự commit; candidate thay đổi thì evidence bị ảnh hưởng phải chạy lại.
- Migration/toolchain mismatch: owner xác minh và đưa ra cách tái lập trước freeze; không che mismatch bằng reset DB, migration giả hoặc tự đổi engine requirement.
- Fixtures làm đẹp kết quả: phân biệt setup data với state phải được sinh qua production path; learner mới, role thứ hai và negative cases bắt buộc.
- Editorial/reviewer thiếu: giữ gate mở và ghi dependency; deadline không thay chuẩn content hoặc safety.
- Artifact quá nặng/nhạy cảm: thu vừa đủ theo scenario, giữ failure trace và success proof cần thiết, đặt retention; không thu video/log toàn hệ thống vô hạn.

Ước lượng sơ bộ **4–7 ngày công** sau khi owner phase đóng prerequisites, cộng thời gian chờ delayed retrieval và người rehearsal/reviewer; không gồm sửa defect hoặc editorial bốn pack. Làm tuần tự, chỉ tăng coverage khi gate trước đủ bằng chứng.

Phiên 2026-09-20 chỉ đọc source/records/config/scripts và nghiên cứu tài liệu Playwright/W3C. Không chạy test/build/lint/browser/server/database/seed/migration, không xác nhận runtime hoặc tạo decision PASS. Mọi task và artifact ngoài file plan này là đề xuất cho giai đoạn thực hiện sau.

## 12. Implementation checkpoint — 2026-09-20

P24-01/P24-02 đã được triển khai ở mức readiness và candidate preparation. Candidate revision r1 đã được tạo và chạy lại technical acceptance; P24-03/P24-05 có thêm runtime slice và một compatibility fix nhỏ trong Web review queue:

- Đã lập [readiness/defect registry](./READINESS-REGISTRY.md) với owner, blocker, bằng chứng hiện có và điều kiện đóng.
- Đã ghi [candidate manifest](./CANDIDATE-MANIFEST.md) và [scenario manifest](./scenario-manifest.json). Candidate hiện **chưa freeze** vì working tree còn dirty, toolchain Node mismatch và còn các gate practical/editorial/recovery; sau khi khởi động services, runtime verifier đã trả `READY` cho bốn pack.
- Đã kiểm tra read-only migration status: Course `22 migrations / up to date`; Learning `24 migrations / up to date`. Lịch sử Course migration discrepancy trong Phase 22 vẫn được giữ là open investigation, không fake/reset migration.
- Runtime slice r1 dùng disposable fixture đã được user cho phép trên development database; fixture được phân loại rõ là test evidence, không thay thế editorial sign-off hoặc participant outcome. Chi tiết nằm trong [runtime evidence](../../evidence/phase-24/phase-24-runtime-2026-09-20.md) và [final acceptance](../../evidence/phase-24/phase-24-final-acceptance-2026-09-20.md).

Kết luận checkpoint: `FINAL_ACCEPTANCE=HOLD`, `PILOT_READINESS=PENDING`, `PRODUCT_VALIDATION=PENDING`. P24-03/P24-05 mới partial; P24-04/P24-06/P24-07 chưa đủ điều kiện claim hoàn thành.
