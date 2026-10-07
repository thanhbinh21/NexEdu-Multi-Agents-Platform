import { javaBackendPack, javaBackendUnits } from './java-backend-foundation.js';
import { javaBackendCore } from './java-backend-core.js';
import type { StudyGuide } from '@lms/types';

// New publication input only. Existing immutable Java/C04 versions remain intact.
const checks: Record<string, [string, boolean, string]> = {
  JAVA_TYPES_CONTROL: ['Unboxing một Integer null có thể gây NullPointerException.', true, 'Unboxing cần đọc giá trị của wrapper. Khi wrapper null, không có giá trị primitive để lấy; kiểm tra null trước khi unbox.'],
  JAVA_OBJECT_COLLECTIONS: ['Một khóa HashMap thay đổi trường dùng trong hashCode sau khi insert vẫn luôn được tìm thấy bằng get.', false, 'HashMap dùng hash để chọn bucket. Thay đổi trạng thái tham gia equals/hashCode có thể làm khóa nằm ở bucket cũ nhưng lookup tìm bucket khác.'],
  JAVA_EXCEPTIONS: ['Checked exception bắt buộc phải được catch hoặc khai báo throws khi có thể thoát khỏi phương thức.', true, 'Trình biên dịch kiểm tra checked exceptions tại ranh giới method. RuntimeException có cơ chế kiểm tra khác; catch không tự làm thao tác thành công.'],
  JAVA_HTTP_API: ['POST có hiệu ứng tạo dữ liệu luôn an toàn để retry vô hạn mà không có idempotency contract.', false, 'Retry POST có thể lặp side effect. Cần xác định intent, idempotency key và cửa sổ lưu kết quả; timeout không chứng minh server chưa thực hiện.'],
  JAVA_SQL_RELATIONAL: ['Foreign key thay thế được kiểm tra quyền sở hữu của người đang gửi request.', false, 'Foreign key bảo vệ liên kết giữa hàng dữ liệu. Authorization kiểm tra actor có quyền trên resource; hai invariant này cần được kiểm tra riêng.'],
  JAVA_SQL_JOINS_TRANSACTIONS: ['Điều kiện lọc bảng phải trong WHERE sau LEFT JOIN có thể loại bỏ các hàng không có match.', true, 'Hàng không có match chứa NULL phía bảng phải. Điều kiện WHERE yêu cầu giá trị cụ thể sẽ loại hàng đó; vị trí ON/WHERE ảnh hưởng semantics.'],
  JAVA_SPRING_DI_CONFIG: ['Một dependency singleton có mutable state dùng chung cần được đánh giá về concurrency.', true, 'Singleton thường được dùng bởi nhiều request. DI quản lý dependency, không tự làm state thread-safe; ưu tiên state bất biến hoặc đồng bộ phù hợp.'],
  JAVA_SPRING_REST: ['Trả entity persistence trực tiếp luôn bảo đảm API không lộ trường nội bộ.', false, 'Entity có thể chứa trường nhạy cảm hoặc quan hệ lazy. DTO và mapping rõ ràng giúp kiểm soát contract, dữ liệu công khai và serialization.'],
  JAVA_VALIDATION_ERRORS: ['Input vượt qua Bean Validation nghĩa là actor đã được phép sửa resource.', false, 'Validation kiểm tra hình dạng/ràng buộc input. Permission cần actor, resource ownership và trạng thái; input hợp lệ vẫn có thể bị denied.'],
  JAVA_JPA_PERSISTENCE: ['Một database transaction tự rollback được HTTP side effect đã thành công ở service khác.', false, 'Transaction cục bộ chỉ bao phủ owner database. Side effect bên ngoài cần thiết kế retry/idempotency hoặc bù trừ; không nằm trong rollback cục bộ.'],
  JAVA_TESTING: ['Unit test dùng repository mock không chứng minh query và constraints trên database thật.', true, 'Mock kiểm tra logic dưới giả định đã cấu hình. Integration test cần database/adapter để kiểm tra query, constraint và transaction behavior thực tế.'],
  JAVA_SECURITY: ['Authentication thành công đủ để bỏ qua object-level authorization.', false, 'Biết actor là ai không đồng nghĩa actor sở hữu resource. Kiểm tra quyền ở từng thao tác và object; deny mặc định khi không có quyền.'],
  JAVA_GIT: ['git revert tạo commit bù trừ và giữ commit cũ trong history.', true, 'Revert ghi thay đổi ngược vào commit mới. Khác reset/rewrite history, cách này giữ dấu vết đã chia sẻ; cần kiểm tra conflict và semantics.'],
  JAVA_DOCKER_DEPLOY: ['Dữ liệu chỉ ghi trong writable layer của container luôn tồn tại khi container bị xóa và tạo lại.', false, 'Writable layer gắn với container. Dữ liệu cần giữ phải được lưu ở volume hoặc storage phù hợp và kiểm chứng backup/recovery.'],
  JAVA_BACKEND_DISTRIBUTED_COMM: ['Consumer idempotent cần xử lý event trùng mà không lặp side effect.', true, 'Delivery có thể lặp. Consumer kiểm tra identity và lưu kết quả/side effect trong cùng transaction khi phù hợp; retry không tự bảo đảm exactly-once.'],
  JAVA_BACKEND_OPERATIONS: ['Liveness thành công luôn chứng minh database dependency sẵn sàng xử lý request.', false, 'Liveness phản ánh process sống. Readiness kiểm tra khả năng phục vụ và dependency; cần phân biệt để tránh nhận traffic khi owner chưa sẵn sàng.'],
};

