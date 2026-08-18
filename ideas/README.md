# Định hướng đề tài NexEdu

> **Cập nhật 2026-08-19:** thesis direction vẫn ACTIVE, nhưng current-state snapshot trong thư mục này không còn canonical sau khi AI/Community services bị xóa. Đọc [../docs/discovery/05-ai-agent-thesis-opportunities.md](../docs/discovery/05-ai-agent-thesis-opportunities.md) cho re-evaluation và research gates; đọc [../docs/discovery/06-master-roadmap.md](../docs/discovery/06-master-roadmap.md) cho execution order.

Thư mục này giữ tài liệu làm rõ đề tài khóa luận: research problem, reliability/domain foundation, agent investigation, phương pháp đánh giá và phase reference. Không bao gồm implementation task list hoặc bằng chứng rằng một feature đã được triển khai.

## Đề tài được chọn

> **Thiết kế và đánh giá phương pháp điều tra sự cố trạng thái học tập dựa trên bằng chứng và tác tử AI trong hệ LMS microservices ưu tiên độ tin cậy.**

Đề tài bắt đầu từ learning outcome bị phân tán qua payment, enrollment, progress, assessment và certificate. Deterministic invariant/oracle/recovery phải tồn tại trước agent; agent chỉ hỗ trợ evidence-grounded investigation và không thay thế business rule hoặc tự ý mutation. Multi-agent là một experimental topology cần chứng minh incremental value, không phải mục tiêu mặc định.

## Tài liệu chính

- [DETAI_reliable_assessment_and_incident_mas_thesis.md](./DETAI_reliable_assessment_and_incident_mas_thesis.md): thesis direction, research question, invariant, benchmark, agent boundary và experimental design.
- [THESIS_PHASE_REFERENCE_MAP.md](./THESIS_PHASE_REFERENCE_MAP.md): master roadmap cấp cao, dependency và decision gates cho toàn bộ quá trình khóa luận.
