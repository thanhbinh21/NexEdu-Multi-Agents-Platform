# Creator video transcription — contract và disposition

## Output-language feature — 2026-12-08

PO yêu cầu chọn ngôn ngữ transcript đầu ra thay cho audio hint trong Gemini UI. Video EN chọn VI dịch caption sang VI; VI chọn EN dịch sang EN; EN→EN và VI→VI chép lời nguyên văn. Video/audio gốc không đổi, mọi đoạn giữ thời gian tương ứng lời nói nguồn. Gemini thực hiện nhận diện nguồn và chép/dịch trong một inference hiện hữu, không có automatic retry/provider fallback. Mọi guard duration/quota/consent/ownership, immutable source, CAS/receipt và review/select/publish vẫn áp dụng.

Contract mới dùng optional `targetLanguage: vi|en` tách khỏi `language` (ASR hint legacy); Web Gemini gửi `language=auto` và target đã chọn. Job lưu target trước dispatch; request hash AI gồm target khi có để không replay yêu cầu khác ngôn ngữ. Request/job cũ không target giữ nguyên semantics và hash. Gemini trả sourceLanguage có kiểm tra vi/en cùng segments; worker lưu output language bằng target, sourceLanguage theo provider, `contentKind=TRANSLATED_TRANSCRIPT` nếu khác nhau, ngược lại VERBATIM_TRANSCRIPT. Adapter Groq legacy không hỗ trợ dịch: Web giữ audio-hint UI cho route đó và target command bị chặn trước admission/quota, không tự đổi provider.

Creator có thể chỉnh/sửa/chọn/duyệt từng ngôn ngữ qua luồng cũ, bản dịch có nhãn rõ và sau sửa vẫn PENDING với provenance nguồn. Các snapshot publish/review/clone giữ kind và sourceLanguage; learner được chọn bản dịch trong đúng phiên bản đã ghim, không nhận draft translation hoặc translation từ phiên bản khác qua overlay. Compatibility overlay VERBATIM cũ không đổi. Context AI vẫn chỉ dùng lời thoại nguyên văn, không gọi bản dịch là lời nói gốc.

Reuse target mới yêu cầu language đầu ra khớp và sourceLanguage rõ ràng, nhất quán contentKind; không dùng metadata language legacy (chỉ là hint) để giả lập phát hiện ngôn ngữ hoặc dịch. Reuse legacy không target giữ nguyên và không backfill sourceLanguage. Migration additive `20261208070000_transcript_target_language` thêm nullable `transcript_jobs.target_language` và `lesson_transcripts.source_language`, đã áp dụng trên verified Development Catalog local `127.0.0.1:5433/nexedu_catalog`; không rewrite snapshot/history hoặc dữ liệu cũ.

Acceptance kỹ thuật: provider unit kiểm bốn cặp ngôn ngữ/prompt/schema và từ chối thiếu sourceLanguage; service unit giữ idempotency/hash legacy, target forwarding, unsupported route fail-closed; worker unit kiểm bốn cặp và provenance/output language; Catalog DB regression kiểm target-specific reuse và giữ kind/sourceLanguage khi chỉnh sửa; contract/delivery regressions giữ pending/selection/version/entitlement/context boundaries. Unit/provider mocks không chứng minh chất lượng dịch thật. Fresh provider/UI acceptance chỉ ghi khi thực sự chạy trong allowance mới, không dùng grant chẩn đoán cũ.

### Development verification — 2026-12-08, 14:18 ICT

Source trên `minhzu`, base `fee51299` + working diff của task, chưa commit/push thay đổi mới. AI container được build và recreate bằng Compose project `nexedu` hiện hữu; Catalog chạy bản build đã regenerate Prisma client trên cùng checkout/Development DB. Các admission đầu bị lỗi client/runtime cũ trước khi có job/receipt/provider dispatch; giữ lịch sử lỗi, không sửa/xóa ledger. Sau khi xác nhận không có job, nạp lại runtime rồi tiếp tục original command chưa được nhận. Không replay inference.

Lượt EN→VI đầu `9d9ee68f-af93-4960-b6a9-8da803ddb1e8` COMPLETED/2 đoạn nhưng **quality FAIL**: text còn tiếng Anh dù metadata VI. Sửa prompt dùng tên đầy đủ Vietnamese/English, bắt buộc ngôn ngữ `segment.text` ở system instruction, user request và schema description; không coi metadata đúng là đủ. PO duyệt riêng thêm một workflow EN→VI sau sửa. Tổng 5 fresh Gemini workflows (4 ca ban đầu + 1 bổ sung), không automatic retry/fallback hoặc đổi key/model. Giữ nguyên kết quả lỗi ban đầu.

