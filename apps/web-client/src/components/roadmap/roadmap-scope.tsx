import type { RoadmapDetailView } from '@lms/types';
import { CheckCircle2 } from 'lucide-react';

// Short summaries for topics whose individual objectives are too granular for discovery.
const summaries = new Map([
  ['spring-boot-web', 'Xây dựng API bằng Spring Boot và kiểm tra dữ liệu đầu vào.'],
  ['postgresql-advanced-types', 'Truy vấn dữ liệu JSONB trong PostgreSQL.'],
  ['spring-security-jwt', 'Xác thực yêu cầu API bằng JWT và Spring Security.'],
  ['backend-cache-consistency', 'Cập nhật bộ nhớ đệm khi dữ liệu gốc thay đổi.'],
  ['java-build-testing', 'Viết và chạy kiểm thử đơn vị cho mã Java.'],
  ['cicd-pipeline-design', 'Tự động kiểm tra mã nguồn trước khi hợp nhất thay đổi.'],
  ['html5-semantic-structure', 'Tổ chức nội dung trang bằng các thẻ HTML có ngữ nghĩa.'],
  ['css-responsive-media', 'Điều chỉnh bố cục theo kích thước màn hình bằng CSS.'],
  ['typescript-fundamentals', 'Khai báo kiểu dữ liệu để phát hiện lỗi khi viết TypeScript.'],
  ['react-fundamentals', 'Chia giao diện thành các thành phần React có thể tái sử dụng.'],
  ['vue-reactivity-composition', 'Quản lý trạng thái phản ứng trong Vue với Composition API.'],
  ['e2e-testing-playwright', 'Kiểm thử luồng thao tác của người dùng bằng Playwright.'],
  ['java-oop-collections-generics', 'Tổ chức mã Java bằng lớp, giao diện và kiểu tổng quát.'],
  ['java-concurrency', 'Đồng bộ các thao tác cùng thay đổi dữ liệu trong Java.'],
  ['java-jvm-diagnostics', 'Phân biệt vấn đề về bộ nhớ, luồng và CPU khi ứng dụng Java chạy chậm.'],
  ['fastapi-endpoints-pydantic', 'Kiểm tra dữ liệu gửi tới API FastAPI bằng Pydantic.'],
  ['bash-scripting-core', 'Viết tập lệnh Bash để tự động hóa công việc trên dòng lệnh.'],
  ['django-orm-models', 'Khai báo mô hình và truy vấn dữ liệu bằng Django ORM.'],
  ['terraform-hcl-state', 'Khai báo tài nguyên bằng HCL và quản lý trạng thái với Terraform.'],
  ['machine-learning-fundamentals', 'Xác định mục tiêu dự đoán và chọn mô hình cơ sở để so sánh.'],
  ['git-recovery', 'Khôi phục thay đổi trong Git bằng revert, reset và reflog.'],
  ['git-github-workflow', 'Tạo và rà soát yêu cầu hợp nhất mã trên GitHub.'],
  ['git-branching-strategies', 'Tổ chức nhánh Git ngắn hạn để phối hợp thay đổi trong nhóm.'],
  ['docker-networking-volumes', 'Kết nối các container và lưu dữ liệu lâu dài bằng Docker volume.'],
  ['docker-compose-orchestration', 'Chạy nhiều dịch vụ cùng nhau bằng Docker Compose.'],
  ['css-modern-layouts', 'Sắp xếp nội dung theo hàng và cột bằng Flexbox và CSS Grid.'],
  ['tailwind-utility-first', 'Dùng các lớp tiện ích của Tailwind để tạo giao diện sáng và tối.'],
]);

const action = /^(Áp dụng|Chẩn đoán|Chia|Chọn|Chống|Chuyển|Cài|Cấu hình|Đánh giá|Đóng gói|Đặt|Đọc|Đo|Dùng|Giải thích|Hiểu|Kiểm thử|Kiểm tra|Kết nối|Lọc|Mở rộng|Lập|Mô hình hóa|Mô tả|Nhận diện|Phân biệt|Phân tích|Phân rã|Phát hiện|Phát triển|Quản lý|Sử dụng|So sánh|Tách|Thiết kế|Thiết lập|Thực hiện|Tích hợp|Tìm|Tính|Tối ưu|Tổng hợp|Tổ chức|Tạo|Tự động|Triển khai|Truy vấn|Vận dụng|Viết|Xác định|Xây dựng|Xử lý) /i;

function roadmapOutcomes({ roadmap, items }: RoadmapDetailView) {
  const normalize = (text: string) => text.normalize().trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  const key = (text: string) => normalize(text).toLowerCase();
  const seen = new Set([roadmap.title, roadmap.description, ...items.map(item => item.title)].map(key));
  const results: string[] = [];

  function add(description: string) {
    const text = normalize(description);
    if (results.length >= 6 || seen.has(key(text)) || text.length > 110
      || /[_`\[\];]|\b[a-z]+[.-][a-z]+\b/u.test(text)) return false;
    seen.add(key(text));
    results.push(text + '.');
    return true;
  }

  function addAuthored(description: string) {
    return action.test(description.trim()) && add(description);
  }

  for (const outcome of roadmap.scope?.outcomes ?? []) {
    if (!outcome.id.startsWith('scope.w1.')) addAuthored(outcome.description);
  }
  if (results.length >= 4) return results;

  const groups = new Map(roadmap.placements.map(p => [p.itemId, p.groupId]));
  const covered = new Set<string>();
  for (const [id, summary] of summaries) {
    const group = groups.get(id);
    if (group && add(summary)) covered.add(group);
    if (results.length === 6) return results;
  }
  if (results.length >= 4) return results;

  // At most one additional objective per uncovered group.
  for (const requirement of roadmap.coverageManifest?.requirements ?? []) {
    if (requirement.importance !== 'REQUIRED') continue;
    for (const outcome of requirement.outcomes) {
      if (outcome.status !== 'ACCEPTED' && outcome.status !== 'PARTIAL') continue;
      const group = groups.get(outcome.mappings[0]?.itemId);
      if (group && !covered.has(group) && addAuthored(outcome.description)) {
        covered.add(group);
        break;
      }
    }
  }
  return results;
}

export function RoadmapScopeNotice(view: RoadmapDetailView) {
  const outcomes = roadmapOutcomes(view);
  if (!outcomes.length) return null;

  return (
    <section
      aria-labelledby="roadmap-outcomes"
      className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-xs backdrop-blur-xl md:p-6"
    >
      <h2 id="roadmap-outcomes" className="text-base font-bold tracking-tight text-foreground">
        Bạn sẽ học được gì trong lộ trình này?
      </h2>
      <ul className="mt-4 grid gap-x-8 gap-y-3 text-sm leading-relaxed text-foreground md:grid-cols-2">
        {outcomes.map(text => (
          <li key={text} className="flex items-start gap-2.5 [overflow-wrap:anywhere]">
            <CheckCircle2 className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}
