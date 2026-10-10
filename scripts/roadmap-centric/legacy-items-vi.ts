import type {
  KnowledgeCoreIdea,
  KnowledgeNodeDocument,
  KnowledgeReviewQuestion,
  KnowledgeUnitContent,
} from '../../packages/types/src/knowledge-foundation.js';
import type { RoadmapItem } from '../../packages/types/src/roadmap.js';

interface ExampleTextVi { title: string; explanation: string; expectedResult?: string }
interface CoreIdeaTextVi { title: string; explanation: string; examples: ExampleTextVi[] }
interface ReviewQuestionTextVi { prompt: string; answer: string; explanation: string; options?: string[] }
interface LegacyUnitTextVi {
  title: string;
  summary: string;
  scope: string;
  inScope: string[];
  outOfScope: string[];
  outcomes: string[];
  granularityRationale: string;
  reviewQuestionRationale: string;
  coreIdeas: Record<string, CoreIdeaTextVi>;
  reviewQuestions: Record<string, ReviewQuestionTextVi>;
}
type QRow = [id: string, prompt: string, answer: string, explanation: string, options?: string[]];

const idea = (title: string, explanation: string, exampleTitle: string, exampleExplanation: string, expectedResult?: string): CoreIdeaTextVi => ({
  title, explanation, examples: [{ title: exampleTitle, explanation: exampleExplanation, ...(expectedResult ? { expectedResult } : {}) }],
});
const questions = (rows: QRow[]): Record<string, ReviewQuestionTextVi> =>
  Object.fromEntries(rows.map(([id, prompt, answer, explanation, options]) => [
    id, { prompt, answer, explanation, ...(options ? { options } : {}) },
  ]));

/**
 * Authored Vietnamese copy for the legacy Unit snapshot. The source dataset supplies
 * stable IDs, code, source attribution, and learning-reference metadata only.
 */