| Ca sau sửa prompt | Job ID | Owner readback |
|---|---|---|
| VI→EN | `08089f11-cb11-480a-9938-9581a1c603e3` | COMPLETED, TRANSLATED_TRANSCRIPT, 3 đoạn tiếng Anh |
| VI→VI | `07bddc70-2a72-4664-9953-283942658bac` | COMPLETED, VERBATIM_TRANSCRIPT, 3 đoạn tiếng Việt |
| EN→EN | `be1982b5-2b1f-42b7-a8c6-fd983c560f51` | COMPLETED, VERBATIM_TRANSCRIPT, 2 đoạn, đúng toàn bộ reference EN |
| EN→VI bổ sung | `55e6da54-112d-40cc-a987-a111fab4c281` | COMPLETED, TRANSLATED_TRANSCRIPT, 2 đoạn: “Trình duyệt gửi một yêu cầu. Máy chủ trả về một phản hồi.” |

Đi qua Auth/Kong, Web BFF upload, Media/Catalog worker, AI Service/Gemini và persistence thật. Fixtures: EN project-owned `http-request-narrated.mp4` 5,508753 giây; VI synthetic NTT123 sample `022878.wav` (attribution/noncommercial evaluation theo mục Bounded provider evaluation), mux với project-owned silent visual, 9,311202 giây; không ship mẫu VI trong app. Tất cả artifact READY/PENDING, chưa select/approve/publish. AI owner ledger của cả 5 request COMPLETED, cleanupFile=null; không phát sinh UNKNOWN trong campaign này. Quota/lịch sử giữ nguyên. Cả bốn ca sau sửa đạt kiểm tra kỹ thuật về ngôn ngữ, loại artifact và timestamp hợp lệ; mẫu VI còn sai khác từ/ngữ nghĩa, không claim ASR accuracy, translation quality qualification hoặc human validation.

Playwright MCP với real Auth-issued task Creator session xác nhận reload mở artifact và timestamp controls; chọn bản dịch VI→EN hiển thị đúng nhãn/nội dung, EN→VI hiển thị 2 đoạn và 4 timestamp inputs. Fixture video playback GET báo 409 nên không claim browser playback/seek PASS. Không tạo provider call bằng browser hoặc đổi guard để né lỗi. Snapshot/version/pending/context boundaries được bảo vệ bằng regression, chưa publish fixture mới để claim fresh learner E2E.

Final focused checks exit 0: `pnpm --filter @lms/ai-service exec vitest run test/transcription/transcription-provider.test.ts test/transcription/ai-transcription.service.test.ts` **60/60**; Catalog contract/client/worker/entitlement/free-preview **34/34**, `test/lib/transcript-verbatim.test.ts` **3/3**; Web `transcript-review-panel.test.tsx` **3/3** (tổng 100 focused unit/render tests, provider/dependencies mocked). Target-specific Development Catalog DB regression **1 PASS/11 deselected**, snapshot recovery DB regression **1 PASS/10 deselected**, có Auth/Media/profile mocks; không gọi provider. Catalog/AI/Web `tsc --noEmit`, Catalog build, AI Compose build, `git diff --check` đạt. Một assertion preview cũ chỉ cho VERBATIM đã được cập nhật theo contract mới, rerun **4/4 PASS**; không claim toàn repo xanh.

Cleanup qua owner APIs: archive hai course `959fc28b-8376-4417-836d-60056a12d5e1`, `e159e6c4-b02c-4fc4-9f3c-d8231105c7a9`; suspend task actor `nexedu-scenario-6bea89daa051bdec5c555287b90a12b3`, logout task sessions. Media bound `de9d26da-9ded-4698-aa26-cc40eff81720`, `8417f43c-d78e-4518-8b69-4202c6923a62` và pending orphan `7fe9476c-2860-408f-b65e-3eb65af94d49` được giữ theo owner retention boundary; không bypass/xóa job/quota/evidence. Xóa script/auth state/audio/video tạm sau khi ghi evidence. Allowance kiểm chứng đã dùng hết, không tự gửi thêm AI.

## Draft visibility correction — 2026-12-08