export const simplifiedJavaBackendUnits = javaBackendUnits.map((unit) => {
  const [prompt, answer, explanation] = checks[unit.key];
  const coreIdeas = javaBackendCore[unit.key] ? [...javaBackendCore[unit.key]]
    : unit.mentalModel.split('\n').map(idea => idea.replace(/^•\s*/, '')).filter(Boolean);
  const practiceItems = [...unit.practiceItems, {
    key: `${unit.key}:BOUNDARY_CHECK`, type: 'TRUE_FALSE' as const, prompt,
    expectedAnswer: String(answer), acceptedAnswers: [String(answer)],
    successFeedback: 'Đúng. Đối chiếu ranh giới của khái niệm với nguồn tham khảo.', explanation,
  }];
  const studyGuide: StudyGuide = {
    schemaVersion: 1, coreIdeas,
    deepStudyPrompts: [
      `Tôi đang ôn ${unit.title}. Hãy giúp tôi hiểu các ý: ${coreIdeas.join(' ')} Đưa ví dụ Java/backend ngắn và một lỗi thường gặp. Sau đó hỏi từng câu tình huống, chờ tôi trả lời trước khi giải thích. Dẫn tài liệu chính thống để tôi kiểm chứng; không suy ra mastery hay khả năng vượt phỏng vấn.`,
      `Đóng vai người hỏi phỏng vấn về ${unit.title}. Chỉ trong phạm vi ${unit.summary} Hỏi 3 câu tăng dần độ khó, yêu cầu tôi nêu tradeoff và cách kiểm chứng. Sau mỗi câu cho feedback về lập luận và gợi ý nguồn; không chấm job-ready hoặc interview-pass.`,
    ],
    ...((practiceItems.length < 5 || practiceItems.length > 10) ? { quizCountReason: 'Giữ các câu tự luyện riêng cho những ranh giới độc lập đã có trong module; không nhân bản câu chỉ để đạt số lượng.' } : {}),
  };
  return { ...unit, mentalModel: unit.mentalModel.split('\n\nÝ chính:')[0], practiceItems, studyGuide,
    sourceReferences: unit.sourceReferences.map((source) => ({ ...source, attribution: 'NEXT Edu viết giải thích độc lập; nguồn được liên kết để học sâu, không sao chép nội dung.' })) };
});

export const simplifiedJavaBackendPack = { ...javaBackendPack, units: simplifiedJavaBackendUnits };
