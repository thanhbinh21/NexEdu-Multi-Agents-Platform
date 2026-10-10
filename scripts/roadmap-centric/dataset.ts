import { KNOWLEDGE_FOUNDATION_DATASET } from '../knowledge-foundation/dataset.js';
import { localizeLegacyItem } from './legacy-items-vi.js';
import type { KnowledgeSource } from '../../packages/types/src/knowledge-foundation.js';
import type { RoadmapDataset, RoadmapDocument, RoadmapItem } from '../../packages/types/src/roadmap.js';

const accessedAt = '2026-10-10';
const sourceAdditions: KnowledgeSource[] = [
  { id: 'src.js-guide', title: 'JavaScript Guide', organization: 'Mozilla', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', version: 'Living guide; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu kỹ thuật để đối chiếu ngữ nghĩa của ngôn ngữ JavaScript. Phần giảng giải và ví dụ của NexEdu được biên soạn độc lập.' },
  { id: 'src.linux-ip', title: 'ip(7) Linux manual page', organization: 'Linux man-pages project', url: 'https://manpages.debian.org/bookworm/manpages/ip.7.en.html', version: 'man-pages page checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu hành vi mạng IPv4 trên Linux; phần giải thích của NexEdu được biên soạn độc lập.' },
  { id: 'src.linux-resolv', title: 'resolv.conf(5) Linux manual page', organization: 'Linux man-pages project', url: 'https://manpages.debian.org/bookworm/manpages/resolv.conf.5.en.html', version: 'man-pages page checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu cách cấu hình bộ phân giải tên trên Linux; phần giải thích của NexEdu được biên soạn độc lập.' },
  { id: 'src.linux-signal', title: 'signal(7) Linux manual page', organization: 'Linux man-pages project', url: 'https://manpages.debian.org/bookworm/manpages/signal.7.en.html', version: 'man-pages page checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu hành vi signal trên Linux; phần giải thích của NexEdu được biên soạn độc lập.' },
  { id: 'src.linux-chmod', title: 'chmod(2) Linux manual page', organization: 'Linux man-pages project', url: 'https://manpages.debian.org/bookworm/manpages-dev/chmod.2.en.html', version: 'man-pages page checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu ngữ nghĩa thay đổi quyền truy cập tệp trên Linux; phần giải thích của NexEdu được biên soạn độc lập.' },
  { id: 'src.dns-rfc1034', title: 'RFC 1034: Domain Names—Concepts and Facilities', organization: 'Internet Engineering Task Force', url: 'https://www.rfc-editor.org/rfc/rfc1034.html', version: 'RFC 1034 (1987)', accessedAt, useBasis: 'Tài liệu nền tảng về khái niệm DNS và giao thức liên quan. Phần tóm lược được biên soạn độc lập, không sao chép nội dung RFC.' },
  { id: 'src.tcp-rfc9293', title: 'RFC 9293: Transmission Control Protocol (TCP)', organization: 'Internet Engineering Task Force', url: 'https://www.rfc-editor.org/rfc/rfc9293.html', version: 'RFC 9293 (2022)', accessedAt, useBasis: 'Tài liệu đối chiếu hành vi của giao thức TCP. Phần tóm lược được biên soạn độc lập, không sao chép nội dung RFC.' },
  { id: 'src.tls-rfc8446', title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3', organization: 'Internet Engineering Task Force', url: 'https://www.rfc-editor.org/rfc/rfc8446.html', version: 'RFC 8446 (2018)', accessedAt, useBasis: 'Tài liệu đối chiếu giao thức TLS. Phần tóm lược được biên soạn độc lập, không sao chép nội dung RFC.' },
  { id: 'src.linux-ps', title: 'ps(1) Linux manual page', organization: 'Linux man-pages project', url: 'https://manpages.debian.org/bookworm/procps/ps.1.en.html', version: 'man-pages page checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu lệnh kiểm tra tiến trình trên Linux; phần giải thích của NexEdu được biên soạn độc lập.' },
  { id: 'src.airflow', title: 'Apache Airflow: DAG Runs and Backfills', organization: 'Apache Software Foundation', url: 'https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dag-run.html', version: 'Stable documentation; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu điều phối pipeline và nạp bù có giới hạn. Khái niệm của NexEdu được biên soạn độc lập, không phụ thuộc nhà cung cấp.' },
  { id: 'src.html-standard', title: 'HTML Standard', organization: 'WHATWG', url: 'https://html.spec.whatwg.org/multipage/', version: 'Living standard; checked 2026-10-09', accessedAt, useBasis: 'Tài liệu đối chiếu ngữ nghĩa HTML. Phần giải thích và ví dụ markup của NexEdu được biên soạn độc lập.' },
  { id: 'src.css-guides', title: 'CSS guides', organization: 'Mozilla', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/Guides', version: 'Living guide; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu bố cục và cascade của CSS. Phần giải thích và ví dụ của NexEdu được biên soạn độc lập.' },
  { id: 'src.spring', title: 'Spring Boot Reference Documentation', organization: 'VMware Tanzu / Spring', url: 'https://docs.spring.io/spring-boot/reference/', version: 'Living reference; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu cấu hình và vòng đời ứng dụng Spring Boot; ví dụ của NexEdu được biên soạn độc lập.' },
  { id: 'src.wcag', title: 'Web Content Accessibility Guidelines (WCAG) 2.2', organization: 'W3C', url: 'https://www.w3.org/TR/WCAG22/', version: 'W3C Recommendation, 2023', accessedAt, useBasis: 'Tài liệu tham chiếu các tiêu chí thành công về khả năng tiếp cận; phần tóm lược và ví dụ được biên soạn độc lập.' },
  { id: 'src.web-vitals', title: 'Web Vitals', organization: 'Google', url: 'https://web.dev/articles/vitals?hl=en', version: 'Living guidance; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu định nghĩa chỉ số hiệu năng web và cách đo lường; phần phân tích của NexEdu được biên soạn độc lập.' },
  { id: 'src.terraform', title: 'Terraform language documentation', organization: 'HashiCorp', url: 'https://developer.hashicorp.com/terraform/language', version: 'Living documentation; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu cấu hình hạ tầng và state. Khái niệm của NexEdu được biên soạn độc lập, không phụ thuộc nhà cung cấp.' },
  { id: 'src.nist-stat', title: 'NIST/SEMATECH e-Handbook of Statistical Methods', organization: 'National Institute of Standards and Technology', url: 'https://www.itl.nist.gov/div898/handbook/', version: 'Online handbook; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu tham khảo về tư duy thống kê; các ví dụ của NexEdu được biên soạn độc lập.' },
  { id: 'src.pandas', title: 'Pandas User Guide', organization: 'NumFOCUS / pandas project', url: 'https://pandas.pydata.org/docs/user_guide/', version: 'Stable documentation; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu đối chiếu khám phá và biến đổi dữ liệu; các ví dụ của NexEdu được biên soạn độc lập.' },
  { id: 'src.testing-syllabus-v4-0-1', title: 'ISTQB Certified Tester Foundation Level Syllabus v4.0.1', organization: 'ISTQB', url: 'https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf', version: 'CTFL v4.0.1; direct PDF checked 2026-10-10', accessedAt, useBasis: 'Đối chiếu trực tiếp thuật ngữ, kiểm thử dựa trên rủi ro và kiểm thử thăm dò trong CTFL v4.0.1. Nội dung và ví dụ của NexEdu được biên soạn độc lập; không sao chép syllabus.' },
  { id: 'src.pact-how-it-works', title: 'How Pact works', organization: 'Pact Foundation', url: 'https://docs.pact.io/getting_started/how_pact_works', version: 'Pact documentation; checked 2026-10-10', accessedAt, useBasis: 'Tài liệu chính thức đối chiếu cách consumer và provider xác minh hợp đồng bằng Pact. Phần giải thích và ví dụ của NexEdu được biên soạn độc lập; không sao chép tài liệu.' },
];
const oldSources = KNOWLEDGE_FOUNDATION_DATASET.sources;
const sourceAliases = new Map(oldSources.map(source => [source.id, source.id === 'src.testing' ? 'src.testing-syllabus-v4-0-1' : source.id]));
const byStableId = <T extends { id: string }>(a: T, b: T) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
for (const source of sourceAdditions) Object.assign(source, { type: 'DOCUMENTATION' as const, language: 'en', category: 'KNOWLEDGE' as const });
const sourceCandidates = [...oldSources, ...sourceAdditions];

type NewItem = { id: string; title: string; summary: string; scope: string; refs: string[]; ideas: Array<[string, string, string, string, string, string, string[]?]> };
const added: NewItem[] = [
  { id: 'programming-foundations', title: 'Nguyên lý lập trình', summary: 'Lập luận về giá trị, luồng điều khiển, hàm và ranh giới xử lý trước khi chọn ngôn ngữ hay framework.', scope: 'Nền tảng thực hành để đọc và viết chương trình nhỏ: biểu diễn thông tin, biến đổi thông tin qua các bước rõ ràng và tạo điều kiện kiểm thử hành vi.', refs: ['src.java', 'src.python'], ideas: [
    ['values', 'Giá trị và cách biểu diễn', 'Chương trình thao tác với giá trị theo mô hình dữ liệu của ngôn ngữ. Hãy chọn cách biểu diễn giữ được những phân biệt mà bài toán cần, chẳng hạn chưa có so với rỗng, số nguyên so với số thập phân, hoặc mã định danh so với nội dung hiển thị. Quyết định này ảnh hưởng đến kiểm tra hợp lệ, so sánh, lưu trữ và xử lý lỗi.', 'const quantity = 3;', 'Tên biến gắn với một giá trị nhưng chưa cho biết số 0 có hợp lệ hay việc không có giá trị mới là trạng thái cần thể hiện.', 'Dùng kiểu miền nghiệp vụ rõ ràng khi kiểu nguyên thủy có thể làm lẫn các trạng thái quan trọng.'],
    ['control', 'Luồng điều khiển và bất biến', 'Nhánh rẽ và vòng lặp quyết định thao tác nào chạy và chạy bao nhiêu lần. Một bất biến hữu ích nêu điều luôn phải đúng tại một ranh giới, chẳng hạn số dư không âm hoặc kết quả chỉ chứa giá trị hay lỗi. Hãy kiểm tra bất biến khi dữ liệu đi vào và sau các phép biến đổi có thể làm sai lệch chúng.', 'if (items.length === 0) return emptyResult;', 'Trường hợp danh sách rỗng được xử lý rõ ràng trước khi bắt đầu duyệt.', 'Liệt kê các trường hợp biên trước khi mở rộng luồng xử lý thông thường.'],
    ['functions', 'Hàm và hành vi quan sát được', 'Ranh giới hàm hữu ích khi có thể mô tả rõ đầu vào, tác động và kết quả. Hàm ngắn chưa chắc đã tốt: chỉ nên tách khi tên hàm giúp cô lập một quyết định, hỗ trợ tái sử dụng hoặc làm hành vi dễ kiểm tra hơn. Cần làm lộ rõ mọi thay đổi trạng thái ngầm và phụ thuộc từ môi trường.', 'function total(prices) { return prices.reduce((a, b) => a + b, 0); }', 'Có thể kiểm tra kết quả từ đầu vào mà không cần trạng thái bên ngoài.', 'Kiểm thử hành vi tại ranh giới mà bên gọi thực sự dựa vào.'],
  ] },
  { id: 'javascript-fundamentals', title: 'JavaScript cơ bản', summary: 'Sử dụng giá trị, hàm, đối tượng, module và kết quả bất đồng bộ của JavaScript có xét đến hành vi lúc chạy.', scope: 'Các quy tắc ngôn ngữ thường gặp trong chương trình JavaScript hiện đại, gồm ngữ nghĩa giá trị, phạm vi từ vựng, truy cập đối tượng, module và Promise. Kiểm tra tĩnh riêng của TypeScript nằm ngoài phạm vi.', refs: ['src.js-guide'], ideas: [
    ['values', 'Giá trị, ép kiểu và phép so sánh', 'JavaScript có giá trị nguyên thủy và đối tượng. So sánh nghiêm ngặt tránh được nhiều bất ngờ do chuyển kiểu ngầm, còn truthy/falsy là một quy tắc riêng của ngôn ngữ. Hãy phân biệt null, undefined, false, số 0 và chuỗi rỗng khi chúng biểu thị các trạng thái khác nhau trong ứng dụng.', 'const hasLimit = limit !== undefined;', 'Đoạn mã kiểm tra việc có truyền giá trị hay không, thay vì dựa vào truthy/falsy của giới hạn số.', 'Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.'],
    ['scope', 'Phạm vi từ vựng và closure', 'Tên biến được phân giải theo môi trường từ vựng nơi hàm được tạo. Closure giữ quyền truy cập các biến đó ngay cả khi hàm bên ngoài đã kết thúc. Cơ chế này hữu ích cho callback và đóng gói, nhưng trạng thái có thể thay đổi được giữ lại khiến kết quả phụ thuộc vào thứ tự gọi.', 'function counter() { let n = 0; return () => ++n; }', 'Mỗi hàm được trả về giữ một biến riêng của lần gọi hàm ngoài.', 'Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.'],
    ['async', 'Promise và luồng xử lý bất đồng bộ', 'Promise biểu diễn một kết quả có thể có sau hoặc thất bại. Khi await một Promise, chỉ hàm async hiện tại tạm dừng; toàn bộ runtime JavaScript vẫn tiếp tục hoạt động. Cần xử lý lỗi tại ranh giới phù hợp và chủ động kết hợp các thao tác độc lập thay vì vô tình chạy tuần tự.', 'const [user, flags] = await Promise.all([loadUser(id), loadFlags()]);', 'Các yêu cầu độc lập chạy đồng thời và lỗi của chúng vẫn được giữ lại để xử lý.', 'Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.'],
  ] },
  { id: 'git-collaboration', title: 'Cộng tác với Git', summary: 'Dùng commit, nhánh, remote và xử lý xung đột để phối hợp thay đổi mà vẫn giữ lịch sử thuận tiện cho việc rà soát.', scope: 'Lịch sử cục bộ, tích hợp nhánh, đồng bộ remote và khôi phục xung đột trong kho mã dùng chung. Quy trình review riêng của từng nền tảng lưu trữ chỉ là ví dụ, không phải ngữ nghĩa của Git.', refs: ['src.git'], ideas: [
    ['snapshot', 'Commit như ảnh chụp và lịch sử', 'Một commit xác định cây nội dung cùng lịch sử cha và metadata. Tên nhánh là tham chiếu có thể di chuyển đến một commit, vì vậy tạo nhánh rất nhẹ và không sao chép kho mã. Commit rõ mục đích giúp dễ review, hoàn tác và truy tìm thời điểm phát sinh lỗi.', 'git log --oneline --decorate', 'Kết quả hiển thị quan hệ cha con giữa các commit và tham chiếu đang trỏ đến commit hiện tại.', 'Tạo commit cho một thay đổi nhất quán, với thông điệp nêu rõ ý định.'],
    ['integrate', 'Đánh đổi giữa merge và rebase', 'Merge ghi nhận cách các nhánh lịch sử gặp nhau và giữ nguyên nguồn gốc nhánh. Rebase phát lại các commit trên một nền khác, tạo ra định danh commit mới. Viết lại nhánh riêng có thể giúp review gọn hơn; viết lại lịch sử đã chia sẻ có thể làm hỏng tham chiếu của người khác.', 'git rebase origin/main', 'Các commit cục bộ được phát lại trên nền đã cập nhật.', 'Fetch trước, xem kỹ xung đột rồi mới tiếp tục tích hợp.'],
    ['recover', 'Giải quyết xung đột và khôi phục an toàn', 'Xung đột nghĩa là Git không thể tự chọn một nội dung hợp nhất cho các đoạn sửa chồng lấn; Git cũng không thể quyết định ý nghĩa nào đúng. Hãy sửa tệp, kiểm tra kết quả đã stage và chạy các bước xác minh liên quan. Reflog có thể giúp tìm lại vị trí tham chiếu cục bộ gần đây sau một lần reset nhầm.', 'git diff --check', 'Lệnh kiểm tra khoảng trắng bất thường và dấu đánh dấu xung đột trước khi commit.', 'Không giải quyết xung đột ngữ nghĩa bằng cách chọn một phía khi chưa hiểu cả hai thay đổi.'],
  ] },
  { id: 'linux-fundamentals', title: 'Nền tảng Linux', summary: 'Kiểm tra tiến trình, quyền tệp và cấu hình mạng trên máy Linux.', scope: 'Vòng đời và cách kiểm tra tiến trình, quyền tệp cùng hành vi phân giải tên và mạng cơ bản trên Linux. Viết shell script, quản trị bản phân phối, thiết kế chính sách ACL và lập trình kernel nằm ngoài phạm vi.', refs: ['src.linux-ps', 'src.linux-ip', 'src.linux-resolv', 'src.linux-signal', 'src.linux-chmod'], ideas: [
    ['process', 'Tiến trình và signal', 'Một tiến trình có định danh, thông tin xác thực, tài nguyên đang mở và trạng thái thực thi. Signal yêu cầu hoặc thông báo thay đổi trạng thái; tiến trình không phải lúc nào cũng kết thúc ngay hay một cách êm thấm. Hãy kiểm tra tiến trình sở hữu và vòng đời của nó trước khi dừng, nhất là khi bộ giám sát có thể khởi chạy lại.', 'ps -ef', 'Danh sách giúp nhận diện lệnh và chủ sở hữu tiến trình trước khi thao tác.', 'Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.'],
    ['permissions', 'Chủ sở hữu và quyền truy cập', 'Quyền Unix biểu thị khả năng đọc, ghi và thực thi của chủ sở hữu, nhóm và những người khác. Quyền hiệu lực còn phụ thuộc khả năng đi qua thư mục, ACL, capability và danh tính tiến trình. Thay đổi quyền đệ quy quá rộng có thể làm lộ dữ liệu hoặc phá hỏng khả năng thực thi.', 'chmod u+x script.sh', 'Quyền thực thi chỉ được cấp cho chủ sở hữu tệp.', 'Chỉ cấp quyền tối thiểu cần thiết và xác minh tài khoản mà tiến trình thực sự sử dụng.'],
    ['network', 'Mạng máy chủ và phân giải tên', 'Máy chủ phân giải tên và định tuyến gói tin qua các giao diện cùng cấu hình bộ phân giải. Tra cứu tên có thể thất bại trước khi ứng dụng kết nối đến đích; tra cứu thành công cũng chưa chứng minh cổng hay dịch vụ có thể truy cập. Hãy chẩn đoán từng lớp riêng biệt.', 'getent hosts example.test', 'Lệnh đi qua cơ chế phân giải tên của hệ thống thay vì chỉ gọi riêng một tiện ích DNS.', 'Kiểm tra cấu hình và kết nối mà không làm lộ dữ liệu bộ phân giải riêng tư.'],
  ] },
  { id: 'networking-fundamentals', title: 'Nền tảng mạng máy tính', summary: 'Theo dõi cách tên miền, địa chỉ, TCP, TLS và HTTP phối hợp trong một yêu cầu client-server.', scope: 'Các khái niệm cốt lõi về phân giải tên, địa chỉ, truyền tải, bảo mật và giao thức ứng dụng để phân tích kết nối web cũng như lỗi dịch vụ. Thiết kế giao thức định tuyến nằm ngoài phạm vi.', refs: ['src.dns-rfc1034', 'src.tcp-rfc9293', 'src.tls-rfc8446', 'src.http'], ideas: [
    ['dns', 'Tên DNS và quá trình phân giải', 'DNS ánh xạ tên sang bản ghi thông qua hệ thống máy chủ có thẩm quyền và bộ nhớ đệm theo tầng. Bộ phân giải có thể trả dữ liệu đã lưu đến khi TTL hết hạn, nên thay đổi không xuất hiện đồng thời ở mọi nơi. DNS phân giải thành công chỉ cho biết đã tìm được địa chỉ, chưa chứng minh ứng dụng hoạt động tốt.', 'dig A service.example.test', 'Truy vấn yêu cầu bản ghi địa chỉ IPv4 và có thể hiển thị câu trả lời cùng TTL.', 'Khi chẩn đoán dữ liệu cũ, hãy so sánh câu trả lời có thẩm quyền với kết quả từ bộ phân giải phía client.'],
    ['transport', 'Cổng và hành vi truyền tải', 'Địa chỉ IP xác định điểm cuối mạng, còn cổng truyền tải phân biệt các ứng dụng trên một máy. TCP cung cấp luồng byte có thứ tự và trạng thái kết nối; UDP gửi datagram mà không có cùng bảo đảm giao nhận. Tường lửa, định tuyến và tiến trình lắng nghe có thể gặp lỗi riêng rẽ.', 'ss -ltn', 'Danh sách socket TCP đang lắng nghe cho thấy các điểm cuối cục bộ có thể nhận kết nối.', 'Phân biệt từ chối kết nối, hết thời gian chờ và lỗi phân giải tên vì đây là các quan sát khác nhau.'],
    ['http', 'Ngữ nghĩa yêu cầu và phản hồi HTTP', 'HTTP định nghĩa thông điệp cùng ngữ nghĩa như method, status code, header và representation. Status code cho biết nhóm kết quả nhưng tự nó không giải thích kết quả nghiệp vụ. Client và dịch vụ cần thống nhất cách retry an toàn, cache, xác thực và cấu trúc phần lỗi.', 'GET /items/42 HTTP/1.1', 'Method và đường dẫn tạo thành yêu cầu; ngữ nghĩa phản hồi được quy định riêng.', 'Chỉ retry khi ngữ nghĩa thao tác và tính idempotent cho phép làm vậy.'],
    ['tls', 'TLS và kênh được xác thực', 'TLS bảo vệ kênh truyền bằng cách thương lượng tham số mật mã, khóa rồi xác thực chứng chỉ máy chủ theo chính sách tin cậy của client. Mã hóa mà không kiểm tra chứng chỉ không chứng minh client đã kết nối đúng máy chủ dự định. Sau khi lập kênh an toàn, quyền trong ứng dụng vẫn cần được quyết định riêng.', 'HTTPS = HTTP carried over a TLS-protected connection', 'TLS bảo vệ lớp truyền tải; method HTTP và quyền trong ứng dụng vẫn chi phối yêu cầu.', 'Kiểm tra tên chứng chỉ và lỗi tin cậy thay vì tắt xác minh để né lỗi.'],
  ] },
  { id: 'spring-boot-foundations', title: 'Nền tảng Spring Boot', summary: 'Xây dựng và vận hành dịch vụ Spring Boot thông qua cấu hình, dependency injection và ranh giới HTTP.', scope: 'Cách tổ chức ứng dụng và cấu hình lúc chạy trong Spring Boot, tập trung vào ranh giới tường minh và hành vi dịch vụ có thể kiểm thử.', refs: ['src.spring'], ideas: [
    ['composition', 'Tổ chức ứng dụng và dependency injection', 'Dependency injection tập trung việc tạo đối tượng để các thành phần khai báo rõ cộng tác viên mà chúng cần. Tiêm phụ thuộc qua constructor làm lộ các phụ thuộc bắt buộc và hỗ trợ kiểm thử bằng triển khai có kiểm soát. Application context quá lớn có thể làm mờ quyền sở hữu, vì vậy hãy giữ ranh giới thành phần có chủ đích.', '@Service\nclass CatalogService {\n  private final CatalogRepository repository;\n  CatalogService(CatalogRepository repository) { this.repository = repository; }\n}', 'Service Java khai báo repository bắt buộc ngay khi khởi tạo.', 'Tránh dùng container như service locator từ những đoạn mã tùy ý.'],
    ['config', 'Cấu hình bên ngoài và profile', 'Cấu hình tách giá trị theo môi trường khỏi logic ứng dụng. Profile có thể chọn các bộ cấu hình, nhưng không nên âm thầm đổi ngữ nghĩa nghiệp vụ cốt lõi. Hãy kiểm tra giá trị bắt buộc khi khởi động và lưu secret trong cơ chế secret lúc chạy thay vì tệp được quản lý cùng mã nguồn.', 'server.port=${PORT:8080}', 'Môi trường triển khai có thể ghi đè cổng mặc định bằng biến cấu hình.', 'Báo lỗi rõ ràng khi thiếu cấu hình bắt buộc hoặc giá trị sai định dạng.'],
    ['web', 'Ranh giới giữa HTTP controller và service', 'Controller chuyển dữ liệu truyền tải thành thao tác ứng dụng, rồi chuyển kết quả thành phản hồi HTTP. Quyết định miền nghiệp vụ nên nằm phía sau adapter để có thể kiểm thử mà không cần máy chủ HTTP. Hãy xác thực đầu vào không đáng tin và tránh làm lộ chi tiết ngoại lệ nội bộ cho client.', '@GetMapping("/catalog/{id}")', 'Route ánh xạ yêu cầu tài nguyên đến một phương thức adapter.', 'Giữ ổn định hợp đồng truyền tải và ghi rõ cách xử lý lỗi.'],
  ] },
  { id: 'integration-testing', title: 'Kiểm thử tích hợp và hợp đồng', summary: 'Kiểm tra tương tác qua các ranh giới thật và xác nhận producer với consumer triển khai độc lập vẫn thống nhất.', scope: 'Kiểm thử tầng lưu trữ, tích hợp dịch vụ và tính tương thích của hợp đồng API. Test double vẫn hữu ích để cô lập unit nhưng không chứng minh được hành vi tích hợp bên ngoài.', refs: ['src.learn.test-pyramid', 'src.learn.test-e2e-cost', 'src.http', 'src.pact-how-it-works'], ideas: [
    ['boundary', 'Kiểm thử đúng ranh giới có thể phát sinh lỗi', 'Integration test thực thi một ranh giới như database driver, HTTP adapter hoặc message broker. Kiểu kiểm thử này phát hiện sai lệch cấu hình và tuần tự hóa mà test cô lập không quan sát được. Hãy dùng môi trường đủ đại diện và dọn dữ liệu theo cách xác định.', 'POST /orders followed by GET /orders/{id}', 'Một lượt gửi rồi đọc lại kiểm tra cách API tương tác với ranh giới lưu trữ.', 'Khẳng định hành vi nhìn thấy từ bên ngoài thay vì lời gọi nội bộ riêng tư.', ['src.http', 'src.learn.test-pyramid']],
    ['contract', 'Hợp đồng giữa consumer và provider', 'Hợp đồng nêu yêu cầu, phản hồi và kỳ vọng tương thích mà producer cùng các consumer chia sẻ. Tính tương thích có hướng: thêm trường phản hồi tùy chọn có thể an toàn với consumer linh hoạt, còn đổi trường bắt buộc hoặc đổi ý nghĩa có thể làm hỏng consumer.', 'assert response.status === 201;', 'Khẳng định này mã hóa một kỳ vọng hợp đồng có thể quan sát từ bên ngoài.', 'Kiểm thử trường hợp lỗi và biên bên cạnh luồng thành công.', ['src.pact-how-it-works']],
    ['reliability', 'Thiết lập xác định và chẩn đoán lỗi', 'Kiểm tra tích hợp đáng tin cậy cần kiểm soát dữ liệu, thời gian và phụ thuộc bên ngoài đủ để tái hiện kết quả. Chỉ dọn những bản ghi do bài kiểm thử sở hữu. Khi test thất bại, hãy giữ lại phản hồi gốc, log và mã tương quan để xác định ranh giới gây lỗi.', 'await cleanup.createdRecordsOnly();', 'Cơ chế dọn dẹp theo dõi quyền sở hữu thay vì xóa toàn bộ database dùng chung.', 'Chỉ retry có giới hạn với điều kiện thiết lập đã biết là tạm thời.', ['src.learn.test-pyramid', 'src.learn.test-e2e-cost']],
  ] },
  { id: 'qa-risk-testing', title: 'Kiểm thử theo rủi ro và thăm dò', summary: 'Phân bổ công sức kiểm thử theo rủi ro sản phẩm và tìm hiểu hành vi ngoài các kịch bản định sẵn.', scope: 'Lựa chọn kiểm thử theo rủi ro, lập charter thăm dò và viết báo cáo lỗi hữu ích cho thay đổi phần mềm.', refs: ['src.testing-syllabus-v4-0-1'], ideas: [
    ['risk', 'Chọn kiểm thử theo rủi ro', 'Ưu tiên kiểm thử bằng cách kết hợp khả năng xảy ra lỗi với tác động lên người dùng, dữ liệu, bảo mật hoặc vận hành. Khu vực thay đổi nhiều và kết quả khó đảo ngược cần bằng chứng mạnh hơn. Danh sách rủi ro hỗ trợ quyết định, không phải bảo đảm bằng số rằng phần chưa kiểm thử là an toàn.', 'risk = likelihood × impact', 'Biểu thức nhắc cân nhắc tường minh cả hai chiều, không biểu thị một xác suất chính xác.', 'Xem lại thứ tự ưu tiên khi thay đổi hoặc bối cảnh vận hành thay đổi.'],
    ['explore', 'Charter kiểm thử thăm dò', 'Charter thăm dò giới hạn câu hỏi, khu vực và thời gian, đồng thời cho phép lần theo bằng chứng phát sinh. Người kiểm thử quan sát hành vi thật, thay đổi đầu vào và ghi lại điều đã tìm ra. Cách này bổ sung cho kiểm thử hồi quy theo kịch bản bằng việc phát hiện giả định mà kịch bản chưa thể hiện.', 'Khảo sát hành vi retry sau khi phụ thuộc phản hồi chậm.', 'Charter nêu hành vi và yếu tố cần thay đổi nhưng không quy định từng thao tác.', 'Tách riêng điều quan sát được và điều đang giả định trong ghi chú.'],
    ['report', 'Báo cáo lỗi có thể xử lý', 'Báo cáo hữu ích nêu môi trường, từng bước chính xác, kết quả mong đợi và thực tế, cùng bằng chứng có thể chia sẻ an toàn. Rút gọn cách tái hiện nhưng vẫn giữ được lỗi. Tránh đưa thông tin xác thực hoặc dữ liệu cá nhân vào ảnh chụp, log hay bản ghi yêu cầu.', 'Các bước: gửi hai lần khi phản hồi chậm; quan sát bản ghi trùng.', 'Chuỗi thao tác tối thiểu giúp tái hiện lỗi nghi do retry.', 'Nêu rõ điều chưa chắc chắn nếu nguyên nhân gốc chưa được xác định.'],
  ] },
  { id: 'web-accessibility-responsive', title: 'Giao diện dễ tiếp cận và thích ứng', summary: 'Xây dựng giao diện hoạt động tốt với cấu trúc ngữ nghĩa, thao tác bàn phím, công nghệ hỗ trợ và nhiều kích thước khung nhìn.', scope: 'Thực hành HTML ngữ nghĩa, hành vi focus, độ tương phản và tái bố cục cho giao diện web thích ứng.', refs: ['src.html-standard', 'src.wcag'], ideas: [
    ['semantics', 'Cấu trúc ngữ nghĩa và tên điều khiển', 'Phần tử HTML gốc cung cấp role và hành vi cho trình duyệt cũng như công nghệ hỗ trợ. Tiêu đề cần thể hiện cấu trúc tài liệu, điều khiển cần tên dễ tiếp cận, còn nhãn phải tiếp tục gắn với ô nhập tương ứng. Chỉ định kiểu hiển thị không biến một phần tử thành điều khiển dễ tiếp cận.', '<button type="button">Save draft</button>', 'Phần tử button gốc có sẵn thao tác bàn phím, khả năng kích hoạt và tên lấy từ văn bản.', 'Chỉ tạo widget tùy chỉnh khi ngữ nghĩa gốc không thể biểu đạt tương tác cần thiết.'],
    ['keyboard', 'Thao tác bàn phím và focus', 'Mọi hành động tương tác đều cần thao tác được bằng bàn phím, với focus luôn nhìn thấy và dễ dự đoán. Khi hộp thoại mở, focus chuyển vào hộp thoại rồi trở về điều khiển đã mở nó khi đóng lại. Xóa outline mà không có dấu hiệu thay thế sẽ khiến vị trí đang hoạt động bị ẩn.', 'button:focus-visible { outline: 3px solid currentColor; }', 'Focus bằng bàn phím có chỉ báo hiển thị.', 'Thử toàn bộ luồng mà không dùng chuột và kiểm tra focus sau các cập nhật động.'],
    ['reflow', 'Tái bố cục thích ứng và nội dung dễ đọc', 'Bố cục thích ứng với không gian có sẵn mà không che thông tin thiết yếu hay buộc người dùng cuộn hai chiều khi không cần thiết. Phóng to chữ, nhãn dài và bản địa hóa có thể làm lộ giả định về kích thước cố định. Hãy đặt ràng buộc theo nội dung và thử ở khung nhìn hẹp nhất được hỗ trợ.', 'minmax(0, 1fr)', 'Một cột lưới co giãn có thể thu nhỏ thay vì tràn khỏi vùng chứa.', 'Xác minh cả khả năng tái bố cục lẫn việc hoàn thành tác vụ ở khung hẹp và khi phóng to chữ.'],
  ] },
  { id: 'frontend-performance-delivery', title: 'Đo lường và cải thiện hiệu năng frontend', summary: 'Đo hiệu năng người dùng trải nghiệm và giảm công việc dư thừa khi kết xuất, tải trang và tương tác.', scope: 'Tối ưu frontend dựa trên phép đo thời gian tải, độ phản hồi và độ ổn định hình ảnh.', refs: ['src.web-vitals'], ideas: [
    ['measure', 'Đo trải nghiệm thực tế của người dùng', 'Phép đo hiệu năng cần xác định nhóm người dùng, route, điều kiện thiết bị và khoảng thời gian. Dữ liệu thực tế cho biết kết quả trong nhiều môi trường; lần chạy trong phòng kiểm thử giúp tái hiện và so sánh thay đổi. Một điểm số tổng hợp không chỉ ra nguyên nhân chậm.', 'Compare p75 LCP before and after a release.', 'So sánh phân vị chỉ có ý nghĩa khi nhóm dữ liệu và quy tắc thu thập tương đương.', 'Theo dõi cả kết quả người dùng lẫn tín hiệu chẩn đoán cần thiết để giải thích chúng.'],
    ['loading', 'Ưu tiên nội dung thiết yếu', 'Trình duyệt có thể kết xuất sớm hơn khi tìm thấy tài nguyên thiết yếu từ đầu và trì hoãn phần việc chưa cần. Ảnh lớn, script chặn kết xuất và quá nhiều biến thể font có thể làm chậm nội dung người dùng muốn xem. Chỉ tối ưu nút thắt đã được phép đo xác nhận.', '<img fetchpriority="high" src="hero.webp" alt="…">', 'Tăng độ ưu tiên cho ảnh có ích khi ảnh đó thực sự là phần tử nội dung lớn nhất cần kết xuất.', 'Tránh đặt gợi ý ưu tiên trên diện rộng vì các tài nguyên phải cạnh tranh với nhau.'],
    ['interaction', 'Giới hạn công việc trong lúc tương tác', 'Tác vụ dài trên main thread làm chậm việc nhận đầu vào và kết xuất. Hãy giảm công việc thành phần không cần thiết, chia nhỏ xử lý tốn kém và tránh xếp tác vụ đồng bộ lớn vào lúc người dùng tương tác. Tối ưu dựa trên trace vì memoization và chia nhỏ mã cũng có chi phí.', 'requestAnimationFrame(updateVisibleState);', 'Cập nhật hình ảnh có thể được căn theo một nhịp kết xuất phù hợp.', 'Đo độ phản hồi và xác minh tối ưu hóa vẫn giữ trạng thái chính xác.'],
  ] },
  { id: 'infrastructure-as-code', title: 'Hạ tầng dưới dạng mã', summary: 'Mô tả thay đổi hạ tầng bằng các kế hoạch có thể lặp lại, review được, với state và quyền sở hữu rõ ràng.', scope: 'Cấu hình hạ tầng khai báo, review kế hoạch, quản lý state và giới hạn thay đổi an toàn.', refs: ['src.terraform'], ideas: [
    ['declarative', 'Trạng thái mong muốn và kế hoạch', 'Cấu hình khai báo mô tả tài nguyên dự kiến; công cụ lập kế hoạch so sánh ý định đó với state đã biết. Kế hoạch chỉ là đề xuất dựa trên đầu vào hiện tại, hành vi provider và state; nó có thể lỗi thời nếu các điều kiện đổi trước khi apply.', 'terraform plan', 'Lệnh xem trước thay đổi đề xuất mà chưa áp dụng.', 'Rà soát việc thay thế tài nguyên và hành động phá hủy trước khi thực thi.'],
    ['state', 'State và quyền sở hữu', 'State nối địa chỉ cấu hình với tài nguyên thật và có thể chứa giá trị nhạy cảm. Nhóm cần backend dùng chung có kiểm soát truy cập cùng cơ chế khóa để tránh ghi đồng thời. Sửa state thủ công hoặc làm mất state có thể khiến kế hoạch sau đề xuất tạo trùng hay thay thế tài nguyên không an toàn.', 'terraform state list', 'Lệnh xem các địa chỉ đang được theo dõi, không phải toàn bộ tài nguyên của provider.', 'Bảo vệ bản sao state và giới hạn quyền truy cập cho đúng người vận hành cần thiết.'],
    ['change', 'Thay đổi hạ tầng nhỏ và dễ review', 'Giới hạn phạm vi thay đổi hạ tầng để người review hiểu được phụ thuộc và bán kính ảnh hưởng. Tách các sửa đổi không liên quan, khóa hoặc giới hạn hành vi provider, rồi xác minh kế hoạch ở đúng môi trường. Kiểm tra cú pháp thành công không chứng minh quyền, quota hay dịch vụ lúc chạy đều ổn.', 'terraform validate', 'Lệnh kiểm tra tính nhất quán của cấu hình nhưng không áp dụng hay xác minh hạ tầng đang hoạt động.', 'Dùng bước phê duyệt và quan sát riêng theo môi trường cho thay đổi có hậu quả đáng kể.'],
  ] },
  { id: 'data-pipeline-quality', title: 'Chất lượng và khôi phục pipeline dữ liệu', summary: 'Giúp phép biến đổi dữ liệu có thể tái hiện, được kiểm tra chất lượng và an toàn khi retry hoặc nạp bù.', scope: 'Hợp đồng dữ liệu, tín hiệu xác thực, xử lý idempotent và phát lại có kiểm soát cho pipeline production.', refs: ['src.airflow', 'src.sqlmodel'], ideas: [
    ['contract', 'Hợp đồng dữ liệu', 'Hợp đồng dataset nêu schema, ý nghĩa, đơn vị, khoảng giá trị hợp lệ, khóa và kỳ vọng về độ mới. Consumer dựa vào ý nghĩa không kém tên cột, vì vậy thay đổi ngữ nghĩa cần kế hoạch tương thích. Hãy xác thực tại ranh giới producer trước khi phát hành dữ liệu cho bước sau.', 'assert unique(events.event_id)', 'Tính duy nhất mã hóa bất biến cho mã định danh sự kiện.', 'Gắn phiên bản cho thay đổi không tương thích và thông báo cho consumer.'],
    ['quality', 'Kiểm tra chất lượng như tín hiệu vận hành', 'Kiểm tra chất lượng biến giả định thành cảnh báo hoặc lỗi có thể quan sát. Tính đầy đủ, hợp lệ, duy nhất, toàn vẹn tham chiếu và độ mới trả lời các câu hỏi khác nhau, nên cần xét tác động lên consumer. Một kiểm tra đạt chỉ bao phủ bất biến mà nó thực sự xác minh.', 'freshness_hours < 24', 'Ngưỡng này biến độ cũ thành đại lượng đo được theo lịch đã thống nhất.', 'Chuyển vi phạm nghiêm trọng đến người phụ trách kèm phương án khôi phục.'],
    ['replay', 'Retry idempotent và nạp bù có giới hạn', 'Retry an toàn khi xử lý lặp không tạo đầu ra trùng hoặc mâu thuẫn. Khóa ổn định, phép biến đổi xác định và thay thế theo partition hỗ trợ thuộc tính này. Mỗi lần nạp bù cần nêu khoảng ngày, phiên bản logic, số lần ghi dự kiến và phương án hoàn tác hoặc chỉnh sửa.', 'replace partition for business_date = D', 'Tính lại một partition có giới hạn tránh ghi nối thêm bản sao một cách mù quáng.', 'Ghi lại phiên bản phép biến đổi đã tạo ra từng kết quả phát hành.'],
  ] },
  { id: 'statistics-experimental-reasoning', title: 'Thống kê và tư duy thực nghiệm', summary: 'Diễn giải biến thiên, độ bất định và phép so sánh trước khi rút kết luận từ dữ liệu.', scope: 'Thống kê mô tả, độ bất định do lấy mẫu và tư duy thực nghiệm cơ bản cho quyết định kỹ thuật lẫn sản phẩm.', refs: ['src.nist-stat'], ideas: [
    ['variation', 'Biến thiên và phân phối', 'Một số đo tóm tắt như trung bình nén phân phối và có thể che khuất độ lệch, ngoại lệ hoặc nhiều nhóm dữ liệu. Hãy vẽ và kiểm tra hình dạng, cỡ mẫu cùng quy trình đo trước khi so sánh các số tóm tắt. Phân vị bền vững có thể mô tả tốt hơn mức điển hình và phần đuôi của dữ liệu lệch.', 'Report median and p95 latency together.', 'Hai số đo phân biệt độ trễ thường gặp với phần đuôi chậm.', 'Gắn đơn vị, quy tắc đưa dữ liệu vào và khoảng thời gian với từng thống kê.'],
    ['sampling', 'Độ bất định do lấy mẫu', 'Ước lượng từ mẫu thay đổi vì một mẫu khác có thể cho kết quả khác. Mẫu lớn hơn thường giảm bất định ngẫu nhiên nhưng không sửa được cách thu thập thiên lệch, nhóm bị thiếu hay phép đo không nhất quán. Hãy nêu tổng thể và cách lấy mẫu trước khi diễn giải khoảng tin cậy.', 'estimate ± interval from repeated samples', 'Khoảng này mô tả bất định do lấy mẫu theo các giả định, không phải độ chắc chắn tuyệt đối của ước lượng.', 'Kiểm tra cách chọn mẫu và dữ liệu thiếu trước khi tăng cỡ mẫu.'],
    ['experiment', 'So sánh và giới hạn suy luận nhân quả', 'Chênh lệch quan sát được tự nó không chứng minh một thay đổi gây ra kết quả. Phân nhóm ngẫu nhiên có thể giảm yếu tố gây nhiễu nếu thực hiện đúng, còn chỉ số bảo vệ giúp phát hiện tác dụng phụ có hại. Hãy xác định trước kết quả chính và quy tắc dừng để giảm việc diễn giải có chọn lọc.', 'Compare treatment and control on a predefined outcome.', 'Phép so sánh có thể diễn giải khi cách phân nhóm và đo lường được lên kế hoạch nhất quán.', 'Báo cáo độ lớn hiệu ứng cùng độ bất định, không chỉ việc có vượt ngưỡng hay không.'],
  ] },
  { id: 'eda-visualization', title: 'Phân tích dữ liệu khám phá', summary: 'Kiểm tra cấu trúc, dữ liệu thiếu, phân phối và mối liên hệ trước khi chọn phép biến đổi hay mô hình.', scope: 'Lượt khảo sát dữ liệu có thể tái hiện để kiểm tra cấu trúc, chất lượng, phân phối và các mối liên hệ khả dĩ.', refs: ['src.pandas', 'src.nist-stat'], ideas: [
    ['shape', 'Cấu trúc và dữ liệu thiếu', 'Bắt đầu bằng số hàng, số cột, kiểu dữ liệu, khóa, tỷ lệ trùng lặp và mẫu dữ liệu thiếu. Giá trị thiếu có thể phản ánh cách thu thập chứ không phải sự vắng mặt ngẫu nhiên; ép kiểu cũng có thể âm thầm đổi ý nghĩa. Hãy giữ ảnh chụp dữ liệu thô để có thể tái hiện quyết định làm sạch.', 'df.isna().mean()', 'Tỷ lệ thiếu theo cột cho thấy dữ liệu vắng tập trung ở đâu.', 'So sánh dữ liệu thiếu theo thời gian, nguồn và các nhóm quan trọng.'],
    ['distribution', 'Kiểm tra phân phối và ngoại lệ', 'Xem khoảng giá trị, phân vị và biểu đồ để tìm độ lệch, giá trị bất khả thi hoặc cụm bất thường. Ngoại lệ có thể là lỗi dữ liệu hoặc sự kiện hiếm nhưng hợp lệ. Không loại bỏ điểm chỉ vì chúng gây bất tiện cho một số tóm tắt hay mô hình đã chọn.', 'df["duration"].quantile([0.5, 0.95, 0.99])', 'Các phân vị cho thấy hành vi phần đuôi mà không giả định phân phối đối xứng.', 'Truy ngược bản ghi cực trị về nguồn và quy tắc miền trước khi sửa.'],
    ['relationship', 'Mối liên hệ và dấu hiệu rò rỉ dữ liệu', 'Mối tương quan có thể gợi ý giả thuyết nhưng không chứng minh quan hệ nhân quả. Hãy kiểm tra theo nhóm và theo thứ tự thời gian; đặc trưng tiết lộ kết quả tương lai có thể gây rò rỉ dữ liệu. Cần ghi lại quyết định trong lúc khám phá vì việc xem đi xem lại có thể ảnh hưởng phân tích sau đó.', 'plot feature values by outcome and collection time', 'Ngữ cảnh thời gian có thể làm lộ đặc trưng chứa thông tin phát sinh sau kết quả.', 'Xác nhận mối liên hệ nghi ngờ trên dữ liệu không dùng để hình thành giả thuyết ban đầu.'],
  ] },
];

const newReferenceSupportVi: Record<string, string> = {
  'src.learn.test-pyramid': 'Đối chiếu cách chọn phạm vi kiểm thử và cân bằng phản hồi giữa các tầng kiểm thử.',
  'src.learn.test-e2e-cost': 'Đối chiếu trade-off khi phân bổ kiểm thử tích hợp và kiểm thử end-to-end.',
  'src.testing-syllabus-v4-0-1': 'Đối chiếu hướng dẫn CTFL v4.0.1 về kiểm thử dựa trên rủi ro và kiểm thử thăm dò.',
  'src.pact-how-it-works': 'Đối chiếu vai trò consumer và provider trong việc kiểm tra kỳ vọng hợp đồng bằng Pact.',
};
const toNewItem = (draft: NewItem): RoadmapItem => {
  const coreIdeas = draft.ideas.map(([key, title, explanation, code, exampleMeaning, takeaway, citedSources]) => ({
    id: `${draft.id}.${key}`, title, explanation,
    examples: [{ title: 'Ví dụ minh họa', explanation: exampleMeaning, code, language: 'text' }],
    sourceIds: [...(citedSources ?? draft.refs)].sort(),
  }));
  const sourceIds = [...new Set(coreIdeas.flatMap(idea => idea.sourceIds))].sort();
  const resourceIds = sourceIds.map(id => `resource.${id}`);
  return {
    id: draft.id, title: draft.title, summary: draft.summary, resourceIds,
    content: {
      scope: draft.scope, inScope: [draft.summary, draft.scope],
      outOfScope: ['Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện.'],
      outcomes: draft.ideas.map(idea => idea[5]),
      coreIdeas,
      reviewQuestions: coreIdeas.slice(0, 2).map((idea, index) => ({
        id: `${draft.id}.review-${index + 1}`,
        prompt: `Trong tình huống thực tế, bạn sẽ vận dụng “${idea.title}” như thế nào?`,
        answer: draft.ideas[index][5],
        explanation: idea.explanation,
        coreIdeaIds: [idea.id],
      })),
      sourceIds,
      granularityRationale: 'Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.',
      reviewQuestionRationale: 'Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.',
      learningReferences: sourceIds.map(sourceId => ({
        sourceId,
        supports: newReferenceSupportVi[sourceId] ?? 'Đối chiếu các khái niệm và ví dụ kỹ thuật thuộc phạm vi Item.',
        coreIdeaIds: coreIdeas.filter(idea => idea.sourceIds.includes(sourceId)).map(idea => idea.id),
      })),
    },
  };
};

const remapLegacySource = (sourceId: string) => sourceAliases.get(sourceId) ?? sourceId;
const legacyItems: RoadmapItem[] = KNOWLEDGE_FOUNDATION_DATASET.nodes
  .filter(node => node.kind === 'UNIT' && node.content && node.id !== 'unit.go-fundamentals' && node.id !== 'unit.csharp-dotnet-fundamentals')
  .map(localizeLegacyItem)
  .map(item => ({
    ...item,
    resourceIds: item.resourceIds.map(resourceId => `resource.${remapLegacySource(resourceId.replace(/^resource\./, ''))}`),
    content: {
      ...item.content,
      sourceIds: (item.content.sourceIds ?? []).map(remapLegacySource),
      coreIdeas: item.content.coreIdeas.map(idea => ({ ...idea, sourceIds: idea.sourceIds.map(remapLegacySource) })),
      learningReferences: item.content.learningReferences?.map(reference => ({ ...reference, sourceId: remapLegacySource(reference.sourceId) })),
    },
  }));
const newItems = added.map(toNewItem);
const items = [...legacyItems, ...newItems];

const sourceUseBasisVi: Record<string, string> = {
  'src.python': 'Đối chiếu tài liệu Python chính thức về collection và iteration; nội dung, ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu hay recipe.',
  'src.python-errors': 'Đối chiếu tài liệu Python chính thức về exception; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu.',
  'src.python-modules': 'Đối chiếu tài liệu Python chính thức về module và import; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu.',
  'src.python-typing': 'Đối chiếu tài liệu Python chính thức về ngữ nghĩa type hint và công cụ liên quan; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép nội dung tài liệu.',
  'src.java': 'Đối chiếu đặc tả Java có phiên bản về hành vi ngôn ngữ; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, chỉ dẫn liên kết chứ không sao chép đặc tả. Oracle bảo lưu quyền đối với tài liệu.',
  'src.java-api': 'Đối chiếu hợp đồng API/thư viện lõi Java làm tài liệu đọc thêm; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu Oracle.',
  'src.typescript-generics': 'Đối chiếu tài liệu TypeScript chính thức về generic; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép nội dung handbook.',
  'src.react': 'Đối chiếu tài liệu React chính thức về component, state và rendering; nội dung NexEdu được biên soạn độc lập. Cần ghim phiên bản React trước khi phát hành hướng dẫn phụ thuộc phiên bản.',
  'src.http': 'Đối chiếu RFC về ngữ nghĩa HTTP; sự kiện được tóm lược độc lập, không sao chép nội dung RFC.',
  'src.postgres': 'Đối chiếu tài liệu cơ sở dữ liệu chính thức về truy vấn quan hệ và transaction; ví dụ SQL được biên soạn mới và hành vi riêng của PostgreSQL được ghi rõ.',
  'src.k8s': 'Đối chiếu tài liệu chính thức về khái niệm điều phối; phần giải thích và ví dụ của NexEdu được biên soạn độc lập. Cần ghim phiên bản Kubernetes cho hành vi phụ thuộc phiên bản.',
  'src.aws_well': 'Đối chiếu đánh đổi kiến trúc cloud; nội dung NexEdu độc lập và không phụ thuộc nhà cung cấp, không sao chép câu chữ của AWS.',
  'src.git': 'Đối chiếu tài liệu về quản lý phiên bản; workflow và ví dụ của NexEdu được biên soạn độc lập. Cần kiểm tra riêng giấy phép trước khi tái sử dụng bất kỳ đoạn trích nào.',
  'src.openai': 'Đối chiếu một cách triển khai API tạo văn bản đặc thù nhà cung cấp; nội dung cốt lõi vẫn trung lập nhà cung cấp và được biên soạn độc lập. Cần xác minh hành vi API trước khi phát hành hướng dẫn phụ thuộc triển khai.',
  'src.sqlmodel': 'Đối chiếu tài liệu PostgreSQL chính thức về ràng buộc quan hệ và hành vi schema; phần giải thích và ví dụ được biên soạn độc lập.',
};
const sourceUseBasisViByPattern: Array<[string, string]> = [
  ['Outbound learning reference only.', 'Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.'],
  ['Technical cross-check and outbound reference only.', 'Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.'],
];
const legacySourceIds = new Set(oldSources.map(source => source.id));
const usedSourceIds = new Set(items.flatMap(item => [
  ...(item.content.sourceIds ?? []),
  ...(item.content.learningReferences ?? []).map(reference => reference.sourceId),
  ...item.content.coreIdeas.flatMap(idea => idea.sourceIds),
]));
const sources = sourceCandidates
  .filter(source => usedSourceIds.has(source.id))
  .map(source => {
    if (!legacySourceIds.has(source.id)) return source;
    const localized = sourceUseBasisVi[source.id]
      ?? sourceUseBasisViByPattern.find(([prefix]) => source.useBasis.startsWith(prefix))?.[1];
    if (!localized) throw new Error(`Missing Vietnamese useBasis translation for ${source.id}`);
    return { ...source, useBasis: localized };
  });

const sourcePurposeVi: Record<string, string> = {
  'src.js-guide': 'đối chiếu ngữ nghĩa giá trị, hàm, phạm vi và Promise trong JavaScript',
  'src.linux-ip': 'đối chiếu địa chỉ và hành vi mạng IPv4 trên Linux',
  'src.linux-resolv': 'kiểm tra cách Linux cấu hình bộ phân giải tên',
  'src.linux-signal': 'đối chiếu hành vi và ý nghĩa của signal trên Linux',
  'src.linux-chmod': 'kiểm tra cách thay đổi quyền truy cập tệp trên Linux',
  'src.dns-rfc1034': 'đối chiếu cấu trúc tên miền, phân giải và vai trò của DNS',
  'src.tcp-rfc9293': 'kiểm tra cơ chế kết nối và truyền luồng byte có thứ tự của TCP',
  'src.tls-rfc8446': 'đối chiếu thương lượng kênh bảo mật và xác thực trong TLS 1.3',
  'src.linux-ps': 'tra cứu cách liệt kê và kiểm tra tiến trình trên Linux',
  'src.airflow': 'đối chiếu điều phối lần chạy pipeline và cách nạp bù có giới hạn',
  'src.html-standard': 'kiểm tra ngữ nghĩa phần tử và cấu trúc tài liệu HTML',
  'src.css-guides': 'tra cứu bố cục CSS, cascade và các quy tắc hiển thị',
  'src.spring': 'đối chiếu cấu hình, vòng đời và hành vi ứng dụng Spring Boot',
  'src.wcag': 'xác định tiêu chí WCAG về khả năng tiếp cận nội dung web',
  'src.web-vitals': 'hiểu các chỉ số đo thời gian tải, độ phản hồi và độ ổn định giao diện',
  'src.terraform': 'đối chiếu cấu hình khai báo, kế hoạch thay đổi và quản lý state',
  'src.nist-stat': 'tham khảo cách mô tả phân phối, bất định và kết quả thực nghiệm',
  'src.pandas': 'tra cứu thao tác kiểm tra chất lượng, phân phối và mối liên hệ trong dữ liệu',
};
const sourceItemPortions = new Map<string, string[]>();
for (const item of [...legacyItems, ...newItems]) {
  const references = item.content.learningReferences ?? [];
  for (const reference of references) {
    const ideaTitles = reference.coreIdeaIds.map(id => item.content.coreIdeas.find(idea => idea.id === id)?.title).filter((title): title is string => Boolean(title));
    const portion = `${item.title}: ${ideaTitles.join(', ')}. ${reference.supports}`;
    const portions = sourceItemPortions.get(reference.sourceId) ?? [];
    if (!portions.includes(portion)) portions.push(portion);
    sourceItemPortions.set(reference.sourceId, portions);
  }
  if (!item.legacyNodeId) for (const idea of item.content.coreIdeas) {
    for (const sourceId of idea.sourceIds) {
      const portion = `${item.title}: ${idea.title}`;
      const portions = sourceItemPortions.get(sourceId) ?? [];
      if (!portions.includes(portion)) portions.push(portion);
      sourceItemPortions.set(sourceId, portions);
    }
  }
}
const sourceToResource = (sourceId: string) => {
  const portions = [...(sourceItemPortions.get(sourceId) ?? [])].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const itemPortions = portions.length ? portions.join('; ') : 'Item thuộc chủ đề tương ứng';
  const reason = sourcePurposeVi[sourceId]
    ? `Tài liệu này hữu ích để ${sourcePurposeVi[sourceId]}.`
    : 'Tài liệu này được chọn để đối chiếu các nội dung cụ thể được liệt kê.';
  return {
    id: `resource.${sourceId}`, tier: 'FREE' as const, sourceId,
    supports: `${reason} Tài liệu hỗ trợ các nội dung Item sau: ${itemPortions}. Phần giảng dạy của NexEdu được biên soạn độc lập.`,
  };
};
const learningResourceSourceIds = new Set([
  ...legacyItems.flatMap(item => (item.content.learningReferences ?? []).map(reference => reference.sourceId)),
  ...added.flatMap(item => item.refs),
]);
const resources = [...learningResourceSourceIds].map(sourceId => sourceToResource(sourceAliases.get(sourceId) ?? sourceId));
const itemIds = new Set(items.map(item => item.id));
const byId = new Map(items.map(item => [item.id, item]));
const groupForItem = (itemId: string) => {
  if (['docker', 'kubernetes-fundamentals', 'cicd-fundamentals', 'cloud-fundamentals', 'infrastructure-as-code', 'observability-performance-fundamentals', 'frontend-performance-delivery'].includes(itemId)) return 'delivery';
  if (['machine-learning-fundamentals', 'deep-learning-fundamentals', 'llm-applications', 'statistics-experimental-reasoning', 'eda-visualization'].includes(itemId)) return 'specialization';
  if (['web-platform-fundamentals', 'react-fundamentals', 'nodejs-backend-fundamentals', 'spring-boot-foundations', 'http-api-fundamentals', 'integration-testing', 'qa-risk-testing', 'software-testing', 'data-engineering-fundamentals', 'data-pipeline-quality'].includes(itemId)) return 'applied-practice';
  return 'foundations';
};
const groupTitles: Record<string, string> = { foundations: 'Nền tảng', 'applied-practice': 'Thực hành ứng dụng', delivery: 'Triển khai và vận hành', specialization: 'Chuyên sâu' };

const roleSpecs: Array<[string, string, string[]]> = [
  ['backend', 'Lập trình viên Backend', ['programming-foundations', 'git-collaboration', 'java-fundamentals', 'spring-boot-foundations', 'javascript-fundamentals', 'typescript-fundamentals', 'nodejs-backend-fundamentals', 'python-fundamentals', 'http-api-fundamentals', 'networking-fundamentals', 'data-modeling-fundamentals', 'sql', 'software-security-fundamentals', 'software-testing', 'docker', 'observability-performance-fundamentals']],
  ['frontend', 'Lập trình viên Frontend', ['programming-foundations', 'git-collaboration', 'javascript-fundamentals', 'typescript-fundamentals', 'web-platform-fundamentals', 'react-fundamentals', 'web-accessibility-responsive', 'frontend-performance-delivery', 'http-api-fundamentals', 'software-testing']],
  ['full-stack', 'Lập trình viên Full Stack', ['programming-foundations', 'java-fundamentals', 'spring-boot-foundations', 'javascript-fundamentals', 'typescript-fundamentals', 'web-platform-fundamentals', 'react-fundamentals', 'nodejs-backend-fundamentals', 'http-api-fundamentals', 'data-modeling-fundamentals', 'sql', 'software-testing']],
  ['devops', 'Kỹ sư DevOps', ['linux-fundamentals', 'networking-fundamentals', 'git-collaboration', 'http-api-fundamentals', 'docker', 'kubernetes-fundamentals', 'infrastructure-as-code', 'cicd-fundamentals', 'cloud-fundamentals', 'observability-performance-fundamentals', 'software-security-fundamentals']],
  ['qa', 'Kỹ sư QA', ['programming-foundations', 'git-collaboration', 'http-api-fundamentals', 'integration-testing', 'qa-risk-testing', 'software-testing', 'software-security-fundamentals', 'data-modeling-fundamentals']],
  ['data-engineer', 'Kỹ sư dữ liệu', ['python-fundamentals', 'sql', 'data-modeling-fundamentals', 'data-engineering-fundamentals', 'data-pipeline-quality', 'statistics-experimental-reasoning', 'eda-visualization', 'linux-fundamentals', 'cloud-fundamentals', 'infrastructure-as-code']],
  ['ai-ml-engineer', 'Kỹ sư AI/ML', ['python-fundamentals', 'data-engineering-fundamentals', 'data-pipeline-quality', 'statistics-experimental-reasoning', 'eda-visualization', 'machine-learning-fundamentals', 'deep-learning-fundamentals', 'llm-applications', 'software-security-fundamentals', 'observability-performance-fundamentals']],
];
const skillSpecs: Array<[string, string, string[]]> = [
  ['java', 'Java', ['git-collaboration', 'java-fundamentals', 'spring-boot-foundations', 'http-api-fundamentals', 'sql', 'software-testing', 'docker']],
  ['python', 'Python', ['programming-foundations', 'git-collaboration', 'python-fundamentals', 'software-testing']],
  ['javascript', 'JavaScript', ['javascript-fundamentals']], ['typescript', 'TypeScript', ['javascript-fundamentals', 'programming-foundations', 'git-collaboration', 'typescript-fundamentals', 'software-testing']],
  ['sql', 'SQL', ['sql', 'data-modeling-fundamentals']], ['git-github', 'Git và GitHub', ['git-collaboration']],
  ['linux', 'Linux', ['linux-fundamentals']], ['networking', 'Mạng máy tính', ['networking-fundamentals']],
  ['react', 'React', ['javascript-fundamentals', 'typescript-fundamentals', 'web-platform-fundamentals', 'react-fundamentals', 'web-accessibility-responsive', 'frontend-performance-delivery']],
  ['nodejs', 'Node.js', ['javascript-fundamentals', 'typescript-fundamentals', 'nodejs-backend-fundamentals', 'http-api-fundamentals']],
  ['spring-boot', 'Spring Boot', ['java-fundamentals', 'spring-boot-foundations', 'http-api-fundamentals']],
  ['docker', 'Docker', ['linux-fundamentals', 'docker']],
  ['kubernetes', 'Kubernetes', ['linux-fundamentals', 'networking-fundamentals', 'docker', 'kubernetes-fundamentals', 'observability-performance-fundamentals']],
];
const provenanceByRoadmap: Record<string, Array<{ sourceUrl: string; sourceSlug: string; retrievedAt: string; observedRevision: string; rationale: string }>> = {
  backend: [{ sourceUrl: 'https://roadmap.sh/backend', sourceSlug: 'backend', retrievedAt: accessedAt, observedRevision: '2026-02-07', rationale: 'Đối chiếu phạm vi Backend gồm lựa chọn ngôn ngữ, cơ sở dữ liệu, API, kiểm thử và vận hành; nhãn thứ tự hoặc đường nối không được xem là tiên quyết nếu nguồn không xác nhận.' }],
  frontend: [{ sourceUrl: 'https://roadmap.sh/frontend', sourceSlug: 'frontend', retrievedAt: accessedAt, observedRevision: '2026-07-15', rationale: 'Đối chiếu nền tảng web, lựa chọn framework, hiệu năng và khả năng tiếp cận; các hướng chuyên sâu được giữ ở mức tham khảo theo phạm vi roadmap.' }],
  'full-stack': [{ sourceUrl: 'https://roadmap.sh/full-stack', sourceSlug: 'full-stack', retrievedAt: accessedAt, observedRevision: '2026-01-06', rationale: 'Đối chiếu lộ trình Full Stack ngắn theo dự án và các mốc xây dựng, triển khai ứng dụng; không diễn giải thứ tự hiển thị thành điều kiện bắt buộc.' }],
  devops: [{ sourceUrl: 'https://roadmap.sh/devops', sourceSlug: 'devops', retrievedAt: accessedAt, observedRevision: '2026-07-29', rationale: 'Đối chiếu các nhóm hệ điều hành, mạng, container, cloud, CI/CD, cấu hình và observability; lựa chọn nhà cung cấp không được nâng thành yêu cầu phổ quát.' }],
  qa: [{ sourceUrl: 'https://roadmap.sh/qa', sourceSlug: 'qa', retrievedAt: accessedAt, observedRevision: '2026-03-30', rationale: 'Đối chiếu kiểm thử, thiết kế kiểm thử, tự động hóa, hiệu năng, bảo mật và khả năng tiếp cận; roadmap chỉ dùng làm bằng chứng phạm vi.' }],
  'data-engineer': [{ sourceUrl: 'https://roadmap.sh/data-engineer', sourceSlug: 'data-engineer', retrievedAt: accessedAt, observedRevision: '2026-10-09', rationale: 'Đối chiếu vòng đời dữ liệu, lưu trữ, nạp dữ liệu, mô hình hóa, SQL, hệ thống phân tán, chất lượng và vận hành; giữ rõ các khoảng trống chưa được Item bao phủ.' }],
  'ai-ml-engineer': [
    { sourceUrl: 'https://roadmap.sh/ai-data-scientist', sourceSlug: 'ai-data-scientist', retrievedAt: accessedAt, observedRevision: '2026-09-04', rationale: 'Nguồn đóng góp các chủ đề thống kê, phân tích khám phá dữ liệu, machine learning và deep learning cho lộ trình AI/ML tổng hợp.' },
    { sourceUrl: 'https://roadmap.sh/ai-engineer', sourceSlug: 'ai-engineer', retrievedAt: accessedAt, observedRevision: '2026-09-11', rationale: 'Nguồn đóng góp bối cảnh ứng dụng LLM, retrieval, an toàn, đánh giá và giám sát; không sao chép đồ thị hoặc nội dung của nguồn.' },
    { sourceUrl: 'https://roadmap.sh/machine-learning', sourceSlug: 'machine-learning', retrievedAt: accessedAt, observedRevision: '2026-06-17', rationale: 'Nguồn bổ sung quy trình machine learning, toán nền tảng, mô hình, validation và triển khai để đối chiếu phạm vi.' },
  ],
  java: [{ sourceUrl: 'https://roadmap.sh/java', sourceSlug: 'java', retrievedAt: accessedAt, observedRevision: '2026-01-27', rationale: 'Đối chiếu Java và hệ sinh thái liên quan; Spring Boot được đưa vào như hướng mở rộng phù hợp, cùng HTTP API, SQL và Docker theo phạm vi Item.' }],
  python: [{ sourceUrl: 'https://roadmap.sh/python', sourceSlug: 'python', retrievedAt: accessedAt, observedRevision: '2026-09-29', rationale: 'Đối chiếu phạm vi ngôn ngữ, package, kiểm thử, typing và thao tác tệp; nội dung Item vẫn được biên soạn độc lập.' }],
  javascript: [{ sourceUrl: 'https://roadmap.sh/javascript', sourceSlug: 'javascript', retrievedAt: accessedAt, observedRevision: '2026-04-06', rationale: 'Đối chiếu nền tảng ngôn ngữ và runtime JavaScript; thứ tự beginner/intermediate/advanced của nguồn không trở thành cổng tiên quyết.' }],
  typescript: [{ sourceUrl: 'https://roadmap.sh/typescript', sourceSlug: 'typescript', retrievedAt: accessedAt, observedRevision: '2026-01-06', rationale: 'Đối chiếu type system và hệ sinh thái TypeScript; mô tả kỹ thuật dựa trên phạm vi Item và nguồn tham khảo trực tiếp.' }],
  sql: [{ sourceUrl: 'https://roadmap.sh/sql', sourceSlug: 'sql', retrievedAt: accessedAt, observedRevision: '2026-09-03', rationale: 'Đối chiếu các chủ đề quan hệ, truy vấn, transaction, index và hiệu năng; hành vi đặc thù PostgreSQL vẫn được ghi rõ theo nguồn tương ứng.' }],
  'git-github': [{ sourceUrl: 'https://roadmap.sh/git-github', sourceSlug: 'git-github', retrievedAt: accessedAt, observedRevision: '2026-09-03', rationale: 'Đối chiếu Git, cộng tác, lịch sử, phục hồi và công cụ liên quan; GitHub là bối cảnh sử dụng chứ không thay đổi ngữ nghĩa Git.' }],
  linux: [{ sourceUrl: 'https://roadmap.sh/linux', sourceSlug: 'linux', retrievedAt: accessedAt, observedRevision: '2026-05-12', rationale: 'Đối chiếu hệ điều hành, tệp, tiến trình, quyền và mạng; Item hiện giới hạn ở tiến trình, quyền tệp và cấu hình mạng nền tảng.' }],
  networking: [
    { sourceUrl: 'https://roadmap.sh/backend', sourceSlug: 'backend', retrievedAt: accessedAt, observedRevision: '2026-02-07', rationale: 'roadmap.sh không có roadmap Networking độc lập tại các slug đã kiểm tra; Backend là một nguồn có chủ đề mạng. RFC và tài liệu giao thức trực tiếp cung cấp căn cứ kỹ thuật cho DNS, TCP, TLS và HTTP.' },
    { sourceUrl: 'https://roadmap.sh/devops', sourceSlug: 'devops', retrievedAt: accessedAt, observedRevision: '2026-07-29', rationale: 'Nguồn DevOps có các chủ đề mạng để đối chiếu phạm vi; không được xem đây là roadmap Networking riêng hoặc bằng chứng tiên quyết.' },
  ],
  react: [{ sourceUrl: 'https://roadmap.sh/react', sourceSlug: 'react', retrievedAt: accessedAt, observedRevision: '2026-09-07', rationale: 'Đối chiếu component, rendering, hooks, định tuyến, trạng thái, dữ liệu và kiểm thử; Item dùng chung vẫn giữ phạm vi độc lập với roadmap.' }],
  nodejs: [{ sourceUrl: 'https://roadmap.sh/nodejs', sourceSlug: 'nodejs', retrievedAt: accessedAt, observedRevision: '2026-01-06', rationale: 'Đối chiếu runtime, package, async/event loop, tệp, API, kiểm thử và vận hành; các ví dụ cụ thể được dẫn bằng tài liệu Node.js trực tiếp.' }],
  'spring-boot': [{ sourceUrl: 'https://roadmap.sh/spring-boot', sourceSlug: 'spring-boot', retrievedAt: accessedAt, observedRevision: '2026-03-17', rationale: 'Đối chiếu cấu hình, dependency injection, MVC, bảo mật, persistence và kiểm thử; chi tiết theo phiên bản được ràng buộc bởi tài liệu Spring Boot.' }],
  docker: [{ sourceUrl: 'https://roadmap.sh/docker', sourceSlug: 'docker', retrievedAt: accessedAt, observedRevision: '2026-02-26', rationale: 'Đối chiếu container, image, storage, security, Compose và triển khai; roadmap chỉ hỗ trợ kiểm tra độ rộng chủ đề.' }],
  kubernetes: [{ sourceUrl: 'https://roadmap.sh/kubernetes', sourceSlug: 'kubernetes', retrievedAt: accessedAt, observedRevision: '2026-09-23', rationale: 'Đối chiếu workloads, networking, cấu hình, bảo mật, tài nguyên và vận hành; các quan hệ prerequisite trong dataset chỉ được nêu khi có lý do kỹ thuật riêng.' }],
};
const makeRoadmap = (kind: 'ROLE_BASED' | 'SKILL_BASED', slug: string, title: string, candidates: string[]): RoadmapDocument => {
  const placements = [...new Set(candidates)].filter(id => itemIds.has(id)).map((itemId, index) => ({
    itemId, groupId: `${slug}.${groupForItem(itemId)}`, order: index, importance: 'REQUIRED' as 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL',
    context: `${byId.get(itemId)?.title} là năng lực có thể tái sử dụng và phù hợp với lộ trình ${title}; vị trí này mang tính định hướng, không khẳng định người học đã thành thạo hay đây là điều kiện tiên quyết bắt buộc.`,
  }));
  const groups = [...new Set(placements.map(p => p.groupId.slice(slug.length + 1)))].map((id, order) => ({ id: `${slug}.${id}`, title: groupTitles[id], order }));
  for (const placement of placements) {
    const item = placement.itemId;
    if (item === 'observability-performance-fundamentals' || item === 'frontend-performance-delivery' || slug === 'backend' && item === 'docker'
      || slug === 'data-engineer' && ['statistics-experimental-reasoning', 'eda-visualization'].includes(item)) {
      placement.importance = 'RECOMMENDED';
      placement.context = `${byId.get(item)?.title} là nội dung mở rộng được khuyến nghị cho lộ trình ${title}; nội dung này bổ sung năng lực cốt lõi nhưng không phải điều kiện sẵn sàng áp dụng cho mọi trường hợp.`;
    }
  }
  if (slug === 'full-stack') {
    for (const placement of placements) if (placement.itemId === 'spring-boot-foundations' || placement.itemId === 'java-fundamentals' || placement.itemId === 'nodejs-backend-fundamentals') {
      placement.importance = 'RECOMMENDED';
      placement.context = `${byId.get(placement.itemId)?.title} là một hướng backend có thể lựa chọn; JavaScript và TypeScript vẫn là nền tảng chung của lộ trình full-stack này.`;
    }
  }
  if (slug === 'java') {
    for (const placement of placements) if (placement.itemId !== 'java-fundamentals') {
      placement.importance = 'RECOMMENDED';
      placement.context = `${byId.get(placement.itemId)?.title} mở rộng lộ trình Java sang bối cảnh dịch vụ hoặc lưu trữ thường gặp; nền tảng ngôn ngữ Java vẫn là phần cốt lõi bắt buộc.`;
    }
  }
  if (slug === 'typescript') {
    for (const placement of placements) if (placement.itemId === 'git-collaboration' || placement.itemId === 'software-testing') {
      placement.importance = 'RECOMMENDED';
      placement.context = `${byId.get(placement.itemId)?.title} hỗ trợ quy trình phát triển và xác minh TypeScript; đây là phần bổ trợ hữu ích, không phải điều kiện tiên quyết để học ngôn ngữ.`;
    }
  }
  if (slug === 'ai-ml-engineer') {
    for (const placement of placements) if (placement.itemId === 'deep-learning-fundamentals' || placement.itemId === 'llm-applications') {
      placement.importance = 'OPTIONAL';
      placement.context = `${byId.get(placement.itemId)?.title} là hướng chuyên sâu tự chọn trong lộ trình ${title}; nội dung này không quyết định mức sẵn sàng với các Item còn lại.`;
    }
  }
  const alternatives: RoadmapDocument['alternatives'] = [];
  const branches: RoadmapDocument['branches'] = [];
  const relations: RoadmapDocument['relations'] = [];
  const addRelation = (type: RoadmapDocument['relations'][number]['type'], fromItemId: string, toItemId: string, reason: string, branchId?: string) => {
    if (placements.some(p => p.itemId === fromItemId) && placements.some(p => p.itemId === toItemId)) {
      relations.push({ id: `${slug}.${type.toLowerCase()}.${relations.length + 1}`, type, fromItemId, toItemId, reason, ...(branchId ? { branchId } : {}) });
    }
  };
  if (slug === 'backend' || slug === 'full-stack') {
    const alternativeGroup = `${slug}.implementation-track`;
    alternatives.push({ id: alternativeGroup, title: 'Chọn một hướng ngôn ngữ triển khai', required: true });
    const trackDefinitions = slug === 'full-stack'
      ? [
        { id: `${slug}.java`, title: 'Backend với Java và Spring Boot', members: ['java-fundamentals', 'spring-boot-foundations'] },
        { id: `${slug}.node`, title: 'Môi trường backend Node.js', members: ['nodejs-backend-fundamentals'] },
      ]
      : [
        { id: `${slug}.java`, title: 'Hướng Java và Spring Boot', members: ['java-fundamentals', 'spring-boot-foundations'] },
        { id: `${slug}.node`, title: 'Môi trường máy chủ với JavaScript/TypeScript và Node.js', members: ['javascript-fundamentals', 'typescript-fundamentals', 'nodejs-backend-fundamentals'] },
        { id: `${slug}.python`, title: 'Triển khai với Python', members: ['python-fundamentals'] },
      ];
    for (const track of trackDefinitions) {
      branches.push({ id: track.id, title: track.title, alternativeGroup });
      for (const placement of placements) if (track.members.includes(placement.itemId)) {
        placement.importance = 'REQUIRED';
        placement.alternativeGroup = alternativeGroup;
        placement.branchId = track.id;
      }
    }
    addRelation('BRANCH', 'http-api-fundamentals', 'spring-boot-foundations', 'Hợp đồng HTTP được dùng chung và nằm ngoài nhánh Java; quan hệ này đánh dấu Spring Boot là lựa chọn triển khai riêng cho Java.', `${slug}.java`);
    addRelation('BRANCH', 'http-api-fundamentals', 'nodejs-backend-fundamentals', 'Hợp đồng HTTP được dùng chung và nằm ngoài nhánh JavaScript/TypeScript; quan hệ này đánh dấu Node.js là môi trường máy chủ có thể chọn.', `${slug}.node`);
    addRelation('PREREQUISITE', 'java-fundamentals', 'spring-boot-foundations', 'Ví dụ Spring Boot giả định người học đã nắm cú pháp Java cơ bản để đọc cấu hình ứng dụng và mã dịch vụ.');
    addRelation('PREREQUISITE', 'typescript-fundamentals', 'nodejs-backend-fundamentals', 'Ví dụ Node.js được tái sử dụng dùng TypeScript và dựa vào khái niệm kiểu tĩnh cùng ranh giới module.');
    addRelation('PREREQUISITE', 'networking-fundamentals', 'http-api-fundamentals', 'HTTP được trình bày như giao thức ứng dụng vận hành trên địa chỉ và lớp truyền tải của mạng.');
    addRelation('RECOMMENDED_BEFORE', 'git-collaboration', 'docker', 'Quy trình nhánh và thay đổi mã nguồn dễ review hữu ích trước khi đóng gói thay đổi thành image.');
  } else if (slug === 'devops') {
    addRelation('PREREQUISITE', 'networking-fundamentals', 'http-api-fundamentals', 'Kiểm tra dịch vụ HTTP cần phân biệt phân giải tên, khả năng kết nối ở lớp truyền tải và phản hồi của ứng dụng.');
    addRelation('PREREQUISITE', 'docker', 'kubernetes-fundamentals', 'Item Kubernetes dùng khái niệm image container và môi trường chạy làm đầu vào cho workload.');
    addRelation('RECOMMENDED_BEFORE', 'git-collaboration', 'cicd-fundamentals', 'Dễ review thay đổi pipeline hơn khi đã hiểu cách quản lý thay đổi mã nguồn và lịch sử của chúng.');
  } else if (slug === 'ai-ml-engineer') {
    addRelation('PREREQUISITE', 'python-fundamentals', 'machine-learning-fundamentals', 'Ví dụ scikit-learn được chọn dùng Python để chuẩn bị dữ liệu và đánh giá mô hình.');
    addRelation('PREREQUISITE', 'machine-learning-fundamentals', 'deep-learning-fundamentals', 'Cần hiểu đánh giá, chia tập dữ liệu và khả năng khái quát hóa để diễn giải thí nghiệm mạng nơ-ron.');
    addRelation('RECOMMENDED_BEFORE', 'data-engineering-fundamentals', 'machine-learning-fundamentals', 'Vòng đời dữ liệu có thể lặp lại giúp tái hiện và chẩn đoán thí nghiệm mô hình.');
  } else if (slug === 'data-engineer') {
    addRelation('PREREQUISITE', 'python-fundamentals', 'data-engineering-fundamentals', 'Ví dụ pipeline dữ liệu dùng Python cho logic biến đổi và điều phối.');
    addRelation('PREREQUISITE', 'sql', 'data-modeling-fundamentals', 'Ví dụ mô hình quan hệ dùng truy vấn và ràng buộc để minh họa cụ thể các quy tắc toàn vẹn.');
    addRelation('RECOMMENDED_BEFORE', 'statistics-experimental-reasoning', 'eda-visualization', 'Dễ diễn giải phép so sánh mô tả hơn khi đã hiểu biến thiên và giới hạn của lấy mẫu.');
  } else if (slug === 'spring-boot') {
    addRelation('PREREQUISITE', 'java-fundamentals', 'spring-boot-foundations', 'Ví dụ Spring Boot giả định người học đã biết cú pháp, kiểu dữ liệu và cách kết hợp đối tượng trong Java.');
  } else if (slug === 'java') {
    addRelation('PREREQUISITE', 'java-fundamentals', 'spring-boot-foundations', 'Ví dụ Spring Boot giả định người học đã biết cú pháp, kiểu dữ liệu và cách kết hợp đối tượng trong Java.');
    addRelation('RECOMMENDED_BEFORE', 'git-collaboration', 'java-fundamentals', 'Quản lý phiên bản giúp người học lưu và rà soát các bước thực hành Java; đây là gợi ý thứ tự, không phải điều kiện tiên quyết.');
    addRelation('RECOMMENDED_BEFORE', 'java-fundamentals', 'software-testing', 'Các ví dụ kiểm thử dễ liên hệ hơn sau khi đã đọc được mã Java cơ bản; người học vẫn có thể học kiểm thử độc lập.');
  } else if (slug === 'python') {
    addRelation('RECOMMENDED_BEFORE', 'programming-foundations', 'python-fundamentals', 'Nguyên lý về giá trị, điều khiển và hàm giúp người học tiếp cận các cú pháp Python; đây là gợi ý thứ tự, không phải cổng bắt buộc.');
    addRelation('RECOMMENDED_BEFORE', 'python-fundamentals', 'software-testing', 'Các ví dụ kiểm thử dễ liên hệ hơn sau khi đã đọc được mã Python cơ bản; người học vẫn có thể học kiểm thử độc lập.');
  } else if (slug === 'typescript') {
    addRelation('PREREQUISITE', 'javascript-fundamentals', 'typescript-fundamentals', 'TypeScript bổ sung kiểm tra kiểu tĩnh trên nền ngôn ngữ JavaScript; hiểu hành vi runtime JavaScript giúp phân biệt đảm bảo lúc biên dịch với hành vi khi chạy.');
    addRelation('RECOMMENDED_BEFORE', 'git-collaboration', 'typescript-fundamentals', 'Quản lý phiên bản giúp lưu và rà soát các bước thực hành TypeScript; đây là gợi ý thứ tự, không phải điều kiện tiên quyết.');
    addRelation('RECOMMENDED_BEFORE', 'typescript-fundamentals', 'software-testing', 'Kiến thức TypeScript giúp diễn giải ví dụ kiểm thử có kiểm tra kiểu; hai năng lực vẫn có thể học độc lập.');
  } else if (slug === 'react') {
    addRelation('PREREQUISITE', 'javascript-fundamentals', 'react-fundamentals', 'Ví dụ thành phần React dựa trên hàm, giá trị và cách hoạt động của module trong JavaScript.');
    addRelation('PREREQUISITE', 'web-platform-fundamentals', 'react-fundamentals', 'React biểu đạt hành vi UI trên nền tảng trình duyệt, không thay thế DOM, khả năng tiếp cận hay mô hình sự kiện của nền tảng.');
  } else if (slug === 'kubernetes') {
    addRelation('PREREQUISITE', 'docker', 'kubernetes-fundamentals', 'Nội dung workload Kubernetes giả định người học đã biết image container và khái niệm môi trường chạy.');
    addRelation('PREREQUISITE', 'networking-fundamentals', 'kubernetes-fundamentals', 'Khám phá dịch vụ và lưu lượng mạng dựa trên kiến thức mạng máy chủ cùng ranh giới giao thức.');
  }
  return {
    id: `roadmap.${slug}`, slug, kind, title,
    description: `Lộ trình học ${title} được ghép từ các Item NexEdu có thể tái sử dụng. Người học có thể chọn thứ tự khác; thứ tự hiển thị chỉ mang tính định hướng, không chứng minh điều kiện tiên quyết.`,
    provenance: provenanceByRoadmap[slug],
    groups,
    alternatives, branches, placements, relations,
  };
};

export const ROADMAP_CENTRIC_DATASET: RoadmapDataset = {
  schemaVersion: 1,
  id: 'nexedu-roadmap-centric-dataset-2026-10',
  items: [...items].sort(byStableId),
  roadmaps: [
    ...roleSpecs.map(([slug, title, ids]) => makeRoadmap('ROLE_BASED', slug, title, ids)),
    ...skillSpecs.map(([slug, title, ids]) => makeRoadmap('SKILL_BASED', slug, title, ids)),
  ].sort(byStableId),
  sources: [...sources].sort(byStableId),
  resources: [...resources].sort(byStableId),
};

/** Fixed editorial coverage denominator from RESEARCH.md; coverage is family-level, not an Item-count target. */
export const ROADMAP_OUTCOME_FAMILY_LEDGER = [
  ['programming-foundations', 'Programming foundations and problem decomposition', 'programming-foundations'],
  ['java-language', 'Java language and core libraries', 'java-fundamentals'],
  ['python-language', 'Python language and core libraries', 'python-fundamentals'],
  ['javascript-language', 'JavaScript language/runtime fundamentals', 'javascript-fundamentals'],
  ['typescript-interop', 'TypeScript type system and JS interop', 'typescript-fundamentals'],
  ['git-collaboration', 'Git version control and collaboration', 'git-collaboration'],
  ['linux-foundations', 'Linux shell, files, processes, and permissions', 'linux-fundamentals'],
  ['networking-dns-http-tls', 'Computer networking, DNS, HTTP, and TLS', 'networking-fundamentals'],
  ['browser-platform', 'Browser, HTML, CSS, and DOM platform', 'web-platform-fundamentals'],
  ['react-rendering', 'React components, state, and rendering', 'react-fundamentals'],
  ['node-runtime', 'Node.js runtime, async work, and packages', 'nodejs-backend-fundamentals'],
  ['java-spring-boot', 'Java backend and Spring Boot application foundations', 'spring-boot-foundations'],
  ['http-api-semantics', 'HTTP API design and error semantics', 'http-api-fundamentals'],
  ['web-security', 'Authentication, authorization, and web security', 'software-security-fundamentals'],
  ['automated-testing', 'Automated testing and test design', 'software-testing'],
  ['integration-contract-testing', 'Integration, contract, and end-to-end testing', 'integration-testing'],
  ['qa-risk-exploration', 'Quality assurance, risk, and exploratory testing', 'qa-risk-testing'],
  ['accessibility-responsive', 'Frontend accessibility and responsive behavior', 'web-accessibility-responsive'],
  ['frontend-performance', 'Frontend performance and delivery', 'frontend-performance-delivery'],
  ['cicd-release', 'CI/CD and release workflow', 'cicd-fundamentals'],
  ['container-images', 'Containers and image lifecycle', 'docker'],
  ['container-runtime', 'Container configuration, storage, and networking', 'docker'],
  ['kubernetes-workloads', 'Kubernetes workloads and service networking', 'kubernetes-fundamentals'],
  ['kubernetes-operations', 'Kubernetes configuration, security, and operations', 'kubernetes-fundamentals'],
  ['cloud-deployment', 'Cloud and deployment fundamentals', 'cloud-fundamentals'],
  ['infrastructure-as-code', 'Infrastructure as code and configuration management', 'infrastructure-as-code'],
  ['observability', 'Observability: logs, metrics, traces, and response', 'observability-performance-fundamentals'],
  ['data-ingestion', 'Data lifecycle and ingestion', 'data-engineering-fundamentals'],
  ['data-modeling', 'Data modeling and relational design', 'data-modeling-fundamentals'],
  ['sql-querying', 'SQL querying, joins, nulls, and aggregation', 'sql'],
  ['sql-operations', 'Transactions, integrity, indexes, and query plans', 'sql'],
  ['data-pipeline-quality', 'Data pipeline orchestration and quality', 'data-pipeline-quality'],
  ['distributed-data', 'Distributed systems and data processing foundations', null],
  ['statistics-experiments', 'Statistics, probability, and experimental reasoning', 'statistics-experimental-reasoning'],
  ['eda-visualization', 'Exploratory data analysis and visualization', 'eda-visualization'],
  ['machine-learning', 'Machine learning workflow and evaluation', 'machine-learning-fundamentals'],
  ['deep-learning', 'Deep learning foundations', 'deep-learning-fundamentals'],
  ['llm-applications', 'LLM application patterns and structured outputs', 'llm-applications'],
  ['retrieval-grounding', 'Retrieval, embeddings, and grounding concepts', null],
  ['ai-safety', 'AI safety, evaluation, and production monitoring', 'llm-applications'],
] as const;