Lượt `00010b08-4512-411d-ab55-0d3ba31a80d3` của BBS đã COMPLETED, artifact `stt-00010b08-4512-411d-ab55-0d3ba31a80d3` READY/PENDING với 107 đoạn và `lessonVersionId=null`. UI chỉ hiện trạng thái vì refresh/poll cập nhật list nhưng viewer vẫn giữ artifactId rỗng và segments cũ. Panel nay có fallback tới transcript của completed job, rồi selected/first artifact; render segments từ artifact nếu chưa chỉnh sửa. Kết quả hoàn tất được mở khi generate/terminal poll nhận list; giữ nội dung đang dirty và không tự select/approve/publish. Thông báo lượt hoàn tất tức thì hướng dẫn rà soát thay vì bảo chờ job. Không tạo thêm request/provider call để sửa hiển thị.

Regression render tái hiện lỗi trước fix rồi PASS 2/2 (completed output có timestamp/edit controls và giữ unsaved edits). Backend read-only xác nhận 107 đoạn đã lưu; browser vẫn cần Creator session cho kiểm chứng UI trên nội dung thật, không claim browser acceptance từ render tests.

## Snapshot recovery correction — 2026-12-08

Lượt BBS `90094132-82f1-4ca2-9ad0-2c8a1dd65bfb` thất bại tại Gemini generateContent (`PROVIDER_HTTP_503`), trước bước parse timestamp. Bản AUTO_STT gốc cùng hash đã chuyển `STALE` khi sửa nguồn draft; các caption snapshot đã xuất bản vẫn `READY/APPROVED` nhưng bị bộ lọc `lessonVersionId=null` loại khỏi reuse. Không sửa/replay request thất bại hoặc UNKNOWN.

Catalog được dùng snapshot đã duyệt sau khi kiểm tra `LessonVersion` tồn tại, stable key chính xác `lesson:<source.lessonId>`, Media Asset trùng provenance của transcript, thuộc CourseVersion `PUBLISHED` có publishedAt, cùng course/Creator còn hoạt động trong phạm vi reuse hiện có. Giữ mọi validation hash/text/timestamp/provider/model và review PENDING cho bản con. Snapshot DRAFT/RETIRED, không tồn tại hoặc sai lesson/media bị loại; không thay pin/caption delivery của learner, không sửa snapshot nguồn hoặc trạng thái transcript STALE. Đây là tạo draft từ kết quả có sẵn, không chứng minh Gemini đã hết 503.

Kiểm chứng: regression riêng trên Development Catalog thật tạo job COMPLETED và artifact PENDING từ snapshot, không dispatch/quota, source không đổi; kiểm tra negative DRAFT, media/key mismatch và missing snapshot. Focused DB 1 PASS/10 deselected, unit transport/contract/lifecycle 18/18 PASS; Catalog build PASS và runtime `/readyz` 200. Read-only với video BBS xác nhận tìm đúng snapshot 107 đoạn `version-04c041ae-19b4-424d-b3fd-5832b7375f43-stt-2601d15d-94cd-408f-924c-318fbb41c790`. Browser hiện chưa đăng nhập Creator; chưa claim end-to-end UI hoặc fresh provider PASS. PO cho tối đa một fresh Gemini attempt trong 30 phút của task này; chưa dùng allowance, không tự retry hoặc mở rộng.

## Follow-up correction — 2026-12-07: dùng lại caption đã duyệt của cùng video

Sau bản sửa timestamp, lượt Bubble Sort `1a4701e3-1434-43ee-96ea-6d975d7a497b` thất bại tại Gemini generateContent với `PROVIDER_HTTP_503`, trước bước parse timestamp. Không retry/replay hoặc sửa ledger của lượt này. Để khôi phục trường hợp cùng video đã có caption hợp lệ, lệnh tạo mới kiểm tra source `AUTO_STT / VERBATIM_TRANSCRIPT / READY / APPROVED` cùng SHA-256, provider/model và Creator đang sở hữu, thuộc lesson/course chưa xóa/archive. Validate lại toàn bộ timestamp theo duration chính xác và đối chiếu đủ fullText. Bản lỗi/thuần văn bản, khác hash, khác chủ sở hữu hoặc chưa duyệt không được dùng lại; chúng đi theo luồng tạo mới hiện hữu.

