# ADR-010: Tách Lesson AI Context khỏi Transcript và Caption

## Status

Accepted

## Date

2026-08-20

## Context

`LessonTranscript` từng lưu `AUTO_CONTEXT` tạo từ title, description, chapter và instructor content. Dù learner delivery đã loại artifact này, việc dùng cùng model/field như transcript làm mơ hồ provenance và có thể khiến AI consumer hiểu nhầm fallback là lời nói trong media.

NexEdu cần grounded context cho capability AI trong tương lai, nhưng không phải lesson nào cũng cần transcription. Bước này không phê duyệt provider ASR/STT, chatbot, quiz generation hay RAG.

## Decision

1. `Transcript` chỉ là artifact verbatim có provenance. `Caption` là artifact accessibility/timed presentation; `ASR Transcript` là transcript với provenance ASR, provider/model, media hash và review state.
2. `Instructor Content` và course/lesson metadata là source riêng, không được gọi là transcript.
3. `Lesson AI Context` là payload internal được resolve on-demand. Payload bắt buộc có `resolution`, `sources`, `provenance`, `qualityState` và `fallbackUsed`.
4. Khi không có transcript verbatim usable, payload dùng `CONTEXT_FALLBACK`; không có `transcriptStatus`, `sourceType` hoặc `contentKind` giả như transcript. Fallback chỉ cho phép claim từ source package và phải báo thiếu context khi nguồn không đủ.
5. Không tạo thêm `LessonTranscript` có `sourceType=AUTO_CONTEXT`. Row legacy vẫn được giữ để migration/audit nhưng không được chọn bởi transcript hoặc Lesson AI Context selector.
6. Learner caption/transcript delivery giữ invariant ADR-009: chỉ `VERBATIM_TRANSCRIPT + READY + APPROVED` của version được entitlement mới được deliver.
7. AI consumer tương lai cần decision riêng cho anchor `LessonVersion`, policy review/quality, retention, provider, cost và STT job execution.

## Consequences

- Context fallback vẫn cho phép AI capability được gọi khi instructor chỉ có title/content, nhưng UI/API không mô tả nó là transcript.
- Không còn keyword-expansion instruction cho phép model bịa thêm knowledge ngoài source package.
- Existing `AUTO_CONTEXT` data không bị xóa hoặc backfill destructive; chỉ bị quarantine khỏi selection.
- `TranscriptJob`/ASR worker vẫn opt-in và chưa được mở rộng trong ADR này.