export const LEGACY_UNIT_TEXT_VI: Record<string, LegacyUnitTextVi> = {
  'unit.java-fundamentals': {
    title: 'Nền tảng Java',
    summary: 'Nắm cấu trúc chương trình Java, mô hình đối tượng, collection, exception, generic và cách JVM thực thi ứng dụng.',
    scope: 'Nền tảng để đọc, viết, kiểm thử và phân tích ứng dụng Java thông thường. Trọng tâm là hành vi của ngôn ngữ và thư viện lõi, những phần dùng lại được giữa các framework.',
    inScope: ['Kiểu dữ liệu, luồng điều khiển, phương thức và mô hình hướng đối tượng', 'Tính bằng nhau, tính bất biến, collection và generic', 'Exception, quản lý tài nguyên và bối cảnh chạy cơ bản của JVM'],
    outOfScope: ['Phát triển với Spring hoặc framework khác', 'Tinh chỉnh JVM, phân tích bytecode hoặc lập trình đồng thời nâng cao', 'Tra cứu toàn bộ API Java'],
    outcomes: ['Giải thích cách mã Java được biên dịch và chạy trên JVM', 'Mô hình hóa dữ liệu bằng kiểu và phương thức đồng thời giữ các bất biến', 'Chọn collection và định nghĩa quy tắc bằng nhau có chủ đích', 'Xử lý lỗi và vòng đời tài nguyên một cách dự đoán được'],
    granularityRationale: 'Các ý về ngôn ngữ và thư viện lõi kết hợp thành một nền tảng thống nhất để viết ứng dụng Java thông thường; mỗi ý dựa trên cùng mô hình kiểu và đối tượng nên không phù hợp để tách thành gói cú pháp riêng. Framework và chuyên sâu về JVM có mục tiêu khác.',
    reviewQuestionRationale: 'Các câu hỏi kiểm tra lựa chọn thiết kế và cách giải thích về equality, collection, vòng đời tài nguyên và giới hạn của kiểu tĩnh; thêm câu hỏi sẽ lặp lại các kết quả học tập này.',
    coreIdeas: {
      'jf.types': {
        title: 'Kiểu dữ liệu và luồng điều khiển',
        explanation: 'Java có kiểu tĩnh: trình biên dịch kiểm tra kiểu của khai báo và biểu thức trước khi chạy. Phương thức làm rõ thao tác, còn nhánh và vòng lặp quyết định thao tác nào chạy. Kiểu giúp phát hiện nhiều cách dùng không tương thích nhưng không bảo đảm mọi giá trị lúc chạy đều hợp lệ.',
        examples: [
          { title: 'Kiểm tra trước khi dùng', explanation: 'Phương thức từ chối dữ liệu sai ngay tại ranh giới đầu vào để phần xử lý bên trong đơn giản hơn.' },
          { title: 'Rẽ nhánh và lặp', explanation: 'Một phương thức kết hợp điều kiện bảo vệ với vòng lặp trên collection có kiểu rõ ràng.', expectedResult: 'Trả về tổng các giá trị lớn hơn không.' },
        ],
      },
      'jf.objects': idea('Đối tượng và bất biến', 'Lớp nhóm trạng thái với hành vi; constructor và phương thức cần giữ các quy tắc để đối tượng luôn hợp lệ. Đóng gói hạn chế việc sửa trạng thái tùy tiện. Đối tượng bất biến hữu ích khi giá trị cần ổn định sau khi tạo, còn đối tượng mang identity có thể được phép thay đổi.', 'Đối tượng giá trị', 'Một giá trị bất biến nhỏ làm rõ trạng thái và cách so sánh bằng nhau.', 'Hai record có cùng số cent được xem là bằng nhau.'),
      'jf.equality': idea('Equality và collection dựa trên hash', 'Identity tham chiếu và tính bằng nhau theo ý nghĩa nghiệp vụ trả lời hai câu hỏi khác nhau. Khi ghi đè equals, hashCode phải trả cùng giá trị cho những đối tượng được xem là bằng nhau. Vi phạm quy tắc này khiến tra cứu trong collection dựa trên hash không đáng tin cậy.', 'Khóa ổn định', 'Khóa bị sửa trường tham gia equality sau khi thêm vào map có thể không còn tìm thấy được.', 'Dùng khóa mang giá trị ổn định khi lưu trong collection dựa trên hash.'),
      'jf.collections': idea('Collection và generic', 'List giữ thứ tự, Set biểu diễn các phần tử duy nhất, còn Map ánh xạ khóa sang giá trị. Generic giữ thông tin kiểu khi biên dịch và giảm ép kiểu không an toàn. Chọn cấu trúc theo cách truy cập và cập nhật mà bài toán cần.', 'Đếm số lần xuất hiện', 'Map phù hợp khi mỗi khóa cần gắn với một giá trị tích lũy.', 'Mỗi từ ánh xạ tới số lần xuất hiện hiện tại.'),
      'jf.failures': idea('Exception và vòng đời tài nguyên', 'Exception biểu diễn lỗi mà bên gọi có thể xử lý hoặc truyền tiếp. Chỉ bắt lỗi ở ranh giới có thể khôi phục hoặc bổ sung ngữ cảnh; tránh nuốt lỗi. Tài nguyên như file cần được đóng chắc chắn, kể cả khi xử lý phát sinh lỗi.', 'Giới hạn vòng đời tài nguyên', 'Cú pháp try-with-resources đóng reader khi rời khối lệnh trong cả trường hợp thành công lẫn ngoại lệ.', 'Reader được đóng khi luồng điều khiển rời khỏi khối.'),
    },
    reviewQuestions: questions([
      ['jf.q1', 'Khi nào lớp Java nên ưu tiên trạng thái bất biến?', 'Khi giá trị không cần đổi sau lúc khởi tạo và việc chia sẻ an toàn hoặc equality ổn định có ích.', 'Bất biến làm giảm các chuyển trạng thái ẩn; đây là lựa chọn thiết kế chứ không phải quy tắc cho mọi đối tượng.'],
      ['jf.q2', 'Khi ghi đè equals cho đối tượng dùng làm khóa HashMap, quy tắc nào phải được giữ?', 'Các đối tượng bằng nhau phải trả về cùng hashCode.', 'Hash-based collection dùng hash để tìm bucket rồi equality để phân biệt khóa trong bucket đó.'],
      ['jf.q3', 'Chọn collection cho các giá trị có thứ tự và có thể trùng lặp.', 'Dùng List vì cấu trúc này giữ vị trí và cho phép phần tử trùng.', 'Set biểu diễn tính duy nhất; Map biểu diễn ánh xạ khóa–giá trị.'],
      ['jf.q4', 'Vì sao nên dùng generic thay vì lưu mọi giá trị dưới dạng Object?', 'Generic giữ kiểm tra kiểu tại thời điểm biên dịch ở ranh giới collection và tránh nhiều lần ép kiểu không an toàn.', 'Tham số kiểu cho trình biên dịch và người đọc biết collection chấp nhận loại giá trị nào.'],
      ['jf.q5', 'Nên bắt exception ở đâu?', 'Ở ranh giới có thể khôi phục, bổ sung ngữ cảnh hữu ích hoặc chuyển lỗi thành phản hồi phù hợp cho bên gọi.', 'Bắt lỗi mà không có cách phục hồi hay báo cáo sẽ che khuất lỗi thật.'],
      ['jf.q6', 'try-with-resources bảo đảm điều gì với tài nguyên AutoCloseable?', 'Nó gọi đóng tài nguyên khi rời khối lệnh, kể cả khi thoát do exception.', 'Vòng đời tài nguyên gắn với phạm vi cú pháp thay vì nhiều nhánh dọn dẹp rời rạc.'],
      ['jf.q7', 'Kiểu tĩnh có loại bỏ mọi lỗi lúc chạy không?', 'Không. Nó bắt được nhiều lỗi dùng sai kiểu, nhưng null, I/O, đầu vào không hợp lệ và điều kiện môi trường vẫn có thể gây lỗi.', 'Kiểm tra lúc biên dịch giới hạn cách viết chương trình, không chứng minh mọi bất biến miền dữ liệu.'],
      ['jf.q8', 'Một đối tượng mutable đang làm khóa hash bị đổi trường equality. Điều gì có thể xảy ra?', 'Tra cứu hoặc xóa có thể thất bại vì hash hay kết quả so sánh đã khác lúc đối tượng được thêm vào.', 'Khóa nên giữ ổn định trong suốt thời gian được lưu trong collection.'],
      ['jf.q9', 'Nhánh và vòng lặp lần lượt điều khiển điều gì trong một phương thức Java?', 'Nhánh chọn thao tác được thực hiện; vòng lặp lặp lại thao tác cho các giá trị tiếp theo.', 'Cả hai là luồng điều khiển thông thường bên trong phương thức.'],
    ]),
  },
  'unit.go-fundamentals': {
    title: 'Nền tảng Go',
    summary: 'Nắm cấu trúc chương trình Go, giá trị, interface, lỗi, composition, concurrency cơ bản và bộ công cụ chuẩn.',
    scope: 'Nền tảng để xây dựng chương trình dòng lệnh và dịch vụ Go dễ bảo trì, tập trung vào mô hình ngôn ngữ và thực hành chuẩn thay vì một framework cụ thể.',
    inScope: ['Package, khai báo, giá trị, hàm và struct', 'Interface, error, slice, map và composition', 'Goroutine, channel ở mức phối hợp nhập môn và công cụ chuẩn'],
    outOfScope: ['Giao thức phối hợp phân tán', 'Nội bộ runtime và tinh chỉnh scheduler nâng cao', 'Kiến trúc dịch vụ gắn với framework cụ thể'],
    outcomes: ['Giải thích cách tổ chức chương trình theo package', 'Chọn có chủ đích giữa value, pointer, slice và map', 'Tạo và truyền lỗi một cách tường minh', 'Mô tả cách giao tiếp an toàn cơ bản giữa goroutine'],
    granularityRationale: 'Package, giá trị, lỗi, interface và concurrency là các quy ước ngôn ngữ kết hợp thành một nền tảng Go có thể tái sử dụng; từng từ khóa hay hàm thư viện riêng lẻ không phải một gói học tập độc lập.',
    reviewQuestionRationale: 'Câu hỏi chọn các đánh đổi và dạng lỗi cốt lõi thay vì liệt kê cú pháp; phần concurrency chú trọng tính đúng đắn, không yêu cầu học thuộc primitive.',
    coreIdeas: {
      'go.packages': idea('Package và dependency tường minh', 'Go tổ chức mã nguồn thành package và module. Package nhỏ nên công bố API tập trung, còn import làm lộ dependency. Bộ công cụ chuẩn giúp định dạng, kiểm thử, build và quản lý module theo quy ước nhất quán.', 'Chương trình thực thi nhỏ', 'Package main khai báo điểm vào của chương trình; các package được import cung cấp năng lực chuyên biệt.', 'Chương trình có một điểm vào main.'),
      'go.values': idea('Giá trị, struct, slice và map', 'Go dùng kiểu cụ thể, struct để đặt tên cho các trường, slice làm góc nhìn linh hoạt lên array và map để tra cứu theo khóa. Slice có thể chia sẻ vùng nhớ nền nên thay đổi qua một alias có thể ảnh hưởng alias khác. Muốn dữ liệu độc lập thì cần sao chép phần tử.', 'Chủ động sao chép slice', 'Thao tác copy tạo vùng chứa độc lập để thay đổi phần tử qua slice nguồn không làm đổi phần tử bên đích.', 'dst có backing array riêng cho các phần tử đã sao chép.'),
      'go.interfaces': idea('Interface và composition', 'Interface mô tả hành vi thông qua tập phương thức và thường nên nhỏ. Go ưu tiên ghép các giá trị cùng năng lực thay vì phân cấp kế thừa sâu. Interface hữu ích tại ranh giới nơi bên gọi cần hành vi mà không phụ thuộc kiểu cài đặt cụ thể.', 'Ranh giới năng lực', 'Bên sử dụng chỉ phụ thuộc vào thao tác thật sự cần.', 'Nhiều kiểu cụ thể có thể ngầm thỏa mãn interface.'),
      'go.errors': idea('Xử lý lỗi tường minh', 'Go thường trả về error cùng với kết quả. Bên gọi quyết định khôi phục, bổ sung ngữ cảnh hay truyền lỗi tiếp. Cách này làm đường lỗi hiện rõ, nhưng vẫn cần xác định nơi sở hữu việc xử lý và thông tin hữu ích cần ghi lại.', 'Bọc lỗi cùng ngữ cảnh', 'Bọc lỗi giữ nguyên nguyên nhân để kiểm tra đồng thời cho biết thao tác nào thất bại.', 'Bên gọi vẫn kiểm tra được lỗi gốc đã bọc.'),
      'go.concurrent': idea('Goroutine và channel', 'Goroutine tạo luồng thực thi đồng thời; channel truyền giá trị và có thể phối hợp việc bàn giao quyền sở hữu. Concurrency không tự động đồng nghĩa với chạy song song hay đúng đắn. Chương trình vẫn cần hủy tác vụ, giới hạn khối lượng và quy tắc đồng bộ để tránh leak hoặc race.', 'Chờ kết quả', 'Channel làm rõ việc bàn giao kết quả; hệ thống thực tế còn cần hủy tác vụ và xử lý lỗi.', 'Buffer cho phép producer hoàn thành khi receiver chậm một lần.'),
    },
    reviewQuestions: questions([
      ['go.q1', 'Vì sao interface Go nên nhỏ và thường được đặt gần bên sử dụng?', 'Interface nhỏ mô tả đúng năng lực mà bên gọi cần và tránh phụ thuộc không cần thiết vào kiểu cụ thể.', 'Interface theo nhu cầu người dùng giúp giảm coupling và dễ thay thế implementation trong kiểm thử.'],
      ['go.q2', 'Slice gồm những gì về mặt khái niệm, và alias có thể gây ảnh hưởng ra sao?', 'Slice mô tả một đoạn của backing array cùng độ dài và sức chứa; nhiều slice có thể trỏ tới cùng vùng nhớ.', 'Thay đổi qua một alias có thể nhìn thấy qua alias khác; append cũng có thể dùng backing array mới khi cần cấp phát lại.'],
      ['go.q3', 'Vì sao hàm Go thường trả về error thay vì giấu lỗi trong một cơ chế exception toàn cục?', 'Giá trị error làm đường lỗi hiện rõ để bên gọi quyết định khôi phục, thêm ngữ cảnh hoặc truyền tiếp.', 'Lỗi tường minh giúp người đọc thấy nơi xử lý lỗi, nhưng vẫn cần quy định rõ trách nhiệm của từng tầng.'],
      ['go.q4', 'Bọc lỗi bằng %w giữ lại điều gì?', 'Nó giữ lỗi gốc để bên gọi có thể kiểm tra chuỗi nguyên nhân bằng các API như errors.Is hoặc errors.As.', 'Ngữ cảnh bổ sung không cần làm mất danh tính và cấu trúc của lỗi gốc.'],
      ['go.q5', 'Chỉ dùng goroutine có làm chương trình hết data race không?', 'Không. Goroutine chỉ tạo thực thi đồng thời; dữ liệu chia sẻ vẫn cần đồng bộ hoặc quy tắc sở hữu rõ ràng.', 'Concurrency có thể tạo race nếu nhiều luồng truy cập dữ liệu không an toàn.'],
      ['go.q6', 'Khi nào map phù hợp hơn slice?', 'Khi cần tra cứu giá trị theo khóa hoặc biểu diễn quan hệ khóa–giá trị.', 'Slice phù hợp với dãy có thứ tự; map phù hợp với lookup theo khóa.'],
      ['go.q7', 'Go module có vai trò gì?', 'Module xác định một nhóm package, đường dẫn import và các dependency được quản lý cùng phiên bản.', 'go.mod giúp công cụ xác định ranh giới và dependency của dự án.'],
      ['go.q8', 'Ngoài khởi chạy goroutine, hãy nêu hai kiểm soát cần có cho công việc đồng thời đáng tin cậy.', 'Giới hạn số tác vụ và hỗ trợ cancellation; đồng thời xác định đồng bộ hoặc quyền sở hữu dữ liệu.', 'Các kiểm soát này ngăn công việc vô hạn, goroutine bị treo và truy cập dữ liệu không an toàn.'],
    ]),
  },
  'unit.python-fundamentals': {
    title: 'Nền tảng Python',
    summary: 'Hiểu giá trị, luồng điều khiển, collection, hàm, module, exception, iteration và cách chạy Python theo môi trường.',
    scope: 'Nền tảng ở mức ứng dụng để đọc và viết chương trình Python, gồm các ngữ nghĩa dùng trong backend, tự động hóa, dữ liệu và machine learning.',
    inScope: ['Tên biến, object, luồng điều khiển, hàm và exception', 'Collection dựng sẵn, iteration và comprehension', 'Module, package, môi trường và dependency cơ bản'],
    outOfScope: ['Chi tiết thư viện tính toán khoa học', 'API của framework web hoặc machine learning', 'Nội bộ interpreter và tinh chỉnh hiệu năng'],
    outcomes: ['Giải thích quan hệ giữa tên và object mutable', 'Chọn list, tuple, set hoặc dict theo mục đích', 'Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng', 'Tổ chức mã có thể dùng lại bằng module'],
    granularityRationale: 'Đây là nền tảng ngôn ngữ Python dùng chung cho nhiều lĩnh vực. Collection và vòng lặp thuộc cùng cách suy luận về chương trình; thư viện dữ liệu và framework có phạm vi riêng, thay đổi độc lập.',
    reviewQuestionRationale: 'Bộ câu hỏi bao quát identity của object, lựa chọn collection, độ dễ đọc, hợp đồng hàm và ranh giới lỗi bằng các tình huống áp dụng cho các ý cốt lõi.',
    coreIdeas: {
      'py.names': idea('Tên biến tham chiếu tới object', 'Biến Python là tên được gắn với object; phép gán gắn thêm tên chứ không tự sao chép object. Nếu object mutable, mọi alias đều có thể thay đổi cùng trạng thái. Cơ chế này giải thích nhiều bất ngờ liên quan tới list, giá trị mặc định và trạng thái dùng chung.', 'Hai tên cùng trỏ tới list', 'Cả hai tên tham chiếu cùng một list mutable nên sửa qua tên nào cũng thấy kết quả.', 'a lúc này là [1, 2].'),
      'py.collections': idea('Vai trò của collection dựng sẵn', 'List biểu diễn dãy có thứ tự và thay đổi được; tuple phù hợp với bộ giá trị ổn định; set biểu diễn thành viên duy nhất; dict ánh xạ khóa sang giá trị. Lựa chọn phù hợp làm rõ ý định và ảnh hưởng cách tra cứu, cập nhật.', 'Loại trùng nhưng giữ thứ tự', 'Set kiểm tra phần tử đã gặp, còn list giữ thứ tự xuất hiện đầu tiên.', 'Kết quả giữ lần xuất hiện đầu tiên trong Python hiện đại.'),
      'py.iteration': idea('Iteration và comprehension', 'Iteration lấy lần lượt các giá trị từ một đối tượng nên dùng được với sequence lẫn iterator lười. Comprehension gọn cho một phép biến đổi hoặc lọc đơn giản. Vòng lặp thông thường dễ đọc hơn khi có nhiều bước hoặc side effect.', 'Biến đổi danh sách', 'Comprehension ngắn gọn khi mỗi đầu ra được tạo từ một biểu thức rõ ràng.', 'Chỉ số không âm đóng góp vào kết quả.'),
      'py.functions': idea('Hàm và hợp đồng đối số', 'Hàm tạo ranh giới có thể dùng lại với tham số và giá trị trả về. Giá trị mặc định được tính một lần khi định nghĩa hàm, nên default mutable có thể làm các lần gọi dùng chung trạng thái. Type hint hỗ trợ người đọc và công cụ, nhưng tự nó không kiểm tra giá trị lúc chạy.', 'Tránh default mutable', 'Dùng None làm dấu hiệu rồi tạo collection mới cho mỗi lần gọi.', 'Mỗi lần gọi không truyền items bắt đầu bằng list mới.'),
      'py.errors': idea('Exception và module', 'Exception báo luồng điều khiển lỗi và nên được bắt tại nơi có thể khôi phục hoặc bổ sung ngữ cảnh. Module giúp đặt tên và dùng lại mã, nhưng câu lệnh ở cấp module có thể chạy ngay khi import. Vì vậy, hạn chế side effect lúc import.', 'Khôi phục lỗi có phạm vi hẹp', 'Chỉ xử lý trường hợp có thể khôi phục và để lỗi bất ngờ tiếp tục nổi lên.', 'Lỗi nêu ngữ cảnh nghiệp vụ và giữ lại nguyên nhân ban đầu.'),
    },
    reviewQuestions: questions([
      ['py.q1', 'Phép gán b = a có sao chép list Python không?', 'Không. Nó gắn b vào cùng object list mà a đang tham chiếu.', 'Sửa list qua một tên sẽ được nhìn thấy khi truy cập qua tên còn lại.'],
      ['py.q2', 'Collection nào biểu diễn tự nhiên tập hợp phần tử duy nhất?', 'Tập hợp set.', 'Set dùng membership để thể hiện tính duy nhất; list giữ thứ tự và cho phép trùng lặp.'],
      ['py.q3', 'Khi nào comprehension kém phù hợp hơn vòng lặp?', 'Khi quá trình có nhiều bước, nhiều nhánh hoặc side effect khiến biểu thức nén khó đọc.', 'Nên chọn cấu trúc giúp luồng xử lý và mục đích dễ theo dõi.'],
      ['py.q4', 'Vì sao đối số mặc định mutable có thể gây hành vi bất ngờ?', 'Giá trị mặc định được tạo một lần lúc định nghĩa hàm nên trạng thái có thể được giữ lại giữa nhiều lần gọi.', 'Nếu cần collection mới cho mỗi lần gọi, hãy tạo nó trong thân hàm.'],
      ['py.q5', 'Type hint Python có tự kiểm tra giá trị lúc chạy không?', 'Không. Type hint hỗ trợ đọc mã và phân tích tĩnh; cần logic runtime riêng để xác thực dữ liệu.', 'Dữ liệu bên ngoài vẫn phải được kiểm tra tại ranh giới nhận vào.'],
      ['py.q6', 'Nên bắt exception ở đâu?', 'Ở nơi có thể khôi phục, thêm ngữ cảnh hoặc chuyển thành lỗi phù hợp cho bên gọi.', 'Bắt rồi bỏ qua exception khiến lỗi khó phát hiện và chẩn đoán.'],
      ['py.q7', 'Khác biệt thực tế nào thường hữu ích khi chọn list hay tuple cho một record?', 'Tuple thường biểu diễn nhóm giá trị có cấu trúc ổn định; list phù hợp với dãy cần sửa đổi.', 'Cấu trúc dữ liệu nên thể hiện ý định về tính ổn định và khả năng cập nhật.'],
      ['py.q8', 'Vì sao nên tránh side effect đáng kể khi import module?', 'Import có thể xảy ra ở nhiều ngữ cảnh; side effect lúc đó gây I/O, sửa trạng thái hoặc khởi chạy công việc ngoài dự kiến.', 'Giữ import chủ yếu để khai báo và nạp dependency giúp hành vi chương trình dễ dự đoán hơn.'],
    ]),
  },
  'unit.typescript-fundamentals': {
    title: 'Nền tảng TypeScript',
    summary: 'Dùng hệ kiểu structural của TypeScript để mô hình hóa giá trị và ranh giới hàm, đồng thời hiểu kiểu bị xóa và dữ liệu runtime vẫn cần kiểm tra.',
    scope: 'Nền tảng thực hành cho ứng dụng TypeScript: suy luận kiểu, union, kiểu object và hàm, narrowing, generic, module và ranh giới giữa biên dịch với runtime.',
    inScope: ['Type inference, object structural, union và narrowing', 'Hàm, generic và ranh giới module', 'Dữ liệu bên ngoài chưa tin cậy và trách nhiệm kiểm tra runtime'],
    outOfScope: ['Nội bộ JavaScript engine', 'Framework frontend hoặc backend cụ thể', 'Tra cứu đầy đủ standard library và API'],
    outcomes: ['Đọc và viết kiểu structural hữu ích', 'Narrow union trước khi dùng trường riêng của từng biến thể', 'Dùng generic khi hành vi thực sự dùng lại giữa nhiều kiểu', 'Xác thực dữ liệu không tin cậy lúc chạy'],
    granularityRationale: 'Mô hình kiểu và module chung của TypeScript phục vụ cả ứng dụng trình duyệt lẫn máy chủ. Hook của framework, build pipeline và API runtime có phạm vi riêng, không phải các Unit nhỏ của ngôn ngữ.',
    reviewQuestionRationale: 'Câu hỏi chú trọng ranh giới tĩnh/runtime và cách suy luận về union/generic, những điểm dễ tạo cảm giác an toàn sai trong TypeScript.',
    coreIdeas: {
      'ts.structural': idea('Kiểu structural và suy luận kiểu', 'TypeScript kiểm tra các thành viên tương thích của giá trị thay vì bắt buộc khai báo cùng một tên kiểu. Inference suy ra nhiều kiểu từ biểu thức để giảm chú thích lặp lại. Kiểu mô tả cấu trúc chương trình mong đợi nhưng không tạo object hay bảo đảm dữ liệu runtime.', 'Tương thích theo cấu trúc', 'Giá trị có đủ trường mà tham số cần có thể được dùng dù khai báo thêm trường khác.', 'p tương thích với Point vì có x và y.'),
      'ts.unions': idea('Union và narrowing', 'Union mô tả một trong nhiều hình dạng giá trị có thể có. Kiểm tra tag phân biệt hoặc typeof giúp luồng điều khiển xác định biến thể hiện tại trước khi truy cập thành viên riêng của nó.', 'Union có tag phân biệt', 'Tag cho phép trình biên dịch thu hẹp từng nhánh một cách an toàn.', 'Kiểm tra ok phân tách nhánh thành công và lỗi.'),
      'ts.generics': idea('Generic và hợp đồng dùng lại', 'Generic tham số hóa kiểu của hàm hoặc cấu trúc dữ liệu nhưng vẫn giữ quan hệ giữa đầu vào và đầu ra. Chúng hữu ích khi cùng một mẫu cấu trúc thật sự lặp lại; trừu tượng generic quá mức khiến hợp đồng cục bộ khó hiểu.', 'Giữ kiểu đầu vào', 'Hàm identity generic trả về đúng kiểu của đối số truyền vào.', 'Kết quả giữ kiểu phần tử T.'),
      'ts.runtime': idea('Kiểu lúc biên dịch và dữ liệu runtime', 'Khai báo kiểu bị loại khỏi JavaScript được phát ra. Vì vậy dữ liệu từ JSON, network, storage hay người dùng cần được kiểm tra lúc chạy trước khi coi là kiểu đáng tin cậy. Ép kiểu chỉ thay đổi niềm tin của trình biên dịch, không thay đổi giá trị.', 'Bắt đầu từ unknown', 'Đọc dữ liệu bên ngoài thành unknown rồi kiểm tra hình dạng trước khi thu hẹp kiểu.', 'Chưa có cấu trúc miền nghiệp vụ đáng tin cậy nào được xác lập.'),
      'ts.modules': idea('Module và ranh giới API', 'Module tổ chức tên và dependency; kiểu được export tạo hợp đồng giữa các phần của chương trình. Đặt kiểu gần miền nghiệp vụ và tránh khai báo ambient quá rộng, vốn có thể hứa hẹn điều runtime không cung cấp.', 'Kết quả hàm tường minh', 'Kiểu trả về cho biết cả trường hợp có giá trị lẫn trường hợp không tìm thấy.', 'Bên gọi phải xử lý trường hợp không tìm thấy.'),
    },
    reviewQuestions: questions([
      ['ts.q1', 'Kiểu structural có nghĩa là gì?', 'Một giá trị tương thích nếu nó có các thành viên mà kiểu đích yêu cầu, dù tên kiểu khai báo khác nhau.', 'Việc tương thích dựa trên hình dạng giá trị thay vì danh tính khai báo.'],
      ['ts.q2', 'Tag trong discriminated union giúp trình biên dịch làm gì?', 'Narrow các nhánh để biết biến thể nào đang có và cho phép dùng các trường tương ứng.', 'Kiểm tra tag ở một nhánh làm kiểu của giá trị hẹp lại trong nhánh đó.'],
      ['ts.q3', 'value as User có xác thực dữ liệu nhận qua network không?', 'Không. Type assertion chỉ yêu cầu trình biên dịch tin kiểu đó; giá trị runtime không được kiểm tra.', 'Cần kiểm tra cấu trúc và giá trị bằng logic runtime trước khi dùng như User.'],
      ['ts.q4', 'Khi nào generic hữu ích?', 'Khi một hàm hoặc cấu trúc thật sự dùng được với nhiều kiểu và cần giữ quan hệ kiểu giữa đầu vào với đầu ra.', 'Generic giúp tái sử dụng mà không xóa mất thông tin kiểu có ích.'],
      ['ts.q5', 'Điều gì còn lại sau khi kiểu TypeScript bị xóa?', 'JavaScript cùng các giá trị và hành vi runtime của nó; khai báo kiểu không tự tạo validation.', 'Kiểu TypeScript chủ yếu hỗ trợ kiểm tra trước khi chạy.'],
      ['ts.q6', 'Ban đầu nên coi JSON từ dịch vụ bên ngoài là gì?', 'Dữ liệu chưa tin cậy, thường được nhận dưới dạng unknown rồi kiểm tra trước khi chuyển thành kiểu miền nghiệp vụ.', 'Không được giả định payload luôn đúng chỉ vì client đã khai báo một interface.'],
      ['ts.q7', 'Vì sao trừu tượng generic quá mức có thể gây hại?', 'Nó làm hợp đồng cụ thể khó đọc và tăng độ phức tạp mà không tạo khả năng dùng lại có ý nghĩa.', 'Mức trừu tượng nên phản ánh mẫu chung thật sự của mã.'],
      ['ts.q8', 'Kiểu được export từ module nên biểu diễn điều gì?', 'Hợp đồng miền nghiệp vụ mà các bên gọi cần dùng, phù hợp với giá trị và hành vi thực tế lúc chạy.', 'Kiểu công khai là một phần API; không nên hứa vượt quá bảo đảm của implementation.'],
    ]),
  },
  'unit.csharp-dotnet-fundamentals': {
    title: 'Nền tảng C# và .NET',
    summary: 'Hiểu kiểu, object, collection, exception, tác vụ bất đồng bộ trong C# và quan hệ giữa ngôn ngữ với runtime, thư viện .NET.',
    scope: 'Nền tảng lập trình gồm cấu trúc C# cốt lõi và nền tảng thực thi/thư viện .NET, không gắn với ASP.NET hay một loại host cụ thể.',
    inScope: ['Kiểu, record/class, nullability, phương thức và collection', 'Exception, giải phóng tài nguyên và khái niệm async/await', 'Vai trò của runtime và thư viện .NET'],
    outOfScope: ['Kiến trúc ứng dụng ASP.NET', 'Nội bộ CLR và tinh chỉnh hiệu năng nâng cao', 'Toàn bộ API của các framework và package'],
    outcomes: ['Mô hình hóa dữ liệu và hành vi bằng kiểu C#', 'Chọn collection và xử lý giá trị nullable có chủ đích', 'Giải thích cách phối hợp các tác vụ bất đồng bộ', 'Giải phóng tài nguyên do chương trình sở hữu một cách nhất quán'],
    granularityRationale: 'Unit ghép các kiến thức ngôn ngữ thiết yếu với phân biệt nền tảng mà lập trình viên C# cần hiểu; ASP.NET và chủ đề CLR chuyên sâu có mục tiêu riêng.',
    reviewQuestionRationale: 'Tám câu hỏi bao quát bảo đảm tĩnh so với runtime, quyền sở hữu tài nguyên, hành vi bất đồng bộ và mô hình miền dữ liệu thay vì kiểm tra thuộc lòng cú pháp.',
    coreIdeas: {
      'cs.types': idea('Kiểu C# và thiết kế object', 'C# kết hợp kiểu giá trị, kiểu tham chiếu, method và lớp/record để biểu diễn dữ liệu cùng hành vi. Hãy đặt bất biến tại ranh giới tạo và cập nhật object; dùng abstraction khi nó làm hợp đồng rõ hơn thay vì thêm tầng hình thức.', 'Record biểu diễn giá trị', 'Một record nhỏ có thể thể hiện dữ liệu bất biến và equality dựa trên giá trị.', 'Các record có trường cents bằng nhau được xem là bằng nhau.'),
      'cs.null': idea('Nullability và collection', 'Nullable reference annotations giúp trình biên dịch cảnh báo khả năng thiếu giá trị nhưng không tự xác thực JSON hay nguồn dữ liệu runtime. Chọn collection theo yêu cầu về thứ tự, tính duy nhất và lookup; xử lý null ở nơi ý nghĩa của nó được xác định.', 'Xác thực dữ liệu bên ngoài', 'Payload cần được kiểm tra lúc chạy trước khi dựa vào annotation nullable.', 'Annotation không từ chối dữ liệu null lúc runtime.'),
      'cs.async': idea('Tác vụ bất đồng bộ dựa trên Task', 'Task biểu diễn một thao tác có thể hoàn thành trong tương lai hoặc thất bại. await nối tiếp luồng xử lý mà không nhất thiết tạo thread mới; chờ I/O bất đồng bộ có thể nhường thread để làm việc khác. Cần truyền cancellation và quan sát exception.', 'Chờ I/O bất đồng bộ', 'Phương thức có thể chờ kết quả mà không chặn thread trong lúc I/O đang diễn ra.', 'await không nhất thiết tạo thread mới.'),
      'cs.resources': idea('Exception và quyền sở hữu tài nguyên', 'Exception cần được xử lý ở ranh giới có khả năng phản ứng; nếu không, hãy truyền tiếp với ngữ cảnh. Tài nguyên như stream hoặc connection có vòng đời cần đóng. C# biểu đạt phạm vi sở hữu bằng using để việc dispose vẫn xảy ra khi luồng thoát do lỗi.', 'Giới hạn vòng đời stream', 'Phạm vi using gọi Dispose khi kết thúc khối lệnh, kể cả khi có exception.', 'Tài nguyên được dispose khi luồng rời khỏi phạm vi.'),
      'cs.platform': idea('.NET là runtime và nền tảng thư viện', 'C# là một ngôn ngữ; .NET cung cấp runtime, thư viện nền tảng và công cụ để build, chạy chương trình. Một ứng dụng có thể dùng các ngôn ngữ khác trên cùng nền tảng .NET. API khả dụng còn phụ thuộc target framework và phiên bản.', 'Ngôn ngữ và nền tảng', 'Project C# chọn target framework .NET để xác định runtime và API nền tảng.', 'C# là ngôn ngữ; .NET cung cấp runtime và thư viện.'),
    },
    reviewQuestions: questions([
      ['cs.q1', 'Annotation nullable có từ chối JSON chứa null lúc chạy không?', 'Không. Annotation giúp trình biên dịch phát cảnh báo trong mã; payload cần được xác thực bằng logic runtime.', 'Dữ liệu được deserialize vẫn có thể vi phạm giả định về nullability.'],
      ['cs.q2', 'await có nhất thiết tạo một thread mới không?', 'Không. await nối tiếp luồng xử lý khi tác vụ hoàn thành và thường nhường thread trong lúc chờ I/O.', 'Bất đồng bộ và tạo thread mới là hai khái niệm khác nhau.'],
      ['cs.q3', 'Khi nào một phương thức nên bắt exception?', 'Khi nó có thể khôi phục, bổ sung ngữ cảnh có ích hoặc chuyển lỗi thành hợp đồng phù hợp với bên gọi.', 'Bắt lỗi chỉ để bỏ qua sẽ che khuất vấn đề.'],
      ['cs.q4', 'Một phạm vi using thể hiện điều gì?', 'Tài nguyên được sở hữu trong phạm vi đó và sẽ được dispose khi phạm vi kết thúc.', 'Quyền sở hữu rõ giúp dọn dẹp ổn định cả khi có lỗi.'],
      ['cs.q5', 'C# và .NET có quan hệ thế nào?', 'C# là ngôn ngữ lập trình; .NET là nền tảng gồm runtime, thư viện và công cụ mà chương trình C# có thể sử dụng.', 'Có thể dùng nhiều ngôn ngữ trên nền tảng .NET.'],
      ['cs.q6', 'Khi nào nên chọn collection có tính chất như set?', 'Khi cần biểu diễn thành viên duy nhất hoặc kiểm tra membership mà không muốn giá trị trùng lặp.', 'Set diễn đạt quy tắc duy nhất tốt hơn một danh sách thông thường.'],
      ['cs.q7', 'Cancellation trong phương thức async nên làm gì?', 'Truyền CancellationToken tới các thao tác có thể hủy và phản hồi khi bên gọi yêu cầu dừng.', 'Cancellation giúp giới hạn thời gian và tài nguyên cho công việc không còn cần thiết.'],
      ['cs.q8', 'Vì sao cần phân biệt value object với entity?', 'Value object được nhận diện qua giá trị; entity có identity ổn định xuyên suốt các lần thay đổi trạng thái.', 'Phân biệt này định hướng equality, cập nhật và cách tham chiếu trong mô hình miền.'],
    ]),
  },
  'unit.web-platform-fundamentals': {
    title: 'Nền tảng Web',
    summary: 'Hiểu cách tài liệu, CSS, hành vi trình duyệt, sự kiện, accessibility và request mạng kết hợp để tạo giao diện web.',
    scope: 'Nền tảng trình duyệt cho phát triển ứng dụng phía client, tập trung vào ngữ nghĩa tài liệu, bố cục CSS, DOM và event, accessibility cùng vòng đời request/render.',
    inScope: ['HTML ngữ nghĩa, form và tương tác có thể tiếp cận', 'Cascade, layout CSS và khả năng thích ứng', 'DOM event, thực thi trong trình duyệt và request/tài nguyên cơ bản'],
    outOfScope: ['Mô hình component của framework cụ thể', 'Cách trình duyệt được cài đặt bên trong', 'Hệ thống thiết kế trực quan nâng cao hoặc mọi thuộc tính CSS'],
    outcomes: ['Chọn phần tử HTML theo ý nghĩa và hành vi của chúng', 'Giải thích event propagation và thay đổi trạng thái', 'Điều chỉnh bố cục theo giới hạn viewport', 'Nhận biết ảnh hưởng accessibility và hiệu năng từ lựa chọn UI'],
    granularityRationale: 'Khái niệm nền tảng trình duyệt dùng chung giữa các framework frontend và giúp người học hiểu điều framework đang bao bọc. API framework và thực hành thiết kế chi tiết có phạm vi riêng.',
    reviewQuestionRationale: 'Câu hỏi tập trung vào hành vi trình duyệt và kết quả tương tác có thể tiếp cận, có thể áp dụng qua nhiều công nghệ.',
    coreIdeas: {
      'web.semantic': idea('Tài liệu và form có ngữ nghĩa', 'Phần tử HTML cung cấp cấu trúc và ý nghĩa để trình duyệt, công nghệ hỗ trợ và công cụ tìm kiếm diễn giải. Control gốc hỗ trợ bàn phím và form khi được dùng đúng. Một vùng chứa chung có thể click thường cần tự bổ sung nhiều hành vi, dễ thiếu sót.', 'Dùng control gốc', 'Button có focus và hành vi kích hoạt bằng bàn phím mà div được tạo kiểu không có sẵn.', 'Người dùng bàn phím có thể focus và kích hoạt control.'),
      'web.css': idea('Cascade và bố cục thích ứng', 'Quy tắc CSS tham gia cascade, kế thừa và specificity; flexbox hoặc grid diễn đạt quan hệ giữa các phần tử. Thiết kế responsive điều chỉnh theo không gian và nội dung hiện có, thay vì giả định viewport cố định.', 'Cột co giãn', 'Grid tạo bố cục hai cột thích ứng mà không cần cố định chiều rộng theo pixel.', 'Số cột tự thay đổi theo chiều rộng hiện có.'),
      'web.events': idea('DOM event và trạng thái trình duyệt', 'Tương tác người dùng tạo event đi qua DOM. Bubbling cho phép phần tử cha xử lý thao tác từ phần tử con; chỉ chặn propagation khi đó thật sự là hành vi mong muốn. Trạng thái giao diện nên theo nguồn dữ liệu chuẩn, tránh lưu thêm bản sao dễ lệch.', 'Xử lý hành động ở phần tử cha', 'Phần tử cha ổn định có thể đọc event target để xử lý thao tác từ nhiều phần tử con.', 'Một listener hỗ trợ cả các phần tử con hiện có và được thêm sau này.'),
      'web.a11y': idea('Accessibility là hành vi của nền tảng', 'Tương tác có thể tiếp cận phụ thuộc vào role, tên, thứ tự focus, thao tác bàn phím và thông báo trạng thái. Phần tử gốc thường có mặc định tốt. ARIA có thể làm rõ control tùy biến nhưng không biến phần tử trơ thành control hoàn chỉnh.', 'Gắn nhãn cho trường nhập', 'Label tạo tên lập trình được cho field và vùng click thuận tiện hơn.', 'Trường nhập có nhãn hiển thị và nhãn mà công nghệ hỗ trợ nhận biết.'),
      'web.lifecycle': idea('Render, tài nguyên và request', 'Trình duyệt phân tích tài liệu, tải tài nguyên phụ thuộc, chạy script, xử lý input và render cập nhật. Độ trễ mạng cùng công việc đồng bộ kéo dài ảnh hưởng độ phản hồi. UI nên phân biệt đang tải, thành công, không có dữ liệu và lỗi.', 'Trạng thái lỗi có lối phục hồi', 'Màn hình dựa trên request cần giữ cách phục hồi hiển thị được khi request thất bại.', 'Người dùng hiểu lỗi và có thể thử lại.'),
    },
    reviewQuestions: questions([
      ['web.q1', 'Vì sao nên dùng button gốc thay cho div có thể click?', 'Button có sẵn focus, kích hoạt bằng bàn phím và ngữ nghĩa của một control.', 'Div cần tự bổ sung semantics và hành vi tương tác, những phần dễ bị bỏ quên.'],
      ['web.q2', 'Bố cục responsive giải quyết vấn đề gì?', 'Điều chỉnh cách sắp xếp nội dung theo kích thước viewport và không gian khả dụng.', 'Bố cục thích ứng cần giữ khả năng đọc và thao tác trong nhiều ngữ cảnh.'],
      ['web.q3', 'Event bubbling có ích ở điểm nào?', 'Listener trên phần tử cha có thể xử lý event từ control con, thường giảm số listener cho danh sách động.', 'Delegation hữu ích khi phần tử cha có thể xác định chính xác target.'],
      ['web.q4', 'Thêm role ARIA có làm phần tử chung tự thao tác được đầy đủ bằng bàn phím không?', 'Không. Role công bố ngữ nghĩa nhưng không tự cài đặt focus, hành vi phím hay thay đổi trạng thái.', 'ARIA truyền đạt ý nghĩa; ứng dụng vẫn phải tạo hành vi tương tác.'],
      ['web.q5', 'Hãy nêu bốn trạng thái request hữu ích trong giao diện.', 'Đang tải, có dữ liệu/thành công, không có dữ liệu và lỗi.', 'Mỗi trạng thái giúp người dùng hiểu tiến trình và cách phục hồi.'],
      ['web.q6', 'Vì sao HTML ngữ nghĩa có ích ngoài các công cụ accessibility?', 'Nó cung cấp hành vi gốc nhất quán và cấu trúc rõ hơn cho người dùng, công cụ và người bảo trì.', 'Ngữ nghĩa giảm số hành vi tùy biến phải tự xây dựng.'],
      ['web.q7', 'Khi nào nên dừng event propagation?', 'Khi handler ở phần tử cha sẽ gây hành động ngoài ý muốn và ranh giới đó được chủ động xác định.', 'Dừng propagation tràn lan có thể phá composition và delegation.'],
      ['web.q8', 'CSS specificity quyết định điều gì?', 'Giúp xác định khai báo nào thắng khi có xung đột sau khi xét origin và importance của cascade.', 'Khi debug cần xét cascade và thứ tự nguồn, không chỉ độ phức tạp của selector.'],
    ]),
  },
  'unit.react-fundamentals': {
    title: 'Nền tảng React',
    summary: 'Xây dựng giao diện theo component bằng cách suy luận về props, state, render, effect, composition và tương tác.',
    scope: 'Nền tảng phát triển ứng dụng React theo mô hình component chính thức; tập trung vào quan hệ render và state thay vì liệt kê mọi Hook hoặc package hệ sinh thái.',
    inScope: ['Component, props và composition', 'Cập nhật state, render và identity trong danh sách', 'Effect để đồng bộ hệ thống bên ngoài và xử lý event'],
    outOfScope: ['Lựa chọn routing, framework fetch dữ liệu và thư viện quản lý state', 'Danh mục mọi Hook hoặc API', 'Nội bộ React và cách cài đặt reconciliation'],
    outcomes: ['Chia UI thành component có đầu vào rõ ràng', 'Mô hình hóa state thay đổi mà không lưu bản sao dư thừa', 'Phân biệt xử lý event với effect đồng bộ', 'Dùng key ổn định để giữ identity của phần tử danh sách'],
    granularityRationale: 'Component, state, identity và đồng bộ tạo thành một gói React nhập môn nhất quán. Routing và thư viện dữ liệu là lựa chọn độc lập; Hook được giải thích trong từng khái niệm thay vì tách thành node.',
    reviewQuestionRationale: 'Bộ câu hỏi bao quát hợp đồng component, tính đúng đắn của state, identity trong danh sách và ranh giới side effect; các ý này dùng lại được hơn việc học thuộc API.',
    coreIdeas: {
      'react.components': idea('Component, props và composition', 'Component mô tả UI từ đầu vào. Props đi từ cha xuống con; composition cho phép cha sắp xếp nội dung mà không phụ thuộc cách cài đặt bên trong của con. Mỗi component nên có trách nhiệm và hợp đồng ổn định.', 'Ghép component điều khiển', 'Cha cung cấp dữ liệu và hành vi, còn con phụ trách phần trình bày tập trung.', 'Giao diện được tạo từ giá trị name truyền qua prop.'),
      'react.state': idea('State và render', 'State biểu diễn thông tin thay đổi theo thời gian và ảnh hưởng đầu ra. Cập nhật state lên lịch render; sửa trực tiếp object hiện có không thông báo cho React về thay đổi. Tránh lưu state có thể suy ra từ props hoặc state hiện hữu.', 'Cập nhật dựa trên giá trị trước', 'Hàm cập nhật nhận state gần nhất khi giá trị mới phụ thuộc state trước đó.', 'Cập nhật kết hợp đúng với các lần cập nhật đang chờ.'),
      'react.identity': idea('Identity trong danh sách và state component', 'Key giúp React gắn phần tử được render với identity qua các lần thêm, xóa và sắp xếp lại. Dùng chỉ số mảng sẽ không an toàn khi vị trí đổi, vì state có thể gắn sang nhầm phần tử logic.', 'Key ổn định', 'Dùng ID bền vững từ dữ liệu nếu có.', 'Identity đi theo item thay vì vị trí hiện tại của nó.'),
      'react.effects': idea('Event và effect', 'Handler phản hồi một hành động cụ thể của người dùng; effect đồng bộ component đã render với hệ thống ngoài như subscription hoặc API trình duyệt. Effect cần dependency rõ và cleanup khi quá trình đồng bộ có vòng đời.', 'Dọn subscription', 'Cleanup hủy đăng ký được tạo bởi effect.', 'Subscription kết thúc khi component không còn cần đến nó.'),
      'react.forms': idea('State điều khiển tương tác', 'Component tương tác cần một nguồn chuẩn cho giá trị hiện tại và các chuyển đổi. Field được điều khiển lấy giá trị hiển thị từ state rồi báo thay đổi qua event; nhờ đó validation và UI phụ thuộc trở nên rõ ràng.', 'Field được điều khiển', 'Giá trị và change handler kết nối input với state của ứng dụng.', 'Field hiển thị giá trị email hiện tại trong state.'),
    },
    reviewQuestions: questions([
      ['react.q1', 'Prop của component là gì?', 'Đầu vào do component cha truyền vào để cấu hình đầu ra hoặc hành vi của component con.', 'Props diễn đạt hợp đồng từ cha xuống con.'],
      ['react.q2', 'Vì sao không nên sửa trực tiếp object state?', 'Việc sửa không tạo cập nhật state tường minh để React lên lịch render và có thể làm mờ giá trị trước/sau.', 'Hãy cập nhật qua setter bằng giá trị mới.'],
      ['react.q3', 'Khi nào key là chỉ số mảng có rủi ro?', 'Khi phần tử có thể được thêm, xóa hoặc sắp xếp lại, khiến state gắn nhầm với item logic.', 'Key ổn định đại diện identity của item qua các lần render.'],
      ['react.q4', 'Effect có nên xử lý mọi lần click button không?', 'Không. Hành động cụ thể thuộc event handler; effect đồng bộ hệ thống ngoài sau render.', 'Dùng effect cho logic event có thể tạo chu kỳ state không cần thiết.'],
      ['react.q5', 'Cleanup của effect nên làm gì?', 'Hoàn tác hoặc giải phóng việc đồng bộ với hệ thống ngoài mà effect đã thiết lập, chẳng hạn hủy subscription.', 'Cleanup giữ vòng đời tài nguyên khớp với thời gian component cần nó.'],
      ['react.q6', 'State dư thừa là gì?', 'State có thể tính từ props hoặc state khác và có nguy cơ trở nên không nhất quán.', 'Chỉ lưu các dữ kiện thay đổi độc lập; phần còn lại hãy suy ra.'],
      ['react.q7', 'Input được điều khiển dùng gì làm giá trị hiện tại?', 'State của ứng dụng được truyền qua prop value và cập nhật bằng event handler.', 'Một nguồn dữ liệu chuẩn giúp validation và UI phụ thuộc dễ dự đoán.'],
      ['react.q8', 'Composition giảm coupling như thế nào?', 'Cha có thể sắp xếp nội dung con qua props hoặc slot mà không phụ thuộc implementation bên trong.', 'Composition hỗ trợ hợp đồng component tập trung.'],
    ]),
  },
  'unit.nodejs-backend-fundamentals': {
    title: 'Nền tảng Backend Node.js',
    summary: 'Hiểu runtime Node.js, I/O bất đồng bộ, ranh giới module, trách nhiệm HTTP service và xử lý lỗi khi vận hành.',
    scope: 'Nền tảng ứng dụng phía máy chủ bằng Node.js, kết nối cách JavaScript chạy với I/O bất đồng bộ, ranh giới HTTP và vòng đời process mà không áp đặt framework.',
    inScope: ['Event loop và I/O bất đồng bộ ở mức ứng dụng', 'Module, cấu hình, lỗi và vòng đời process', 'Ranh giới HTTP request/response và giới hạn tài nguyên'],
    outOfScope: ['API framework cụ thể', 'Nội bộ V8 hoặc chi tiết từng phase của event loop', 'Cấp phát nền tảng production'],
    outcomes: ['Giải thích vì sao I/O không chặn hỗ trợ nhiều request đồng thời', 'Nhận biết công việc CPU blocking và tác vụ không giới hạn', 'Validate input và ánh xạ lỗi sang ngữ nghĩa HTTP', 'Quản lý cấu hình và shutdown có thể dự đoán'],
    granularityRationale: 'Runtime và ranh giới service kết hợp thành kiến thức cần cho backend Node.js. Framework, hệ thống lưu trữ và nền tảng triển khai là các phạm vi riêng.',
    reviewQuestionRationale: 'Câu hỏi nhấn vào ranh giới bất đồng bộ, validation và vòng đời có ý nghĩa khi vận hành; không kiểm tra trivia runtime.',
    coreIdeas: {
      'node.async': idea('I/O bất đồng bộ và event loop', 'Node.js xử lý nhiều thao tác đang chờ I/O mà không cần một thread riêng cho mỗi request. Callback JavaScript vẫn chạy trên event loop, nên tác vụ CPU đồng bộ kéo dài làm các callback khác chậm lại. Công việc nặng CPU cần chiến lược có giới hạn như worker thread hoặc job ngoài.', 'Không chặn xử lý request', 'Phép tính đồng bộ lớn làm chậm các request khác dùng chung event loop.', 'Process có thể xử lý việc sẵn sàng khác trong khi I/O đang chờ.'),
      'node.boundary': idea('Ranh giới HTTP và kiểm tra input', 'HTTP service chuyển request bên ngoài thành hành động miền dữ liệu rồi tạo response. Kiểm tra cấu trúc, kích thước và giá trị được phép tại ranh giới; ánh xạ kết quả nghiệp vụ dự kiến sang status phù hợp mà không lộ stack nội bộ.', 'Trả lỗi request rõ ràng', 'Input không hợp lệ là lỗi phía client, không nên bị biến thành lỗi server.', 'Response cho biết client cần sửa request.'),
      'node.lifecycle': idea('Vòng đời process và cấu hình', 'Service chạy như process với cấu hình theo môi trường, kiểm tra lúc khởi động và trách nhiệm lúc dừng. Validate cấu hình sớm; shutdown có kiểm soát sẽ ngừng nhận việc mới và đóng tài nguyên trong thời hạn giới hạn.', 'Ranh giới cấu hình', 'Phân tích và kiểm tra cấu hình cần thiết ngay lúc khởi động thay vì đợi tới khi request gặp lỗi.', 'Cấu hình triển khai sai được phát hiện trước khi nhận traffic.'),
      'node.errors': idea('Lỗi và quản lý tài nguyên', 'Lỗi cần giữ ngữ cảnh và tới được nơi có thể phản ứng. Promise rejection phải được quan sát; handler phân biệt lỗi dự kiến với defect bất ngờ. Stream và connection cần vòng đời tường minh, đồng thời phải chú ý backpressure.', 'Truyền lỗi kèm ngữ cảnh', 'Handler có thể bổ sung thao tác gây lỗi mà vẫn giữ nguyên nguyên nhân.', 'Bên gọi nhận được cả ngữ cảnh thao tác lẫn nguyên nhân.'),
      'node.modules': idea('Module và ranh giới service', 'Module tách trách nhiệm và làm dependency rõ ràng. Nên phân biệt parse transport, quyết định miền dữ liệu và thao tác lưu trữ để có thể kiểm thử hoặc thay đổi từng phần mà không dồn mọi logic vào handler.', 'Handler request nhỏ', 'Handler phân tích input transport rồi giao xử lý nghiệp vụ cho service.', 'Ranh giới service có thể được kiểm thử mà không cần chi tiết định dạng HTTP.'),
    },
    reviewQuestions: questions([
      ['node.q1', 'Vì sao công việc đồng bộ nặng CPU có thể gây hại cho Node.js service?', 'Nó chặn event loop chạy callback khác và làm chậm các request không liên quan.', 'I/O không chặn không khiến JavaScript CPU-bound tự động bất đồng bộ.'],
      ['node.q2', 'Nên kiểm tra input HTTP ở đâu?', 'Tại ranh giới bên ngoài, trước khi dữ liệu được tin cậy bởi thao tác nghiệp vụ.', 'Service cần từ chối dữ liệu sai cấu trúc hoặc quá lớn trước khi nó tác động trạng thái.'],
      ['node.q3', 'Service nên xử lý request sai dự kiến từ client thế nào?', 'Trả lỗi phía client rõ ràng và không tiết lộ chi tiết nội bộ.', 'Lỗi input không nên bị báo thành sự cố server.'],
      ['node.q4', 'Vì sao validate cấu hình khi khởi động?', 'Để phát hiện lỗi triển khai trước khi process bắt đầu phục vụ request.', 'Kiểm tra sớm giảm lỗi runtime khó truy nguyên.'],
      ['node.q5', 'Shutdown có kiểm soát nên làm gì?', 'Ngừng nhận việc mới, hoàn tất hoặc giới hạn thời gian việc đang chạy rồi giải phóng tài nguyên đã sở hữu.', 'Dừng process ngay có thể ngắt việc và bỏ sót dọn dẹp.'],
      ['node.q6', 'Backpressure là gì?', 'Cách để producer tôn trọng tốc độ consumer chậm hơn thay vì đệm dữ liệu vô hạn.', 'Luồng dữ liệu có giới hạn giúp bảo vệ bộ nhớ và dịch vụ downstream.'],
      ['node.q7', 'Vì sao nên phân biệt trách nhiệm transport và nghiệp vụ?', 'Để kiểm thử và dùng lại logic nghiệp vụ mà không gắn nó với cách định dạng HTTP response.', 'Ranh giới rõ giúp thay đổi cục bộ.'],
      ['node.q8', 'await có làm vòng lặp CPU trở thành bất đồng bộ không?', 'Không. Nó chỉ nhường luồng khi chờ thao tác bất đồng bộ đang pending; công việc CPU thông thường vẫn chạy đồng bộ.', 'Công việc CPU-bound cần chiến lược thực thi khác.'],
    ]),
  },
  'unit.http-api-fundamentals': {
    title: 'HTTP và API',
    summary: 'Thiết kế và sử dụng HTTP API theo tài nguyên bằng cách hiểu method, status code, representation, safety, idempotency và hợp đồng lỗi.',
    scope: 'Nền tảng giao thức và hợp đồng cho API ứng dụng theo ngữ nghĩa HTTP và thiết kế hướng tài nguyên. Phạm vi không gắn với framework hay tiêu chuẩn quản trị API hoàn chỉnh.',
    inScope: ['Method, status code, header, representation và content negotiation cơ bản', 'Safety, idempotency và retry', 'Validation, lỗi, ranh giới authentication và tương thích'],
    outOfScope: ['Cài đặt đầy đủ OAuth/OIDC', 'Thiết kế GraphQL hoặc RPC', 'Cấu hình gateway của một nhà cung cấp'],
    outcomes: ['Chọn ngữ nghĩa method và status phù hợp với thao tác', 'Giải thích tính safe và idempotent khi retry', 'Thiết kế hợp đồng lỗi và representation ổn định', 'Nhận biết vấn đề versioning và tương thích'],
    granularityRationale: 'Ngữ nghĩa HTTP và quyết định hợp đồng API cần thiết cho cả bên cung cấp lẫn sử dụng. Thiết kế endpoint cụ thể và annotation framework là nội dung ứng dụng, không phải gói tri thức riêng.',
    reviewQuestionRationale: 'Câu hỏi đánh giá cách áp dụng ngữ nghĩa và suy luận phục hồi, nhất là hành vi retry cùng hợp đồng status/lỗi.',
    coreIdeas: {
      'http.methods': idea('Method và thao tác tài nguyên', 'HTTP method truyền đạt ngữ nghĩa dự định. GET là safe, không yêu cầu đổi trạng thái; PUT thường thay representation của đích và có tính idempotent; POST thường yêu cầu xử lý hoặc tạo mới nhưng không tự idempotent. Hành vi ứng dụng cần tuân theo ngữ nghĩa đã công bố.', 'Cập nhật có thể retry', 'Client có thể gửi lại yêu cầu thay thế idempotent khi mất kết nối mà không chủ ý tạo hiệu ứng lặp.', 'Các request tương đương nhiều lần vẫn để tài nguyên ở cùng trạng thái đích.'),
      'http.status': idea('Status code và ý nghĩa response', 'Status code tóm tắt kết quả tại ranh giới giao thức: thành công, chuyển hướng, lỗi phía client hay server. Chọn mã giúp bên gọi quyết định bước tiếp theo; body có thể thêm chi tiết nghiệp vụ nhưng không nên mâu thuẫn với status.', 'Request không qua validation', 'Input sai cấu trúc hoặc ngữ nghĩa thường cần response lỗi client kèm chi tiết trường có thể sửa.', 'Client có thể chỉnh request.'),
      'http.idempotency': idea('Retry và idempotency', 'Idempotency nghĩa là lặp lại cùng request có hiệu ứng dự định giống thực hiện một lần. Điều này giúp retry an toàn khi kết quả mạng chưa rõ. Với thao tác như tạo thanh toán, idempotency key và chống trùng ở server giúp ngăn tạo hiệu ứng hai lần.', 'Tạo thao tác có key', 'Client retry với cùng key; server trả kết quả cũ thay vì tạo thêm thao tác.', 'Server phải lưu và giới hạn phạm vi key một cách an toàn.'),
      'http.representations': idea('Representation và content negotiation', 'Tài nguyên được trao đổi qua representation, thường là JSON. Header mô tả media type, caching và điều kiện request. Representation là một phần hợp đồng API: ý nghĩa field, khả năng null, thứ tự và tương thích đều ảnh hưởng client.', 'Khai báo media type', 'Content type cho bên nhận biết cách diễn giải body.', 'Body response là representation JSON.'),
      'http.errors': idea('Hợp đồng lỗi và tương thích', 'Lỗi cần cho biết nên sửa input, xác thực, thử lại sau hay báo sự cố server. Mã máy đọc ổn định và chi tiết an toàn giúp client xử lý; không để lộ stack trace hay dữ liệu nội bộ. Thay đổi bổ sung vẫn có thể phá client nếu họ giả định enum đóng hoặc schema chặt.', 'Lỗi có cấu trúc', 'Mã ổn định giúp client rẽ nhánh mà không phân tích văn xuôi.', 'Message có thể đổi trong khi code giữ ổn định.'),
    },
    reviewQuestions: questions([
      ['http.q1', 'Thuộc tính nào làm request có tính idempotent?', 'Lặp lại cùng request tạo hiệu ứng dự định giống như chỉ thực hiện một lần.', 'Tính chất này hỗ trợ retry an toàn hơn khi chưa rõ server đã nhận request hay chưa.'],
      ['http.q2', 'Mọi request POST có idempotent không?', 'Không. Ngữ nghĩa POST không bảo đảm idempotency; API phải định nghĩa cơ chế chống trùng nếu cần retry an toàn.', 'Không được mặc định retry trên mạng là vô hại.'],
      ['http.q3', 'Status 4xx thường báo hiệu điều gì?', 'Request hoặc ngữ cảnh phía client có vấn đề mà client có thể cần sửa.', 'Ngữ nghĩa status giúp client chọn cách phục hồi.'],
      ['http.q4', 'Vì sao response API cần mã lỗi ổn định để máy đọc?', 'Client có thể ra quyết định đáng tin cậy mà không phải phân tích message dành cho con người.', 'Message có thể được dịch hoặc chỉnh sửa độc lập.'],
      ['http.q5', 'Content-Type mô tả điều gì?', 'Media type của representation trong message body.', 'Bên nhận dùng nó để diễn giải body đúng cách.'],
      ['http.q6', 'Vì sao GET nên tránh làm thay đổi trạng thái ứng dụng?', 'GET được định nghĩa là safe để client, crawler, cache và prefetch có thể lấy representation mà không chủ định mutation.', 'Side effect làm thao tác lấy dữ liệu thông thường trở nên nguy hiểm.'],
      ['http.q7', 'Điều gì ngăn thao tác tạo bị lặp khi client retry sau timeout?', 'Cơ chế idempotency do server thực thi, thường dùng key được lưu theo phạm vi thao tác.', 'Server có thể đã xử lý xong dù response bị mất trên mạng.'],
      ['http.q8', 'Thêm field response có thể phá client không?', 'Có. Client có thể áp schema nghiêm ngặt hoặc giả định tập giá trị đóng.', 'Tương thích phụ thuộc cách consumer hoạt động, không chỉ vào việc thay đổi có tính bổ sung.'],
    ]),
  },
  'unit.sql': {
    title: 'SQL',
    summary: 'Truy vấn và cập nhật dữ liệu quan hệ bằng join, lọc, tổng hợp, constraint và transaction; suy luận tường minh về NULL và hình dạng kết quả.',
    scope: 'Nền tảng truy vấn quan hệ và transaction cho lập trình viên ứng dụng cùng người làm dữ liệu. Các khái niệm dùng chung được ưu tiên; hành vi riêng của PostgreSQL được ghi rõ khi cần.',
    inScope: ['Table, khóa, constraint, lọc, join và tổng hợp', 'NULL và logic ba trị', 'DML, transaction cơ bản và index như khái niệm lập kế hoạch truy vấn'],
    outOfScope: ['Quản trị database và sao lưu', 'Kiến trúc database phân tán', 'Toàn bộ cú pháp theo dialect hoặc tối ưu truy vấn chuyên sâu'],
    outcomes: ['Viết join mà vẫn giữ đúng tập hàng dự định', 'Tổng hợp dữ liệu ở grain phù hợp', 'Dự đoán ảnh hưởng của NULL trong predicate và aggregate', 'Giải thích cách transaction và constraint bảo vệ bất biến'],
    granularityRationale: 'Truy vấn quan hệ, NULL, aggregation, constraint và transaction tạo thành một gói SQL dùng chung giữa các vai trò. Quản trị, hệ phân tán và tối ưu chuyên sâu có mục tiêu riêng.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra giữ hàng sau join, hành vi NULL, grain tổng hợp, constraint và atomicity; không biến nội dung thành danh sách cú pháp dialect.',
    coreIdeas: {
      'sql.relational': idea('Quan hệ, khóa và constraint', 'Mô hình quan hệ xem dữ liệu như tập hợp, nhưng kết quả truy vấn SQL thông thường có thể chứa hàng trùng nếu không dùng DISTINCT. UNIQUE ngăn giá trị khóa lưu trùng nhưng không tự loại bản ghi trùng tùy ý khỏi kết quả truy vấn. Foreign key biểu diễn tham chiếu; constraint bảo vệ bất biến trước mọi luồng ghi.', 'Bảo đảm duy nhất', 'Unique constraint ngăn khóa bị trùng ngay cả khi nhiều writer ghi đồng thời.', 'Database từ chối giá trị trùng với khóa đã có.'),
      'sql.query': idea('Lọc và join', 'Truy vấn biến đổi quan hệ thành kết quả. Join ghép hàng theo predicate; outer join giữ hàng không khớp với các trường phía còn lại là NULL. Vị trí predicate quan trọng: lọc phía nullable trong WHERE có thể loại chính các hàng LEFT JOIN cần giữ.', 'Giữ khách hàng chưa có đơn trả tiền', 'Đặt điều kiện lọc bảng được join trong ON để khách hàng không có đơn phù hợp vẫn còn trong kết quả.', 'Khách hàng không có đơn trả tiền vẫn xuất hiện với số đếm bằng không.'),
      'sql.null': idea('NULL và logic ba trị', 'NULL biểu diễn thông tin thiếu hoặc chưa biết, không phải giá trị để so sánh bằng thông thường. So sánh có NULL cho kết quả unknown; dùng IS NULL để kiểm tra thiếu. WHERE chỉ giữ predicate true nên hàng có kết quả unknown bị loại. COALESCE cung cấp giá trị thay thế có chủ đích.', 'Kiểm tra giá trị vắng mặt', 'So sánh bằng với NULL không kiểm tra trường hợp thiếu dữ liệu.', 'Predicate khớp các hàng không có thời điểm giao hàng.'),
      'sql.aggregate': idea('GROUP BY và tổng hợp', 'Aggregate tóm tắt hàng; GROUP BY xác định grain của từng hàng kết quả. Join trước khi tổng hợp có thể nhân số hàng, vì vậy cần kiểm tra cardinality và nhóm ở cấp entity dự định. COUNT(column) bỏ qua NULL, còn COUNT(*) đếm hàng.', 'Đếm sau join', 'Đếm ID của phía được join thay vì mọi hàng cha được giữ lại.', 'Hàng LEFT JOIN không khớp đóng góp số không vào COUNT này.'),
      'sql.transactions': idea('Transaction và thay đổi nguyên tử', 'Transaction gom nhiều câu lệnh thành một đơn vị commit hoặc rollback cùng nhau. Isolation quyết định các transaction đồng thời nhìn thấy nhau thế nào; constraint và mức khóa/isolation phù hợp bảo vệ bất biến trong điều kiện race. Transaction tự nó không thay thế một bất biến nghiệp vụ được xác định đúng.', 'Chuyển tiền nguyên tử', 'Ghi nợ và ghi có cần nằm cùng transaction để không chỉ một bên được commit.', 'Hai cập nhật cùng commit hoặc cùng có thể rollback.'),
    },
    reviewQuestions: questions([
      ['sql.q1', 'Vì sao predicate WHERE trên phía nullable của LEFT JOIN có thể loại hàng trái không khớp?', 'Các cột không khớp là NULL, predicate thành unknown và WHERE chỉ giữ kết quả true.', 'Muốn giữ hàng cha không khớp đồng thời lọc hàng bên phải, đặt điều kiện trong predicate join khi phù hợp.'],
      ['sql.q2', 'Làm sao kiểm tra một cột đang thiếu giá trị?', 'Dùng IS NULL.', 'So sánh bằng với NULL không cho kết quả true.'],
      ['sql.q3', 'GROUP BY xác định điều gì?', 'Grain của mỗi hàng kết quả tổng hợp.', 'Chọn cột nhóm để khớp entity hoặc nhóm đang cần tóm tắt.'],
      ['sql.q4', 'COUNT(*) khác COUNT(column) ở điểm nào?', 'COUNT(*) đếm hàng; COUNT(column) bỏ qua giá trị NULL.', 'NULL có thể làm thay đổi kết quả aggregate.', ['COUNT(*) đếm hàng; COUNT(column) bỏ qua NULL.', 'Hai cách đếm giống hệt nhau.', 'COUNT(column) đếm cả giá trị NULL.']],
      ['sql.q5', 'Vì sao join hai quan hệ một-nhiều trước aggregation có thể làm tổng bị phóng đại?', 'Mỗi tổ hợp hàng con khớp có thể nhân số hàng trước khi aggregate chạy.', 'Kiểm tra cardinality join và tổng hợp ở grain dự định.'],
      ['sql.q6', 'Foreign key bảo vệ điều gì?', 'Hàng được tham chiếu phải tồn tại theo quan hệ đã khai báo.', 'Database giữ referential integrity cho mọi luồng ghi.'],
      ['sql.q7', 'Vì sao chuyển số dư giữa hai tài khoản cần cùng transaction?', 'Để bảo đảm cả hai cập nhật cùng thành công hoặc không cập nhật nào được commit.', 'Atomicity bảo vệ bất biến gồm nhiều câu lệnh.'],
      ['sql.q8', 'Transaction tự nó có ngăn mọi vi phạm bất biến khi chạy đồng thời không?', 'Không. Isolation level, constraint, locking và logic transaction phải phù hợp với bất biến.', 'Tính đúng đắn đồng thời phụ thuộc ngữ nghĩa database và thao tác được chọn.'],
    ]),
  },
  'unit.data-modeling-fundamentals': {
    title: 'Nền tảng Mô hình hóa Dữ liệu',
    summary: 'Chuyển quy tắc miền nghiệp vụ thành cấu trúc dữ liệu bền vững bằng entity, quan hệ, khóa, chuẩn hóa, constraint và denormalization có chủ đích.',
    scope: 'Nền tảng trung lập công nghệ để mô hình hóa dữ liệu ứng dụng và phân tích, tập trung vào ý nghĩa, identity, quan hệ và tính toàn vẹn trước chi tiết schema theo nhà cung cấp.',
    inScope: ['Entity, thuộc tính, định danh, cardinality và constraint', 'Normalization và các anomaly khi cập nhật', 'Đánh đổi của denormalization và nhận thức về thay đổi schema'],
    outOfScope: ['Khóa học cú pháp SQL đầy đủ', 'Mẫu mô hình dữ liệu phân tán như sharding', 'Tinh chỉnh lưu trữ vật lý riêng theo nhà cung cấp'],
    outcomes: ['Suy ra entity và quan hệ từ quy tắc nghiệp vụ', 'Chọn khóa và cardinality có chủ đích', 'Nhận diện các anomaly thường gặp khi cập nhật', 'Giải thích khi nào có thể cân nhắc denormalization'],
    granularityRationale: 'Mô hình hóa là năng lực thiết kế có thể tái sử dụng, khác với việc viết cú pháp SQL. Lộ trình từ identity và cardinality tới integrity cùng đánh đổi có mục tiêu thống nhất cho ứng dụng và phân tích.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra quyết định mô hình hóa và chi phí của lựa chọn thay thế, không kiểm tra thuộc lòng tên các dạng chuẩn hóa.',
    coreIdeas: {
      'dm.entities': idea('Entity và identity', 'Mô hình cần phân biệt dữ kiện của một entity với dữ kiện của quan hệ. Identity ổn định giúp tham chiếu vẫn đúng khi thuộc tính mô tả thay đổi. Khóa tự nhiên có ý nghĩa nhưng có thể đổi hoặc tái sử dụng; khóa thay thế làm identity gọn hơn nhưng vẫn cần constraint cho tính duy nhất nghiệp vụ.', 'Identity nội bộ ổn định', 'ID nội bộ có thể không đổi dù địa chỉ email được cập nhật.', 'Identity và thuộc tính liên hệ có thể thay đổi đảm nhiệm hai vai trò riêng.'),
      'dm.relationships': idea('Cardinality và tính toàn vẹn', 'Quan hệ biểu đạt bản ghi nào có thể liên kết và số lượng ra sao. Trong quan hệ một-nhiều, foreign key thường nằm ở phía nhiều; quan hệ nhiều-nhiều cần cấu trúc liên kết khi bản thân quan hệ có thuộc tính hoặc cần constraint.', 'Quan hệ ghi danh', 'Liên kết học viên-khóa học có thể lưu ngày ghi danh và trạng thái.', 'Bản ghi liên kết là một dữ kiện có thuộc tính riêng.'),
      'dm.normalization': idea('Normalization và anomaly', 'Normalization tách các dữ kiện theo dependency để giảm cập nhật lặp và mâu thuẫn. Lưu địa chỉ phòng ban trên từng hàng nhân viên tạo anomaly khi địa chỉ đổi. Chuẩn hóa hỗ trợ integrity nhưng vẫn cần xét nhu cầu truy vấn và quyền sở hữu dữ kiện.', 'Tách dữ kiện ổn định', 'Lưu địa chỉ một lần cùng phòng ban và tham chiếu phòng ban từ nhân viên.', 'Địa chỉ chỉ có một vị trí làm nguồn dữ liệu chuẩn.'),
      'dm.constraints': idea('Constraint là quy tắc có thể thực thi', 'NOT NULL, UNIQUE, CHECK và foreign key giúp database thực thi quy tắc gần nơi dữ liệu được lưu. Chúng bổ sung cho validation ở ứng dụng vì nhiều writer hoặc race condition có thể vượt qua một lần kiểm tra ở client.', 'Số lượng không âm', 'Bất biến được lưu giữ từ chối giá trị âm từ mọi writer.', 'Database chặn trạng thái được lưu không hợp lệ.'),
      'dm.tradeoffs': idea('Denormalization và tiến hóa schema', 'Denormalization nhân bản hoặc tính trước dữ liệu để tăng tốc một kiểu truy cập đã đo được, nhưng kéo theo trách nhiệm về độ mới và sửa chữa. Schema cần thay đổi mà vẫn giữ ý nghĩa cho dữ liệu và caller hiện hữu; thuận tiện lưu trữ không phải lý do để xóa khác biệt nghiệp vụ.', 'Read model dẫn xuất', 'Bảng tổng hợp có thể tăng tốc dashboard đã được đo nếu quy tắc cập nhật và tạo lại rõ ràng.', 'Cần xác định nguồn chuẩn và tiến trình làm mới dữ liệu.'),
    },
    reviewQuestions: questions([
      ['dm.q1', 'Update anomaly là gì?', 'Một dữ kiện bị lặp ở nhiều hàng nên khi thay đổi phải cập nhật nhiều nơi, dễ tạo giá trị không nhất quán.', 'Normalization giảm việc biểu diễn lặp cùng một dữ kiện.'],
      ['dm.q2', 'Foreign key thường đặt ở đâu trong quan hệ một-nhiều?', 'Ở phía nhiều, tham chiếu tới định danh phía một.', 'Mỗi hàng con lưu thông tin nó thuộc về hàng cha nào.'],
      ['dm.q3', 'Vì sao email có thể là khóa định danh lâu dài kém phù hợp?', 'Email có thể đổi, được tái sử dụng hoặc chịu quy tắc chuẩn hóa khác theo thời gian.', 'Identity nên bền vững hơn thuộc tính liên hệ có thể thay đổi.'],
      ['dm.q4', 'Vì sao constraint vẫn có ích khi API đã validate input?', 'Vì constraint bảo vệ dữ liệu trước mọi writer, bao gồm luồng khác và các lần ghi đồng thời.', 'Validation phía API không phải ranh giới duy nhất của database.'],
      ['dm.q5', 'Denormalization tạo thêm chi phí nào?', 'Phải giữ các bản sao hoặc dữ liệu tính sẵn đồng bộ, có cơ chế làm mới và sửa sai.', 'Tăng tốc đọc thường đổi lấy trách nhiệm cập nhật nhất quán.'],
      ['dm.q6', 'Khi nào quan hệ nhiều-nhiều nên trở thành bảng liên kết tường minh?', 'Khi quan hệ có thuộc tính riêng, cần constraint hoặc cần được quản lý như một sự kiện/domain fact.', 'Bảng liên kết làm rõ dữ liệu thuộc về chính mối quan hệ.'],
      ['dm.q7', 'CHECK constraint nên làm gì?', 'Thực thi một điều kiện đúng/sai trên giá trị được lưu, chẳng hạn số lượng không âm.', 'Quy tắc tại database bảo vệ dữ liệu từ mọi luồng ghi.'],
      ['dm.q8', 'Normalization có nghĩa mọi query đều phải join tất cả bảng không?', 'Không. Query chỉ truy cập các dữ kiện cần thiết; normalization tổ chức nguồn dữ liệu nhất quán.', 'Thiết kế schema và hình dạng truy vấn là hai quyết định liên quan nhưng không đồng nhất.'],
    ]),
  },
  'unit.software-testing': {
    title: 'Nền tảng Kiểm thử Phần mềm',
    summary: 'Thiết kế kiểm thử có ích để thu thập bằng chứng về hành vi qua phạm vi phù hợp, ranh giới, dữ liệu thử, assertion và vòng phản hồi.',
    scope: 'Nền tảng trung lập ngôn ngữ cho kiểm thử hành vi phần mềm, gồm cấp độ test, cách ly, fixture, assertion, test double, ranh giới tích hợp và bảo trì.',
    inScope: ['Mục đích kiểm thử, rủi ro và chọn phạm vi', 'Assertion, fixture, cách ly và test double', 'Bằng chứng tích hợp/end-to-end, flaky test và giới hạn coverage'],
    outOfScope: ['API của framework test cụ thể', 'Kiểm chứng hình thức và hệ chứng minh', 'Phương pháp kiểm thử tải/hiệu năng chuyên sâu'],
    outcomes: ['Viết test phân biệt được hành vi đúng và sai', 'Chọn ranh giới test hẹp nhất vẫn hữu ích', 'Dùng double mà không che hành vi đang kiểm tra', 'Giải thích test đạt không chứng minh được điều gì'],
    granularityRationale: 'Chiến lược kiểm thử và cách diễn giải bằng chứng dùng lại được giữa ngôn ngữ và vai trò. Assertion hay API framework riêng lẻ là nội dung bên trong năng lực chung này.',
    reviewQuestionRationale: 'Câu hỏi tập trung vào cách hiểu độ tin cậy và chọn ranh giới, tránh biến nội dung thành checklist thuật ngữ.',
    coreIdeas: {
      'test.behavior': idea('Test là ví dụ thực thi của hành vi', 'Một test tốt nêu điều kiện, hành động và kết quả quan sát được theo ngôn ngữ của hành vi cần giữ. Assertion có ích khi thất bại chỉ ra khác biệt có ý nghĩa; kiểm tra quá nhiều chi tiết triển khai làm test dễ vỡ khi cấu trúc nội bộ đổi.', 'Kiểm tra hành vi thấy được', 'Test gọi thao tác công khai rồi kiểm tra kết quả hoặc thay đổi mà bên gọi quan tâm.', 'Test thất bại khi hợp đồng quan sát được không còn đúng.'),
      'test.scope': idea('Phạm vi test và mức tin cậy', 'Test đơn vị nhanh cô lập quy tắc nhỏ; test tích hợp kiểm tra ranh giới thật giữa thành phần; end-to-end xác nhận một hành trình qua hệ thống. Mỗi mức có chi phí và loại lỗi phát hiện khác nhau, nên chọn theo rủi ro chứ không theo tỷ lệ cố định.', 'Chọn mức test theo ranh giới', 'Dùng test tích hợp khi rủi ro nằm ở hợp đồng giữa hai thành phần.', 'Test xác nhận các thành phần phối hợp qua ranh giới thật.'),
      'test.isolation': idea('Fixture, cách ly và tính xác định', 'Fixture cung cấp trạng thái cần thiết cho test. Trạng thái dùng chung có thể khiến thứ tự chạy ảnh hưởng kết quả; thời gian, random và mạng cũng tạo nguồn không xác định. Hãy cô lập dữ liệu và làm các phụ thuộc này tường minh.', 'Dữ liệu test riêng', 'Mỗi test tạo hoặc nhận diện dữ liệu riêng rồi dọn dẹp sau khi hoàn thành.', 'Kết quả không phụ thuộc test nào chạy trước.'),
      'test.doubles': idea('Test double và ranh giới thật', 'Stub, fake và mock thay thế dependency để điều khiển phản hồi hoặc quan sát tương tác. Quá nhiều mock có thể kiểm tra cách cài đặt thay vì hành vi và bỏ sót lỗi ở dependency thật. Dùng double tại ranh giới khó kiểm soát; giữ một số test xác minh tích hợp thật.', 'Fake ở ranh giới ngoài', 'Fake nhỏ cho phép test quy tắc nghiệp vụ mà không gọi dịch vụ ngoài.', 'Test nhanh nhưng vẫn cần test khác xác nhận tích hợp thật.'),
      'test.limits': idea('Coverage, flaky test và giới hạn bằng chứng', 'Coverage đo phần mã được chạy chứ không đo chất lượng assertion hay mọi trạng thái đã kiểm tra. Test chập chờn làm giảm niềm tin và khiến nhóm quen bỏ qua tín hiệu. Mỗi test chỉ cung cấp bằng chứng trong phạm vi đầu vào, môi trường và thuộc tính nó kiểm tra.', 'Đọc coverage đúng cách', 'Đối chiếu coverage với rủi ro và assertion để tìm phần hành vi chưa được kiểm tra.', 'Coverage cao tự nó không chứng minh chương trình đúng.'),
    },
    reviewQuestions: questions([
      ['test.q1', 'Điều gì làm assertion có ích?', 'Nó kiểm tra một kết quả có ý nghĩa để phân biệt hành vi đúng với hành vi sai.', 'Assertion nên làm thất bại dễ hiểu và gắn với hợp đồng.'],
      ['test.q2', 'Một unit test đạt chứng minh điều gì?', 'Chỉ bằng chứng rằng phần được gọi cho đầu vào và môi trường test đó đã cho kết quả được kiểm tra.', 'Một test đơn lẻ không chứng minh toàn bộ hành vi production.'],
      ['test.q3', 'Một rủi ro của việc mock quá mức là gì?', 'Test có thể khẳng định chi tiết implementation trong khi không kiểm tra hành vi hoặc tích hợp thật.', 'Mock mọi dependency có thể che lỗi ở ranh giới hệ thống.'],
      ['test.q4', 'Vì sao test nên tránh setup mutable dùng chung?', 'Một test có thể để lại trạng thái làm thay đổi kết quả của test khác.', 'Cách ly giúp kết quả ít phụ thuộc thứ tự chạy.'],
      ['test.q5', 'Coverage dòng mã 100% có chứng minh tính đúng đắn không?', 'Không. Mã có thể được chạy mà không có assertion đủ mạnh cho kết quả.', 'Coverage là tín hiệu về phạm vi chạy, không phải bằng chứng hoàn chỉnh về correctness.'],
      ['test.q6', 'Khi nào test tích hợp có ích?', 'Khi muốn kiểm tra contract và phối hợp giữa các thành phần tại ranh giới thật.', 'Unit test không bao phủ lỗi cấu hình hay tương tác giữa dependency.'],
      ['test.q7', 'Câu hỏi nào giúp nhận ra test yếu?', 'Nếu hành vi sai thì test này có thất bại với thông báo đủ rõ không?', 'Một test không thể phát hiện sai lệch đang quan tâm không tạo bằng chứng hữu ích.'],
      ['test.q8', 'Test flaky gây ảnh hưởng gì cho nhóm?', 'Làm giảm niềm tin vào tín hiệu, lãng phí thời gian điều tra và khiến lỗi thật dễ bị bỏ qua.', 'Ổn định là một phần của giá trị mà test suite cung cấp.'],
    ]),
  },
  'unit.software-security-fundamentals': {
    title: 'Nền tảng An toàn Phần mềm',
    summary: 'Nhận diện rủi ro ứng dụng và áp dụng trust boundary, least privilege, xử lý dữ liệu an toàn cùng phòng thủ nhiều lớp.',
    scope: 'Nền tảng bảo mật ứng dụng đa stack, tập trung vào suy nghĩ theo threat, ranh giới input/output, authorization, quản lý secret và rủi ro dependency.',
    inScope: ['Threat modeling và trust boundary', 'Injection, phân biệt authentication với authorization và least privilege', 'Secret, lỗi an toàn và nhận thức về dependency/cập nhật'],
    outOfScope: ['Luyện thi chứng chỉ penetration testing', 'Thiết kế thuật toán mật mã', 'Kiến trúc bảo mật cloud đầy đủ'],
    outcomes: ['Xác định tài sản, tác nhân và trust boundary', 'Giải thích vì sao validation và output encoding giải quyết hai vấn đề khác nhau', 'Kiểm tra quyền tại ranh giới tài nguyên', 'Giảm tác động bằng least privilege và vận hành an toàn'],
    granularityRationale: 'Trust, identity, xử lý dữ liệu và least privilege dùng chung cho các vai trò ứng dụng. Mật mã, penetration testing và kiến trúc cloud cần phạm vi riêng.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra quyết định ở ranh giới và suy luận rủi ro thay vì yêu cầu nhắc lại danh sách rủi ro theo nhà cung cấp.',
    coreIdeas: {
      'sec.threat': idea('Threat và trust boundary', 'Threat modeling xác định tài sản cần bảo vệ, tác nhân, đường dữ liệu và nơi mức tin cậy thay đổi. Bắt đầu từ luồng thực tế và hậu quả của lạm dụng giúp ưu tiên kiểm soát. Danh sách rủi ro chung chỉ hỗ trợ khám phá, không thay thế bối cảnh của hệ thống.', 'Theo dõi dữ liệu không tin cậy', 'Vẽ nguồn input, bước xử lý, tài sản đích và quyền được dùng tại mỗi ranh giới.', 'Các ranh giới và điểm cần kiểm soát trở nên rõ ràng hơn.'),
      'sec.injection': idea('Injection và xử lý output theo ngữ cảnh', 'Injection xảy ra khi dữ liệu bị hiểu như cú pháp thực thi trong một ngữ cảnh khác. Parameterized query tách SQL khỏi giá trị; output encoding phải phù hợp ngữ cảnh HTML/JavaScript. Input validation bổ sung quy tắc miền nhưng không thay thế encoding ở đầu ra.', 'Tham số hóa truy vấn', 'Truyền giá trị riêng khỏi câu lệnh SQL để database không diễn giải input thành cú pháp.', 'Dữ liệu người dùng được xử lý như giá trị thay vì đoạn SQL được ghép vào.'),
      'sec.authz': idea('Authentication, authorization và quyền tối thiểu', 'Authentication xác định actor là ai; authorization quyết định actor đó được làm gì với tài nguyên cụ thể. Kiểm tra quyền cần xảy ra ở server cho từng thao tác và phải gắn actor với resource ownership. Least privilege cấp quyền tối thiểu cần thiết trong thời gian phù hợp.', 'Kiểm tra quyền trên tài nguyên', 'Service xác minh actor hiện tại có quyền với bản ghi được yêu cầu trước khi thay đổi.', 'Biết ID của resource không tự tạo quyền truy cập.'),
      'sec.secrets': idea('Secret và ranh giới lỗi an toàn', 'Secret như token và khóa cần được cấp, lưu, luân chuyển và thu hồi qua kênh quản lý phù hợp; không đưa chúng vào mã hoặc log. Lỗi cho người dùng cần hữu ích nhưng không tiết lộ stack trace, credential hay chi tiết hạ tầng.', 'Không ghi credential vào log', 'Ghi mã lỗi và trace ID thay vì giá trị token hoặc nội dung nhạy cảm.', 'Log còn khả năng điều tra mà không làm lộ secret.'),
      'sec.dependencies': idea('Dependency và rủi ro mặc định', 'Thư viện bên thứ ba mở rộng bề mặt tấn công và có thể mang lỗ hổng hoặc hành vi mặc định không phù hợp. Scanner giúp tìm phiên bản và mẫu lỗi đã biết nhưng không chứng minh dependency an toàn. Cập nhật, kiểm tra provenance và giảm package không cần thiết cùng giảm rủi ro.', 'Đánh giá phát hiện scanner', 'Xác minh package, phiên bản đang chạy và đường nâng cấp thay vì xem cảnh báo như kết luận đầy đủ.', 'Scanner đưa tín hiệu cần xử lý chứ không thay review bảo mật.'),
    },
    reviewQuestions: questions([
      ['sec.q1', 'Authentication khác authorization thế nào?', 'Authentication xác định danh tính; authorization quyết định quyền thực hiện một hành động.', 'Biết người gọi là ai không đồng nghĩa họ có quyền trên mọi resource.'],
      ['sec.q2', 'Vì sao parameterized query giảm nguy cơ SQL injection?', 'Database nhận câu lệnh và dữ liệu tham số tách biệt nên input không trở thành cú pháp SQL.', 'Dữ liệu phải được truyền qua tham số thay vì nối vào query.'],
      ['sec.q3', 'Server-side validation có thay thế output encoding không?', 'Không. Validation kiểm tra quy tắc dữ liệu; encoding ngăn dữ liệu bị diễn giải thành cú pháp trong ngữ cảnh đầu ra.', 'Hai kiểm soát xử lý rủi ro khác nhau và cùng có thể cần thiết.'],
      ['sec.q4', 'Vì sao chỉ kiểm tra ID tài nguyên là authorization không an toàn?', 'ID có thể đoán hoặc bị lộ; server vẫn phải xác minh actor được phép thao tác đúng resource đó.', 'Quyền cần gắn với actor, hành động và tài nguyên.'],
      ['sec.q5', 'Least privilege là gì?', 'Chỉ cấp quyền cần thiết cho tác vụ, với phạm vi và thời gian tối thiểu phù hợp.', 'Nếu credential bị lộ, quyền hẹp giúp giới hạn tác động.'],
      ['sec.q6', 'Log lỗi nên tránh chứa điều gì?', 'Password, token, secret, dữ liệu cá nhân nhạy cảm và chi tiết nội bộ không cần thiết.', 'Log hỗ trợ điều tra nhưng cũng có thể trở thành nơi rò rỉ dữ liệu.'],
      ['sec.q7', 'Dependency scanner không chứng minh được điều gì?', 'Nó không chứng minh ứng dụng an toàn hoặc không có lỗi chưa biết, cấu hình sai hay cách dùng nguy hiểm.', 'Scanner chỉ tìm các vấn đề trong phạm vi dữ liệu và quy tắc của nó.'],
      ['sec.q8', 'Một threat model thực tế cần xác định gì?', 'Tài sản, actor, ranh giới tin cậy, luồng dữ liệu, hành vi lạm dụng và kiểm soát giảm thiểu.', 'Mô hình gắn với hệ thống cụ thể sẽ hữu ích hơn danh sách chung.'],
    ]),
  },
  'unit.docker': {
    title: 'Docker',
    summary: 'Đóng gói và chạy ứng dụng dạng container bằng cách hiểu image, layer, process, cấu hình, dữ liệu bền vững, network và ranh giới bảo mật.',
    scope: 'Nền tảng thực hành về build và vận hành image tương thích Docker; không coi container như máy ảo và không bao gồm quản trị cluster.',
    inScope: ['Image, layer, registry và mô hình process container', 'Build context, cấu hình, port, volume và network cơ bản', 'Tính tái lập, tài nguyên và least privilege'],
    outOfScope: ['Vận hành Kubernetes cluster', 'Nội bộ kernel namespace', 'Quản trị nền tảng production riêng theo nhà cung cấp'],
    outcomes: ['Giải thích image khác container thế nào', 'Build image với input có kiểm soát', 'Tách nội dung image bất biến khỏi cấu hình và dữ liệu lúc chạy', 'Nhận diện rủi ro vận hành và bảo mật container cơ bản'],
    granularityRationale: 'Tạo image và vòng đời container là một gói thống nhất hỗ trợ vai trò ứng dụng, dữ liệu và vận hành. Orchestration có control plane riêng nên thuộc Unit khác.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra vòng đời, dữ liệu bền vững, khả năng kết nối và ranh giới bảo mật—theo mô hình dùng lại được phía sau các tùy chọn CLI.',
    coreIdeas: {
      'docker.image': idea('Image và container', 'Image là mẫu filesystem và cấu hình bất biến để tạo container; container là instance đang chạy với lớp ghi và process riêng. Nhiều container có thể được tạo từ cùng image. Container chia sẻ kernel host, không phải máy ảo đầy đủ.', 'Tách mẫu và tiến trình chạy', 'Build image một lần rồi khởi chạy container từ image đó.', 'Image có thể được dùng để tạo nhiều container.'),
      'docker.build': idea('Build context và khả năng tái lập', 'Build context là tập file được gửi cho engine; context nhỏ và .dockerignore hạn chế dữ liệu thừa hoặc nhạy cảm. Pin base image, kiểm soát dependency và dùng các bước build rõ ràng giúp đầu ra dễ tái lập hơn.', 'Giới hạn build context', 'Loại file không cần khỏi context để build nhanh và giảm dữ liệu vô tình đưa vào image.', 'Chỉ các file cần thiết được gửi cho quá trình build.'),
      'docker.runtime': idea('Process, cấu hình và dữ liệu bền vững', 'Container nên chạy process chính ở foreground để runtime theo dõi trạng thái và gửi tín hiệu dừng. Cấu hình được truyền lúc chạy; dữ liệu cần tồn tại sau khi container bị thay thế nên đặt ở volume hoặc dịch vụ lưu trữ bên ngoài.', 'Giữ dữ liệu ngoài vòng đời container', 'Volume tách dữ liệu bền vững khỏi filesystem tạm của container.', 'Dữ liệu còn lại sau khi container được tạo mới.'),
      'docker.network': idea('Port và kết nối giữa dịch vụ', 'Container có network namespace riêng. Publish port ánh xạ cổng host vào cổng container và có thể làm dịch vụ lộ ra ngoài; các container cùng network thường giao tiếp bằng tên dịch vụ và port nội bộ.', 'Công bố cổng cần thiết', 'Chỉ ánh xạ cổng cần được truy cập từ host hoặc bên ngoài.', 'Container khác có thể kết nối qua network nội bộ mà không cần publish port ra host.'),
      'docker.security': idea('Giới hạn tài nguyên và quyền', 'Container không tự tạo ranh giới bảo mật tuyệt đối. Chạy process bằng user không đặc quyền, hạn chế capability, giới hạn CPU/bộ nhớ và chỉ mount dữ liệu cần thiết để giảm tác động khi bị khai thác.', 'Giảm quyền chạy', 'Cấu hình user không phải root và chỉ cấp quyền filesystem cần dùng.', 'Process bị xâm nhập có ít quyền hơn trên host và dữ liệu.'),
    },
    reviewQuestions: questions([
      ['docker.q1', 'Image khác container ở điểm nào?', 'Image là mẫu bất biến; container là instance đang chạy được tạo từ mẫu đó.', 'Một image có thể khởi tạo nhiều container.'],
      ['docker.q2', 'Dữ liệu ứng dụng cần tồn tại lâu dài nên đặt ở đâu?', 'Volume hoặc hệ thống lưu trữ bên ngoài container.', 'Filesystem ghi của container có thể mất khi thay thế instance.'],
      ['docker.q3', 'Vì sao nên giữ build context nhỏ?', 'Giảm thời gian truyền/build và hạn chế file thừa hoặc nhạy cảm lọt vào image.', 'Chỉ đưa vào context những gì quá trình build cần.'],
      ['docker.q4', 'Container có kernel riêng không?', 'Thông thường không; container chia sẻ kernel của host.', 'Cô lập container khác với chạy một máy ảo đầy đủ.'],
      ['docker.q5', 'Publish port container có tác dụng gì?', 'Tạo ánh xạ từ cổng host tới cổng trong container để client bên ngoài đường network đó truy cập.', 'Chỉ publish cổng có chủ đích vì nó mở thêm đường truy cập.'],
      ['docker.q6', 'Vì sao process ứng dụng nên chạy ở foreground?', 'Runtime có thể theo dõi vòng đời, tín hiệu và exit status của process chính.', 'Process daemon tự tách nền làm container khó quản lý trạng thái.'],
      ['docker.q7', 'Nêu hai cách giảm tác động nếu container bị xâm nhập.', 'Chạy non-root và giới hạn capability/tài nguyên; chỉ mount quyền truy cập tối thiểu.', 'Các lớp này giảm phạm vi mà process bị xâm nhập có thể tác động.'],
      ['docker.q8', 'Có nên chép production secret vào layer image không?', 'Không. Layer có thể được lưu, chia sẻ hoặc khôi phục; hãy cấp secret lúc chạy qua kênh quản lý phù hợp.', 'Xóa file ở layer sau không làm secret biến mất khỏi layer trước.'],
    ]),
  },
  'unit.cloud-fundamentals': {
    title: 'Nền tảng Cloud',
    summary: 'Suy luận về mô hình dịch vụ cloud, shared responsibility, identity, mạng, elasticity, resilience, chi phí và đánh đổi khi dùng dịch vụ managed.',
    scope: 'Nền tảng trung lập nhà cung cấp để sử dụng cloud có trách nhiệm; ví dụ nhà cung cấp chỉ làm tham khảo, không phải lựa chọn bắt buộc hay danh mục sản phẩm.',
    inScope: ['Ranh giới trách nhiệm IaaS/PaaS/SaaS', 'Identity, mức phơi lộ mạng, elasticity và availability cơ bản', 'Quan sát chi phí, resilience và đánh đổi dịch vụ managed'],
    outOfScope: ['Luyện thi chứng chỉ nhà cung cấp', 'Cài đặt chi tiết landing zone tài khoản', 'Nội bộ orchestration cloud-native'],
    outcomes: ['Giải thích shared responsibility và mô hình dịch vụ', 'Xác định ranh giới identity và mạng', 'Cân bằng availability, resilience và chi phí', 'Chọn phần trách nhiệm managed hay tự quản có chủ đích'],
    granularityRationale: 'Dịch vụ cloud, trách nhiệm, identity, resilience và chi phí tạo nền tảng trung lập được nhiều vai trò sử dụng. Danh mục sản phẩm và landing zone chi tiết có phạm vi riêng.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra đánh đổi và ranh giới trách nhiệm, không yêu cầu nhớ tên sản phẩm của nhà cung cấp.',
    coreIdeas: {
      'cloud.models': idea('Mô hình dịch vụ và trách nhiệm chung', 'IaaS, PaaS và SaaS phân chia mức quản lý giữa khách hàng với nhà cung cấp theo các lớp khác nhau. Dịch vụ managed chuyển giao một số công việc nhưng không xóa trách nhiệm cấu hình quyền, dữ liệu và cách dùng an toàn.', 'So sánh dịch vụ managed', 'Xác định nhà cung cấp quản lý lớp nào và khách hàng còn chịu trách nhiệm với cấu hình, identity, dữ liệu nào.', 'Mỗi lớp trách nhiệm được nhìn thấy riêng.'),
      'cloud.identity': idea('Identity và mức phơi lộ mạng', 'Workload nên dùng identity riêng với quyền ngắn hạn và phạm vi nhỏ thay vì credential dùng chung lâu dài. Ranh giới mạng xác định đường truy cập nhưng không thay thế authorization; tài nguyên private vẫn cần kiểm tra danh tính và quyền.', 'Danh tính riêng cho từng ứng dụng', 'Cấp đúng quyền cần thiết cho workload cụ thể thay vì dùng quyền quản trị chung.', 'Credential có phạm vi hẹp và có thể thu hồi theo workload.'),
      'cloud.elasticity': idea('Elasticity và giới hạn tài nguyên', 'Autoscaling điều chỉnh số tài nguyên theo tín hiệu, nhưng cần giới hạn, quota và kiểm soát chi phí. Tăng instance không giải quyết được dependency nghẽn hoặc dữ liệu chia sẻ bị giới hạn; cấu hình scale cần đo theo tải và đặc tính hệ thống.', 'Đặt giới hạn autoscaling', 'Giới hạn số instance và theo dõi quota cùng hành vi phụ thuộc.', 'Tải tăng không thể làm tài nguyên mở rộng vô hạn.'),
      'cloud.resilience': idea('Availability, failure domain và phục hồi', 'Resilience chuẩn bị cho lỗi thành phần hoặc vùng bằng dự phòng, phát hiện, chuyển đổi và khôi phục đã kiểm thử. RPO mô tả lượng dữ liệu có thể mất; RTO mô tả thời gian mục tiêu để khôi phục. Backup chưa được phục hồi thử thì chưa có bằng chứng phục hồi.', 'Thử phục hồi backup', 'Khôi phục vào môi trường kiểm soát rồi đo dữ liệu và thời gian thực tế.', 'Khả năng phục hồi được kiểm chứng thay vì giả định từ trạng thái backup thành công.'),
      'cloud.cost': idea('Chi phí là thuộc tính vận hành', 'Chi phí phụ thuộc mức sử dụng, tài nguyên nhàn rỗi, lưu trữ, egress và cách scale. Gắn chi phí với đơn vị công việc hoàn thành giúp so sánh lựa chọn kiến trúc; ngưỡng cảnh báo và owner cần đi cùng dự báo.', 'Theo dõi chi phí theo công việc', 'So sánh chi phí với số tác vụ nghiệp vụ đã hoàn thành.', 'Chi phí trên mỗi tác vụ giúp phát hiện thay đổi hiệu quả.'),
    },
    reviewQuestions: questions([
      ['cloud.q1', 'Dùng dịch vụ managed có xóa trách nhiệm bảo mật của khách hàng không?', 'Không. Nhà cung cấp quản lý một số lớp; khách hàng vẫn chịu trách nhiệm với dữ liệu, identity và cấu hình theo dịch vụ.', 'Ranh giới shared responsibility thay đổi theo mô hình dịch vụ nhưng không biến mất.'],
      ['cloud.q2', 'Workload identity nên được cấp quyền thế nào?', 'Quyền tối thiểu cần cho đúng workload, tốt nhất có thời hạn và phạm vi rõ.', 'Identity riêng giúp thu hồi và điều tra dễ hơn credential dùng chung.'],
      ['cloud.q3', 'Autoscaling có bảo đảm resilience không?', 'Không. Nó không xử lý mọi lỗi, dependency nghẽn, quota hoặc thiết kế không chịu được mất vùng.', 'Resilience còn cần phát hiện, dự phòng và quy trình phục hồi đã kiểm thử.'],
      ['cloud.q4', 'RPO và RTO mô tả điều gì?', 'RPO là lượng mất dữ liệu có thể chấp nhận; RTO là thời gian khôi phục mục tiêu.', 'Hai mục tiêu này dẫn đến yêu cầu backup và recovery khác nhau.'],
      ['cloud.q5', 'Vì sao cần thử khôi phục backup?', 'Để kiểm chứng dữ liệu và quy trình thật sự phục hồi được trong thời gian cần thiết.', 'Backup hoàn tất không chứng minh bản phục hồi dùng được.'],
      ['cloud.q6', 'Điều gì khiến service tự scale vượt kế hoạch chi phí?', 'Giới hạn scale/quota không rõ, tải bất thường, tài nguyên nhàn rỗi hoặc lỗi lặp tạo thêm tài nguyên.', 'Cần cảnh báo, giới hạn và theo dõi đơn vị chi phí.'],
      ['cloud.q7', 'Failure domain là gì?', 'Phạm vi tài nguyên có thể cùng bị ảnh hưởng bởi một sự cố chung.', 'Tách failure domain giảm khả năng một lỗi làm mất toàn bộ hệ thống.'],
      ['cloud.q8', 'Vì sao đo chi phí trên mỗi job hoàn thành?', 'Nó liên hệ chi phí với đầu ra hữu ích, giúp phát hiện hệ thống tốn hơn cho cùng một kết quả.', 'Tổng chi phí đơn lẻ không cho biết hiệu quả theo khối lượng công việc.'],
    ]),
  },
  'unit.cicd-fundamentals': {
    title: 'Nền tảng CI/CD',
    summary: 'Thiết kế pipeline build, test, đóng gói, promotion và theo dõi thay đổi với artifact có thể truy nguyên cùng kiểm soát release an toàn.',
    scope: 'Nền tảng trung lập nhà cung cấp cho thực hành continuous integration và delivery từ thay đổi source tới production; phân biệt tự động hóa với chính sách triển khai.',
    inScope: ['Version control và phản hồi build/test nhanh', 'Artifact bất biến, promotion qua môi trường và cấu hình', 'Chiến lược deploy, rollback, secret và quyền pipeline'],
    outOfScope: ['Tham chiếu YAML của CI vendor cụ thể', 'Quản trị release toàn tổ chức', 'Cơ chế rollout riêng của Kubernetes'],
    outcomes: ['Giữ thay đổi nhỏ và kiểm chứng được', 'Promotion cùng artifact qua các môi trường', 'Thiết kế đường deploy và rollback an toàn', 'Bảo vệ credential và provenance của pipeline'],
    granularityRationale: 'Xác minh build, promotion artifact, an toàn release và trust pipeline tạo thành năng lực delivery thống nhất qua nhiều stack. YAML vendor và điều khiển orchestrator thuộc phần tham khảo riêng.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra giới hạn bằng chứng, provenance artifact, phục hồi và trust boundary—các yếu tố định nghĩa delivery an toàn.',
    coreIdeas: {
      'cicd.integration': idea('Continuous integration và phản hồi nhanh', 'Tích hợp thường xuyên các thay đổi nhỏ giúp phát hiện xung đột sớm và rút ngắn khoảng cách tới phản hồi test. Pipeline cần tái lập, báo lỗi rõ và đủ nhanh để người làm xử lý khi ngữ cảnh còn mới.', 'Xác minh thay đổi nhỏ', 'Chạy build và test tự động ngay khi thay đổi được gửi lên nhánh chia sẻ.', 'Lỗi tích hợp được phát hiện gần thời điểm thay đổi.'),
      'cicd.artifact': idea('Identity artifact và promotion', 'Artifact được build một lần cần giữ identity và checksum khi promotion qua môi trường. Build lại riêng cho production có thể tạo nội dung khác với artifact đã review. Provenance giúp biết artifact đến từ source, dependency và pipeline nào.', 'Promotion cùng artifact', 'Gắn phiên bản hoặc digest cho artifact rồi triển khai cùng artifact đó qua các môi trường.', 'Mỗi môi trường nhận đúng artifact đã được xác minh trước đó.'),
      'cicd.release': idea('Triển khai và phương án phục hồi', 'Rolling, canary hoặc blue-green giảm phạm vi thay đổi trong release. Rollback chỉ an toàn nếu tương thích schema, dữ liệu và side effect; có thay đổi không thể đảo ngược thì cần forward fix hoặc kế hoạch sửa dữ liệu.', 'Canary có tiêu chí dừng', 'Mở traffic cho một phần nhỏ rồi mở rộng khi tín hiệu đạt ngưỡng đã định.', 'Phát hiện vấn đề sớm trước khi tăng phạm vi ảnh hưởng.'),
      'cicd.security': idea('Trust pipeline và secret', 'Pipeline có quyền thực thi mã nên token và runner là một phần trust boundary. Cấp credential tối thiểu theo job, không đưa secret vào log hoặc artifact, và hạn chế quyền của pull request đến từ fork.', 'Quyền theo job', 'Chỉ job cần triển khai mới nhận credential có phạm vi triển khai.', 'Build không có quyền production nếu không cần nó.'),
      'cicd.operations': idea('Quan sát release và phản hồi', 'Sau triển khai cần quan sát lỗi, latency, throughput và tín hiệu người dùng để so với baseline. Pipeline xanh chứng minh các bước đã chạy qua, không chứng minh hệ thống production không lỗi. Quy trình cần owner và hành động rõ khi guardrail thất bại.', 'Guard sau triển khai', 'Theo dõi error rate và latency theo cửa sổ sau khi release.', 'Tín hiệu bất thường có thể kích hoạt dừng rollout hoặc phục hồi.'),
    },
    reviewQuestions: questions([
      ['cicd.q1', 'Vì sao nên giữ thay đổi nhỏ trong continuous integration?', 'Thay đổi nhỏ dễ tích hợp, dễ tìm nguyên nhân lỗi và phản hồi sớm hơn.', 'Tập thay đổi lớn làm xung đột và thời gian chẩn đoán tăng.'],
      ['cicd.q2', 'Vì sao promotion cùng artifact qua các môi trường?', 'Để production chạy đúng nội dung đã được build và xác minh, không tạo một artifact khác.', 'Identity artifact hỗ trợ truy nguyên và so sánh.'],
      ['cicd.q3', 'Pipeline xanh có chứng minh release không có defect không?', 'Không. Nó chỉ chứng minh các bước và kiểm tra đã cấu hình đều qua trong phạm vi của chúng.', 'Test không bao phủ mọi hành vi production.'],
      ['cicd.q4', 'Khi nào rollback có thể không an toàn?', 'Khi schema, dữ liệu hoặc side effect đã thay đổi theo cách phiên bản cũ không tương thích hay không thể đảo ngược.', 'Kế hoạch release cần tính đến migration và hiệu ứng ngoài hệ thống.'],
      ['cicd.q5', 'Vì sao cần giới hạn credential triển khai trong CI?', 'Pipeline thực thi mã; quyền rộng làm tăng tác động khi job hoặc runner bị xâm nhập.', 'Dùng quyền tối thiểu theo job và thời gian.'],
      ['cicd.q6', 'Canary release là gì?', 'Triển khai cho một phần traffic trước, theo dõi kết quả rồi mở rộng hoặc dừng.', 'Phạm vi nhỏ giúp giảm ảnh hưởng khi có lỗi.'],
      ['cicd.q7', 'Guard sau release nên đo điều gì?', 'Tín hiệu gắn với hành vi người dùng như lỗi, latency và các mục tiêu dịch vụ.', 'Điều kiện dừng cần gắn với trải nghiệm và hành động cụ thể.'],
      ['cicd.q8', 'Vì sao CI không nên cấp secret production cho pull request từ fork?', 'Mã ngoài tổ chức có thể điều khiển job và làm lộ credential có quyền production.', 'Tách job không tin cậy khỏi credential nhạy cảm.'],
    ]),
  },
  'unit.kubernetes-fundamentals': {
    title: 'Nền tảng Kubernetes',
    summary: 'Hiểu desired state, workload, service, cấu hình, health check, scheduling và ranh giới vận hành cho ứng dụng container.',
    scope: 'Nền tảng cho người vận hành ứng dụng Kubernetes ở mức nhập môn; tập trung vào object và control loop thay vì liệt kê mọi resource hoặc quản trị cluster.',
    inScope: ['API object và desired state khai báo', 'Pod, Deployment, Service, cấu hình và probe', 'Reconciliation, request/limit tài nguyên và tín hiệu xử lý sự cố'],
    outOfScope: ['Cài cluster và nội bộ control plane', 'Mọi loại API và trường manifest', 'Service mesh hoặc networking nâng cao'],
    outcomes: ['Giải thích desired state và reconciliation', 'Phân biệt vai trò Pod, Deployment và Service', 'Cấu hình health/resource cơ bản cho workload', 'Chẩn đoán triệu chứng scheduling/readiness thường gặp'],
    granularityRationale: 'Desired state, workload, service, probe và tài nguyên tạo nền tảng vận hành nhất quán. Cấp phát cluster và từng trường API riêng không phù hợp để thành micro-Unit.',
    reviewQuestionRationale: 'Câu hỏi nhấn vào reconciliation và chẩn đoán thường gặp thay vì học thuộc manifest.',
    coreIdeas: {
      'k8s.state': idea('Desired state và reconciliation', 'Người dùng khai báo trạng thái mong muốn; controller liên tục quan sát trạng thái thực và thực hiện thay đổi để thu hẹp sai khác. Đây là vòng lặp điều khiển, không phải lệnh chạy một lần rồi kết thúc.', 'Khai báo số replica', 'Deployment mô tả số bản sao mong muốn để controller điều chỉnh workload.', 'Controller tạo hoặc thay Pod để gần với số lượng khai báo.'),
      'k8s.workload': idea('Pod và workload controller', 'Pod là đơn vị triển khai nhỏ nhất trong Kubernetes, chứa một hay nhiều container cùng mạng và volume. Deployment quản lý rollout và số replica cho workload không trạng thái; Pod có thể bị thay thế nên không nên dựa vào identity lâu dài của nó.', 'Quản lý bản sao ứng dụng', 'Deployment giữ số replica mong muốn và điều phối rollout phiên bản.', 'Pod có thể được tạo lại mà Deployment vẫn duy trì workload.'),
      'k8s.service': idea('Service và discovery ổn định', 'Pod có thể đổi địa chỉ khi được tạo lại. Service cung cấp endpoint ổn định cùng bộ chọn label để định tuyến tới Pod phù hợp. Nếu selector không khớp label hoặc Pod chưa sẵn sàng thì Service có thể không có endpoint.', 'Kết nối qua Service', 'Client gọi tên Service thay vì phụ thuộc IP tạm thời của từng Pod.', 'Địa chỉ Service ổn định qua các lần Pod thay đổi.'),
      'k8s.health': idea('Probe sức khỏe và readiness', 'Readiness quyết định Pod có nhận traffic hay chưa; liveness giúp phát hiện process không thể tự hồi phục để runtime khởi động lại. Startup probe có thể trì hoãn kiểm tra khác cho ứng dụng khởi động chậm. Probe quá gắt có thể gây restart lặp.', 'Tách readiness khỏi liveness', 'Readiness báo ứng dụng chưa sẵn sàng nhận request mà không nhất thiết cần restart.', 'Pod chưa nhận traffic cho tới khi điều kiện readiness đạt.'),
      'k8s.resources': idea('Tài nguyên và cấu hình', 'Request giúp scheduler chọn node phù hợp; limit đặt giới hạn tài nguyên cho container. Thiếu request có thể làm scheduling khó dự đoán; memory vượt limit có thể dẫn đến OOM kill. ConfigMap và Secret tách cấu hình khỏi image, nhưng secret vẫn cần quyền truy cập hạn chế.', 'Đặt request và limit', 'Khai báo nhu cầu tài nguyên cùng mức tối đa phù hợp với workload.', 'Scheduler dùng request; runtime áp dụng giới hạn đã cấu hình.'),
    },
    reviewQuestions: questions([
      ['k8s.q1', 'Controller Kubernetes làm gì?', 'So sánh trạng thái thực với desired state và thực hiện thay đổi để đưa chúng lại gần nhau.', 'Controller chạy reconciliation liên tục thay vì chỉ xử lý một lệnh.'],
      ['k8s.q2', 'Object nào thường quản lý replica và rollout cho ứng dụng không trạng thái?', 'Đối tượng Deployment.', 'Deployment dùng ReplicaSet và controller để duy trì workload.'],
      ['k8s.q3', 'Vì sao dùng Service cho một nhóm Pod?', 'Service cung cấp tên và endpoint ổn định trong khi Pod có thể thay đổi địa chỉ hoặc được tạo lại.', 'Client không cần biết IP tạm thời của từng Pod.'],
      ['k8s.q4', 'Readiness dùng để làm gì?', 'Cho biết Pod đã sẵn sàng nhận traffic hay chưa.', 'Pod chưa ready nên được loại khỏi endpoint phục vụ.'],
      ['k8s.q5', 'Probe liveness quá gắt có thể gây ra điều gì?', 'Restart liên tục khi ứng dụng chỉ đang khởi động chậm hoặc tạm thời quá tải.', 'Ngưỡng probe cần phù hợp thời gian hồi phục thực tế.'],
      ['k8s.q6', 'Request tài nguyên khác limit thế nào?', 'Request là nhu cầu scheduler dùng khi đặt Pod; limit là mức tối đa runtime cho phép.', 'Request và limit ảnh hưởng hai giai đoạn điều khiển khác nhau.'],
      ['k8s.q7', 'Vì sao ứng dụng không nên dựa vào Pod sẽ tồn tại mãi?', 'Pod là đơn vị tạm thời và có thể bị thay thế khi rollout, lỗi node hoặc reconciliation.', 'Dữ liệu bền vững và identity cần giải pháp khác.'],
      ['k8s.q8', 'Service không có endpoint thì nên kiểm tra gì trước?', 'Selector của Service có khớp label Pod không, và Pod có ready không.', 'Endpoint phụ thuộc lựa chọn Pod và trạng thái phục vụ.'],
    ]),
  },
  'unit.data-engineering-fundamentals': {
    title: 'Nền tảng Data Engineering',
    summary: 'Thiết kế luồng dữ liệu đáng tin cậy từ nguồn tới dataset hữu ích qua chọn batch/stream, biến đổi, kiểm tra chất lượng, lineage và phục hồi.',
    scope: 'Nền tảng trung lập công nghệ về pipeline dữ liệu phân tích, gồm ingestion, transformation, ranh giới lưu trữ, chất lượng, orchestration và khả năng phục hồi.',
    inScope: ['Nguồn, ingestion và đánh đổi batch/streaming', 'Transformation, schema, quality check và lineage', 'Idempotency, retry, backfill và monitoring'],
    outOfScope: ['API warehouse hoặc orchestrator cụ thể', 'Nội bộ xử lý stream phân tán nâng cao', 'Huấn luyện mô hình data science'],
    outcomes: ['Chọn batch hay streaming theo nhu cầu độ trễ và độ phức tạp', 'Làm transformation có thể tái lập và quan sát', 'Định nghĩa quality và freshness', 'Thiết kế retry, replay và backfill an toàn'],
    granularityRationale: 'Contract pipeline, kiểu xử lý, quality, replay và vận hành tạo năng lực thống nhất dùng trong vai trò dữ liệu và AI. Operator và công cụ vendor là tài liệu hoặc resource, không phải Unit.',
    reviewQuestionRationale: 'Câu hỏi đánh giá suy luận về grain, độ tin cậy và freshness thay vì học cú pháp công cụ.',
    coreIdeas: {
      'de.flow': idea('Các bước pipeline và data contract', 'Pipeline đưa dữ liệu qua ingestion, biến đổi và xuất bản. Contract nêu schema, ý nghĩa, đơn vị, key và freshness để consumer hiểu cách dùng. Kiểm tra ở producer boundary giúp phát hiện sai lệch trước khi lan qua các bước sau.', 'Định nghĩa grain dataset', 'Xác định một hàng biểu diễn đơn vị sự kiện hoặc thực thể nào trước khi transform.', 'Các bước xử lý và aggregate giữ được cùng đơn vị dữ liệu.'),
      'de.batchstream': idea('Đánh đổi giữa batch và stream', 'Batch gom dữ liệu theo cửa sổ rồi xử lý; streaming xử lý liên tục để giảm độ trễ nhưng tăng độ phức tạp về ordering, state và vận hành. Chọn theo thời hạn dữ liệu cần có, chi phí và khả năng phục hồi thay vì chọn công nghệ theo xu hướng.', 'Chọn batch cho báo cáo ngày', 'Nếu dữ liệu chỉ cần trước lần báo cáo kế tiếp thì batch có thể đơn giản và dễ kiểm tra hơn.', 'Không phải trả chi phí vận hành streaming khi chưa có yêu cầu độ trễ.'),
      'de.quality': idea('Chất lượng dữ liệu và lineage', 'Quality check biến giả định thành tín hiệu đo được như completeness, validity, uniqueness, integrity và freshness. Lineage cho biết dữ liệu đến từ nguồn và transform nào, hỗ trợ tìm tác động khi schema hoặc dữ liệu sai.', 'Kiểm tra freshness', 'So thời điểm cập nhật gần nhất với ngưỡng đã thống nhất cho consumer.', 'Dữ liệu cũ được phát hiện trước khi gây quyết định sai.'),
      'de.replay': idea('Idempotency, retry và backfill', 'Retry an toàn khi chạy lại không tạo output trùng hoặc mâu thuẫn. Stable key, phép biến đổi xác định và thay thế theo partition hỗ trợ tính chất đó. Backfill cần nêu khoảng ngày, version logic, phạm vi ghi và kế hoạch sửa hoặc rollback.', 'Ghi partition có thể chạy lại', 'Tính lại partition ngày được chọn thay vì append mù thêm một bản sao.', 'Chạy lại cùng partition không nhân đôi dữ liệu đã xuất bản.'),
      'de.operations': idea('Orchestration và quan sát', 'Orchestrator quản lý phụ thuộc, lịch và trạng thái tác vụ nhưng không tự chứng minh dữ liệu đầu ra đúng. Cần theo dõi freshness, lỗi, thời gian chạy, khối lượng và owner; replay hoặc backfill phải có phạm vi giới hạn cùng lịch sử rõ.', 'Quan sát lần backfill', 'Ghi khoảng dữ liệu, phiên bản logic và các output bị ghi trong lần chạy lại.', 'Người vận hành có thể truy nguyên dữ liệu được tạo bởi lần chạy nào.'),
    },
    reviewQuestions: questions([
      ['de.q1', 'Data grain là gì?', 'Đơn vị mà mỗi hàng trong dataset biểu diễn.', 'Xác định grain trước giúp join và aggregate không đếm sai.'],
      ['de.q2', 'Khi nào batch phù hợp hơn streaming?', 'Khi độ trễ cho phép gom theo lô và sự đơn giản, chi phí hoặc khả năng replay quan trọng hơn cập nhật liên tục.', 'Chọn kiểu xử lý theo yêu cầu dữ liệu thật sự.'],
      ['de.q3', 'Vì sao pipeline nên ghi idempotent?', 'Để retry hoặc chạy lại không tạo bản ghi trùng hay trạng thái mâu thuẫn.', 'Retry là điều thường gặp trong hệ thống dữ liệu.'],
      ['de.q4', 'Nêu hai kiểm tra chất lượng dữ liệu hữu ích.', 'Ví dụ: uniqueness của key và freshness của dataset; cũng có thể kiểm tra completeness hoặc validity.', 'Chọn check theo giả định mà consumer phụ thuộc.'],
      ['de.q5', 'Lineage giúp operator làm gì?', 'Truy ngược nguồn và transformation để xác định nguyên nhân hoặc tập dữ liệu bị ảnh hưởng.', 'Lineage hỗ trợ khoanh vùng lỗi và đánh giá tác động downstream.'],
      ['de.q6', 'Tác vụ orchestrator chạy thành công có chứng minh dữ liệu đúng không?', 'Không. Nó chỉ cho biết tác vụ kết thúc theo trạng thái được báo; vẫn cần kiểm tra contract và chất lượng output.', 'Thành công kỹ thuật và tính đúng nghiệp vụ là các bằng chứng khác nhau.'],
      ['de.q7', 'Vì sao cần khai báo freshness mong đợi?', 'Để biết thời điểm dữ liệu trở nên quá cũ so với nhu cầu consumer và tạo cảnh báo có ý nghĩa.', 'Freshness là thuộc tính vận hành của dataset.'],
      ['de.q8', 'Điều gì làm backfill có rủi ro?', 'Phạm vi ghi lớn hoặc mơ hồ, logic thay đổi, retry không idempotent hay thiếu cách phục hồi.', 'Backfill cần giới hạn ngày, ghi nhận version và dự kiến output.'],
    ]),
  },
  'unit.machine-learning-fundamentals': {
    title: 'Nền tảng Machine Learning',
    summary: 'Hiểu quy trình supervised learning, data split, baseline, đánh giá mô hình, leakage, generalization và cách diễn giải có trách nhiệm.',
    scope: 'Nền tảng machine learning có giám sát cổ điển và đánh giá. Trọng tâm là vòng đời thí nghiệm cùng suy luận thống kê, không phải API thư viện hay nội bộ deep learning.',
    inScope: ['Feature, label và tách train/validation/test', 'Baseline, fitting, metric và over/underfitting', 'Leakage, mất cân bằng lớp và distribution shift khi triển khai'],
    outOfScope: ['Kiến trúc neural network chuyên sâu', 'Vận hành feature platform production', 'Suy luận nhân quả nâng cao hoặc lý thuyết học thống kê'],
    outcomes: ['Xác định target dự đoán và baseline phù hợp', 'Tách dữ liệu cho chọn mô hình và đánh giá cuối', 'Chọn metric theo chi phí lỗi và cân bằng dữ liệu', 'Nhận biết leakage và khác biệt phân phối'],
    granularityRationale: 'Framing bài toán, kỷ luật dữ liệu, generalization, metric và shift tạo thành quy trình classical ML thống nhất. Deep learning, ứng dụng LLM và kỹ thuật nền tảng production có mục tiêu khác.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra tính toàn vẹn đánh giá và cách diễn giải quyết định, các kỹ năng cốt lõi để tránh tuyên bố sai về mô hình.',
    coreIdeas: {
      'ml.problem': idea('Bài toán, feature và target', 'Mô hình dự đoán một target được xác định từ feature tại thời điểm có thể sử dụng. Cách đo phải khớp quyết định sẽ được hỗ trợ; label sai nghĩa hoặc feature chứa thông tin tương lai làm kết quả đánh giá mất giá trị.', 'Xác định target và thời điểm', 'Mô tả rõ điều cần dự đoán và dữ liệu nào đã có tại thời điểm dự đoán.', 'Feature không vô tình chứa thông tin chỉ xuất hiện sau target.'),
      'ml.splits': idea('Data split và leakage', 'Train dùng để fit tham số; validation hỗ trợ chọn mô hình; test dành cho đánh giá cuối. Leakage xuất hiện khi thông tin ngoài dữ liệu train làm lộ target, thường qua bước tiền xử lý hoặc chia dữ liệu sai thời gian.', 'Tiền xử lý dữ liệu trong quy trình huấn luyện', 'Chia dữ liệu trước rồi chỉ fit phép chuẩn hóa trên phần train.', 'Validation và test không làm rò thông tin vào bước fit.'),
      'ml.generalize': idea('Generalization và overfitting', 'Mục tiêu là hoạt động tốt trên dữ liệu chưa thấy, không chỉ khớp tập train. Chênh lệch lớn giữa train và validation có thể báo overfitting, nhưng cũng cần xem kích thước mẫu, biến thiên và cách split trước khi kết luận.', 'So sánh train với validation', 'Theo dõi metric trên dữ liệu riêng trong khi điều chỉnh mô hình.', 'Khoảng cách lớn là tín hiệu cần điều tra khả năng tổng quát hóa.'),
      'ml.metrics': idea('Metric và chi phí lỗi', 'Accuracy có thể che khuất lỗi trên lớp hiếm. Precision, recall, F1, calibration hoặc chi phí quyết định trả lời các câu hỏi khác nhau. Chọn metric và threshold theo hậu quả của false positive/negative, rồi báo độ bất định cùng baseline.', 'Ma trận nhầm lẫn', 'So sánh false positive và false negative theo tác động nghiệp vụ.', 'Có thể chọn metric theo loại lỗi gây hại hơn.'),
      'ml.shift': idea('Distribution shift và giám sát', 'Dữ liệu production có thể khác dữ liệu đánh giá do thay đổi người dùng, nguồn hoặc quy trình. Drift feature không tự chứng minh chất lượng giảm; cần quan sát label trễ, metric quyết định và bối cảnh vận hành để kiểm tra giả thuyết.', 'So sánh phân phối theo thời gian', 'Theo dõi thay đổi đầu vào rồi đối chiếu với hiệu năng khi nhãn thực tế tới.', 'Drift là tín hiệu cần điều tra, không tự xác nhận model degradation.'),
    },
    reviewQuestions: questions([
      ['ml.q1', 'Data leakage là gì?', 'Thông tin không được phép lọt vào quá trình fit/đánh giá và làm kết quả có vẻ tốt hơn thực tế.', 'Ví dụ gồm dùng feature tương lai hoặc fit preprocessing trên cả test set.'],
      ['ml.q2', 'Vì sao không dùng lặp lại test set để chọn mô hình?', 'Việc lựa chọn dần thích nghi với test và khiến nó không còn là đánh giá độc lập.', 'Giữ test cho đánh giá cuối sau khi quyết định đã khóa.'],
      ['ml.q3', 'Train score cao hơn validation score nhiều gợi ý điều gì?', 'Có thể mô hình overfit hoặc cách chia dữ liệu/đo lường có vấn đề cần xem xét.', 'Khoảng cách là tín hiệu chứ chưa tự xác định nguyên nhân.'],
      ['ml.q4', 'Vì sao accuracy có thể gây hiểu lầm với dữ liệu mất cân bằng?', 'Mô hình dự đoán lớp phổ biến có thể đạt accuracy cao nhưng bỏ sót lớp hiếm cần phát hiện.', 'Hãy xem metric theo từng lớp và chi phí lỗi.'],
      ['ml.q5', 'Baseline model dùng để làm gì?', 'Tạo mốc đơn giản để biết mô hình phức tạp hơn có cải thiện đáng kể hay không.', 'Không có baseline thì khó đánh giá giá trị của kết quả.'],
      ['ml.q6', 'Feature drift có tự chứng minh hiệu năng giảm không?', 'Không. Thay đổi phân phối input cần được đối chiếu với label và metric kết quả.', 'Drift là tín hiệu giám sát chứ không phải kết luận về chất lượng.'],
      ['ml.q7', 'Trong quy trình đánh giá, scaler nên được fit ở đâu?', 'Chỉ fit trên phần train, thường thông qua pipeline rồi áp dụng đã fit lên validation/test.', 'Nếu fit trên dữ liệu đánh giá, thống kê của chúng rò vào mô hình.'],
      ['ml.q8', 'Nên chọn classification threshold thế nào?', 'Theo mục tiêu quyết định và chi phí tương đối của false positive với false negative trên dữ liệu validation phù hợp.', 'Threshold không mặc định là 0.5 cho mọi bài toán.'],
    ]),
  },
  'unit.deep-learning-fundamentals': {
    title: 'Nền tảng Deep Learning',
    summary: 'Hiểu biểu diễn neural network, vòng huấn luyện, gradient, tối ưu, regularization, batching và đánh giá ở mức khái niệm lẫn thực hành.',
    scope: 'Nền tảng thực hành và khái niệm về neural network, gồm mô hình khả vi và hành vi huấn luyện nhưng không bao quát mọi kiến trúc hay API framework.',
    inScope: ['Layer, parameter, activation, loss và gradient', 'Vòng tối ưu, batching và validation', 'Overfitting, regularization, initialization và cân nhắc compute'],
    outOfScope: ['Nghiên cứu toàn diện kiến trúc transformer', 'Hệ thống huấn luyện phân tán', 'Chứng minh toán học về hội tụ tối ưu'],
    outcomes: ['Mô tả forward computation và backward computation', 'Liên hệ loss với mục tiêu huấn luyện', 'Nhận biết dấu hiệu learning rate không phù hợp và overfitting', 'Giữ đánh giá tách khỏi quyết định huấn luyện'],
    granularityRationale: 'Biểu diễn, mục tiêu, tối ưu bằng gradient, generalization và compute tạo thành gói thống nhất về huấn luyện neural network. Họ kiến trúc và hệ phân tán chỉ thành gói chuyên sâu khi có phạm vi riêng.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra quan hệ nhân quả trong hành vi huấn luyện và ranh giới đánh giá, không hỏi thuộc lòng phương thức framework.',
    coreIdeas: {
      'dl.network': idea('Biểu diễn bằng các layer', 'Neural network biến đổi input qua các layer có parameter và activation. Phi tuyến cho phép mô hình biểu diễn quan hệ phức tạp hơn phép biến đổi tuyến tính đơn thuần. Độ sâu và kích thước cần dựa trên dữ liệu, mục tiêu và bằng chứng validation.', 'Thêm phi tuyến', 'Activation phi tuyến giữa các layer giúp mô hình biểu diễn quan hệ không tuyến tính.', 'Ghép các layer tuyến tính không có activation vẫn chỉ biểu diễn phép biến đổi tuyến tính.'),
      'dl.loss': idea('Loss và mục tiêu', 'Loss lượng hóa sai khác theo mục tiêu huấn luyện; lựa chọn hàm loss ảnh hưởng gradient và hành vi tối ưu. Loss thấp không nhất thiết đồng nghĩa quyết định production tốt nếu mục tiêu, dữ liệu hoặc metric không khớp.', 'Chọn loss theo target', 'Dùng loss phù hợp với loại target và ý nghĩa của lỗi cần giảm.', 'Loss tối ưu hóa mục tiêu đã định chứ không tự đại diện mọi nhu cầu nghiệp vụ.'),
      'dl.gradients': idea('Gradient và vòng tối ưu', 'Forward pass tính dự đoán và loss; backpropagation tính gradient của loss theo parameter bằng quy tắc chain rule. Optimizer dùng gradient để cập nhật parameter. Theo dõi loss, gradient và trạng thái dữ liệu giúp phát hiện lỗi vòng huấn luyện.', 'Cập nhật parameter', 'Tính gradient từ loss rồi dùng optimizer để điều chỉnh trọng số.', 'Parameter thay đổi theo hướng optimizer chọn dựa trên gradient.'),
      'dl.generalize': idea('Generalization và regularization', 'Mô hình nhiều tham số có thể ghi nhớ train thay vì học mẫu dùng chung. Validation độc lập, regularization, data augmentation hoặc early stopping có thể giúp giảm overfit. Tập test không được dùng để chọn checkpoint hay kỹ thuật.', 'Theo dõi validation loss', 'Dừng hoặc điều chỉnh khi chất lượng trên dữ liệu validation bắt đầu suy giảm.', 'Test set vẫn được giữ riêng cho đánh giá cuối.'),
      'dl.compute': idea('Batch, learning rate và compute', 'Mini-batch ước lượng gradient từ một phần dữ liệu, cân bằng chi phí và độ nhiễu. Learning rate quá cao gây dao động hoặc divergence; quá thấp làm hội tụ chậm. Tối ưu GPU cần đo bottleneck và tính đúng đắn trước.', 'Đo trước khi tối ưu GPU', 'Đo thời gian tải dữ liệu, forward/backward và bước optimizer để xác định phần chậm.', 'Tối ưu nhắm vào bottleneck được đo thay vì giả định.'),
    },
    reviewQuestions: questions([
      ['dl.q1', 'Backpropagation tính gì?', 'Gradient của hàm loss theo các parameter bằng cách truyền đạo hàm ngược qua phép tính trong mạng.', 'Optimizer dùng gradient để cập nhật parameter.'],
      ['dl.q2', 'Giảm training loss có bảo đảm generalization tốt không?', 'Không. Mô hình có thể ghi nhớ train và hoạt động kém trên dữ liệu chưa thấy.', 'Cần theo dõi validation và giữ test độc lập.'],
      ['dl.q3', 'Loss function có vai trò gì?', 'Định lượng mục tiêu sai số mà quá trình huấn luyện cố gắng giảm.', 'Loss cần phù hợp với target và quyết định dự định hỗ trợ.'],
      ['dl.q4', 'Learning rate quá cao có thể gây gì?', 'Loss dao động mạnh, bỏ qua vùng tối ưu hoặc tăng vô hạn.', 'Bước cập nhật lớn làm quá trình tối ưu mất ổn định.'],
      ['dl.q5', 'Vì sao dùng mini-batch?', 'Giúp ước lượng gradient với chi phí tính toán vừa phải và tận dụng vectorization phần cứng.', 'Kích thước batch ảnh hưởng cả tốc độ lẫn độ nhiễu gradient.'],
      ['dl.q6', 'Vì sao không dùng test data để chọn checkpoint early stopping?', 'Khi đó quyết định huấn luyện đã thích nghi với test và làm mất tính độc lập của đánh giá cuối.', 'Dùng validation cho lựa chọn, giữ test đến bước đánh giá sau cùng.'],
      ['dl.q7', 'Thêm layer có luôn cải thiện mô hình không?', 'Không. Độ sâu thêm làm tăng khả năng biểu diễn nhưng cũng có thể tăng overfit, chi phí hoặc khó tối ưu.', 'Cần kiểm chứng trên dữ liệu phù hợp.'],
      ['dl.q8', 'Cần kiểm tra gì trước khi tối ưu hiệu năng GPU?', 'Tính đúng của pipeline, profiling từng bước và phần thật sự là bottleneck.', 'Tối ưu một bước không chi phối tổng thời gian sẽ ít tác dụng.'],
    ]),
  },
  'unit.llm-applications': {
    title: 'Ứng dụng LLM',
    summary: 'Xây ứng dụng ngôn ngữ hữu ích qua xác định tác vụ, xử lý context/dữ liệu, output cấu trúc, ranh giới công cụ, đánh giá, an toàn và kiểm soát chi phí/độ trễ.',
    scope: 'Nền tảng mức ứng dụng để dùng language model huấn luyện sẵn qua API hoặc runtime cục bộ. Tập trung hành vi hệ thống và đánh giá, không huấn luyện model hay gắn với một SDK.',
    inScope: ['Đặc tả tác vụ, tạo context và câu trả lời có căn cứ từ retrieval', 'Output có cấu trúc và ranh giới gọi tool', 'Đánh giá, prompt injection, quyền riêng tư, độ trễ và chi phí'],
    outOfScope: ['Huấn luyện từ đầu các mô hình nền tảng', 'SDK của nhà cung cấp hoặc khung tác tử cụ thể', 'Nghiên cứu model mới và danh mục kỹ thuật prompt'],
    outcomes: ['Xác định tác vụ có giới hạn và hợp đồng đầu ra', 'Phân biệt bằng chứng được truy xuất với nội dung model tạo', 'Validate structured output và tham số tool', 'Đánh giá chất lượng, an toàn, độ trễ và chi phí bằng test case'],
    granularityRationale: 'Định nghĩa tác vụ, context, kiểm tra output, đánh giá và vận hành tạo gói ứng dụng thống nhất. Mẹo prompt, endpoint và tool riêng chỉ là nội dung bên trong.',
    reviewQuestionRationale: 'Câu hỏi nhấn vào trust boundary và đánh giá; tình huống tổng hợp không chứng minh usefulness hay độ đúng trong sử dụng thật.',
    coreIdeas: {
      'llm.task': idea('Xác định tác vụ và bất định của model', 'Model sinh nội dung có thể hữu ích nhưng vẫn sai hoặc thiếu căn cứ. Hãy giới hạn tác vụ, xác định đầu vào/đầu ra và điều kiện từ chối hoặc chuyển người xử lý. Văn phong trôi chảy không phải bằng chứng đúng.', 'Giới hạn tác vụ đầu ra', 'Mô tả loại câu trả lời được phép và khi nào hệ thống cần nói chưa đủ thông tin.', 'Output được đánh giá theo hợp đồng cụ thể thay vì độ trôi chảy.'),
      'llm.context': idea('Context và thông tin có căn cứ', 'Context có thể gồm hướng dẫn, dữ liệu truy xuất và nội dung hội thoại; nguồn, độ mới và quyền truy cập đều quan trọng. Retrieval bổ sung dữ liệu nhưng không bảo đảm model dùng đúng nguồn. Cần liên kết claim quan trọng với bằng chứng và xử lý khi thiếu.', 'Trả lời dựa trên tài liệu', 'Cung cấp đoạn liên quan và yêu cầu nêu rõ khi không tìm thấy căn cứ.', 'Thiếu bằng chứng dẫn đến trạng thái không đủ thông tin thay vì bịa câu trả lời.'),
      'llm.outputs': idea('Output có cấu trúc và ranh giới tool', 'Schema có thể giúp parser nhận output ổn định hơn nhưng không bảo đảm ý nghĩa đúng. Validate giá trị và kiểm tra quyền trước khi thực hiện tool call. Model không được tự vượt qua authorization hoặc ranh giới giao dịch của ứng dụng.', 'Xác thực tham số tool', 'Kiểm tra schema, phạm vi dữ liệu và quyền actor trước khi gọi thao tác.', 'Đúng cấu trúc chưa đủ để cho phép thực hiện hành động.'),
      'llm.evaluation': idea('Đánh giá và ca hồi quy', 'Evaluation set nên đại diện cho tác vụ, dữ liệu và dạng lỗi quan trọng; mỗi tiêu chí như correctness, groundedness và relevance cần đo riêng. Test hồi quy giúp so sánh thay đổi prompt/model, nhưng tự nó không chứng minh người dùng thấy hữu ích.', 'Tách tiêu chí đánh giá', 'Chấm căn cứ nguồn và độ đúng như những thuộc tính khác nhau.', 'Một câu trả lời liên quan vẫn có thể sai hoặc thiếu bằng chứng.'),
      'llm.risk': idea('An toàn, quyền riêng tư và vận hành', 'Prompt injection có thể xuất hiện trong input hoặc tài liệu truy xuất; nội dung đó phải được xem là dữ liệu không tin cậy. Giới hạn dữ liệu nhạy cảm, tool được phép, thời gian, token và chi phí. Theo dõi latency, lỗi provider và hành động có hậu quả.', 'Giới hạn tool và dữ liệu', 'Chỉ truyền context cần thiết và giới hạn thao tác mà model có thể đề xuất.', 'Dữ liệu tài liệu không thể tự cấp thêm quyền cho lời gọi tool.'),
    },
    reviewQuestions: questions([
      ['llm.q1', 'Output trôi chảy của model có chứng minh nội dung đúng không?', 'Không. Khả năng diễn đạt tự nhiên không xác nhận fact hoặc nguồn hỗ trợ.', 'Claim quan trọng cần kiểm chứng bằng bằng chứng phù hợp.'],
      ['llm.q2', 'Ứng dụng nên làm gì với structured output do model tạo?', 'Parse, validate schema và kiểm tra quy tắc nghiệp vụ trước khi dùng hoặc ghi dữ liệu.', 'Định dạng đúng không đồng nghĩa giá trị đúng.'],
      ['llm.q3', 'Lời gọi tool từ model có nên bỏ qua authorization không?', 'Không. Server phải kiểm tra actor, quyền và tài nguyên cho từng thao tác.', 'Model chỉ đề xuất đầu vào; quyền thực thi thuộc ứng dụng.'],
      ['llm.q4', 'Evaluation set hữu ích cho tính năng LLM cần có gì?', 'Case đại diện cho tác vụ thực, dữ liệu, tình huống biên và các dạng lỗi cần phát hiện.', 'Ghi rõ tiêu chí và giới hạn của từng phép đo.'],
      ['llm.q5', 'Vì sao tài liệu retrieval vẫn có thể tạo rủi ro?', 'Nó có thể chứa dữ liệu nhạy cảm, thông tin cũ hoặc chỉ dẫn dạng prompt injection.', 'Tài liệu truy xuất cần nguồn, quyền và cách xử lý như dữ liệu không tin cậy.'],
      ['llm.q6', 'Nên làm gì khi thiếu bằng chứng bắt buộc?', 'Từ chối kết luận hoặc nói rõ chưa đủ thông tin, đồng thời đưa ra bước tiếp theo nếu phù hợp.', 'Không nên lấp khoảng trống bằng câu trả lời tự tin nhưng không có căn cứ.'],
      ['llm.q7', 'Vì sao đo latency và token use?', 'Chúng ảnh hưởng trải nghiệm, giới hạn vận hành và chi phí sử dụng.', 'Theo dõi theo tác vụ giúp phát hiện thay đổi sau khi chỉnh model hoặc context.'],
      ['llm.q8', 'Khi nào human review phù hợp?', 'Khi sai sót có hậu quả cao, thiếu bằng chứng, hoặc cần quyết định vượt thẩm quyền của tự động hóa.', 'Review cần có tiêu chí và người chịu trách nhiệm rõ.'],
    ]),
  },
  'unit.observability-performance-fundamentals': {
    title: 'Nền tảng Observability và Hiệu năng',
    summary: 'Đo hành vi service bằng tín hiệu hữu ích, chẩn đoán độ trễ và lỗi, rồi cải thiện hiệu năng theo mục tiêu hướng người dùng.',
    scope: 'Nền tảng đa stack về observability và suy luận hiệu năng service, gồm metric, log, trace, phân phối latency, saturation và kỷ luật đo lường.',
    inScope: ['Metric, structured log, trace và correlation', 'Phân phối latency, throughput, error và saturation', 'Baseline, phân tích bottleneck và mục tiêu hướng người dùng'],
    outOfScope: ['Cấu hình telemetry backend theo vendor', 'Mô hình capacity nâng cao', 'Mọi profiler hoặc API công cụ'],
    outcomes: ['Chọn tín hiệu theo câu hỏi vận hành', 'Diễn giải percentile và tail latency', 'Theo dấu request qua nhiều component', 'Đo trước và sau thay đổi hiệu năng'],
    granularityRationale: 'Tín hiệu, latency, saturation, chẩn đoán và mục tiêu tạo gói reliability/performance có thể dùng chung. Profiler, dashboard và công cụ vendor là cách triển khai các khái niệm này.',
    reviewQuestionRationale: 'Câu hỏi kiểm tra chẩn đoán và kỷ luật bằng chứng thay vì học thuộc thuật ngữ sản phẩm observability.',
    coreIdeas: {
      'obs.signals': idea('Metric, log và trace', 'Metric tóm tắt số liệu theo thời gian; log ghi sự kiện có ngữ cảnh; trace nối các span của một request qua thành phần. Dùng chung trace ID hoặc correlation key giúp chuyển từ tín hiệu tổng quan tới một request cụ thể.', 'Liên kết request với tín hiệu', 'Ghi trace ID vào log và span để điều tra cùng một request qua nhiều service.', 'Các sự kiện liên quan có thể được truy về cùng một luồng xử lý.'),
      'obs.latency': idea('Phân phối latency và tail', 'Average che khuất trải nghiệm chậm của một nhóm request. Percentile như p50 và p95 mô tả vị trí khác nhau trong phân phối; cần cùng thời hạn, population, đơn vị và cách lấy mẫu để so sánh.', 'Báo p50 và p95', 'Theo dõi median cùng tail để thấy cả request thường gặp lẫn request chậm.', 'Tail latency không bị che bởi giá trị trung bình.'),
      'obs.saturation': idea('Throughput, lỗi và saturation', 'Throughput đo tốc độ hoàn thành công việc; error rate mô tả lỗi; saturation báo mức tài nguyên hoặc hàng đợi đang gần giới hạn. Queue tăng có thể cho thấy producer nhanh hơn consumer, nhưng cần xem cùng latency và dependency.', 'Theo dõi queue depth', 'Đối chiếu độ sâu hàng đợi với tốc độ xử lý và latency.', 'Queue tăng liên tục là tín hiệu cần kiểm tra khả năng tiêu thụ.'),
      'obs.diagnosis': idea('Correlation và điều tra nguyên nhân', 'Correlation giúp tìm sự kiện đồng thời nhưng không tự chứng minh quan hệ nhân quả. So sánh trước/sau, kiểm tra thay đổi triển khai, trace lỗi và dependency để hình thành giả thuyết rồi thử xác nhận.', 'Điều tra sau một lần deploy', 'So sánh thời điểm lỗi với release và các component phụ thuộc, sau đó kiểm tra bằng trace.', 'Deploy là giả thuyết cần kiểm tra, chưa phải nguyên nhân đã xác nhận.'),
      'obs.objectives': idea('Mục tiêu service và cảnh báo', 'Service level indicator đo hành vi quan trọng với người dùng; objective đặt mục tiêu cho cửa sổ thời gian. Alert nên báo điều cần hành động và dẫn tới owner hoặc runbook. Ngưỡng cần dựa trên mục tiêu thay vì cảnh báo mọi biến động nhỏ.', 'Cảnh báo gắn với mục tiêu', 'Báo khi tỷ lệ request thành công vượt quá ngân sách lỗi đã thống nhất.', 'Tín hiệu có ngưỡng và hành động xử lý rõ ràng.'),
    },
    reviewQuestions: questions([
      ['obs.q1', 'Trace trả lời tốt câu hỏi nào?', 'Một request đã đi qua thành phần nào, mất thời gian ở đâu và lỗi xuất hiện tại span nào.', 'Trace nối hoạt động phân tán trong cùng một luồng request.'],
      ['obs.q2', 'Vì sao nên báo p95 thay vì chỉ average latency?', 'p95 cho thấy phần đuôi chậm mà average có thể che khuất.', 'Người dùng chịu ảnh hưởng khác nhau trong phân phối request.'],
      ['obs.q3', 'Queue depth tăng có thể báo hiệu điều gì?', 'Producer đang tạo việc nhanh hơn consumer xử lý hoặc dependency downstream bị chậm.', 'Cần đối chiếu queue với throughput, latency và lỗi.'],
      ['obs.q4', 'Correlation giữa deploy và outage có chứng minh deploy gây ra outage không?', 'Không. Nó tạo giả thuyết nhưng cần điều tra thêm và loại trừ nguyên nhân khác.', 'Trình tự thời gian là một phần bằng chứng, không tự xác lập causation.'],
      ['obs.q5', 'Alert có thể hành động nên nối tới điều gì?', 'Tín hiệu và tác động có ý nghĩa, owner cùng bước xử lý hoặc runbook.', 'Alert không cần hành động chỉ tạo nhiễu.'],
      ['obs.q6', 'Vì sao cần đo trước khi tối ưu?', 'Để xác định bottleneck và so sánh xem thay đổi có cải thiện mục tiêu thật không.', 'Tối ưu theo cảm tính có thể không tác động phần chi phối.'],
      ['obs.q7', 'Throughput đo gì?', 'Số lượng công việc hoàn thành trong một đơn vị thời gian.', 'Nêu rõ đơn vị và cửa sổ đo để diễn giải đúng.'],
      ['obs.q8', 'Một bộ tín hiệu service cơ bản hữu ích gồm gì?', 'Latency, traffic/throughput, errors và saturation.', 'Nhóm tín hiệu này bao quát trải nghiệm và dấu hiệu giới hạn tài nguyên.'],
    ]),
  },
};