Nếu có source hợp lệ, Catalog tạo job `COMPLETED` và artifact con `READY/PENDING` trong cùng transaction/command receipt, bind Media Asset của lesson đích; giữ provider/model/ngôn ngữ và generatedAt của source cùng `parentTranscriptId`. Không tự select/approve/publish; không gọi provider, không reserve audio quota hoặc hoàn quota của lượt cũ. Ngôn ngữ nhập là ASR hint, không phải yêu cầu dịch; giữ language của bản nguyên văn đã duyệt kể cả hint khác. Không thay transcript/snapshot/lịch sử đang tồn tại. Đây là phục hồi bản có sẵn, không phải fresh ASR inference hoặc provider qualification; video chưa có source hợp lệ vẫn phụ thuộc provider.

Kiểm chứng: Catalog build PASS; 28/28 tests transport/contract/lifecycle và database, trong đó reuse được kiểm tra trên Development Catalog thật `127.0.0.1:5433/nexedu_catalog` (Auth/Media/profile là mocks, không provider). Có một lượt suite lỗi vì worker runtime claim fixture trong lúc test queue; dừng Catalog tạm khi queue rảnh rồi chạy lại 28/28, sau đó khởi động lại cùng service. Read-only với dữ liệu Bubble Sort thật xác nhận source 107 đoạn có thể dùng lại, language `en` dù command lỗi trước đó có hint `vi`. Chưa tạo command mới trên tài khoản PO trong task này; chưa claim browser/provider acceptance.

## PO correction — 2026-12-07: khôi phục bản nháp có timestamp

PO yêu cầu khôi phục chia timestamp sau khi cùng video Bubble Sort trả bản văn bản thuần. Với lượt tạo mới, Gemini phải trả đủ các đoạn có timestamp: không còn fallback `fullText` với `segments=[]` khi timing lỗi. Các phrase có start tăng dần và khoảng thời gian hợp lệ nhưng giao nhau được gộp tại start/end ngoài cùng do provider trả, giữ nguyên thứ tự và toàn bộ lời thoại; chỉ gộp khi đoạn kết quả không quá 6 giây/2.000 ký tự. Không nội suy, phân bổ đều, sửa mốc thiếu/đảo ngược/vượt video, loại lời thoại hoặc gộp cả video để ép thành công. Các lỗi đó kết thúc lượt với lỗi timestamp an toàn, không automatic retry hoặc đổi provider.

Catalog kiểm tra lại caption theo duration trước khi worker lưu; lỗi timing được chuyển thành `NO_SPEECH_OR_TIMESTAMPS` để UI hiển thị hướng phục hồi hiện có. Bản văn bản/lịch sử và snapshot đã xuất bản giữ nguyên; muốn có timestamp cần command mới với consent/quota hợp lệ. Correction này thay fallback ngày 05/12 cho lượt tạo mới, không thay qualification hoặc gia hạn quyền LIVE đã kết thúc.

Kiểm chứng source: AI transcription 52/52 và Catalog transport/contract/worker lifecycle 18/18 (unit, provider/DB mocked); hai service build PASS. Read-only trên Development Catalog đã xác minh hai bản Bubble Sort có cùng video hash và cùng provider/model; bản cũ 107 đoạn, bản mới 0 đoạn. Parser mới giữ nguyên toàn bộ text/timestamp của 107 đoạn đã lưu (deep equality). Restart hai service hiện có sau khi xác minh không có transcript job QUEUED/PROCESSING; `/readyz` của AI và Catalog trả 200. Đây không phải fresh provider/browser acceptance; chưa gửi audio hoặc tạo lại transcript của PO trong task này.

## PO amendment — 2026-12-05: giữ văn bản khi timestamp không hợp lệ

Theo lựa chọn của PO sau khi chẩn đoán lỗi `INVALID_PROVIDER_TIMESTAMPS`, phản hồi Gemini hoàn tất có lời nói hợp lệ được giữ thành transcript thuần (`fullText`, `segments=[]`) nếu mốc thời gian không đạt validation. Không sửa, nội suy hoặc tạo timestamp; caption chỉ dùng các đoạn có mốc hợp lệ. JSON sai cấu trúc, lời nói rỗng/không hợp lệ, phản hồi bị chặn hoặc chưa hoàn tất vẫn bị từ chối. Transcript mới vẫn `READY/PENDING`, cần Creator chọn và duyệt; không đổi snapshot đã xuất bản hoặc qualification. Ngoại lệ này thay yêu cầu từ chối toàn bộ transcript chỉ vì timestamp sai trong checkpoint timestamp Flash-Lite cũ. Không replay các yêu cầu `UNKNOWN`; mỗi lượt mới vẫn cần consent và quota hiện hành.

