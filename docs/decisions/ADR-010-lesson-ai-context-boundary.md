# ADR-010: Tách Lesson AI Context khỏi Transcript và Caption

## Status

Accepted

## Date

2026-08-20

## Context

`LessonTranscript` từng lưu `AUTO_CONTEXT` tạo từ title, description, chapter và instructor content. Dù learner delivery đã loại artifact này, việc dùng cùng model/field như transcript làm mơ hồ provenance và có thể khiến AI consumer hiểu nhầm fallback là lời nói trong media.

NexEdu cần grounded context cho capability AI trong tương lai, nhưng không phải lesson nào cũng cần transcription. Bước này không phê duyệt provider ASR/STT, chatbot, quiz generation hay RAG.

## Decision

### Output-language amendment — 2026-12-08

Theo yêu cầu PO, Creator chọn tiếng Việt/Anh làm ngôn ngữ đầu ra: cùng ngôn ngữ audio chép nguyên văn; khác ngôn ngữ dịch caption theo timestamp, không lồng tiếng. `TRANSLATED_TRANSCRIPT` là artifact caption riêng, không phải VERBATIM_TRANSCRIPT hoặc AI_CONTEXT; lưu ngôn ngữ nguồn/đích và label bản dịch. Optional targetLanguage trên command/job tách khỏi source hint cũ; các record cũ không bị diễn giải lại. Bản dịch tiếp tục cần explicit draft selection và approval trước khi snapshot publish; learner chỉ nhận translation đúng pinned LessonVersion, không mở compatibility overlay mới cho translation. Giữ artifact lineage, media hash/binding, ownership, CAS/idempotency, quota/no-replay và qualification. AI context và verbatim selectors tiếp tục loại translation. Xem [contract và kiểm chứng](../development/CREATOR-VIDEO-TRANSCRIPTION.md#output-language-feature--2026-12-08).

1. `Transcript` chỉ là artifact verbatim có provenance. `Caption` là artifact accessibility/timed presentation; `ASR Transcript` là transcript với provenance ASR, provider/model, media hash và review state.
2. `Instructor Content` và course/lesson metadata là source riêng, không được gọi là transcript.
3. `Lesson AI Context` là payload internal được resolve on-demand. Payload bắt buộc có `resolution`, `sources`, `provenance`, `qualityState` và `fallbackUsed`.
4. Khi không có transcript verbatim usable, payload dùng `CONTEXT_FALLBACK`; không có `transcriptStatus`, `sourceType` hoặc `contentKind` giả như transcript. Fallback chỉ cho phép claim từ source package và phải báo thiếu context khi nguồn không đủ.
5. Không tạo thêm `LessonTranscript` có `sourceType=AUTO_CONTEXT`. Row legacy vẫn được giữ để migration/audit nhưng không được chọn bởi transcript hoặc Lesson AI Context selector.
6. Learner caption/transcript delivery giữ invariant ADR-009: chỉ `VERBATIM_TRANSCRIPT + READY + APPROVED` của version được entitlement mới được deliver.
7. AI consumer tương lai cần decision riêng cho anchor `LessonVersion`, policy review/quality, retention, provider, cost và STT job execution.

## Consequences

### Transcript text fallback amendment — 2026-12-05

PO cho phép giữ phần lời nói hợp lệ của phản hồi Gemini đã hoàn tất thành transcript thuần (`segments=[]`) khi timestamp không hợp lệ, thay vì từ chối cả transcript. Caption vẫn yêu cầu timestamp qua validation; không tự sửa hoặc nội suy mốc thời gian. Phản hồi sai cấu trúc/lời nói không hợp lệ/bị chặn/chưa hoàn tất vẫn bị từ chối. Giữ provenance, media binding, trạng thái chờ Creator chọn/duyệt, immutable published versions, qualification và no-replay/quota. Amendment này supersede yêu cầu từ chối toàn bộ kết quả chỉ vì timestamp sai ở checkpoint Flash-Lite bên dưới.

### Creator timestamp correction — 2026-12-07

Theo yêu cầu PO khôi phục chia timestamp, lượt AI tạo mới phải có caption hợp lệ; thay fallback văn bản thuần khi timestamp lỗi tại amendment 05/12 ở trên. Cho phép gộp các phrase giao nhau nhưng có mốc hợp lệ/start tăng dần bằng chính outer boundaries provider trả, giữ toàn bộ lời thoại và giới hạn mỗi đoạn gộp 6 giây/2.000 ký tự. Không tạo/nội suy hoặc sửa mốc thiếu/đảo ngược/vượt video; các lỗi đó không được trả thành công dạng text-only. Catalog validate lại timing trước persistence. Giữ bản lịch sử, pending review, consent/quota, qualification và no-replay. Xem [contract hiện hành](../development/CREATOR-VIDEO-TRANSCRIPTION.md).

Follow-up sau Gemini 503: lệnh tạo draft được dùng lại caption AUTO_STT đã duyệt của cùng Creator cho SHA-256 video giống hệt, cùng provider/model, source chưa xóa/archive, fullText và mọi timestamp hợp lệ. Tạo artifact con PENDING riêng, bind media đích, giữ source language/generation metadata và parent lineage; không tự duyệt/chọn/publish hoặc đổi published snapshot. ASR language hint không biến bản nguyên văn thành translation. Job hoàn tất tại Catalog, không dispatch/reserve quota mới; history/UNKNOWN/quota cũ giữ nguyên. Đây không phải caption overlay trực tiếp cho learner/version khác và không mở provider LIVE.

Correction 2026-12-08: nguồn reuse cũng có thể là transcript snapshot READY/APPROVED của CourseVersion PUBLISHED có publishedAt, sau khi xác minh LessonVersion/stable lesson key/media và cùng course/Creator. Vì snapshot bất biến có thể còn hợp lệ khi draft source đã STALE, không giới hạn lookup ở `lessonVersionId=null`. Giữ hash/text/timing validation và PENDING artifact con; không sửa snapshot, không mở overlay khác version hoặc inference retry. Xem [evidence/contract](../development/CREATOR-VIDEO-TRANSCRIPTION.md#snapshot-recovery-correction--2026-12-08).

### Creator STT amendment — 2026-10-24

Theo implementation plan được người dùng authorize, [Creator video transcription](../development/CREATOR-VIDEO-TRANSCRIPTION.md) bổ sung execution/review boundary cho upload ≤30 phút: Course sở hữu queue, quota ledger, immutable AI source và edited child; Media cung cấp private bytes qua internal binding/authorization. Transcript bind asset ID + SHA-256 nội dung, pending review và explicit draft selection theo ngôn ngữ. Chỉ selected READY + APPROVED đúng media digest được copy vào LessonVersion; không sửa published transcript và không thay transcript-optional publication policy. Legacy manual/subtitle vẫn là verbatim sources riêng; AUTO_CONTEXT tiếp tục bị loại.

Gemini STT tách key/config khỏi metadata, dùng verbatim word timing và chỉ Free Tier; Groq là evaluation-only, không automatic fallback. Worker commit dispatch intent/quota trước provider call; unknown outcome không tự gửi lại. Provider file cleanup checkpoint/retry, audio temporary cleanup và log redaction nằm trong owner implementation. Default disabled; provider qualification hiện **NOT PASSED**, mock acceptance không authorize Gemini UI/production hoặc human validation.

### Gemini transcript-only UI probe — 2026-10-25

Theo yêu cầu người dùng, ngoại lệ development UI test dùng Gemini verbatim mode mà không yêu cầu word timestamps; worker đọc text từ REST `model_output` rồi lưu vào `fullText` và `segments=[]`. Đây là transcript thuần, không phải caption đồng bộ theo video. `output_text` là tiện ích SDK, không đảm bảo có trong REST JSON. Qualification evaluation tiếp tục dùng word timestamps; kết quả probe không đánh dấu qualification đạt. Giữ Free Tier, consent, development-only guard, `QUALIFIED=false`, không fallback và production fail closed.

Sau khi người dùng cấp quyền chẩn đoán task này, phản hồi thật dedicated `gemini-3.5-transcribe` xác nhận nhận audio nhưng không sinh content (727 input audio tokens, 0 output tokens). Runtime development chọn rõ `gemini-3.5-flash-lite` qua generateContent, chỉ lấy structured JSON transcript nguyên văn, không timestamp. Không có automatic model fallback/retry; kết quả bị block/chưa hoàn chỉnh bị từ chối, bản thành công vẫn PENDING review và chưa selected. Evaluation word timing lịch sử giữ model dedicated riêng và không qualify model mới.

### Timestamp drafts trên Flash-Lite — 2026-10-25

Theo yêu cầu tiếp của người dùng, thay thế runtime text-only bằng structured caption segments `{start,end,text}` do Flash-Lite nhận diện từ audio. Không quay lại dedicated transcribe đang trả rỗng. Mốc là AI estimate cần nghe/sửa/duyệt, không phải word alignment đã qualification. Adapter validate số hữu hạn/start < end/tăng dần/không overlap/video bounds, không tự nội suy hoặc sửa timing sai. FullText suy ra từ segments; kết quả mới là candidate PENDING riêng, giữ bản văn bản cũ và snapshot published. Giữ provider Free Tier, quota, cleanup, không automatic retry/fallback, QUALIFIED=false và production fail closed.

- Context fallback vẫn cho phép AI capability được gọi khi instructor chỉ có title/content, nhưng UI/API không mô tả nó là transcript.
- Không còn keyword-expansion instruction cho phép model bịa thêm knowledge ngoài source package.
- Existing `AUTO_CONTEXT` data không bị xóa hoặc backfill destructive; chỉ bị quarantine khỏi selection.
- `TranscriptJob`/ASR worker vẫn opt-in và chưa được mở rộng trong ADR này.