function requireText<T>(table: Record<string, T>, id: string, unitId: string, kind: string): T {
  const value = table[id];
  if (!value) throw new Error(['Missing Vietnamese', kind, id, 'in', unitId].join(' '));
  return value;
}

/** Applies authored Vietnamese prose while retaining source IDs, code, citations, and references. */
export function localizeLegacyItem(node: KnowledgeNodeDocument): RoadmapItem {
  if (node.kind !== 'UNIT' || !node.content) throw new Error(['Expected a legacy Unit with content:', node.id].join(' '));
  const authored = requireText(LEGACY_UNIT_TEXT_VI, node.id, node.id, 'Unit');
  const original = node.content;
  if (Object.keys(authored.coreIdeas).length !== original.coreIdeas.length
    || Object.keys(authored.reviewQuestions).length !== original.reviewQuestions.length) {
    throw new Error(['Vietnamese body coverage mismatch for', node.id].join(' '));
  }
  const coreIdeas = original.coreIdeas.map((sourceIdea): KnowledgeCoreIdea => {
    const translation = requireText(authored.coreIdeas, sourceIdea.id, node.id, 'core idea');
    if (translation.examples.length !== sourceIdea.examples.length) {
      throw new Error(['Vietnamese example count mismatch for', sourceIdea.id].join(' '));
    }
    return {
      ...sourceIdea,
      title: translation.title,
      explanation: translation.explanation,
      examples: sourceIdea.examples.map((sourceExample, index) => {
        const exampleText = translation.examples[index];
        if (sourceExample.expectedResult && !exampleText.expectedResult) {
          throw new Error(['Missing Vietnamese expected result for', sourceIdea.id].join(' '));
        }
        return { ...sourceExample, ...exampleText };
      }),
    };
  });
  const reviewQuestions: KnowledgeReviewQuestion[] = original.reviewQuestions.map((sourceQuestion) => {
    const translation = requireText(authored.reviewQuestions, sourceQuestion.id, node.id, 'review question');
    if (Boolean(sourceQuestion.options) !== Boolean(translation.options)
      || sourceQuestion.options && translation.options?.length !== sourceQuestion.options.length) {
      throw new Error(['Vietnamese options mismatch for', sourceQuestion.id].join(' '));
    }
    return {
      ...sourceQuestion,
      ...translation,
      ...(sourceQuestion.options ? { correctOption: sourceQuestion.correctOption } : {}),
    };
  });
  const content: KnowledgeUnitContent = {
    ...original,
    scope: authored.scope,
    inScope: authored.inScope,
    outOfScope: authored.outOfScope,
    outcomes: authored.outcomes,
    coreIdeas,
    reviewQuestions,
    sourceIds: [...original.sourceIds],
    granularityRationale: authored.granularityRationale,
    reviewQuestionRationale: authored.reviewQuestionRationale,
    learningReferences: original.learningReferences?.map((reference) => ({
      ...reference,
      coreIdeaIds: [...reference.coreIdeaIds],
    })),
  };
  return {
    id: node.id.replace(/^unit\./, ''),
    title: authored.title,
    summary: authored.summary,
    legacyNodeId: node.id,
    resourceIds: [...new Set((original.learningReferences ?? []).map((reference) => 'resource.' + reference.sourceId))],
    content,
  };
}