Kiểm chứng Development cùng ngày: PO cấp riêng hai lượt transcription liên tiếp, mỗi lượt tối đa một command mới và không retry. Lượt chẩn đoán `9e00f692-b48e-4f0b-8a8c-b92775853837` xác định `INVALID_PROVIDER_TIMESTAMPS`; lượt sau bản sửa `4caee77e-489f-4ead-82c0-713bb625f694` hoàn tất bằng Gemini hiện cấu hình trên bản sao nguyên byte của video Selection Sort 240,448542 giây. Authenticated owner readback hai lần xác nhận 3.983 ký tự, `segments=[]`, `READY/PENDING`, chưa selected. Chạy normal Web BFF upload → Kong → Platform/Catalog worker → AI Service/provider → owner persistence; không claim browser UI acceptance, ASR accuracy/qualification hoặc human validation. AI transcription tests 45/45 (provider 13, service/controller 32), Catalog transport/contract/lifecycle 13/13, AI build và focused diff check đạt.

Giữ fixture Course `cdc3e009-0abf-4461-ab97-c873e7f90b78`, lesson `61b76038-1516-4c17-abc5-f63c468abb75`, media `bf7f3b81-d37f-43dd-af4e-f1fc8109bc78` và actor `nexedu-scenario-facf2af756b7b8201c7de6fc1b73b74b` vì lượt chẩn đoán còn ledger `UNKNOWN`; không xóa lịch sử, refund, replay hoặc tự cleanup nghĩa vụ này. Các fixture chuẩn bị không dispatch AI đã được archive/suspend bằng owner lifecycle. Hai lượt được PO cấp đã kết thúc; không còn quyền tự chạy lượt provider bổ sung từ task này.

## Cập nhật ownership — 2026-11-01

- Course tiếp tục sở hữu TranscriptJob, quota, transcript revisions/selections và quyết định review/publish. Course gửi yêu cầu nội bộ có `requestId` tới AI Service; AI Service sở hữu provider credentials, Gemini upload/generation và cleanup.
- Config `AI_TRANSCRIPTION_*` chỉ thuộc AI Service. `COURSE_TRANSCRIPTION_*` chỉ bật/tắt luồng Course và đặt quota/tool paths; Course không giữ provider key hoặc qualification flags.
- AI Service lưu request hash để chống replay với cùng requestId, giữ kết quả tối đa 15 phút để Course nhận lại response sau timeout, rồi xóa payload nhưng giữ tombstone idempotency. Provider file name nằm trong AI Service DB để cleanup có thể retry.
- AI migration 20261101090000_ai_transcription_requests is applied to the verified AI development database; it records request idempotency and provider-file cleanup state. No provider operation was run for this change.
- Provider qualification vẫn **NOT PASSED**. Thay đổi ngày 2026-11-01 chỉ chạy build, test và migration dev; không gọi provider thật hoặc bật Gemini.

Người dùng authorize implementation của plan AI transcript ngày **2026-10-24**, gồm bounded Free Tier evaluation, Course/Media/Web, additive development migrations và normal runtime acceptance. Không authorize production, paid fallback, deploy, commit/push hoặc human study.

Cập nhật kiểm chứng: **2026-10-25**.

## Trạng thái

- **Publication theo lựa chọn người dùng — 2026-10-25:** learner cũ ở V2 thiếu transcript vì bản APPROVED chưa được chọn lúc publish. Agent đã chọn bản 9 đoạn vào draft; người dùng authorize xuất bản version mới cho đăng ký mới, giữ pin cũ. Canonical Creator publish qua Kong tạo V3 có snapshot transcript APPROVED. Lượt đăng ký development mới pin V3 và nhận 200/9 đoạn từ transcript API; snapshot nội dung V2, enrollment và tiến độ cũ trước/sau không đổi. Tài khoản kiểm tra mới đã suspend, không thêm provider calls. Đây là technical/development acceptance, không human validation.

- **UI tinh gọn theo yêu cầu tiếp ngày 2026-10-25:** panel không hiển thị banner qualification/development, mô tả kỹ thuật Gemini/timestamp, checkbox consent hoặc dòng tên model/trạng thái chọn draft. Người dùng bấm nút tạo AI để chủ động xác nhận gửi audio cho mỗi command; API vẫn nhận `providerConsent=true` và không auto-dispatch khi tải trang. Qualification/guard/quota và workflow sửa/chọn/duyệt giữ theo contract backend. Yêu cầu warning/checkbox trong các checkpoint cũ bên dưới được thay bằng amendment UI này.

- **Hiện tại — timestamp Flash-Lite, theo yêu cầu tiếp ngày 2026-10-25:** trả structured JSON `segments[{start,end,text}]` theo audio; lưu mốc sau kiểm tra số hữu hạn/tăng dần/không overlap/trong video, suy ra fullText từ segments. Không phân bổ đều văn bản hoặc sửa timestamp sai để ép PASS. Lượt worker thật đã COMPLETED với 9 đoạn/379 ký tự, start 0,05–end 29,046 giây, video 29,046757 giây; READY/PENDING, chưa selected, cleanup provider hoàn tất. Thêm 30 giây quota. Focused tests 16/16 và Course/Web typecheck PASS. Timing là AI estimate cần Creator nghe/sửa/duyệt; chưa qualification. Các checkpoint text-only dưới đây là lịch sử trước yêu cầu này.

- Luồng development **mock** tạo → sửa theo timestamp → chọn → duyệt → publish → learner transcript đã có fresh browser/API acceptance. Mock và bản Creator sửa là technical fixtures, không chứng minh ASR accuracy hoặc human review.
- **Provider qualification NOT PASSED.** Gemini/Groq đã được gọi thật bằng audio kỹ thuật trong các lượt lịch sử; qualification hiện do AI Service quản lý qua `AI_TRANSCRIPTION_QUALIFIED=false`, không tự đổi sang Groq.
- Gemini development test có thể được bật riêng trong AI Service qua `AI_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED=true`; cờ này không đánh dấu provider qualified. UI yêu cầu Creator chủ động gửi audio. Production vẫn fail closed.
- Bổ sung theo duyệt ngày 2026-10-25: Gemini UI probe dùng verbatim **không có word timestamps**, đọc text trong REST `steps[].content[]` (`model_output`) và lưu thành transcript thuần (`fullText`, `segments=[]`). `output_text` là tiện ích SDK, không giả định có trong JSON REST. Không tạo caption đồng bộ hoặc timestamp giả. Script qualification evaluation tiếp tục yêu cầu timestamp.
- Các lượt Gemini Free Tier nêu dưới đây là lịch sử development có kiểm soát; config và key hiện thuộc AI Service. Key không được log hoặc ghi tài liệu.
- Theo quyền chẩn đoán tích hợp người dùng cấp ngày 2026-10-25, Agent chạy worker thật trên cùng video thử nghiệm: model dedicated transcribe nhận 727 audio tokens nhưng trả metadata-only, 0 output tokens. Runtime transcript thuần đổi rõ sang `gemini-3.5-flash-lite` qua generateContent với JSON `{transcript:string}`. Lượt mới COMPLETED và lưu 364 ký tự, segments rỗng, READY/PENDING, provider file đã xóa. Không kế thừa qualification của model cũ, không automatic fallback/retry. Hai lượt này tính tổng 60 giây quota, không tự review/select/publish.
- Re-evaluation ngày 2026-10-25: English, VN sample 022878, mixed và noise PASS; VN sample 000000 thiếu anchor thời gian; Gemini trả 429 ở silence nên fixture long chưa chạy. Overall qualification vẫn NOT PASSED. Browser/API capability check cho unqualified test mode PASS; không tạo job và không gửi audio từ E2E đến Gemini.
- Giữ transcript tùy chọn khi publish theo Master Plan. **HUMAN VALIDATION PENDING** cho usefulness và workload.

## Contract hiện thực

- Course sở hữu `TranscriptJob`, transcript revisions/selections và ledger `TranscriptQuotaUsage`; Media sở hữu bytes. Job bind asset ID + SHA-256 ngay khi tạo, kiểm lại trước dispatch và nhận kết quả. Transcript giữ duration có phần thập phân để timestamp editing không dùng số giây quota đã làm tròn. Ledger không có FK cascade để xóa job/lesson không hoàn quota đã dispatch.
- Giới hạn STT: video upload ≤1.800 giây, private media ≤100 MiB theo delivery hiện hành, FLAC ≤25 MiB. Chỉ lấy audio track đầu, mono 16 kHz. ffmpeg/ffprobe chặn network protocols và playlist demuxers. Không chia file, YouTube transcription, dịch hoặc diarization.
- Course dùng `COURSE_TRANSCRIPTION_*` để bật luồng và giới hạn quota/tool paths; AI Service dùng `AI_TRANSCRIPTION_*` và sở hữu provider credentials. Gemini UI probe cố định `gemini-3.5-flash-lite`, prompt theo ngôn ngữ gốc và structured JSON caption segments kèm timestamp theo audio, không fallback. Chỉ nhận candidate STOP, không nhận transcript bị cắt ngắn, phản hồi bị block, JSON sai hoặc timestamp không hợp lệ. Mốc do generative model đề xuất phải được Creator nghe/sửa/duyệt, không coi structural validation là alignment accuracy. Qualification evaluation riêng vẫn dùng `gemini-3.5-transcribe` với word timestamps; không chứng minh qualification cho model UI mới. Mode mock chỉ development/test, có nhãn rõ. AI Service cần dedicated key, Free Tier confirmation và qualification (hoặc cờ unqualified test development). Production fail closed.
- Worker reuse Course DB queue; advisory lock claim bảo đảm một job PROCESSING toàn cục. Lease heartbeat 15 giây, timeout lease 60 giây, deadline job 10 phút. Job chưa dispatch bị gián đoạn được requeue; đã dispatch bị gián đoạn thành FAILED/unknown, chỉ Creator chủ động tạo command mới.
- Reserve 3.600 giây/Creator/ngày và 7.200 giây/provider project/ngày UTC, configurable. Dispatch marker + quota ledger commit trước provider side effect; lượt đã gửi không được hoàn quota khi lỗi. Không giữ transaction trong upload/provider call.
- Artifact AI gốc giữ nguyên; chỉnh sửa tạo child PENDING. Review/select/save dùng Course lock, CAS và receipt. Selection theo lesson/ngôn ngữ; selected pending/rejected/stale không fallback sang manual. Legacy không có selection giữ selector cũ. Auto language lưu `und` khi chưa có language attribution, không gán giả là tiếng Việt.
- Publish/self-publish/review snapshot chỉ copy selected READY + APPROVED có đúng media digest; immutable CourseVersion/enrollment cũ giữ nguyên. Skill import giữ source artifact lineage và lựa chọn bản sao. Legacy manual/subtitle API vẫn dùng được, nay serialize với publish, reset review khi sửa và đồng bộ selection; manual text thay timed text sẽ xóa timing cũ.
- Không log audio/text/secret/private URL. Audio tạm được xóa trong finally. AI Service checkpoint Gemini file name trong request ledger và retry cleanup nếu lỗi; cùng requestId không gọi lại provider khi outcome chưa rõ. Kết quả transcript được giữ ở AI Service tối đa 15 phút rồi xóa, giữ metadata idempotency.

API mới dưới `/course/api/creator/courses/:courseId/lessons/:lessonId/transcription`:

| Method/path | Input hoặc kết quả |
|---|---|
| GET `capability` | enabled/mode/provider/model/limits và reason |
| POST `jobs` | commandId UUID, expectedRevision, language vi/en/auto, providerConsent=true |
| GET `jobs/:jobId` | status, phase, safe error code, transcriptId |
| GET `transcripts` | draft revision, artifact history/selection/stale state, latest job |
| POST `transcripts/:id/save` | commandId, expectedRevision, segments `{start,end,text}`; tạo child |
| POST `transcripts/:id/select` | commandId, expectedRevision |
| POST `transcripts/:id/review` | commandId, expectedRevision, decision APPROVED/REJECTED |

Tất cả dùng ApiResponse, Gateway identity, exact current CREATOR/ACTIVE account/ACTIVE credential và owner checks. Media thêm POST `/internal/media-assets/:id/transcription-source`, yêu cầu internal secret và actor/course/lesson binding; trả byte stream private/no-store, không trả provider capabilities. Readiness internal chỉ bổ sung content digest, không lộ provenance object.

## Bounded provider evaluation

Chuẩn bị bằng `powershell -File scripts/prepare-transcription-fixtures.ps1`; chạy riêng từng provider bằng `pnpm --filter @lms/ai-service exec tsx src/scripts/evaluate-transcription.ts <manifest.json> gemini` hoặc `groq`. Cần dedicated evaluation key và explicit Free Tier confirmation; script không tự bật qualification hoặc runtime. Normal tests không gọi provider.

Contract provider: [Gemini transcription](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-transcribe), [Groq speech-to-text](https://console.groq.com/docs/speech-to-text).

VN samples: [NTT123/Vietnamese-Text-To-Speech-Dataset](https://github.com/NTT123/Vietnamese-Text-To-Speech-Dataset), synthetic audio, noncommercial evaluation only, tải vào temp và không ship với app. English/tail speech sinh locally bằng Windows System.Speech. Mixed là nối lời Việt–Anh có khoảng nghỉ; noise dùng deterministic pink noise; long dài 1.744,63 giây, có speech đầu/cuối và khoảng lặng lớn. Đây là stress fixture, **không phải** benchmark giảng bài liên tục 30 phút hoặc accent/creator usefulness.

Giữ ngưỡng đã chốt: WER ≤20%, thuật ngữ ≥85%, p95 anchor ≤1 giây, không hallucinate silence hoặc mất tail. Anchor thiếu là FAIL, không loại khỏi phép đo. Kết quả của một lượt đầy đủ sau khi người dùng cập nhật Groq key:

| Fixture | Gemini | Groq Whisper Large V3 |
|---|---|---|
| English synthetic | PASS; WER 0%, thuật ngữ 100%, anchor 0,10s | PASS; WER 0%, anchor 0,08s |
| VN sample 000000 | FAIL; WER 3,13%, thiếu anchor | PASS; WER 9,38% |
| VN sample 022878 | PASS; WER 0%, anchor 0,10s | PASS; WER 5,41% |
| Mixed concatenated | PASS; WER 1,92%, thuật ngữ 100% | FAIL; WER 44,23%, thiếu thuật ngữ/tail |
| Noise | PASS; WER 0% | PASS; WER 0% |
| Silence | PASS; không tạo lời | FAIL; tạo lời trên silence |
| Long with late speech | FAIL; invalid provider timestamps | FAIL; WER 193,33% dù có tail |

Gemini cũng có một lượt 503 trước lượt đầy đủ; không có automatic retry/fallback. Qualification evaluation với word spans group theo timing thật rồi validate caption spans; không tự tạo timestamp khi output thiếu/sai. UI probe text-only không phụ thuộc word annotations.

## Verification và giới hạn

- Ba additive Course migrations đã apply lên development DB hiện có; không reset/reseed catalog.
- Focused Course tests **72/72 PASS**, gồm real PostgreSQL concurrent replay/CAS/immutable child, credential/owner/frozen-artifact denial, dispatch recovery/global worker, kill switch, changed-digest stale, unknown legacy duration và durable quota. Có test ffmpeg thật cho upload/no-audio/>30 phút/playlist denial.
- Media tests **45/45 PASS**, kiểm binding, active Creator authorization, private streaming và no-cache. Environment-boundary/database-isolation checks hẹp **6/6 PASS**; Web media-delivery **4/4 PASS**.
- Course/Media/Web builds đã có lượt PASS. Web cần chạy tuần tự với dev server; generated Next dev types/cache từng hỏng và đã được tái tạo, không sửa source để bỏ typecheck.
- `creator-ai-transcription.spec.ts` mock và disabled/manual journeys PASS trên normal owners/Kong/Web/Learning, gồm sửa text/timestamp, giữ input khi save lỗi, keyboard/focus, reload, seek, 390px và transcript V1 giữ nguyên khi draft mới PENDING. Disabled mode trả 503 khi Generate và không tạo job. Playwright MCP kiểm cùng flow độc lập bằng task-owned development Creator/Learner.
- `creator-video-upload-recovery.spec.ts` PASS cho SINGLE_VIDEO, SKILL, COURSE và COMPOSED_COURSE: upload failure/retry, manual review, transcript-optional publish, immutable Skill import, enrolled playback/completion và guest captions. Các lượt trước có 502 khi service chưa ổn định; acceptance chạy tuần tự khi owners/Kong healthy.
- Root architecture script đã vô tình chạy cả group thay vì chỉ file filter: còn lỗi ngoài phạm vi ở historical M5/tooling syntax, legacy role/return-target assertions, catalog count và missing family-crosswalk fixture. Focused environment/isolation checks chạy lại PASS; không claim toàn repo xanh.
- Audio benchmark và audio job tạm đã được xóa; kiểm tra Gemini Files không còn task upload. Development fixture courses được archive và task accounts bị disable qua owner APIs. Media đã bind Course được giữ theo immutable-version retention policy hiện hữu, không bypass để xóa. Không lưu credential trong evidence.
- Không suy technical PASS thành production readiness, ASR qualification hoặc human validation. Gemini UI probe là ngoại lệ development do người dùng chủ động yêu cầu; không đổi trạng thái provider chưa đạt và không waive threshold qualification.
