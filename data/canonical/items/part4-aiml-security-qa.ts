import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_ITEMS_PART4:RoadmapItem[]=[
  {
    "id": "redis-data-structures",
    "title": "Cấu trúc dữ liệu trong bộ nhớ Redis và Các mẫu thiết kế Caching",
    "summary": "Ứng dụng các cấu trúc dữ liệu in-memory tốc độ cao (Strings, Hashes, Lists, Sets, Sorted Sets) và các mẫu Cache-Aside, Write-Through.",
    "content": {
      "scope": "Redis in-memory store, Strings, Hashes, Lists, Sets, Sorted Sets (ZSet), TTL expiration, Cache-Aside pattern.",
      "inScope": [
        "Lưu trữ giá trị đơn và số nguyên tăng tự động với String/INCR",
        "Lưu đối tượng thuộc tính với Hash (HSET, HGETALL)",
        "Tạo hàng đợi với List (LPUSH, RPOP) và bảng xếp hạng với Sorted Set (ZADD, ZRANGE)",
        "Áp dụng mẫu Cache-Aside và thiết lập thời gian sống TTL"
      ],
      "outOfScope": [
        "Cài đặt Redis Raft consensus engine nội bộ."
      ],
      "outcomes": [
        {
          "id": "redis.outcome.structures",
          "description": "Chọn đúng cấu trúc dữ liệu Redis tối ưu theo từng bài toán: đếm số, xếp hạng, hàng đợi, hay lưu phiên làm việc."
        },
        {
          "id": "redis.outcome.cache-aside",
          "description": "Cài đặt mẫu Cache-Aside chuẩn mực: đọc từ cache trước, nếu miss đọc database rồi ghi bù cache."
        }
      ],
      "coreIdeas": [
        {
          "id": "redis.in-memory-speed",
          "title": "Redis xử lý dữ liệu hoàn toàn trên RAM bằng kiến trúc đơn luồng không khóa",
          "explanation": "Nhờ lưu trữ trên bộ nhớ và mô hình event-loop I/O multiplexing, Redis có thể xử lý hàng trăm nghìn thao tác mỗi giây với độ trễ dưới 1 mili-giây.",
          "sourceIds": [
            "src.official.redis"
          ],
          "outcomeIds": [
            "redis.outcome.structures"
          ]
        },
        {
          "id": "redis.sorted-set-ranking",
          "title": "Sorted Set (ZSet) duy trì các phần tử duy nhất được sắp xếp theo điểm số score",
          "explanation": "Dùng cấu trúc SkipList bên dưới, ZSet cho phép chèn, xóa và lấy top các phần tử theo thứ tự O(log N), hoàn hảo cho các bảng xếp hạng (Leaderboard) theo thời gian thực.",
          "sourceIds": [
            "src.official.redis"
          ],
          "outcomeIds": [
            "redis.outcome.cache-aside"
          ]
        }
      ],
      "sourceIds": [
        "src.official.redis"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.redis",
          "supports": "Redis xử lý dữ liệu hoàn toàn trên RAM bằng kiến trúc đơn luồng không khóa; Sorted Set (ZSet) duy trì các phần tử duy nhất được sắp xếp theo điểm số score",
          "coreIdeaIds": [
            "redis.in-memory-speed",
            "redis.sorted-set-ranking"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cấu trúc dữ liệu trong bộ nhớ Redis và Các mẫu thiết kế Caching",
      "sourceIds": [
        "src.official.redis"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "rust-ownership-borrowing",
    "title": "Hệ thống Ownership, Borrowing và Lifetimes trong Rust",
    "summary": "Hiểu cơ chế quản lý bộ nhớ không cần Garbage Collector thông qua quyền sở hữu duy nhất, quy tắc mượn và kiểm tra vòng đời tại compile-time.",
    "content": {
      "scope": "Ownership rules, Move semantics, Borrow checker, Mutable vs Immutable references, Lifetime annotations.",
      "inScope": [
        "Nguyên tắc một owner duy nhất tại một thời điểm",
        "Quy tắc aliasing XOR mutability",
        "RAII và Drop trait tự động dọn tài nguyên",
        "Lifetimes annotations cơ bản khi trả về reference"
      ],
      "outOfScope": [
        "Unsafe Rust, raw pointers manipulation, tự viết custom allocator."
      ],
      "outcomes": [
        {
          "id": "rust-ownership.outcome.borrowing",
          "description": "Áp dụng quy tắc mượn để tránh hoàn toàn race condition và dangling pointers ngay khi biên dịch."
        },
        {
          "id": "rust-ownership.outcome.lifetimes",
          "description": "Khai báo lifetime annotations chính xác cho các hàm nhận và trả về tham chiếu."
        }
      ],
      "coreIdeas": [
        {
          "id": "rust.ownership-rules",
          "title": "Mỗi giá trị trong Rust chỉ có đúng một biến làm owner tại một thời điểm",
          "explanation": "Khi owner đi ra khỏi phạm vi (scope), hàm drop sẽ tự động được gọi để giải phóng bộ nhớ. Khi gán giá trị sang biến khác, quyền sở hữu bị di chuyển (move), ngăn ngừa lỗi double-free.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-ownership.outcome.borrowing"
          ]
        },
        {
          "id": "rust.borrowing-rules",
          "title": "Tại một thời điểm: hoặc nhiều tham chiếu bất biến, hoặc duy nhất một tham chiếu biến đổi",
          "explanation": "Bạn có thể có bao nhiêu `&T` tùy ý, hoặc chỉ một `&mut T`. Quy tắc này triệt tiêu hoàn toàn rủi ro data race trên đa luồng và iterator invalidation.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-ownership.outcome.lifetimes"
          ]
        },
        {
          "id": "rust.lifetimes-compile",
          "title": "Lifetimes không kéo dài thời gian sống, mà chứng minh tính hợp lệ của tham chiếu",
          "explanation": "Ký hiệu 'a giúp trình biên dịch xác minh tham chiếu trả về từ hàm không tồn tại lâu hơn dữ liệu mà nó trỏ tới, ngăn ngừa triệt để lỗi use-after-free.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-ownership.outcome.lifetimes"
          ]
        }
      ],
      "sourceIds": [
        "src.official.rust"
      ],
      "examples": [
        {
          "title": "Quy tắc mượn bất biến (&T) và biến đổi (&mut T) trong Rust",
          "explanation": "Minh họa quy tắc loại trừ lẫn nhau: không thể mượn biến đổi khi đang có tham chiếu bất biến hoạt động.",
          "code": "let mut s = String::from(\"hello\");\nlet r1 = &s; // Mượn bất biến\nlet r2 = &s; // Mượn bất biến thứ 2 - HỢP LỆ\nprintln!(\"{} and {}\", r1, r2);\n\nlet r3 = &mut s; // Mượn biến đổi - HỢP LỆ vì r1, r2 không còn được dùng sau dòng trên\nr3.push_str(\", world!\");",
          "language": "rust",
          "expectedResult": "Non-Lexical Lifetimes (NLL) cho phép tạo `&mut s` sau khi các tham chiếu bất biến kết thúc sử dụng."
        }
      ],
      "reviewQuestions": [
        {
          "id": "rust-ownership-borrowing.q1",
          "prompt": "Đoạn mã Rust nào sau đây sẽ bị Borrow Checker từ chối biên dịch tại thời điểm compile-time?",
          "options": [
            "let mut v = vec![1, 2, 3]; let first = &v[0]; v.push(4); println!(\"{}\", first);",
            "let v = vec![1, 2, 3]; let r1 = &v; let r2 = &v; println!(\"{} {}\", r1.len(), r2.len());",
            "let mut v = vec![1, 2, 3]; { let r = &mut v; r.push(4); } println!(\"{:?}\", v);",
            "let s = String::from(\"nexedu\"); let len = s.len(); let s2 = s; println!(\"{}\", len);"
          ],
          "correctOption": 0,
          "answer": "let mut v = vec![1, 2, 3]; let first = &v[0]; v.push(4); println!(\"{}\", first);",
          "explanation": "Phương thức `v.push(4)` yêu cầu tham chiếu biến đổi `&mut v`. Trong khi đó, `first` đang giữ tham chiếu bất biến `&v[0]`. Nếu `push()` gây tái cấp phát vùng nhớ (reallocation) cho vector, `first` sẽ trở thành con trỏ lơ lửng (dangling pointer). Rust ngăn chặn triệt để lỗi iterator invalidation này ngay tại thời điểm biên dịch.",
          "coreIdeaIds": [
            "rust.borrowing-rules"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.rust",
          "supports": "Mỗi giá trị trong Rust chỉ có đúng một biến làm owner tại một thời điểm; Tại một thời điểm: hoặc nhiều tham chiếu bất biến, hoặc duy nhất một tham chiếu biến đổi; Lifetimes không kéo dài thời gian sống, mà chứng minh tính hợp lệ của tham chiếu",
          "coreIdeaIds": [
            "rust.ownership-rules",
            "rust.borrowing-rules",
            "rust.lifetimes-compile"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống Ownership, Borrowing và Lifetimes trong Rust",
      "sourceIds": [
        "src.official.rust"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "rust-traits-error-handling",
    "title": "Rust Traits, Generics & Robust Error Handling",
    "summary": "Xây dựng trừu tượng hóa bằng Traits và Generics, kết hợp mô hình xử lý lỗi an toàn không ngoại lệ thông qua Result và Option.",
    "content": {
      "scope": "Định nghĩa Traits, Derive macros, Trait bounds, toán tử ? và thiết kế custom Error types trong Rust.",
      "inScope": [
        "Định nghĩa Trait, triển khai Trait cho structs và kỹ thuật Trait Objects (dyn Trait)",
        "Sử dụng Generics kết hợp Multiple Trait Bounds và where clause",
        "Xử lý lỗi idiomatically với Result<T, E>, Option<T>, toán tử ?, và thư viện thiserror/anyhow"
      ],
      "outOfScope": [
        "Lập trình Unsafe Rust và FFI cấp thấp"
      ],
      "outcomes": [
        {
          "id": "rust-traits-error-handling.out.1",
          "description": "Thiết kế hệ thống kiểu trừu tượng hóa linh hoạt và zero-cost abstractions với Rust Traits."
        },
        {
          "id": "rust-traits-error-handling.out.2",
          "description": "Xây dựng mã nguồn xử lý lỗi mạnh mẽ, tường minh không xảy ra panic ngoài ý muốn trong môi trường production."
        }
      ],
      "coreIdeas": [
        {
          "id": "rust-traits-error-handling.idea.traits",
          "title": "Chia sẻ hành vi với Traits",
          "explanation": "Traits tương tự Interfaces ở các ngôn ngữ khác nhưng mạnh mẽ hơn nhờ khả năng static dispatch thông qua monomorphization mà không tốn chi phí runtime.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-traits-error-handling.out.1"
          ]
        },
        {
          "id": "rust-traits-error-handling.idea.errors",
          "title": "Mô hình lỗi kiểu dữ liệu Result",
          "explanation": "Rust buộc lập trình viên phải xử lý mọi trường hợp lỗi tại thời điểm biên dịch thông qua kiểu Result, loại bỏ hoàn toàn biệt lệ ngầm định.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-traits-error-handling.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.rust"
      ],
      "examples": [
        {
          "title": "Lan truyền lỗi tường minh với toán tử `?` và Enum Error tùy chỉnh",
          "explanation": "Sử dụng `Result` và toán tử `?` giúp code sạch sẽ nhưng vẫn đảm bảo an toàn tuyệt đối, không dùng `unwrap()` gây crash tiến trình.",
          "code": "fn read_user_id(path: &str) -> Result<u64, AppError> {\n    let content = std::fs::read_to_string(path)?;\n    let id = content.trim().parse::<u64>()?;\n    Ok(id)\n}",
          "language": "rust",
          "expectedResult": "Hàm trả về Ok(id) khi thành công hoặc tự động chuyển đổi lỗi sang AppError và return sớm khi thất bại."
        }
      ],
      "reviewQuestions": [
        {
          "id": "rust-traits-error-handling.q1",
          "prompt": "Toán tử `?` trong Rust thực hiện hành động gì đằng sau hậu trường khi một biểu thức trả về `Err(e)`?",
          "options": [
            "Gây ra `panic!` ngay lập tức để dừng luồng thực thi của tiến trình hiện tại",
            "Thực hiện chuyển đổi lỗi qua trait `From::from(e)` và return sớm giá trị `Err` đó ra khỏi hàm hiện tại",
            "Bỏ qua lỗi và gán giá trị mặc định kiểu Default cho biến nhận",
            "Chuyển luồng thực thi sang một khối `catch` toàn cục do hệ điều hành quản lý"
          ],
          "correctOption": 1,
          "answer": "Thực hiện chuyển đổi lỗi qua trait `From::from(e)` và return sớm giá trị `Err` đó ra khỏi hàm hiện tại.",
          "explanation": "Toán tử `?` unwrap giá trị nếu là `Ok(v)`, hoặc nếu là `Err(e)`, nó tự động áp dụng `From::from(e)` để chuyển đổi sang kiểu lỗi của hàm chứa nó rồi `return Err(...)` ngay lập tức.",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.errors"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.rust",
          "supports": "Chia sẻ hành vi với Traits; Mô hình lỗi kiểu dữ liệu Result",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.traits",
            "rust-traits-error-handling.idea.errors"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Rust Traits, Generics & Robust Error Handling",
      "sourceIds": [
        "src.official.rust"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "rust-type-system",
    "title": "Hệ thống kiểu Rust: Structs, Enums, Pattern Matching và Error Handling",
    "summary": "Sử dụng hệ thống kiểu đại số phong phú, Enum Option/Result, pattern matching và toán tử ? để kiểm soát logic lỗi chặt chẽ.",
    "content": {
      "scope": "Structs, Enums with data, match expressions, if let, Option<T>, Result<T, E>, toán tử ?.",
      "inScope": [
        "Thiết kế Algebraic Data Types với Enum",
        "Pattern matching vét cạn (exhaustive)",
        "Không có null: sử dụng Option<T>",
        "Xử lý lỗi với Result và toán tử ?"
      ],
      "outOfScope": [
        "Dynamic dispatch với trait objects fat pointers."
      ],
      "outcomes": [
        {
          "id": "rust-types.outcome.adts",
          "description": "Mô hình hóa trạng thái miền bài toán bằng Enum để loại trừ trạng thái bất hợp lệ ở compile-time."
        },
        {
          "id": "rust-types.outcome.errors",
          "description": "Xử lý lỗi rẽ nhánh thông suốt với Result và toán tử ? mà không làm ngắt quãng dòng lệnh."
        }
      ],
      "coreIdeas": [
        {
          "id": "rust.enums-data",
          "title": "Enums trong Rust có thể mang dữ liệu riêng biệt cho từng biến thể",
          "explanation": "Khác với enum số thông thường, enum trong Rust là sum types, cho phép mỗi trường hợp mang các kiểu dữ liệu khác nhau, biểu diễn hoàn hảo các thông điệp mạng hoặc sự kiện trạng thái.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-types.outcome.adts"
          ]
        },
        {
          "id": "rust.no-null",
          "title": "Rust loại bỏ hoàn toàn con trỏ Null thông qua Option<T>",
          "explanation": "Lập trình viên không thể vô tình truy cập giá trị không tồn tại. Mọi trường hợp có thể vắng mặt đều buộc phải giải bọc (unwrap/match) kiểm tra `Some(v)` hoặc `None`.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-types.outcome.errors"
          ]
        },
        {
          "id": "rust.question-mark",
          "title": "Toán tử ? truyền lỗi lên tầng gọi một cách cô đọng",
          "explanation": "Đặt `?` sau một biểu thức Result sẽ tự động trả về `Err` nếu thất bại hoặc giải bọc giá trị `Ok` nếu thành công, giúp mã nguồn sạch sẽ và an toàn.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-types.outcome.errors"
          ]
        }
      ],
      "sourceIds": [
        "src.official.rust"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.rust",
          "supports": "Enums trong Rust có thể mang dữ liệu riêng biệt cho từng biến thể; Rust loại bỏ hoàn toàn con trỏ Null thông qua Option<T>; Toán tử ? truyền lỗi lên tầng gọi một cách cô đọng",
          "coreIdeaIds": [
            "rust.enums-data",
            "rust.no-null",
            "rust.question-mark"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống kiểu Rust: Structs, Enums, Pattern Matching và Error Handling",
      "sourceIds": [
        "src.official.rust"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "software-security-fundamentals",
    "title": "Nền tảng An toàn Phần mềm",
    "summary": "Nhận diện rủi ro ứng dụng và áp dụng trust boundary, least privilege, xử lý dữ liệu an toàn cùng phòng thủ nhiều lớp.",
    "content": {
      "scope": "Nền tảng bảo mật ứng dụng đa stack, tập trung vào suy nghĩ theo threat, ranh giới input/output, authorization, quản lý secret và rủi ro dependency.",
      "inScope": [
        "Threat modeling và trust boundary",
        "Injection, phân biệt authentication với authorization và least privilege",
        "Secret, lỗi an toàn và nhận thức về dependency/cập nhật"
      ],
      "outOfScope": [
        "Luyện thi chứng chỉ penetration testing",
        "Thiết kế thuật toán mật mã",
        "Kiến trúc bảo mật cloud đầy đủ"
      ],
      "outcomes": [
        {
          "id": "software-security-fundamentals.outcome.1",
          "description": "Xác định tài sản, tác nhân và trust boundary"
        },
        {
          "id": "software-security-fundamentals.outcome.2",
          "description": "Giải thích vì sao validation và output encoding giải quyết hai vấn đề khác nhau"
        },
        {
          "id": "software-security-fundamentals.outcome.3",
          "description": "Kiểm tra quyền tại ranh giới tài nguyên"
        },
        {
          "id": "software-security-fundamentals.outcome.4",
          "description": "Giảm tác động bằng least privilege và vận hành an toàn"
        }
      ],
      "coreIdeas": [
        {
          "id": "sec.threat",
          "title": "Threat và trust boundary",
          "explanation": "Threat modeling xác định tài sản cần bảo vệ, tác nhân, đường dữ liệu và nơi mức tin cậy thay đổi. Bắt đầu từ luồng thực tế và hậu quả của lạm dụng giúp ưu tiên kiểm soát. Danh sách rủi ro chung chỉ hỗ trợ khám phá, không thay thế bối cảnh của hệ thống.",
          "sourceIds": [
            "src.learn.security-threat"
          ],
          "outcomeIds": [
            "software-security-fundamentals.outcome.1"
          ]
        },
        {
          "id": "sec.injection",
          "title": "Injection và xử lý output theo ngữ cảnh",
          "explanation": "Injection xảy ra khi dữ liệu bị hiểu như cú pháp thực thi trong một ngữ cảnh khác. Parameterized query tách SQL khỏi giá trị; output encoding phải phù hợp ngữ cảnh HTML/JavaScript. Input validation bổ sung quy tắc miền nhưng không thay thế encoding ở đầu ra.",
          "sourceIds": [
            "src.learn.security-sqli",
            "src.learn.security-xss"
          ],
          "outcomeIds": [
            "software-security-fundamentals.outcome.2"
          ]
        },
        {
          "id": "sec.authz",
          "title": "Authentication, authorization và quyền tối thiểu",
          "explanation": "Authentication xác định actor là ai; authorization quyết định actor đó được làm gì với tài nguyên cụ thể. Kiểm tra quyền cần xảy ra ở server cho từng thao tác và phải gắn actor với resource ownership. Least privilege cấp quyền tối thiểu cần thiết trong thời gian phù hợp.",
          "sourceIds": [
            "src.learn.security-authz"
          ],
          "outcomeIds": [
            "software-security-fundamentals.outcome.3"
          ]
        },
        {
          "id": "sec.secrets",
          "title": "Secret và ranh giới lỗi an toàn",
          "explanation": "Secret như token và khóa cần được cấp, lưu, luân chuyển và thu hồi qua kênh quản lý phù hợp; không đưa chúng vào mã hoặc log. Lỗi cho người dùng cần hữu ích nhưng không tiết lộ stack trace, credential hay chi tiết hạ tầng.",
          "sourceIds": [
            "src.learn.security-secrets"
          ],
          "outcomeIds": [
            "software-security-fundamentals.outcome.4"
          ]
        },
        {
          "id": "sec.dependencies",
          "title": "Dependency và rủi ro mặc định",
          "explanation": "Thư viện bên thứ ba mở rộng bề mặt tấn công và có thể mang lỗ hổng hoặc hành vi mặc định không phù hợp. Scanner giúp tìm phiên bản và mẫu lỗi đã biết nhưng không chứng minh dependency an toàn. Cập nhật, kiểm tra provenance và giảm package không cần thiết cùng giảm rủi ro.",
          "sourceIds": [
            "src.learn.security-dependencies"
          ],
          "outcomeIds": [
            "software-security-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.security-threat",
        "src.learn.security-sqli",
        "src.learn.security-xss",
        "src.learn.security-authz",
        "src.learn.security-secrets",
        "src.learn.security-dependencies"
      ],
      "granularityRationale": "Trust, identity, xử lý dữ liệu và least privilege dùng chung cho các vai trò ứng dụng. Mật mã, penetration testing và kiến trúc cloud cần phạm vi riêng.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra quyết định ở ranh giới và suy luận rủi ro thay vì yêu cầu nhắc lại danh sách rủi ro theo nhà cung cấp.",
      "learningReferences": [
        {
          "sourceId": "src.learn.security-threat",
          "supports": "Threat và trust boundary",
          "coreIdeaIds": [
            "sec.threat"
          ]
        },
        {
          "sourceId": "src.learn.security-sqli",
          "supports": "Injection và xử lý output theo ngữ cảnh",
          "coreIdeaIds": [
            "sec.injection"
          ]
        },
        {
          "sourceId": "src.learn.security-xss",
          "supports": "Injection và xử lý output theo ngữ cảnh",
          "coreIdeaIds": [
            "sec.injection"
          ]
        },
        {
          "sourceId": "src.learn.security-authz",
          "supports": "Authentication, authorization và quyền tối thiểu",
          "coreIdeaIds": [
            "sec.authz"
          ]
        },
        {
          "sourceId": "src.learn.security-secrets",
          "supports": "Secret và ranh giới lỗi an toàn",
          "coreIdeaIds": [
            "sec.secrets"
          ]
        },
        {
          "sourceId": "src.learn.security-dependencies",
          "supports": "Dependency và rủi ro mặc định",
          "coreIdeaIds": [
            "sec.dependencies"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng An toàn Phần mềm",
      "sourceIds": [
        "src.learn.security-threat",
        "src.learn.security-sqli",
        "src.learn.security-xss",
        "src.learn.security-authz",
        "src.learn.security-secrets",
        "src.learn.security-dependencies"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "software-testing",
    "title": "Nền tảng Kiểm thử Phần mềm",
    "summary": "Thiết kế kiểm thử có ích để thu thập bằng chứng về hành vi qua phạm vi phù hợp, ranh giới, dữ liệu thử, assertion và vòng phản hồi.",
    "content": {
      "scope": "Nền tảng trung lập ngôn ngữ cho kiểm thử hành vi phần mềm, gồm cấp độ test, cách ly, fixture, assertion, test double, ranh giới tích hợp và bảo trì.",
      "inScope": [
        "Mục đích kiểm thử, rủi ro và chọn phạm vi",
        "Assertion, fixture, cách ly và test double",
        "Bằng chứng tích hợp/end-to-end, flaky test và giới hạn coverage"
      ],
      "outOfScope": [
        "API của framework test cụ thể",
        "Kiểm chứng hình thức và hệ chứng minh",
        "Phương pháp kiểm thử tải/hiệu năng chuyên sâu"
      ],
      "outcomes": [
        {
          "id": "software-testing.outcome.1",
          "description": "Viết test phân biệt được hành vi đúng và sai"
        },
        {
          "id": "software-testing.outcome.2",
          "description": "Chọn ranh giới test hẹp nhất vẫn hữu ích"
        },
        {
          "id": "software-testing.outcome.3",
          "description": "Dùng double mà không che hành vi đang kiểm tra"
        },
        {
          "id": "software-testing.outcome.4",
          "description": "Giải thích test đạt không chứng minh được điều gì"
        }
      ],
      "coreIdeas": [
        {
          "id": "test.behavior",
          "title": "Test là ví dụ thực thi của hành vi",
          "explanation": "Một test tốt nêu điều kiện, hành động và kết quả quan sát được theo ngôn ngữ của hành vi cần giữ. Assertion có ích khi thất bại chỉ ra khác biệt có ý nghĩa; kiểm tra quá nhiều chi tiết triển khai làm test dễ vỡ khi cấu trúc nội bộ đổi.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost"
          ],
          "outcomeIds": [
            "software-testing.outcome.1"
          ]
        },
        {
          "id": "test.scope",
          "title": "Phạm vi test và mức tin cậy",
          "explanation": "Test đơn vị nhanh cô lập quy tắc nhỏ; test tích hợp kiểm tra ranh giới thật giữa thành phần; end-to-end xác nhận một hành trình qua hệ thống. Mỗi mức có chi phí và loại lỗi phát hiện khác nhau, nên chọn theo rủi ro chứ không theo tỷ lệ cố định.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost"
          ],
          "outcomeIds": [
            "software-testing.outcome.2"
          ]
        },
        {
          "id": "test.isolation",
          "title": "Fixture, cách ly và tính xác định",
          "explanation": "Fixture cung cấp trạng thái cần thiết cho test. Trạng thái dùng chung có thể khiến thứ tự chạy ảnh hưởng kết quả; thời gian, random và mạng cũng tạo nguồn không xác định. Hãy cô lập dữ liệu và làm các phụ thuộc này tường minh.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost"
          ],
          "outcomeIds": [
            "software-testing.outcome.2"
          ]
        },
        {
          "id": "test.doubles",
          "title": "Test double và ranh giới thật",
          "explanation": "Stub, fake và mock thay thế dependency để điều khiển phản hồi hoặc quan sát tương tác. Quá nhiều mock có thể kiểm tra cách cài đặt thay vì hành vi và bỏ sót lỗi ở dependency thật. Dùng double tại ranh giới khó kiểm soát; giữ một số test xác minh tích hợp thật.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost"
          ],
          "outcomeIds": [
            "software-testing.outcome.3"
          ]
        },
        {
          "id": "test.limits",
          "title": "Coverage, flaky test và giới hạn bằng chứng",
          "explanation": "Coverage đo phần mã được chạy chứ không đo chất lượng assertion hay mọi trạng thái đã kiểm tra. Test chập chờn làm giảm niềm tin và khiến nhóm quen bỏ qua tín hiệu. Mỗi test chỉ cung cấp bằng chứng trong phạm vi đầu vào, môi trường và thuộc tính nó kiểm tra.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost"
          ],
          "outcomeIds": [
            "software-testing.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.test-pyramid",
        "src.learn.test-e2e-cost"
      ],
      "granularityRationale": "Chiến lược kiểm thử và cách diễn giải bằng chứng dùng lại được giữa ngôn ngữ và vai trò. Assertion hay API framework riêng lẻ là nội dung bên trong năng lực chung này.",
      "reviewQuestionRationale": "Câu hỏi tập trung vào cách hiểu độ tin cậy và chọn ranh giới, tránh biến nội dung thành checklist thuật ngữ.",
      "learningReferences": [
        {
          "sourceId": "src.learn.test-pyramid",
          "supports": "Test là ví dụ thực thi của hành vi; Phạm vi test và mức tin cậy; Fixture, cách ly và tính xác định; Test double và ranh giới thật; Coverage, flaky test và giới hạn bằng chứng",
          "coreIdeaIds": [
            "test.behavior",
            "test.scope",
            "test.isolation",
            "test.doubles",
            "test.limits"
          ]
        },
        {
          "sourceId": "src.learn.test-e2e-cost",
          "supports": "Test là ví dụ thực thi của hành vi; Phạm vi test và mức tin cậy; Fixture, cách ly và tính xác định; Test double và ranh giới thật; Coverage, flaky test và giới hạn bằng chứng",
          "coreIdeaIds": [
            "test.behavior",
            "test.scope",
            "test.isolation",
            "test.doubles",
            "test.limits"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Kiểm thử Phần mềm",
      "sourceIds": [
        "src.learn.test-pyramid",
        "src.learn.test-e2e-cost"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spark-catalyst-optimization",
    "title": "Apache Spark: Bộ tối ưu hóa Catalyst & Tuning Hiệu năng",
    "summary": "Hiểu sâu bộ tối ưu hóa truy vấn Catalyst, cơ chế sinh mã Tungsten, kỹ thuật Broadcast Join và xử lý Data Skew trong Spark.",
    "content": {
      "scope": "Trình tối ưu hóa Catalyst (Logical & Physical plans), Bộ nhớ Tungsten, Broadcast vs Shuffle Hash Joins, Adaptive Query Execution (AQE).",
      "inScope": [
        "Phân tích Execution Plan qua lệnh explain() để phát hiện bottleneck truy vấn",
        "Tối ưu phép nối dữ liệu lớn bằng Broadcast Joins khi có bảng kích thước nhỏ",
        "Khai thác Adaptive Query Execution (AQE) để tự động xử lý lệch dữ liệu (data skew) và gộp partition"
      ],
      "outOfScope": [
        "Viết bộ lập lịch Cluster Manager tùy chỉnh"
      ],
      "outcomes": [
        {
          "id": "spark-catalyst-optimization.out.1",
          "description": "Đọc hiểu và tối ưu hóa kế hoạch thực thi câu truy vấn của Apache Spark ở cấp độ vật lý."
        },
        {
          "id": "spark-catalyst-optimization.out.2",
          "description": "Xử lý triệt để hiện tượng Data Skew và tối ưu hóa việc phân bổ bộ nhớ cho cụm xử lý Spark."
        }
      ],
      "coreIdeas": [
        {
          "id": "spark-catalyst-optimization.idea.catalyst",
          "title": "Trình tối ưu hóa Catalyst",
          "explanation": "Catalyst tự động áp dụng các quy tắc đại số quan hệ như predicate pushdown và column pruning để giảm lượng dữ liệu cần quét khỏi đĩa.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "spark-catalyst-optimization.out.1"
          ]
        },
        {
          "id": "spark-catalyst-optimization.idea.joins",
          "title": "Tối ưu hóa các phép Join lớn",
          "explanation": "Tránh shuffle đắt đỏ qua mạng bằng cách broadcast bảng nhỏ tới toàn bộ các worker nodes, tăng tốc độ xử lý lên nhiều lần.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "spark-catalyst-optimization.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Trình tối ưu hóa Catalyst; Tối ưu hóa các phép Join lớn",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.catalyst",
            "spark-catalyst-optimization.idea.joins"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Apache Spark: Bộ tối ưu hóa Catalyst & Tuning Hiệu năng",
      "sourceIds": [
        "src.official.spark"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "spark-rdd-dataframes",
    "title": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
    "summary": "Tính toán dữ liệu quy mô lớn trên bộ nhớ phân tán bằng Spark DataFrame API, Catalyst Optimizer và xử lý lỗi shuffle.",
    "content": {
      "scope": "Apache Spark, Driver vs Executors, RDD, DataFrames, Spark SQL, Transformations vs Actions, Narrow vs Wide dependencies, Shuffle.",
      "inScope": [
        "Kiến trúc phân tán Master-Worker: Driver quản lý và Executors tính toán",
        "Sử dụng DataFrame API với biểu thức tối ưu Catalyst",
        "Phân biệt phép biến đổi hẹp (Map, Filter) và phép biến đổi rộng gây xáo trộn dữ liệu (GroupByKey, Join)",
        "Tối ưu hóa bộ nhớ và phân vùng dữ liệu để tránh lỗi OutOfMemory trên Executor"
      ],
      "outOfScope": [
        "Lập trình Spark GraphX đồ thị nâng cao."
      ],
      "outcomes": [
        {
          "id": "spark.outcome.dataframe",
          "description": "Xử lý và làm sạch tập dữ liệu terabyte bằng các thao tác DataFrame phân tán chạy trên nhiều máy chủ."
        },
        {
          "id": "spark.outcome.shuffle-tuning",
          "description": "Nhận diện các phép toán gây xáo trộn mạng (Shuffle) và tối ưu hóa bằng Broadcast Join."
        }
      ],
      "coreIdeas": [
        {
          "id": "spark.lazy-transformations",
          "title": "Spark không thực thi ngay mà xây dựng đồ thị có hướng DAG các phép toán",
          "explanation": "Chỉ khi một Action (như count(), collect(), write()) được gọi, Spark Catalyst Optimizer mới biên dịch toàn bộ đồ thị thành kế hoạch thực thi tối ưu nhất, gom nhiều thao tác lọc và tính toán vào một lượt quét duy nhất.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "spark.outcome.dataframe"
          ]
        },
        {
          "id": "spark.broadcast-join",
          "title": "Broadcast Join loại bỏ việc xáo trộn mạng tốn kém khi kết hợp bảng nhỏ với bảng lớn",
          "explanation": "Nếu một trong hai bảng có kích thước nhỏ (vài chục MB), Spark sẽ sao chép toàn bộ bảng đó đến từng Executor, cho phép thực hiện phép JOIN hoàn toàn cục bộ trong RAM mà không cần truyền dữ liệu lớn qua mạng.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "spark.outcome.shuffle-tuning"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Spark không thực thi ngay mà xây dựng đồ thị có hướng DAG các phép toán; Broadcast Join loại bỏ việc xáo trộn mạng tốn kém khi kết hợp bảng nhỏ với bảng lớn",
          "coreIdeaIds": [
            "spark.lazy-transformations",
            "spark.broadcast-join"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
      "sourceIds": [
        "src.official.spark"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "spring-boot-foundations",
    "title": "Nền tảng Spring Boot",
    "summary": "Xây dựng và vận hành dịch vụ Spring Boot thông qua cấu hình, dependency injection và ranh giới HTTP.",
    "content": {
      "scope": "Cách tổ chức ứng dụng và cấu hình lúc chạy trong Spring Boot, tập trung vào ranh giới tường minh và hành vi dịch vụ có thể kiểm thử.",
      "inScope": [
        "Xây dựng và vận hành dịch vụ Spring Boot thông qua cấu hình, dependency injection và ranh giới HTTP.",
        "Cách tổ chức ứng dụng và cấu hình lúc chạy trong Spring Boot, tập trung vào ranh giới tường minh và hành vi dịch vụ có thể kiểm thử.",
        "Tổ chức bean theo trách nhiệm, tiêm phụ thuộc bắt buộc qua constructor và đưa giá trị thay đổi theo môi trường ra cấu hình ngoài ứng dụng.",
        "Dùng profile để chọn bộ cấu hình có chủ đích, hiểu precedence và xác thực cấu hình bắt buộc lúc khởi động."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện.",
        "Spring Cloud config server, dynamic secret rotation và deployment cụ thể của từng cloud nằm ngoài scope nền tảng này."
      ],
      "outcomes": [
        {
          "id": "spring-boot-foundations.outcome.di-config",
          "description": "Tổ chức bean theo trách nhiệm, tiêm phụ thuộc bắt buộc qua constructor và đưa giá trị thay đổi theo môi trường ra cấu hình ngoài ứng dụng."
        },
        {
          "id": "spring-boot-foundations.outcome.profiles",
          "description": "Dùng profile để chọn bộ cấu hình có chủ đích, hiểu precedence và xác thực cấu hình bắt buộc lúc khởi động."
        }
      ],
      "coreIdeas": [
        {
          "id": "sb.di",
          "title": "Application context tạo collaborator đã khai báo",
          "explanation": "Spring Boot dựng application context và đăng ký bean từ component scanning, auto-configuration hoặc khai báo cấu hình. Constructor injection làm phụ thuộc bắt buộc hiện ngay trên API khởi tạo, giúp test tạo service với collaborator giả lập mà không cần boot toàn bộ context. Hãy giữ bean theo vai trò và tránh lấy mọi dịch vụ tùy ý từ một service locator toàn cục.",
          "sourceIds": [
            "spring.boot.4_1_reference"
          ],
          "outcomeIds": [
            "spring-boot-foundations.outcome.di-config"
          ]
        },
        {
          "id": "sb.config",
          "title": "Cấu hình ngoài mã và có thứ tự ưu tiên",
          "explanation": "Spring Boot nạp property từ nhiều nguồn như command line, biến môi trường, tệp cấu hình và profile. Giá trị ưu tiên cao hơn có thể ghi đè giá trị thấp; vì vậy phải chỉ ra nguồn cấu hình thực sự được dùng khi chẩn đoán. Ràng buộc và kiểm tra giá trị bắt buộc khi khởi động giúp lỗi môi trường lộ sớm. Secret không thuộc committed properties hoặc image.",
          "sourceIds": [
            "spring.boot.4_1_reference"
          ],
          "outcomeIds": [
            "spring-boot-foundations.outcome.di-config"
          ]
        },
        {
          "id": "sb.profiles",
          "title": "Profile chọn cấu hình theo điều kiện đã định",
          "explanation": "Profile cho phép bật nhóm bean hoặc cấu hình khi điều kiện môi trường đúng; chúng không nên tạo hai cách hiểu khác nhau cho invariant nghiệp vụ. Khai báo profile được kích hoạt và vị trí file cấu hình rõ ràng để người vận hành có thể xác định kết quả hợp thành. Test nên xác nhận cả cấu hình mặc định lẫn profile có ảnh hưởng quan trọng.",
          "sourceIds": [
            "spring.boot.4_1_reference"
          ],
          "outcomeIds": [
            "spring-boot-foundations.outcome.profiles"
          ]
        }
      ],
      "sourceIds": [
        "spring.boot.4_1_reference"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "spring.boot.4_1_reference",
          "supports": "Application context tạo collaborator đã khai báo; Cấu hình ngoài mã và có thứ tự ưu tiên; Profile chọn cấu hình theo điều kiện đã định",
          "coreIdeaIds": [
            "sb.di",
            "sb.config",
            "sb.profiles"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Spring Boot",
      "sourceIds": [
        "spring.boot.4_1_reference"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spring-boot-operations",
    "title": "Health, Actuator và đóng gói Spring Boot",
    "summary": "Exposé tín hiệu vận hành theo quyền tối thiểu và tạo executable artifact với cấu hình môi trường bên ngoài.",
    "content": {
      "scope": "Actuator health/probes và endpoint access, cùng đóng gói executable archive bằng Maven. Chiến lược CI, hạ tầng cloud và policy quan sát production nằm ngoài scope.",
      "inScope": [
        "Health/readiness/liveness theo mục đích",
        "Exposure và access control cho Actuator",
        "Executable archive và external configuration"
      ],
      "outOfScope": [
        "Vendor observability, orchestration policy và triển khai cloud cụ thể."
      ],
      "outcomes": [
        {
          "id": "spring-boot-operations.outcome.actuator",
          "description": "Chọn endpoint/health signal cần expose và giới hạn truy cập; phân biệt readiness với liveness theo hành vi phục hồi mong muốn."
        },
        {
          "id": "spring-boot-operations.outcome.package-config",
          "description": "Đóng gói ứng dụng thành executable archive và cấp cấu hình riêng của môi trường ngoài artifact, không nhúng secret."
        }
      ],
      "coreIdeas": [
        {
          "id": "sbo.actuator",
          "title": "Health endpoint là tín hiệu có hợp đồng",
          "explanation": "Actuator cung cấp health và các endpoint vận hành nhưng không nên mở toàn bộ mặc định ra mạng công khai. Expose đúng nhóm endpoint và thêm kiểm soát access. Readiness quyết định instance có nhận traffic không; liveness chỉ nên thất bại khi process cần được restart. Đưa mọi dependency bên ngoài vào liveness có thể làm sự cố dependency khiến toàn bộ instance restart đồng loạt.",
          "sourceIds": [
            "spring.boot.4_1.actuator"
          ],
          "outcomeIds": [
            "spring-boot-operations.outcome.actuator"
          ]
        },
        {
          "id": "sbo.package",
          "title": "Artifact giữ nguyên, cấu hình thay theo môi trường",
          "explanation": "Spring Boot Maven plugin có thể repackage output thành executable archive và hỗ trợ layered archive. Tạo artifact một lần rồi đưa giá trị môi trường từ config source lúc chạy; secret không thuộc POM, repository hoặc layer image. Ghi rõ Maven plugin behavior trong ví dụ, không suy ra cùng lệnh cho Gradle.",
          "sourceIds": [
            "spring.boot.4_1.packaging",
            "spring.boot.4_1_reference",
            "backend.github-actions.secrets"
          ],
          "outcomeIds": [
            "spring-boot-operations.outcome.package-config"
          ]
        }
      ],
      "sourceIds": [
        "spring.boot.4_1.actuator",
        "spring.boot.4_1.packaging",
        "spring.boot.4_1_reference",
        "backend.github-actions.secrets"
      ],
      "learningReferences": [
        {
          "sourceId": "spring.boot.4_1.actuator",
          "supports": "Health endpoint là tín hiệu có hợp đồng",
          "coreIdeaIds": [
            "sbo.actuator"
          ]
        },
        {
          "sourceId": "spring.boot.4_1.packaging",
          "supports": "Artifact giữ nguyên, cấu hình thay theo môi trường",
          "coreIdeaIds": [
            "sbo.package"
          ]
        },
        {
          "sourceId": "spring.boot.4_1_reference",
          "supports": "Artifact giữ nguyên, cấu hình thay theo môi trường",
          "coreIdeaIds": [
            "sbo.package"
          ]
        },
        {
          "sourceId": "backend.github-actions.secrets",
          "supports": "Artifact giữ nguyên, cấu hình thay theo môi trường",
          "coreIdeaIds": [
            "sbo.package"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring Boot Actuator, health and packaging",
      "sourceIds": [
        "spring.boot.4_1.actuator",
        "spring.boot.4_1.packaging",
        "spring.boot.4_1_reference",
        "backend.github-actions.secrets"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spring-boot-persistence",
    "title": "Persistence và transaction với Spring Data JPA",
    "summary": "Đặt ranh giới transaction theo use case, hiểu hành vi repository và đối chiếu với isolation của database.",
    "content": {
      "scope": "Repository Spring Data JPA, transaction boundary và tình huống đọc/ghi đồng thời theo PostgreSQL minh họa. Mapping entity nâng cao, distributed transaction và ORM tuning nằm ngoài scope.",
      "inScope": [
        "Repository method và transaction mặc định",
        "Use-case transaction để bảo vệ invariant",
        "Commit/rollback/isolation cùng lỗi đồng thời"
      ],
      "outOfScope": [
        "Distributed transaction, XA coordination, cache second-level và tuning ORM cho workload production."
      ],
      "outcomes": [
        {
          "id": "spring-boot-persistence.outcome.repository",
          "description": "Đặt repository phía sau application/service boundary và biết transaction metadata mặc định của Spring Data JPA repository method."
        },
        {
          "id": "spring-boot-persistence.outcome.transaction",
          "description": "Đặt transaction ngắn quanh các thao tác dữ liệu phải cùng thành công/thất bại; giải thích isolation/rollback và không kéo I/O ngoài vào transaction."
        }
      ],
      "coreIdeas": [
        {
          "id": "sbp.repository",
          "title": "Repository API không phải nơi đặt toàn bộ use case",
          "explanation": "Spring Data repository cung cấp thao tác truy vấn/lưu theo abstraction và có transaction rules riêng cho method kế thừa. Khi một use case cập nhật nhiều entity hoặc kiểm tra invariant, đặt boundary ở application operation để mọi thao tác cần thiết cùng commit/rollback. Tên method thuận tiện không đảm bảo quyền truy cập hay tính đúng của nghiệp vụ.",
          "sourceIds": [
            "spring.data.jpa.transactions.4_1_1"
          ],
          "outcomeIds": [
            "spring-boot-persistence.outcome.repository"
          ]
        },
        {
          "id": "sbp.transaction",
          "title": "Transaction chỉ bao bọc invariant cần tính nguyên tử",
          "explanation": "Một transaction nhóm thay đổi DB thành một đơn vị commit hoặc rollback theo isolation level. Giữ transaction ngắn; gọi HTTP, chờ queue hoặc thực hiện I/O lâu bên trong sẽ giữ lock/connection trong khi dependency bên ngoài không tham gia rollback. Sau serialization failure/deadlock, retry phải lặp toàn bộ use case an toàn; không chỉ lặp câu cuối.",
          "sourceIds": [
            "spring.data.jpa.transactions.4_1_1",
            "postgresql.18.isolation"
          ],
          "outcomeIds": [
            "spring-boot-persistence.outcome.transaction"
          ]
        }
      ],
      "sourceIds": [
        "spring.data.jpa.transactions.4_1_1",
        "postgresql.18.isolation"
      ],
      "learningReferences": [
        {
          "sourceId": "spring.data.jpa.transactions.4_1_1",
          "supports": "Repository API không phải nơi đặt toàn bộ use case; Transaction chỉ bao bọc invariant cần tính nguyên tử",
          "coreIdeaIds": [
            "sbp.repository",
            "sbp.transaction"
          ]
        },
        {
          "sourceId": "postgresql.18.isolation",
          "supports": "Transaction chỉ bao bọc invariant cần tính nguyên tử",
          "coreIdeaIds": [
            "sbp.transaction"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring Data JPA persistence and transaction boundaries",
      "sourceIds": [
        "spring.data.jpa.transactions.4_1_1",
        "postgresql.18.isolation"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spring-boot-security",
    "title": "Spring Security và authorization theo resource",
    "summary": "Cấu hình lớp xác thực của Spring rõ ràng và vẫn kiểm tra quyền của actor trên resource ở service.",
    "content": {
      "scope": "Spring Security cho web MVC và phân biệt xác thực với authorization theo resource/tenant. OAuth provider operation, SAML federation và identity platform nằm ngoài scope.",
      "inScope": [
        "Security filter chain và request authentication",
        "Rule cho route/role",
        "Ownership/tenant check trong use case"
      ],
      "outOfScope": [
        "Triển khai OAuth authorization server, federation provider và policy engine riêng."
      ],
      "outcomes": [
        {
          "id": "spring-boot-security.outcome.authentication",
          "description": "Dùng security filter chain để thiết lập danh tính và rule request; không nhầm danh tính hợp lệ với quyền trên từng bản ghi."
        },
        {
          "id": "spring-boot-security.outcome.resource-authorization",
          "description": "Kiểm tra actor/resource ownership hoặc tenant tại service boundary trên mọi đường gọi, kể cả nội bộ."
        }
      ],
      "coreIdeas": [
        {
          "id": "sbs.filter-chain",
          "title": "Filter chain thiết lập ranh giới request được xác thực",
          "explanation": "Khi Spring Security có mặt trên classpath, Spring Boot áp dụng mặc định bảo vệ cho web application. Cấu hình rõ filter chain, matcher và cách lấy principal để mỗi endpoint có hành vi kiểm tra dự kiến; test cả route cho phép lẫn route từ chối. Không để việc thêm starter vô tình đổi contract mà không có kiểm tra.",
          "sourceIds": [
            "spring.boot.4_1.security"
          ],
          "outcomeIds": [
            "spring-boot-security.outcome.authentication"
          ]
        },
        {
          "id": "sbs.ownership",
          "title": "Authentication không chứng minh ownership",
          "explanation": "Principal cho biết caller đã xác thực theo cơ chế hiện tại; route role có thể lọc nhóm thao tác nhưng ID object do client cung cấp vẫn phải được đối chiếu với actor/tenant hiện tại. Thực hiện ownership check ở nơi load hoặc mutation resource để mọi caller đều đi qua. Actuator/admin endpoints có trust boundary khác endpoint nghiệp vụ và cần access policy riêng.",
          "sourceIds": [
            "spring.boot.4_1.security",
            "owasp.rest_security"
          ],
          "outcomeIds": [
            "spring-boot-security.outcome.resource-authorization"
          ]
        }
      ],
      "sourceIds": [
        "spring.boot.4_1.security",
        "owasp.rest_security"
      ],
      "learningReferences": [
        {
          "sourceId": "spring.boot.4_1.security",
          "supports": "Filter chain thiết lập ranh giới request được xác thực; Authentication không chứng minh ownership",
          "coreIdeaIds": [
            "sbs.filter-chain",
            "sbs.ownership"
          ]
        },
        {
          "sourceId": "owasp.rest_security",
          "supports": "Authentication không chứng minh ownership",
          "coreIdeaIds": [
            "sbs.ownership"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring Security authentication and authorization",
      "sourceIds": [
        "spring.boot.4_1.security",
        "owasp.rest_security"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spring-boot-testing",
    "title": "Unit và integration test cho Spring Boot",
    "summary": "Chọn test boundary theo câu hỏi: policy nhanh, wiring framework hay persistence tương tác thật.",
    "content": {
      "scope": "JUnit trên Spring Boot, test slice/application context và tích hợp persistence ở mức xác minh contract. Performance/load test và bộ test end-to-end của nhiều service nằm ngoài scope.",
      "inScope": [
        "Unit test service policy",
        "Spring context/test slices",
        "Persistence test với dialect phù hợp"
      ],
      "outOfScope": [
        "Load test production, test liên service qua môi trường thật và xác nhận hiệu quả học tập."
      ],
      "outcomes": [
        {
          "id": "spring-boot-testing.outcome.unit-context",
          "description": "Tách unit test policy khỏi test dựng Spring context và chọn test slice khi slice đó vẫn bao phủ wiring cần xác nhận."
        },
        {
          "id": "spring-boot-testing.outcome.persistence",
          "description": "Kiểm tra serialization và persistence trên database/dialect phù hợp với claim; không xem test embedded database là PostgreSQL compatibility proof."
        }
      ],
      "coreIdeas": [
        {
          "id": "sbt.unit-context",
          "title": "Unit test và context test trả lời câu hỏi khác nhau",
          "explanation": "Unit test một service với collaborator thay thế xác nhận quy tắc nghiệp vụ nhanh mà không boot container. `@SpringBootTest` xác nhận nhiều phần cấu hình cùng hoạt động trong application context; test slice giới hạn auto-configuration cho một lớp như MVC. Chỉ nâng tầng khi hành vi phụ thuộc framework wiring, conversion hoặc security thật.",
          "sourceIds": [
            "spring.boot.4_1.testing",
            "java.junit.6_1_3"
          ],
          "outcomeIds": [
            "spring-boot-testing.outcome.unit-context"
          ]
        },
        {
          "id": "sbt.persistence",
          "title": "Chọn database test cho claim cần kiểm tra",
          "explanation": "Test với H2/embedded DB có thể nhanh nhưng dialect, locking, type và query plan khác PostgreSQL. Nếu claim liên quan SQL cụ thể, chạy trên cùng engine/version trong test có cleanup rõ ràng. Tách data fixture cho từng test và assert state sau rollback/commit để không làm test sau phụ thuộc thứ tự chạy.",
          "sourceIds": [
            "spring.boot.4_1.testing",
            "spring.data.jpa.transactions.4_1_1",
            "postgresql.18.isolation"
          ],
          "outcomeIds": [
            "spring-boot-testing.outcome.persistence"
          ]
        }
      ],
      "sourceIds": [
        "spring.boot.4_1.testing",
        "java.junit.6_1_3",
        "spring.data.jpa.transactions.4_1_1",
        "postgresql.18.isolation"
      ],
      "learningReferences": [
        {
          "sourceId": "spring.boot.4_1.testing",
          "supports": "Unit test và context test trả lời câu hỏi khác nhau; Chọn database test cho claim cần kiểm tra",
          "coreIdeaIds": [
            "sbt.unit-context",
            "sbt.persistence"
          ]
        },
        {
          "sourceId": "java.junit.6_1_3",
          "supports": "Unit test và context test trả lời câu hỏi khác nhau",
          "coreIdeaIds": [
            "sbt.unit-context"
          ]
        },
        {
          "sourceId": "spring.data.jpa.transactions.4_1_1",
          "supports": "Chọn database test cho claim cần kiểm tra",
          "coreIdeaIds": [
            "sbt.persistence"
          ]
        },
        {
          "sourceId": "postgresql.18.isolation",
          "supports": "Chọn database test cho claim cần kiểm tra",
          "coreIdeaIds": [
            "sbt.persistence"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring Boot unit and integration testing",
      "sourceIds": [
        "spring.boot.4_1.testing",
        "java.junit.6_1_3",
        "spring.data.jpa.transactions.4_1_1",
        "postgresql.18.isolation"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spring-boot-web",
    "title": "Spring Boot MVC, validation và lỗi HTTP",
    "summary": "Nối request HTTP với controller/use case, kiểm tra input trước side effect và trả lỗi ổn định, không lộ chi tiết nội bộ.",
    "content": {
      "scope": "Servlet-based Spring MVC, binding/Bean Validation và ranh giới xử lý lỗi cho một HTTP API. WebFlux, API version strategy và thiết kế HTTP tổng quát nằm ngoài scope.",
      "inScope": [
        "Controller và message conversion",
        "Bean Validation trên request data",
        "Mapping lỗi sang HTTP response ổn định"
      ],
      "outOfScope": [
        "WebFlux implementation, API gateway policy và authentication/authorization policy."
      ],
      "outcomes": [
        {
          "id": "spring-boot-web.outcome.mvc",
          "description": "Diễn giải đường request từ mapping/binding qua controller đến response serialization và phân biệt lỗi framework với lỗi nghiệp vụ."
        },
        {
          "id": "spring-boot-web.outcome.validation-errors",
          "description": "Validate shape/domain input trước side effect và map lỗi sang response ổn định không chứa stack trace hoặc secret."
        }
      ],
      "coreIdeas": [
        {
          "id": "sbw.mvc-flow",
          "title": "Controller là adapter HTTP cho use case",
          "explanation": "Spring MVC ánh xạ method/path, bind dữ liệu request, chuyển đổi body qua message converter rồi serialize response. Giữ quyết định nghiệp vụ ở service để controller xử lý giao thức thay vì trở thành nơi thực hiện nhiều policy. Tách status code, body và error code trong response contract để client có thể xử lý mà không đọc exception text.",
          "sourceIds": [
            "spring.boot.4_1.mvc"
          ],
          "outcomeIds": [
            "spring-boot-web.outcome.mvc"
          ]
        },
        {
          "id": "sbw.validation",
          "title": "Bean Validation chặn input lỗi, không cấp quyền",
          "explanation": "Constraint annotation như `@NotNull` hoặc giới hạn độ dài giúp báo sớm dữ liệu không đạt shape/domain đã khai báo. Validation phải diễn ra trước side effect, nhưng một ID hợp lệ vẫn có thể trỏ tới resource mà actor không sở hữu; authorization là bước riêng ở service boundary. Map field violation sang lỗi client có thể dùng, giữ error shape ổn định và không phản chiếu exception/stack trace.",
          "sourceIds": [
            "spring.framework.bean-validation",
            "spring.boot.4_1.mvc",
            "owasp.rest_security"
          ],
          "outcomeIds": [
            "spring-boot-web.outcome.validation-errors"
          ]
        }
      ],
      "sourceIds": [
        "spring.boot.4_1.mvc",
        "spring.framework.bean-validation",
        "owasp.rest_security"
      ],
      "learningReferences": [
        {
          "sourceId": "spring.boot.4_1.mvc",
          "supports": "Controller là adapter HTTP cho use case; Bean Validation chặn input lỗi, không cấp quyền",
          "coreIdeaIds": [
            "sbw.mvc-flow",
            "sbw.validation"
          ]
        },
        {
          "sourceId": "spring.framework.bean-validation",
          "supports": "Bean Validation chặn input lỗi, không cấp quyền",
          "coreIdeaIds": [
            "sbw.validation"
          ]
        },
        {
          "sourceId": "owasp.rest_security",
          "supports": "Bean Validation chặn input lỗi, không cấp quyền",
          "coreIdeaIds": [
            "sbw.validation"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring MVC, request validation and error handling",
      "sourceIds": [
        "spring.boot.4_1.mvc",
        "spring.framework.bean-validation",
        "owasp.rest_security"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "spring-data-jpa",
    "title": "Truy cập dữ liệu với Spring Data JPA và Hibernate",
    "summary": "Mô hình hóa thực thể quan hệ, quản lý giao dịch @Transactional, tối ưu hóa truy vấn N+1 và repository pattern trong Java.",
    "content": {
      "scope": "Spring Data JPA, Hibernate ORM, Entity mapping, JpaRepository, @Transactional, N+1 problem, FetchType.",
      "inScope": [
        "Định nghĩa thực thể với @Entity, @Table, @Id",
        "Quan hệ @OneToMany, @ManyToOne và FetchType.LAZY",
        "Viết repository interface tự sinh truy vấn",
        "Quản lý giao dịch với @Transactional và xử lý bài toán N+1 với EntityGraph hoặc JOIN FETCH"
      ],
      "outOfScope": [
        "Tự viết custom Hibernate bytecode enhancement."
      ],
      "outcomes": [
        {
          "id": "spring-jpa.outcome.transactions",
          "description": "Đảm bảo tính toàn vẹn dữ liệu qua ranh giới giao dịch @Transactional có cấu hình rollback rõ ràng."
        },
        {
          "id": "spring-jpa.outcome.n-plus-one",
          "description": "Phát hiện và loại trừ triệt để lỗi truy vấn N+1 bằng cách sử dụng Fetch JOIN hoặc EntityGraph."
        }
      ],
      "coreIdeas": [
        {
          "id": "spring.transactional-proxy",
          "title": "@Transactional tạo ra proxy quản lý commit hoặc rollback tự động",
          "explanation": "Nếu phương thức ném ra RuntimeException, giao dịch sẽ tự động rollback. Cần chú ý không gọi phương thức @Transactional nội bộ từ cùng một class vì cuộc gọi sẽ không đi qua Spring proxy.",
          "sourceIds": [
            "src.official.spring-boot"
          ],
          "outcomeIds": [
            "spring-jpa.outcome.transactions"
          ]
        },
        {
          "id": "spring.n-plus-one-problem",
          "title": "Bài toán N+1 phát sinh khi truy cập quan hệ Lazy trong vòng lặp",
          "explanation": "Một truy vấn ban đầu lấy N bản ghi cha, sau đó Hibernate thực hiện thêm N truy vấn con để lấy quan hệ. Dùng `JOIN FETCH` trong JPQL để nạp cả cha lẫn con chỉ trong một câu lệnh SQL duy nhất.",
          "sourceIds": [
            "src.official.spring-boot"
          ],
          "outcomeIds": [
            "spring-jpa.outcome.n-plus-one"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spring-boot"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spring-boot",
          "supports": "@Transactional tạo ra proxy quản lý commit hoặc rollback tự động; Bài toán N+1 phát sinh khi truy cập quan hệ Lazy trong vòng lặp",
          "coreIdeaIds": [
            "spring.transactional-proxy",
            "spring.n-plus-one-problem"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Truy cập dữ liệu với Spring Data JPA và Hibernate",
      "sourceIds": [
        "src.official.spring-boot"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "spring-security-jwt",
    "title": "Bảo mật Spring Boot: Spring Security, JWT và OAuth2 Resource Server",
    "summary": "Thiết lập bộ lọc bảo mật SecurityFilterChain, xác thực người dùng không trạng thái (stateless) bằng JSON Web Token và phân quyền.",
    "content": {
      "scope": "Spring Security 6+, SecurityFilterChain, AuthenticationManager, JWT validation, Method security (@PreAuthorize).",
      "inScope": [
        "Cấu hình SecurityFilterChain bean",
        "Tạo OncePerRequestFilter xác thực JWT bearer token",
        "Thiết lập Authentication trong SecurityContextHolder",
        "Phân quyền chi tiết trên phương thức bằng @PreAuthorize"
      ],
      "outOfScope": [
        "Dựng một Authorization Server hoàn chỉnh từ đầu."
      ],
      "outcomes": [
        {
          "id": "spring-sec.outcome.filter-chain",
          "description": "Cấu hình chuỗi bộ lọc bảo mật Spring Security không dùng session cho kiến trúc REST API."
        },
        {
          "id": "spring-sec.outcome.jwt",
          "description": "Trích xuất, giải mã và xác minh tính toàn vẹn của JWT token trước khi cho phép truy cập tài nguyên."
        }
      ],
      "coreIdeas": [
        {
          "id": "spring.security-filter-chain",
          "title": "Spring Security hoạt động dựa trên một chuỗi các servlet filter lồng nhau",
          "explanation": "Mọi HTTP request đều phải đi qua chuỗi filter này. Tại đây, token được giải mã, danh tính được xác minh và lưu vào `SecurityContextHolder` trước khi chuyển tiếp cho Controller.",
          "sourceIds": [
            "src.official.spring-boot"
          ],
          "outcomeIds": [
            "spring-sec.outcome.filter-chain"
          ]
        },
        {
          "id": "spring.stateless-jwt",
          "title": "Kiến trúc stateless không lưu trữ session người dùng trong RAM của server",
          "explanation": "Server chỉ cần kiểm tra chữ ký số của token bằng khóa bí mật hoặc public key. Điều này cho phép mở rộng ứng dụng theo chiều ngang (scale-out) mà không cần cấu hình sticky session.",
          "sourceIds": [
            "src.official.spring-boot"
          ],
          "outcomeIds": [
            "spring-sec.outcome.jwt"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spring-boot"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spring-boot",
          "supports": "Spring Security hoạt động dựa trên một chuỗi các servlet filter lồng nhau; Kiến trúc stateless không lưu trữ session người dùng trong RAM của server",
          "coreIdeaIds": [
            "spring.security-filter-chain",
            "spring.stateless-jwt"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bảo mật Spring Boot: Spring Security, JWT và OAuth2 Resource Server",
      "sourceIds": [
        "src.official.spring-boot"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "sql",
    "title": "SQL",
    "summary": "Truy vấn và cập nhật dữ liệu quan hệ bằng join, lọc, tổng hợp, constraint và transaction; suy luận tường minh về NULL và hình dạng kết quả.",
    "content": {
      "scope": "Nền tảng truy vấn quan hệ và transaction cho lập trình viên ứng dụng cùng người làm dữ liệu. Các khái niệm dùng chung được ưu tiên; hành vi riêng của PostgreSQL được ghi rõ khi cần.",
      "inScope": [
        "Table, khóa, constraint, lọc, join và tổng hợp",
        "NULL và logic ba trị",
        "DML, transaction cơ bản và index như khái niệm lập kế hoạch truy vấn",
        "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
        "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
        "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation."
      ],
      "outOfScope": [
        "Quản trị database và sao lưu",
        "Kiến trúc database phân tán",
        "Toàn bộ cú pháp theo dialect hoặc tối ưu truy vấn chuyên sâu"
      ],
      "outcomes": [
        {
          "id": "sql.outcome.select-null",
          "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng."
        },
        {
          "id": "sql.outcome.joins-grain",
          "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn."
        },
        {
          "id": "sql.outcome.aggregation",
          "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation."
        }
      ],
      "coreIdeas": [
        {
          "id": "sql.select-null",
          "title": "NULL làm predicate có giá trị chưa biết",
          "explanation": "SQL dùng true, false và unknown cho biểu thức logic có NULL. `WHERE` chỉ giữ hàng khi predicate true, nên `column = NULL` không tìm được giá trị thiếu; hãy dùng `IS NULL` hoặc `IS NOT NULL`. So sánh `NOT IN` cũng có thể trả unknown nếu tập con chứa NULL. Nêu rõ cách xử lý missing data trước khi viết điều kiện.",
          "sourceIds": [
            "postgresql.18.tutorial.select",
            "postgresql.18.tutorial"
          ],
          "outcomeIds": [
            "sql.outcome.select-null"
          ]
        },
        {
          "id": "sql.joins-grain",
          "title": "Join có thể đổi số hàng dù cú pháp hợp lệ",
          "explanation": "Trước khi join, nói mỗi hàng đại diện cho điều gì và khóa nào liên kết hai bảng. Một hàng cha join nhiều hàng con làm số hàng tăng; join thiếu hoặc sai khóa có thể nhân chéo dữ liệu. LEFT JOIN giữ hàng bên trái không có đối tác bằng cách điền NULL ở phía phải, nhưng predicate đặt ở WHERE trên cột phải có thể loại chính những hàng đó. So số đếm và khóa sau join với grain mong muốn.",
          "sourceIds": [
            "postgresql.18.joins"
          ],
          "outcomeIds": [
            "sql.outcome.joins-grain"
          ]
        },
        {
          "id": "sql.aggregation",
          "title": "GROUP BY gom hàng ở một grain mới",
          "explanation": "Aggregate như `count`, `sum` hay `max` thu gọn mỗi nhóm thành một kết quả; các cột không aggregate phải phù hợp khóa nhóm theo quy tắc dialect. `WHERE` lọc hàng trước khi gom, còn `HAVING` lọc nhóm sau khi aggregate. Nếu join làm nhân hàng trước đó, tổng cũng bị nhân nên hãy kiểm tra grain ngay trước bước nhóm.",
          "sourceIds": [
            "postgresql.18.tutorial.aggregation",
            "postgresql.18.tutorial"
          ],
          "outcomeIds": [
            "sql.outcome.aggregation"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.tutorial.select",
        "postgresql.18.tutorial",
        "postgresql.18.joins",
        "postgresql.18.tutorial.aggregation"
      ],
      "granularityRationale": "Truy vấn quan hệ, NULL, aggregation, constraint và transaction tạo thành một gói SQL dùng chung giữa các vai trò. Quản trị, hệ phân tán và tối ưu chuyên sâu có mục tiêu riêng.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra giữ hàng sau join, hành vi NULL, grain tổng hợp, constraint và atomicity; không biến nội dung thành danh sách cú pháp dialect.",
      "learningReferences": [
        {
          "sourceId": "postgresql.18.tutorial.select",
          "supports": "NULL làm predicate có giá trị chưa biết",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial",
          "supports": "NULL làm predicate có giá trị chưa biết; GROUP BY gom hàng ở một grain mới",
          "coreIdeaIds": [
            "sql.select-null",
            "sql.aggregation"
          ]
        },
        {
          "sourceId": "postgresql.18.joins",
          "supports": "Join có thể đổi số hàng dù cú pháp hợp lệ",
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.aggregation",
          "supports": "GROUP BY gom hàng ở một grain mới",
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "SQL",
      "sourceIds": [
        "postgresql.18.tutorial.select",
        "postgresql.18.tutorial",
        "postgresql.18.joins",
        "postgresql.18.tutorial.aggregation"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "sql-advanced-queries",
    "title": "Subquery, CTE và window function",
    "summary": "Chia truy vấn nhiều bước mà vẫn giữ grain đầu ra và phân biệt phép tổng hợp với phép tính trên cửa sổ.",
    "content": {
      "scope": "Subquery, CTE thường/đệ quy và window function trong PostgreSQL 18; dùng nguyên tắc row grain trước khi tối ưu query. Không bao gồm tuning planner nâng cao.",
      "inScope": [
        "Subquery và CTE",
        "CTE đệ quy theo quan hệ",
        "PARTITION/ORDER/frame cho window function"
      ],
      "outOfScope": [
        "Tuning vật hóa CTE, query rewrite nâng cao và planner-specific optimization."
      ],
      "outcomes": [
        {
          "id": "sql-advanced-queries.outcome.subquery-cte",
          "description": "Dùng subquery hoặc CTE để đặt tên bước tính; kiểm tra khóa/grain trung gian và không giả định CTE luôn nhanh hơn."
        },
        {
          "id": "sql-advanced-queries.outcome.window",
          "description": "Viết window function nêu rõ partition, order và frame, đồng thời giữ lại mỗi hàng đầu vào."
        }
      ],
      "coreIdeas": [
        {
          "id": "saq.intermediate-grain",
          "title": "Bước trung gian cần có khóa và grain tường minh",
          "explanation": "Subquery giúp lọc/tổng hợp trước khi join; CTE đặt tên cho tập kết quả có thể dùng tiếp và có thể đệ quy khi lần theo quan hệ. Ghi grain và key của mỗi bước để phát hiện join nhân hàng. PostgreSQL có quy tắc planner/materialization theo phiên bản; CTE là công cụ tổ chức truy vấn, không phải cam kết tăng tốc.",
          "sourceIds": [
            "sql.postgresql18.with",
            "postgresql.18.tutorial.select"
          ],
          "outcomeIds": [
            "sql-advanced-queries.outcome.subquery-cte"
          ]
        },
        {
          "id": "saq.window",
          "title": "Window function tính trên nhóm nhưng không gộp dòng",
          "explanation": "Khác `GROUP BY`, window function thêm giá trị tính được cho mỗi hàng hiện có. `PARTITION BY` chia nhóm; `ORDER BY` chọn trật tự; frame quy định các hàng trong cửa sổ tính tại vị trí hiện tại. Nếu bài toán cần running total, rank hoặc hàng trước/sau, viết frame/order rõ để kết quả không phụ thuộc default ngoài ý định.",
          "sourceIds": [
            "postgresql.18.tutorial.windows",
            "postgresql.18.tutorial.aggregation"
          ],
          "outcomeIds": [
            "sql-advanced-queries.outcome.window"
          ]
        }
      ],
      "sourceIds": [
        "sql.postgresql18.with",
        "postgresql.18.tutorial.select",
        "postgresql.18.tutorial.windows",
        "postgresql.18.tutorial.aggregation"
      ],
      "learningReferences": [
        {
          "sourceId": "sql.postgresql18.with",
          "supports": "Bước trung gian cần có khóa và grain tường minh",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.select",
          "supports": "Bước trung gian cần có khóa và grain tường minh",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.windows",
          "supports": "Window function tính trên nhóm nhưng không gộp dòng",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.aggregation",
          "supports": "Window function tính trên nhóm nhưng không gộp dòng",
          "coreIdeaIds": [
            "saq.window"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL subqueries, common table expressions and window functions",
      "sourceIds": [
        "sql.postgresql18.with",
        "postgresql.18.tutorial.select",
        "postgresql.18.tutorial.windows",
        "postgresql.18.tutorial.aggregation"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "sql-indexing-query-plans",
    "title": "Chỉ mục SQL và Phân tích Kế hoạch Thực thi (EXPLAIN)",
    "summary": "Tối ưu hóa tốc độ truy vấn cơ sở dữ liệu quan hệ bằng chỉ mục B-Tree, Composite index và đọc hiểu kế hoạch thực thi EXPLAIN.",
    "content": {
      "scope": "B-Tree Index, Composite index left-prefix rule, Clustered vs Non-clustered, EXPLAIN / EXPLAIN ANALYZE, Seq Scan vs Index Scan.",
      "inScope": [
        "Cơ chế hoạt động của cây B-Tree",
        "Quy tắc tiền tố bên trái của composite index",
        "Đọc chi phí (cost) và thời gian chạy thực tế trong EXPLAIN ANALYZE",
        "Tránh chỉ mục không hoạt động do hàm ép kiểu ngầm"
      ],
      "outOfScope": [
        "Thiết kế thuật toán phân giải con trỏ B+ Tree ở mức C code engine."
      ],
      "outcomes": [
        {
          "id": "sql-index.outcome.explain",
          "description": "Sử dụng lệnh EXPLAIN để phát hiện các truy vấn quét toàn bộ bảng (Seq Scan) gây lãng phí I/O đĩa."
        },
        {
          "id": "sql-index.outcome.composite",
          "description": "Thiết kế chỉ mục kết hợp nhiều cột tuân theo đúng thứ tự lọc và sắp xếp (Equality then Range)."
        }
      ],
      "coreIdeas": [
        {
          "id": "sql.btree-structure",
          "title": "Chỉ mục B-Tree giảm độ phức tạp tìm kiếm từ O(N) xuống O(log N)",
          "explanation": "B-Tree giữ dữ liệu khóa được sắp xếp trong các trang lá có liên kết đôi. Điều này giúp database định vị nhanh chóng giá trị bằng binary search và duyệt dải (range query) hiệu quả mà không cần đọc toàn bộ dữ liệu trên đĩa.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "sql-index.outcome.explain"
          ]
        },
        {
          "id": "sql.explain-analyze",
          "title": "EXPLAIN hiển thị ước lượng của bộ tối ưu; EXPLAIN ANALYZE thực sự chạy câu lệnh để đo lường",
          "explanation": "Xem xét kỹ số hàng ước lượng (rows) so với số hàng thực tế (actual rows). Nếu có sự chênh lệch lớn, số liệu thống kê (statistics) của bảng có thể đã lỗi thời, cần chạy ANALYZE để cập nhật lại.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "sql-index.outcome.composite"
          ]
        }
      ],
      "sourceIds": [
        "src.official.postgresql"
      ],
      "examples": [
        {
          "title": "Phân tích Kế hoạch Thực thi Truy vấn với EXPLAIN ANALYZE",
          "explanation": "Xác minh Index Scan thay thế Seq Scan khi tìm kiếm theo tenant và ngày tạo.",
          "code": "EXPLAIN ANALYZE\nSELECT id, amount FROM orders\nWHERE tenant_id = 't_123' AND created_at >= '2026-01-01'\nORDER BY created_at DESC;",
          "language": "sql",
          "expectedResult": "Kế hoạch hiển thị \"Index Scan using idx_orders_tenant_created on orders\" với execution time giảm từ hàng giây xuống dưới 2 mili-giây."
        }
      ],
      "reviewQuestions": [
        {
          "id": "sql-indexing-query-plans.q1",
          "prompt": "Cho một chỉ mục Composite B-Tree trên bảng orders: `CREATE INDEX idx_orders ON orders (tenant_id, created_at, status);`. Câu truy vấn nào sau đây KHÔNG THỂ tận dụng hiệu quả chỉ mục này theo quy tắc tiền tố bên trái (Leftmost Prefix Rule)?",
          "options": [
            "SELECT * FROM orders WHERE tenant_id = \"t_1\" AND created_at > \"2026-01-01\";",
            "SELECT * FROM orders WHERE tenant_id = \"t_1\" AND status = \"PAID\";",
            "SELECT * FROM orders WHERE created_at > \"2026-01-01\" AND status = \"PAID\";",
            "SELECT * FROM orders WHERE tenant_id = \"t_1\";"
          ],
          "correctOption": 2,
          "answer": "SELECT * FROM orders WHERE created_at > \"2026-01-01\" AND status = \"PAID\";",
          "explanation": "Theo quy tắc Leftmost Prefix của cây B-Tree, chỉ mục được sắp xếp đầu tiên theo `tenant_id`. Nếu mệnh đề WHERE không chứa điều kiện lọc trên cột đầu tiên (`tenant_id`), cây B-Tree không thể thực hiện binary search để nhảy tới vị trí tương ứng, buộc bộ tối ưu phải thực hiện Full Table Scan.",
          "coreIdeaIds": [
            "sql.btree-structure"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.postgresql",
          "supports": "Chỉ mục B-Tree giảm độ phức tạp tìm kiếm từ O(N) xuống O(log N); EXPLAIN hiển thị ước lượng của bộ tối ưu; EXPLAIN ANALYZE thực sự chạy câu lệnh để đo lường",
          "coreIdeaIds": [
            "sql.btree-structure",
            "sql.explain-analyze"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chỉ mục SQL và Phân tích Kế hoạch Thực thi (EXPLAIN)",
      "sourceIds": [
        "src.official.postgresql"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "sql-query-plans",
    "title": "Index và đọc query plan",
    "summary": "Dùng EXPLAIN để hiểu lựa chọn planner và so số đo đại diện trước khi thêm index.",
    "content": {
      "scope": "Index như cấu trúc tăng tốc một số lần đọc và PostgreSQL EXPLAIN/EXPLAIN ANALYZE để so plan với workload. Thiết kế index chuyên sâu và tuning production nằm ngoài scope.",
      "inScope": [
        "Chi phí đọc/ghi/lưu trữ của index",
        "EXPLAIN estimates và plan nodes",
        "Đo actual execution có chủ đích"
      ],
      "outOfScope": [
        "Tối ưu index đa workload production và tuning cấu hình planner."
      ],
      "outcomes": [
        {
          "id": "sql-query-plans.outcome.index-tradeoff",
          "description": "Giải thích index có chi phí ghi/lưu trữ và chỉ giúp các truy vấn phù hợp với cấu trúc/index predicate."
        },
        {
          "id": "sql-query-plans.outcome.explain",
          "description": "Đọc plan node và phân biệt estimate với actual; đo trên dữ liệu/workload đại diện trước khi nhận định tối ưu."
        }
      ],
      "coreIdeas": [
        {
          "id": "sqp.index",
          "title": "Index đổi chi phí ghi lấy khả năng tìm đọc nhanh hơn",
          "explanation": "Index phụ được cập nhật khi dữ liệu đổi, chiếm dung lượng và đôi khi làm tăng write latency. Planner có thể chọn sequential scan nếu bảng nhỏ hoặc điều kiện trả nhiều hàng. Chọn index theo truy vấn thật, cardinality và thứ tự cột; không tạo một index cho mỗi column theo thói quen.",
          "sourceIds": [
            "postgresql.18.indexes"
          ],
          "outcomeIds": [
            "sql-query-plans.outcome.index-tradeoff"
          ]
        },
        {
          "id": "sqp.explain",
          "title": "EXPLAIN estimate không phải thời gian chạy",
          "explanation": "`EXPLAIN` cho biết plan node cùng ước lượng rows/cost mà planner dùng; cost không phải millisecond. `EXPLAIN ANALYZE` thực thi query và đưa actual rows/time, nên tránh chạy mù với statement có side effect. So estimated/actual rows, buffer và plan dưới dữ liệu đại diện; statistics, cache và concurrency ảnh hưởng phép đo.",
          "sourceIds": [
            "postgresql.18.explain"
          ],
          "outcomeIds": [
            "sql-query-plans.outcome.explain"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.indexes",
        "postgresql.18.explain"
      ],
      "learningReferences": [
        {
          "sourceId": "postgresql.18.indexes",
          "supports": "Index đổi chi phí ghi lấy khả năng tìm đọc nhanh hơn",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "sourceId": "postgresql.18.explain",
          "supports": "EXPLAIN estimate không phải thời gian chạy",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL indexes and query execution plans",
      "sourceIds": [
        "postgresql.18.indexes",
        "postgresql.18.explain"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "sql-safe-queries",
    "title": "Parameter binding và SQL injection",
    "summary": "Truyền giá trị bằng prepared statement và xử lý identifier động bằng allow-list tường minh.",
    "content": {
      "scope": "Ranh giới query/data, parameterized query và identifier động trong SQL ứng dụng. Phân quyền nghiệp vụ/database và query authorization nằm ngoài mục này.",
      "inScope": [
        "Prepared statements cho value",
        "Allow-list table/column/sort identifiers động",
        "Không dùng escaping thủ công làm biện pháp chính"
      ],
      "outOfScope": [
        "Thiết kế authorization đầy đủ, secrets management và database privilege review."
      ],
      "outcomes": [
        {
          "id": "sql-safe-queries.outcome.parameterization",
          "description": "Binding user value qua parameter của driver; không nối chuỗi đầu vào và allow-list identifier/order expression động."
        }
      ],
      "coreIdeas": [
        {
          "id": "ssq.bind-values",
          "title": "Tách SQL code khỏi dữ liệu đầu vào",
          "explanation": "Prepared/parameterized query gửi statement structure và user values riêng để value không bị diễn giải thành cú pháp SQL. Placeholder không thay được tên bảng, cột hoặc từ khóa; chọn các identifier động từ tập enum/allow-list do ứng dụng sở hữu. Escaping thủ công khó đúng cho mọi encoding/context và không là biện pháp thay thế parameter binding.",
          "sourceIds": [
            "sql.owasp.injection-prevention"
          ],
          "outcomeIds": [
            "sql-safe-queries.outcome.parameterization"
          ]
        }
      ],
      "sourceIds": [
        "sql.owasp.injection-prevention"
      ],
      "learningReferences": [
        {
          "sourceId": "sql.owasp.injection-prevention",
          "supports": "Tách SQL code khỏi dữ liệu đầu vào",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL parameterization and injection prevention",
      "sourceIds": [
        "sql.owasp.injection-prevention"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "sql-schema-evolution",
    "title": "DDL và migration an toàn",
    "summary": "Tạo constraint và tiến hóa schema theo bước tương thích với ứng dụng đang chạy.",
    "content": {
      "scope": "DDL/DML cơ bản, lịch sử migration có thứ tự, backfill và expand/contract khi cần nhiều phiên bản ứng dụng cùng tồn tại. Khôi phục backup và zero-downtime guarantee không nằm trong scope.",
      "inScope": [
        "CREATE/ALTER và thay đổi row bằng DML",
        "Versioned migration/schema history",
        "Expand, chuyển code/backfill rồi contract"
      ],
      "outOfScope": [
        "Cam kết zero downtime cho mọi DDL, disaster recovery và migration nhiều database/vendor."
      ],
      "outcomes": [
        {
          "id": "sql-schema-evolution.outcome.ddl-dml",
          "description": "Phân biệt thao tác thay dữ liệu bằng DML với thay cấu trúc bằng DDL, đặt constraint và xem xét lock/compatibility."
        },
        {
          "id": "sql-schema-evolution.outcome.migrations",
          "description": "Chạy migration theo version/history có thứ tự và chia thay đổi phá tương thích thành các bước expand, backfill/chuyển code rồi contract."
        }
      ],
      "coreIdeas": [
        {
          "id": "sse.ddl-dml",
          "title": "DDL và DML thay đổi hai lớp khác nhau",
          "explanation": "`INSERT`, `UPDATE` và `DELETE` sửa hàng dữ liệu; `CREATE TABLE`, `ALTER TABLE` và `DROP` sửa cấu trúc/schema. DDL có thể cần lock hoặc ảnh hưởng đến application version đang chạy. Trước khi đổi, kiểm tra consumer đang dùng cột/index nào, giới hạn transaction duration và xác nhận ràng buộc mới có thể áp dụng lên dữ liệu hiện hữu.",
          "sourceIds": [
            "postgresql.18.constraints",
            "sql.gitlab.expand-contract"
          ],
          "outcomeIds": [
            "sql-schema-evolution.outcome.ddl-dml"
          ]
        },
        {
          "id": "sse.migrations",
          "title": "Compatibility phải tồn tại trong cả thời gian rollout",
          "explanation": "Versioned migration ghi bước schema đã áp dụng để môi trường tiến theo cùng thứ tự. Với thay đổi không tương thích trực tiếp, expand bằng cấu trúc mới còn tương thích, deploy code đọc/ghi theo giai đoạn, backfill và xác minh dữ liệu, rồi chỉ drop phần cũ sau khi mọi consumer đã chuyển. Rollback schema không tự hoàn nguyên dữ liệu đã biến đổi.",
          "sourceIds": [
            "sql.flyway.migrations",
            "sql.gitlab.expand-contract"
          ],
          "outcomeIds": [
            "sql-schema-evolution.outcome.migrations"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.constraints",
        "sql.gitlab.expand-contract",
        "sql.flyway.migrations"
      ],
      "learningReferences": [
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "DDL và DML thay đổi hai lớp khác nhau",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "sourceId": "sql.gitlab.expand-contract",
          "supports": "DDL và DML thay đổi hai lớp khác nhau; Compatibility phải tồn tại trong cả thời gian rollout",
          "coreIdeaIds": [
            "sse.ddl-dml",
            "sse.migrations"
          ]
        },
        {
          "sourceId": "sql.flyway.migrations",
          "supports": "Compatibility phải tồn tại trong cả thời gian rollout",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL DDL, migrations and compatible schema evolution",
      "sourceIds": [
        "postgresql.18.constraints",
        "sql.gitlab.expand-contract",
        "sql.flyway.migrations"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "sql-transactions",
    "title": "Transaction, isolation và ràng buộc dữ liệu",
    "summary": "Giữ invariant qua commit/rollback, nhận biết cạnh tranh giao dịch và đặt integrity rule trong schema.",
    "content": {
      "scope": "Transaction block, isolation behavior và constraint phổ biến theo PostgreSQL 18; dùng transaction ngắn và tách network I/O ra ngoài. Không bao gồm distributed transaction.",
      "inScope": [
        "COMMIT/ROLLBACK",
        "Isolation và concurrency anomalies",
        "Primary/foreign/unique/check constraints"
      ],
      "outOfScope": [
        "Distributed/XA transaction, saga pattern và tuning lock production."
      ],
      "outcomes": [
        {
          "id": "sql-transactions.outcome.transaction",
          "description": "Nhóm các thay đổi cần thành công cùng nhau, xử lý lỗi bằng rollback và giải thích giới hạn isolation cho concurrent transaction."
        },
        {
          "id": "sql-transactions.outcome.constraints",
          "description": "Đặt key/constraint để database từ chối state vi phạm integrity dù writer nào gửi SQL."
        }
      ],
      "coreIdeas": [
        {
          "id": "stx.atomicity",
          "title": "Transaction kết thúc một đơn vị thay đổi",
          "explanation": "Đặt nhiều statement liên quan trong transaction để commit cùng nhau hoặc rollback khi invariant không thể giữ. Transaction ở trạng thái lỗi trong PostgreSQL phải được rollback/savepoint trước khi tiếp tục. Isolation quyết định các transaction đồng thời có thể quan sát dữ liệu thay đổi ra sao; ứng dụng cần xử lý serialization/deadlock failure thay vì cho rằng mọi câu lệnh luôn thành công.",
          "sourceIds": [
            "postgresql.18.isolation"
          ],
          "outcomeIds": [
            "sql-transactions.outcome.transaction"
          ]
        },
        {
          "id": "stx.constraints",
          "title": "Constraint bảo vệ dữ liệu tại nơi lưu",
          "explanation": "Primary key định danh hàng, foreign key yêu cầu quan hệ tồn tại, unique ngăn trùng theo cột/nhóm, còn CHECK và NOT NULL giới hạn miền. Database áp dụng các ràng buộc này cho mọi client có quyền ghi, giúp bảo vệ invariant cấu trúc khi nhiều service hoặc job cùng cập nhật. Constraint không thay authorization hoặc quy tắc cross-row phức tạp.",
          "sourceIds": [
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "sql-transactions.outcome.constraints"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.isolation",
        "postgresql.18.constraints"
      ],
      "learningReferences": [
        {
          "sourceId": "postgresql.18.isolation",
          "supports": "Transaction kết thúc một đơn vị thay đổi",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Constraint bảo vệ dữ liệu tại nơi lưu",
          "coreIdeaIds": [
            "stx.constraints"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL transactions, isolation and data integrity constraints",
      "sourceIds": [
        "postgresql.18.isolation",
        "postgresql.18.constraints"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "sql-transactions-acid",
    "title": "Giao dịch cơ sở dữ liệu, Thuộc tính ACID và Mức độ cô lập (Isolation Levels)",
    "summary": "Đảm bảo tính toàn vẹn dữ liệu trong môi trường đồng thời cao thông qua 4 thuộc tính ACID, kiểm soát xung đột và mức cô lập giao dịch.",
    "content": {
      "scope": "ACID properties, Read Uncommitted, Read Committed, Repeatable Read, Serializable, Dirty Read, Non-repeatable Read, Phantom Read, MVCC.",
      "inScope": [
        "Nguyên tử (Atomicity), Nhất quán (Consistency), Cô lập (Isolation), Bền vững (Durability)",
        "Các hiện tượng xung đột dữ liệu đồng thời",
        "So sánh 4 mức cô lập chuẩn SQL",
        "Cơ chế Multi-Version Concurrency Control (MVCC)"
      ],
      "outOfScope": [
        "Giao dịch phân tán Two-Phase Commit qua mạng (thuộc kiến trúc phân tán)."
      ],
      "outcomes": [
        {
          "id": "sql-acid.outcome.isolation",
          "description": "Chọn mức cô lập giao dịch phù hợp giữa Read Committed và Serializable để cân bằng giữa tính nhất quán và hiệu năng."
        },
        {
          "id": "sql-acid.outcome.locking",
          "description": "Nhận diện rủi ro deadlock và thiết kế thứ tự cập nhật bảng nhất quán giữa các luồng giao dịch."
        }
      ],
      "coreIdeas": [
        {
          "id": "sql.acid-core",
          "title": "ACID là nền tảng tin cậy của cơ sở dữ liệu giao dịch tài chính",
          "explanation": "Atomicity đảm bảo hoặc tất cả thành công hoặc không gì thay đổi; Consistency giữ đúng các ràng buộc khóa; Isolation ngăn các giao dịch xen kẽ phá hoại trạng thái của nhau; Durability đảm bảo dữ liệu ghi thành công không bị mất khi mất điện.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "sql-acid.outcome.isolation"
          ]
        },
        {
          "id": "sql.mvcc-readers-writers",
          "title": "MVCC cho phép người đọc không chặn người ghi và người ghi không chặn người đọc",
          "explanation": "Thay vì khóa toàn bộ hàng khi đọc, MVCC giữ lại các bản sao phiên bản của hàng dữ liệu. Giao dịch đọc nhìn thấy ảnh chụp nhanh (snapshot) nhất quán tại thời điểm nó bắt đầu, giúp tăng vọt thông lượng xử lý đồng thời.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "sql-acid.outcome.locking"
          ]
        }
      ],
      "sourceIds": [
        "src.official.postgresql"
      ],
      "examples": [
        {
          "title": "Chuyển tiền an toàn trong Transaction với kiểm tra số dư nguyên tử",
          "explanation": "Sử dụng BEGIN TRANSACTION và COMMIT để đảm bảo trừ tiền và cộng tiền diễn ra nguyên tử (All-or-Nothing).",
          "code": "BEGIN;\nUPDATE accounts SET balance = balance - 500 WHERE id = 1 AND balance >= 500;\nUPDATE accounts SET balance = balance + 500 WHERE id = 2;\nCOMMIT;",
          "language": "sql",
          "expectedResult": "Nếu bất kỳ câu lệnh nào thất bại hoặc server mất điện, ROLLBACK tự động được kích hoạt và không có tiền nào bị thất thoát vô lý."
        }
      ],
      "reviewQuestions": [
        {
          "id": "sql-transactions-acid",
          "prompt": "Hiện tượng \"Dirty Read\" (Đọc bẩn) trong cơ sở dữ liệu là gì và mức cô lập nào thấp nhất có thể ngăn chặn hiện tượng này?",
          "options": [
            "Một giao dịch đọc phải dữ liệu chưa được commit của một giao dịch khác (và giao dịch đó sau đó rollback); mức ngăn chặn thấp nhất là Read Committed",
            "Một giao dịch đọc cùng một hàng hai lần và nhận hai giá trị khác nhau; mức ngăn chặn thấp nhất là Serializable",
            "Một giao dịch chèn thêm hàng mới vào bảng trong khi giao dịch khác đang quét; mức ngăn chặn thấp nhất là Read Uncommitted",
            "Một giao dịch bị treo vĩnh viễn do hai bảng tự khóa lẫn nhau; mức ngăn chặn thấp nhất là Repeatable Read"
          ],
          "correctOption": 0,
          "answer": "Một giao dịch đọc phải dữ liệu chưa được commit của một giao dịch khác (và giao dịch đó sau đó rollback); mức ngăn chặn thấp nhất là Read Committed.",
          "explanation": "Dirty Read xảy ra ở mức Read Uncommitted khi Transaction A đọc thay đổi mà Transaction B vừa ghi dù B chưa COMMIT. Nếu B ROLLBACK, dữ liệu A đọc được là rác không hề tồn tại. Mức Read Committed đảm bảo chỉ các dữ liệu đã COMMIT mới được nhìn thấy.",
          "coreIdeaIds": [
            "sql.acid-core"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.postgresql",
          "supports": "ACID là nền tảng tin cậy của cơ sở dữ liệu giao dịch tài chính; MVCC cho phép người đọc không chặn người ghi và người ghi không chặn người đọc",
          "coreIdeaIds": [
            "sql.acid-core",
            "sql.mvcc-readers-writers"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Giao dịch cơ sở dữ liệu, Thuộc tính ACID và Mức độ cô lập (Isolation Levels)",
      "sourceIds": [
        "src.official.postgresql"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "statistics-experimental-reasoning",
    "title": "Thống kê và tư duy thực nghiệm",
    "summary": "Diễn giải biến thiên, độ bất định và phép so sánh trước khi rút kết luận từ dữ liệu.",
    "content": {
      "scope": "Thống kê mô tả, độ bất định do lấy mẫu và tư duy thực nghiệm cơ bản cho quyết định kỹ thuật lẫn sản phẩm.",
      "inScope": [
        "Diễn giải biến thiên, độ bất định và phép so sánh trước khi rút kết luận từ dữ liệu.",
        "Thống kê mô tả, độ bất định do lấy mẫu và tư duy thực nghiệm cơ bản cho quyết định kỹ thuật lẫn sản phẩm."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "statistics-experimental-reasoning.outcome.1",
          "description": "Gắn đơn vị, quy tắc đưa dữ liệu vào và khoảng thời gian với từng thống kê."
        },
        {
          "id": "statistics-experimental-reasoning.outcome.2",
          "description": "Kiểm tra cách chọn mẫu và dữ liệu thiếu trước khi tăng cỡ mẫu."
        },
        {
          "id": "statistics-experimental-reasoning.outcome.3",
          "description": "Báo cáo độ lớn hiệu ứng cùng độ bất định, không chỉ việc có vượt ngưỡng hay không."
        }
      ],
      "coreIdeas": [
        {
          "id": "statistics-experimental-reasoning.variation",
          "title": "Biến thiên và phân phối",
          "explanation": "Một số đo tóm tắt như trung bình nén phân phối và có thể che khuất độ lệch, ngoại lệ hoặc nhiều nhóm dữ liệu. Hãy vẽ và kiểm tra hình dạng, cỡ mẫu cùng quy trình đo trước khi so sánh các số tóm tắt. Phân vị bền vững có thể mô tả tốt hơn mức điển hình và phần đuôi của dữ liệu lệch.",
          "sourceIds": [
            "src.nist-stat"
          ],
          "outcomeIds": [
            "statistics-experimental-reasoning.outcome.1"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.sampling",
          "title": "Độ bất định do lấy mẫu",
          "explanation": "Ước lượng từ mẫu thay đổi vì một mẫu khác có thể cho kết quả khác. Mẫu lớn hơn thường giảm bất định ngẫu nhiên nhưng không sửa được cách thu thập thiên lệch, nhóm bị thiếu hay phép đo không nhất quán. Hãy nêu tổng thể và cách lấy mẫu trước khi diễn giải khoảng tin cậy.",
          "sourceIds": [
            "src.nist-stat"
          ],
          "outcomeIds": [
            "statistics-experimental-reasoning.outcome.2"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.experiment",
          "title": "So sánh và giới hạn suy luận nhân quả",
          "explanation": "Chênh lệch quan sát được tự nó không chứng minh một thay đổi gây ra kết quả. Phân nhóm ngẫu nhiên có thể giảm yếu tố gây nhiễu nếu thực hiện đúng, còn chỉ số bảo vệ giúp phát hiện tác dụng phụ có hại. Hãy xác định trước kết quả chính và quy tắc dừng để giảm việc diễn giải có chọn lọc.",
          "sourceIds": [
            "src.nist-stat"
          ],
          "outcomeIds": [
            "statistics-experimental-reasoning.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.nist-stat"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.nist-stat",
          "supports": "Biến thiên và phân phối; Độ bất định do lấy mẫu; So sánh và giới hạn suy luận nhân quả",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.variation",
            "statistics-experimental-reasoning.sampling",
            "statistics-experimental-reasoning.experiment"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thống kê và tư duy thực nghiệm",
      "sourceIds": [
        "src.nist-stat"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "system-design-principles",
    "title": "Nguyên lý Thiết kế Hệ thống Phân tán: Khả năng Mở rộng, Sẵn sàng và Định lý CAP",
    "summary": "Nắm vững các nguyên tắc thiết kế hệ thống chịu tải cao: Mở rộng ngang (Horizontal Scaling), Tải trọng cao (Availability 99.99%), Định lý CAP và PACELC.",
    "content": {
      "scope": "System Design, Horizontal vs Vertical Scaling, High Availability, Redundancy, Single Point of Failure (SPOF), CAP Theorem, PACELC theorem, Eventual Consistency.",
      "inScope": [
        "Phân biệt mở rộng theo chiều dọc (Scale-Up) và mở rộng theo chiều ngang (Scale-Out)",
        "Loại bỏ các điểm chết đơn lẻ (Single Point of Failure - SPOF) bằng tính dư thừa (Redundancy)",
        "Định lý CAP: Cân bằng giữa Tính nhất quán (Consistency) và Tính khả dụng (Availability) khi mạng phân đoạn (Partition)",
        "Mô hình nhất quán sau cùng (Eventual Consistency)"
      ],
      "outOfScope": [
        "Thiết kế thuật toán đồng thuận Paxos ở mức low-level."
      ],
      "outcomes": [
        {
          "id": "sys-design.outcome.cap",
          "description": "Đưa ra quyết định đánh đổi chuẩn xác giữa tính nhất quán chặt chẽ (CP) và tính sẵn sàng cao (AP) cho từng tính năng cụ thể."
        },
        {
          "id": "sys-design.outcome.scale-out",
          "description": "Thiết kế các dịch vụ backend không trạng thái (stateless) để có thể co giãn tự động (auto-scaling) theo lưu lượng truy cập."
        }
      ],
      "coreIdeas": [
        {
          "id": "sys.cap-tradeoff",
          "title": "Khi mạng bị đứt đoạn (Network Partition), bạn bắt buộc phải chọn hoặc Nhất quán hoặc Khả dụng",
          "explanation": "Nếu chọn Nhất quán (C), hệ thống phải từ chối yêu cầu cho đến khi mạng nối lại. Nếu chọn Khả dụng (A), hệ thống vẫn trả lời nhưng dữ liệu có thể tạm thời bị cũ. Không có hệ thống phân tán nào đạt được cả ba.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "sys-design.outcome.cap"
          ]
        },
        {
          "id": "sys.stateless-scalability",
          "title": "Các dịch vụ backend không trạng thái có thể mở rộng vô hạn chỉ bằng cách bổ sung thêm máy chủ",
          "explanation": "Đẩy toàn bộ trạng thái phiên làm việc (Session) ra ngoài cơ sở dữ liệu hoặc Redis. Khi đó, bất kỳ máy chủ nào sau bộ cân bằng tải đều có thể phục vụ bất kỳ yêu cầu nào của người dùng.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "sys-design.outcome.scale-out"
          ]
        }
      ],
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.martin-fowler-microservices",
          "supports": "Khi mạng bị đứt đoạn (Network Partition), bạn bắt buộc phải chọn hoặc Nhất quán hoặc Khả dụng; Các dịch vụ backend không trạng thái có thể mở rộng vô hạn chỉ bằng cách bổ sung thêm máy chủ",
          "coreIdeaIds": [
            "sys.cap-tradeoff",
            "sys.stateless-scalability"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nguyên lý Thiết kế Hệ thống Phân tán: Khả năng Mở rộng, Sẵn sàng và Định lý CAP",
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "tailwind-utility-first",
    "title": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
    "summary": "Xây dựng giao diện nhanh chóng, nhất quán mà không cần rời khỏi file HTML/JSX bằng các lớp tiện ích (utility classes).",
    "content": {
      "scope": "Tailwind CSS, Utility-first concept, Responsive variants (sm, md, lg), State variants (hover, focus), Dark mode.",
      "inScope": [
        "Áp dụng utility classes cho spacing, typography, flexbox",
        "Responsive prefixes: sm:, md:, lg:",
        "Tương tác với hover:, focus:, active:",
        "Tùy biến theme và màu sắc trong tailwind.config"
      ],
      "outOfScope": [
        "Viết hàng ngàn dòng CSS tùy biến ghi đè !important."
      ],
      "outcomes": [
        {
          "id": "tailwind.outcome.utilities",
          "description": "Soạn thảo giao diện hoàn chỉnh bằng utility classes với tốc độ cao và kích thước CSS bundle tối ưu."
        },
        {
          "id": "tailwind.outcome.variants",
          "description": "Tạo trải nghiệm phản hồi đa màn hình và chế độ Dark Mode bằng các biến thể tiền tố."
        }
      ],
      "coreIdeas": [
        {
          "id": "tw.utility-first",
          "title": "Utility-first xây dựng giao diện từ các khối nguyên tử thay vì các class trừu tượng",
          "explanation": "Bạn không cần mất thời gian đặt tên class vô nghĩa như `sidebar-inner-wrapper-v2`. CSS bundle cuối cùng được thanh lọc (purged) chỉ còn lại những class thực sự dùng, dung lượng chỉ vài chục KB.",
          "sourceIds": [
            "src.official.tailwindcss"
          ],
          "outcomeIds": [
            "tailwind.outcome.utilities"
          ]
        },
        {
          "id": "tw.constraints-system",
          "title": "Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
          "explanation": "Thay vì chọn bừa mã màu hay kích thước pixel, bạn chọn từ bảng thang màu `blue-500` và khoảng cách `p-4`, tạo ra tính đồng bộ thẩm mỹ xuyên suốt toàn bộ ứng dụng.",
          "sourceIds": [
            "src.official.tailwindcss"
          ],
          "outcomeIds": [
            "tailwind.outcome.variants"
          ]
        }
      ],
      "sourceIds": [
        "src.official.tailwindcss"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.tailwindcss",
          "supports": "Utility-first xây dựng giao diện từ các khối nguyên tử thay vì các class trừu tượng; Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
          "coreIdeaIds": [
            "tw.utility-first",
            "tw.constraints-system"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
      "sourceIds": [
        "src.official.tailwindcss"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "terraform-hcl-state",
    "title": "Hạ tầng dưới dạng mã với Terraform: Ngôn ngữ HCL và State Management",
    "summary": "Khởi tạo và quản lý hạ tầng đám mây khai báo bằng HashiCorp Configuration Language (HCL), hiểu vai trò của terraform.tfstate và khóa trạng thái.",
    "content": {
      "scope": "Terraform, HCL syntax, providers, resources, variables, outputs, terraform state, remote backend S3/DynamoDB.",
      "inScope": [
        "Khai báo tài nguyên hạ tầng bằng HCL",
        "Hiểu chu trình: terraform init, plan, apply, destroy",
        "Lưu trữ remote state trên S3 với khóa phân tán bằng DynamoDB",
        "Xử lý drift hạ tầng giữa mã nguồn và thực tế"
      ],
      "outOfScope": [
        "Viết custom Terraform Provider bằng Go."
      ],
      "outcomes": [
        {
          "id": "terraform.outcome.plan-apply",
          "description": "Sử dụng lệnh `terraform plan` để xem trước chính xác những thay đổi hạ tầng trước khi áp dụng lên môi trường production."
        },
        {
          "id": "terraform.outcome.state",
          "description": "Cấu hình Remote Backend có State Locking để ngăn chặn hai kỹ sư cùng sửa đổi hạ tầng cùng một thời điểm."
        }
      ],
      "coreIdeas": [
        {
          "id": "tf.declarative-iac",
          "title": "Terraform mô tả trạng thái mong muốn (desired state), không phải các bước thực hiện mệnh lệnh",
          "explanation": "Bạn khai báo \"tôi muốn có một máy chủ và một mạng ảo\". Terraform sẽ tự tính toán đồ thị phụ thuộc để tạo tài nguyên theo đúng thứ tự mà không cần bạn chỉ đạo từng bước.",
          "sourceIds": [
            "src.official.terraform"
          ],
          "outcomeIds": [
            "terraform.outcome.plan-apply"
          ]
        },
        {
          "id": "tf.state-single-source-truth",
          "title": "Tệp state là bản đồ liên kết giữa mã nguồn Terraform và tài nguyên thực trên đám mây",
          "explanation": "Nếu tệp state bị mất hoặc hỏng, Terraform sẽ không còn biết tài nguyên nào đã tồn tại. Luôn lưu state trên kho lưu trữ đám mây an toàn có phân phiên bản và mã hóa.",
          "sourceIds": [
            "src.official.terraform"
          ],
          "outcomeIds": [
            "terraform.outcome.state"
          ]
        }
      ],
      "sourceIds": [
        "src.official.terraform"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.terraform",
          "supports": "Terraform mô tả trạng thái mong muốn (desired state), không phải các bước thực hiện mệnh lệnh; Tệp state là bản đồ liên kết giữa mã nguồn Terraform và tài nguyên thực trên đám mây",
          "coreIdeaIds": [
            "tf.declarative-iac",
            "tf.state-single-source-truth"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hạ tầng dưới dạng mã với Terraform: Ngôn ngữ HCL và State Management",
      "sourceIds": [
        "src.official.terraform"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "terraform-modules-workspaces",
    "title": "Terraform Modules, State Management & Workspaces",
    "summary": "Đóng gói hạ tầng bằng Terraform Modules tái sử dụng, cô lập trạng thái môi trường bằng Workspaces và quản lý Remote State an toàn.",
    "content": {
      "scope": "Kiến trúc Module Terraform có thể tái cấu hình, bảo mật Backend State, locking với DynamoDB, và quản lý nhiều môi trường.",
      "inScope": [
        "Thiết kế Root Module và Child Modules với input variables và outputs chuẩn hóa",
        "Cấu hình S3/GCS Remote Backend với State Locking và Encryption at rest",
        "Sử dụng Terraform Workspaces hoặc Directory separation để quản lý Dev/Staging/Prod"
      ],
      "outOfScope": [
        "Viết Terraform Custom Provider bằng Golang"
      ],
      "outcomes": [
        {
          "id": "terraform-modules-workspaces.out.1",
          "description": "Đóng gói và tái sử dụng hạ tầng đám mây an toàn thông qua kiến trúc Terraform Modules chuẩn."
        },
        {
          "id": "terraform-modules-workspaces.out.2",
          "description": "Vận hành hệ thống quản lý State từ xa với tính năng locking và phân tách môi trường độc lập."
        }
      ],
      "coreIdeas": [
        {
          "id": "terraform-modules-workspaces.idea.modules",
          "title": "Tái sử dụng hạ tầng qua Terraform Modules",
          "explanation": "Module trong Terraform cho phép đóng gói tài nguyên liên quan thành một khối logic có giao diện tham số rõ ràng, giảm thiểu trùng lặp mã hạ tầng.",
          "sourceIds": [
            "src.official.terraform"
          ],
          "outcomeIds": [
            "terraform-modules-workspaces.out.1"
          ]
        },
        {
          "id": "terraform-modules-workspaces.idea.state",
          "title": "Bảo mật và cô lập State",
          "explanation": "State file chứa thông tin nhạy cảm và hiện trạng tài nguyên; việc sử dụng Remote Backend có khóa tự động ngăn ngừa race condition khi nhóm kỹ sư cùng triển khai.",
          "sourceIds": [
            "src.official.terraform"
          ],
          "outcomeIds": [
            "terraform-modules-workspaces.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.terraform"
      ],
      "examples": [
        {
          "title": "Cấu hình Remote State với S3 và Khóa Trạng thái DynamoDB",
          "explanation": "Đảm bảo chỉ có một tiến trình `terraform apply` được thực thi tại một thời điểm, ngăn chặn ghi đè trạng thái hạ tầng.",
          "code": "terraform {\n  backend \"s3\" {\n    bucket         = \"company-tf-state-prod\"\n    key            = \"networking/vpc.tfstate\"\n    region         = \"ap-southeast-1\"\n    dynamodb_table = \"tf-state-locks\"\n    encrypt        = true\n  }\n}",
          "language": "hcl",
          "expectedResult": "Trạng thái hạ tầng được lưu trữ an toàn trên S3 và khóa tự động bằng bảng DynamoDB."
        }
      ],
      "reviewQuestions": [
        {
          "id": "terraform-modules-workspaces.q1",
          "prompt": "Tại sao việc lưu trữ tệp `.tfstate` trên Remote Backend có cơ chế State Locking (ví dụ AWS S3 + DynamoDB) là bắt buộc trong môi trường làm việc nhóm?",
          "options": [
            "Vì tệp `.tfstate` trên local máy tính bị mã hóa tự động và không thể đọc được bởi người khác",
            "Để ngăn chặn race condition khi hai kỹ sư cùng chạy `terraform apply` đồng thời, có thể gây mất đồng bộ hoặc phá hủy tài nguyên hạ tầng",
            "Vì Terraform không thể cấp phát tài nguyên điện toán đám mây nếu không có bảng DynamoDB kích hoạt",
            "Để tăng tốc độ biên dịch mã HCL của Terraform trước khi gửi API request đến nhà cung cấp"
          ],
          "correctOption": 1,
          "answer": "Để ngăn chặn race condition khi hai kỹ sư cùng chạy `terraform apply` đồng thời, có thể gây mất đồng bộ hoặc phá hủy tài nguyên hạ tầng.",
          "explanation": "Nếu hai tiến trình apply chạy đồng thời trên cùng một state mà không có lock, tiến trình hoàn thành sau sẽ ghi đè lên thay đổi của tiến trình trước, dẫn đến trạng thái state bị hỏng (corrupted state) và sai lệch với hạ tầng thực tế.",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.state"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.terraform",
          "supports": "Tái sử dụng hạ tầng qua Terraform Modules; Bảo mật và cô lập State",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.modules",
            "terraform-modules-workspaces.idea.state"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Terraform Modules, State Management & Workspaces",
      "sourceIds": [
        "src.official.terraform"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "test-driven-development",
    "title": "Phát triển hướng kiểm thử (TDD) và Các kỹ thuật Test Doubles",
    "summary": "Áp dụng chu trình Red-Green-Refactor, thiết kế mã nguồn có khả năng kiểm thử cao và sử dụng Mock, Stub, Spy đúng cách.",
    "content": {
      "scope": "Test-Driven Development (TDD), Red-Green-Refactor, Unit testing, Test doubles (Mocks, Stubs, Spies, Fakes), AAA pattern.",
      "inScope": [
        "Chu trình Red (viết test hỏng), Green (viết code tối thiểu để pass), Refactor (làm sạch mã)",
        "Cấu trúc bài test theo chuẩn Arrange - Act - Assert (AAA)",
        "Phân biệt Mock (kiểm tra hành vi) và Stub (cung cấp dữ liệu giả)",
        "Tránh lạm dụng Mock làm mất tính chân thực của bài kiểm thử"
      ],
      "outOfScope": [
        "Kiểm thử phần cứng nhúng."
      ],
      "outcomes": [
        {
          "id": "tdd.outcome.cycle",
          "description": "Thực hành viết unit test trước khi viết mã nguồn để định hình thiết kế API trong sáng và dễ dùng."
        },
        {
          "id": "tdd.outcome.test-doubles",
          "description": "Sử dụng Stub và Fake để cô lập các phụ thuộc chậm chạp (như database hoặc dịch vụ bên thứ ba) trong unit test."
        }
      ],
      "coreIdeas": [
        {
          "id": "test.tdd-design-tool",
          "title": "TDD là một công cụ thiết kế phần mềm, không đơn thuần chỉ là công việc kiểm thử",
          "explanation": "Bằng cách đóng vai người tiêu thụ API đầu tiên, bạn sẽ nhận ra ngay các hàm quá phức tạp hay các tham số dư thừa, từ đó tạo ra các module có độ kết dính cao và ghép nối lỏng.",
          "sourceIds": [
            "src.official.istqb"
          ],
          "outcomeIds": [
            "tdd.outcome.cycle"
          ]
        },
        {
          "id": "test.mocks-vs-stubs",
          "title": "Stub trả về dữ liệu mẫu có sẵn; Mock kiểm tra xem phương thức có được gọi đúng số lần và tham số hay không",
          "explanation": "Chỉ mock các dịch vụ ở ranh giới hệ thống (ví dụ cổng thanh toán gửi email). Lạm dụng mock các class nội bộ sẽ khiến bài kiểm thử bị gắn chặt vào chi tiết triển khai (implementation details), gây khó khăn khi tái cấu trúc.",
          "sourceIds": [
            "src.official.istqb"
          ],
          "outcomeIds": [
            "tdd.outcome.test-doubles"
          ]
        }
      ],
      "sourceIds": [
        "src.official.istqb"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.istqb",
          "supports": "TDD là một công cụ thiết kế phần mềm, không đơn thuần chỉ là công việc kiểm thử; Stub trả về dữ liệu mẫu có sẵn; Mock kiểm tra xem phương thức có được gọi đúng số lần và tham số hay không",
          "coreIdeaIds": [
            "test.tdd-design-tool",
            "test.mocks-vs-stubs"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Phát triển hướng kiểm thử (TDD) và Các kỹ thuật Test Doubles",
      "sourceIds": [
        "src.official.istqb"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "typescript-fundamentals",
    "title": "Nền tảng TypeScript",
    "summary": "Dùng hệ kiểu structural của TypeScript để mô hình hóa giá trị và ranh giới hàm, đồng thời hiểu kiểu bị xóa và dữ liệu runtime vẫn cần kiểm tra.",
    "content": {
      "scope": "Nền tảng thực hành cho ứng dụng TypeScript: suy luận kiểu, union, kiểu object và hàm, narrowing, generic, module và ranh giới giữa biên dịch với runtime.",
      "inScope": [
        "Type inference, object structural, union và narrowing",
        "Hàm, generic và ranh giới module",
        "Dữ liệu bên ngoài chưa tin cậy và trách nhiệm kiểm tra runtime"
      ],
      "outOfScope": [
        "Nội bộ JavaScript engine",
        "Framework frontend hoặc backend cụ thể",
        "Tra cứu đầy đủ standard library và API"
      ],
      "outcomes": [
        {
          "id": "typescript-fundamentals.outcome.1",
          "description": "Đọc và viết kiểu structural hữu ích"
        },
        {
          "id": "typescript-fundamentals.outcome.2",
          "description": "Narrow union trước khi dùng trường riêng của từng biến thể"
        },
        {
          "id": "typescript-fundamentals.outcome.3",
          "description": "Dùng generic khi hành vi thực sự dùng lại giữa nhiều kiểu"
        },
        {
          "id": "typescript-fundamentals.outcome.4",
          "description": "Xác thực dữ liệu không tin cậy lúc chạy"
        }
      ],
      "coreIdeas": [
        {
          "id": "ts.structural",
          "title": "Kiểu structural và suy luận kiểu",
          "explanation": "TypeScript kiểm tra các thành viên tương thích của giá trị thay vì bắt buộc khai báo cùng một tên kiểu. Inference suy ra nhiều kiểu từ biểu thức để giảm chú thích lặp lại. Kiểu mô tả cấu trúc chương trình mong đợi nhưng không tạo object hay bảo đảm dữ liệu runtime.",
          "sourceIds": [
            "src.typescript"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.1"
          ]
        },
        {
          "id": "ts.unions",
          "title": "Union và narrowing",
          "explanation": "Union mô tả một trong nhiều hình dạng giá trị có thể có. Kiểm tra tag phân biệt hoặc typeof giúp luồng điều khiển xác định biến thể hiện tại trước khi truy cập thành viên riêng của nó.",
          "sourceIds": [
            "src.typescript"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.2"
          ]
        },
        {
          "id": "ts.generics",
          "title": "Generic và hợp đồng dùng lại",
          "explanation": "Generic tham số hóa kiểu của hàm hoặc cấu trúc dữ liệu nhưng vẫn giữ quan hệ giữa đầu vào và đầu ra. Chúng hữu ích khi cùng một mẫu cấu trúc thật sự lặp lại; trừu tượng generic quá mức khiến hợp đồng cục bộ khó hiểu.",
          "sourceIds": [
            "src.typescript-generics"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.3"
          ]
        },
        {
          "id": "ts.runtime",
          "title": "Kiểu lúc biên dịch và dữ liệu runtime",
          "explanation": "Khai báo kiểu bị loại khỏi JavaScript được phát ra. Vì vậy dữ liệu từ JSON, network, storage hay người dùng cần được kiểm tra lúc chạy trước khi coi là kiểu đáng tin cậy. Ép kiểu chỉ thay đổi niềm tin của trình biên dịch, không thay đổi giá trị.",
          "sourceIds": [
            "src.typescript"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.4"
          ]
        },
        {
          "id": "ts.modules",
          "title": "Module và ranh giới API",
          "explanation": "Module tổ chức tên và dependency; kiểu được export tạo hợp đồng giữa các phần của chương trình. Đặt kiểu gần miền nghiệp vụ và tránh khai báo ambient quá rộng, vốn có thể hứa hẹn điều runtime không cung cấp.",
          "sourceIds": [
            "src.typescript"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.typescript",
        "src.typescript-generics"
      ],
      "granularityRationale": "Mô hình kiểu và module chung của TypeScript phục vụ cả ứng dụng trình duyệt lẫn máy chủ. Hook của framework, build pipeline và API runtime có phạm vi riêng, không phải các Unit nhỏ của ngôn ngữ.",
      "reviewQuestionRationale": "Câu hỏi chú trọng ranh giới tĩnh/runtime và cách suy luận về union/generic, những điểm dễ tạo cảm giác an toàn sai trong TypeScript.",
      "learningReferences": [
        {
          "sourceId": "src.typescript",
          "supports": "Kiểu structural và suy luận kiểu; Union và narrowing; Kiểu lúc biên dịch và dữ liệu runtime; Module và ranh giới API",
          "coreIdeaIds": [
            "ts.structural",
            "ts.unions",
            "ts.runtime",
            "ts.modules"
          ]
        },
        {
          "sourceId": "src.typescript-generics",
          "supports": "Generic và hợp đồng dùng lại",
          "coreIdeaIds": [
            "ts.generics"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng TypeScript",
      "sourceIds": [
        "src.typescript",
        "src.typescript-generics"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "vue-reactivity-composition",
    "title": "Hệ thống phản ứng Vue 3 và Composition API",
    "summary": "Nắm vững cơ chế Reactivity dựa trên Proxy, hàm ref, reactive, computed và watch trong Vue 3.",
    "content": {
      "scope": "Vue 3 Reactivity system, ref, reactive, computed, watch/watchEffect, script setup syntax.",
      "inScope": [
        "Hiểu cách Proxy theo dõi truy cập và biến đổi thuộc tính",
        "Sử dụng ref cho giá trị nguyên thủy và reactive cho object",
        "Computed properties tự động lưu bộ nhớ đệm (cached)",
        "Theo dõi thay đổi trạng thái với watch và watchEffect"
      ],
      "outOfScope": [
        "Options API cũ của Vue 2."
      ],
      "outcomes": [
        {
          "id": "vue-reactivity.outcome.ref-reactive",
          "description": "Chọn ref hoặc reactive phù hợp để khai báo trạng thái giao diện phản ứng nhanh."
        },
        {
          "id": "vue-reactivity.outcome.composables",
          "description": "Tách biệt và tái sử dụng logic giao diện phức tạp thành các hàm Composable độc lập."
        }
      ],
      "coreIdeas": [
        {
          "id": "vue.reactivity-proxy",
          "title": "Vue 3 sử dụng JavaScript Proxy để chặn các thao tác đọc và ghi trên đối tượng",
          "explanation": "Khi một thuộc tính được đọc trong quá trình render, Vue tự động thu thập nó như một dependency. Khi thuộc tính bị thay đổi, Vue kích hoạt cập nhật lại đúng component liên quan.",
          "sourceIds": [
            "src.official.vue"
          ],
          "outcomeIds": [
            "vue-reactivity.outcome.ref-reactive"
          ]
        },
        {
          "id": "vue.composition-api",
          "title": "Composition API nhóm các đoạn mã có cùng tính năng lại với nhau",
          "explanation": "Thay vì phân tán logic vào data, methods, mounted như Options API, Composition API cho phép tổ chức logic theo chức năng kinh doanh và đóng gói thành composables có thể tái sử dụng.",
          "sourceIds": [
            "src.official.vue"
          ],
          "outcomeIds": [
            "vue-reactivity.outcome.composables"
          ]
        }
      ],
      "sourceIds": [
        "src.official.vue"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.vue",
          "supports": "Vue 3 sử dụng JavaScript Proxy để chặn các thao tác đọc và ghi trên đối tượng; Composition API nhóm các đoạn mã có cùng tính năng lại với nhau",
          "coreIdeaIds": [
            "vue.reactivity-proxy",
            "vue.composition-api"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống phản ứng Vue 3 và Composition API",
      "sourceIds": [
        "src.official.vue"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "vue-router-pinia",
    "title": "Quản lý trạng thái và Điều hướng trong Vue: Pinia và Vue Router",
    "summary": "Tổ chức store trạng thái toàn cục với Pinia và cấu hình định tuyến đơn trang (SPA) với Vue Router.",
    "content": {
      "scope": "Pinia stores (state, getters, actions), Vue Router (routes, nested routes, navigation guards).",
      "inScope": [
        "Tạo Pinia store dạng defineStore",
        "Actions đồng bộ và bất đồng bộ trong store",
        "Cấu hình router history mode và dynamic route parameters",
        "Bảo vệ route đăng nhập với Navigation Guards (beforeEach)"
      ],
      "outOfScope": [
        "Vuex 3/4 cũ."
      ],
      "outcomes": [
        {
          "id": "vue-pinia.outcome.store",
          "description": "Quản lý trạng thái ứng dụng tập trung bằng Pinia với hỗ trợ đầy đủ TypeScript."
        },
        {
          "id": "vue-router.outcome.guards",
          "description": "Kiểm soát luồng truy cập và chuyển hướng người dùng chưa đăng nhập bằng router guards."
        }
      ],
      "coreIdeas": [
        {
          "id": "vue.pinia-stores",
          "title": "Pinia là thư viện quản lý trạng thái chuẩn mực, nhẹ và an toàn kiểu cho Vue",
          "explanation": "Pinia loại bỏ mutations rườm rà của Vuex, cho phép actions cập nhật state trực tiếp và hỗ trợ module hóa store thành nhiều tệp tin độc lập.",
          "sourceIds": [
            "src.official.vue"
          ],
          "outcomeIds": [
            "vue-pinia.outcome.store"
          ]
        },
        {
          "id": "vue.router-guards",
          "title": "Navigation Guards chặn và kiểm tra quyền trước khi component được mount",
          "explanation": "Hàm `router.beforeEach` cho phép kiểm tra token đăng nhập, chuyển hướng người dùng về trang login hoặc hiển thị thông báo quyền hạn một cách tập trung.",
          "sourceIds": [
            "src.official.vue"
          ],
          "outcomeIds": [
            "vue-router.outcome.guards"
          ]
        }
      ],
      "sourceIds": [
        "src.official.vue"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.vue",
          "supports": "Pinia là thư viện quản lý trạng thái chuẩn mực, nhẹ và an toàn kiểu cho Vue; Navigation Guards chặn và kiểm tra quyền trước khi component được mount",
          "coreIdeaIds": [
            "vue.pinia-stores",
            "vue.router-guards"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Quản lý trạng thái và Điều hướng trong Vue: Pinia và Vue Router",
      "sourceIds": [
        "src.official.vue"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "web-accessibility-responsive",
    "title": "Giao diện dễ tiếp cận và thích ứng",
    "summary": "Xây dựng giao diện hoạt động tốt với cấu trúc ngữ nghĩa, thao tác bàn phím, công nghệ hỗ trợ và nhiều kích thước khung nhìn.",
    "content": {
      "scope": "Thực hành HTML ngữ nghĩa, hành vi focus, độ tương phản và tái bố cục cho giao diện web thích ứng.",
      "inScope": [
        "Xây dựng giao diện hoạt động tốt với cấu trúc ngữ nghĩa, thao tác bàn phím, công nghệ hỗ trợ và nhiều kích thước khung nhìn.",
        "Thực hành HTML ngữ nghĩa, hành vi focus, độ tương phản và tái bố cục cho giao diện web thích ứng."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "web-accessibility-responsive.outcome.1",
          "description": "Chỉ tạo widget tùy chỉnh khi ngữ nghĩa gốc không thể biểu đạt tương tác cần thiết."
        },
        {
          "id": "web-accessibility-responsive.outcome.2",
          "description": "Thử toàn bộ luồng mà không dùng chuột và kiểm tra focus sau các cập nhật động."
        },
        {
          "id": "web-accessibility-responsive.outcome.3",
          "description": "Xác minh cả khả năng tái bố cục lẫn việc hoàn thành tác vụ ở khung hẹp và khi phóng to chữ."
        }
      ],
      "coreIdeas": [
        {
          "id": "web-accessibility-responsive.semantics",
          "title": "Cấu trúc ngữ nghĩa và tên điều khiển",
          "explanation": "Phần tử HTML gốc cung cấp role và hành vi cho trình duyệt cũng như công nghệ hỗ trợ. Tiêu đề cần thể hiện cấu trúc tài liệu, điều khiển cần tên dễ tiếp cận, còn nhãn phải tiếp tục gắn với ô nhập tương ứng. Chỉ định kiểu hiển thị không biến một phần tử thành điều khiển dễ tiếp cận.",
          "sourceIds": [
            "src.html-standard",
            "src.wcag"
          ],
          "outcomeIds": [
            "web-accessibility-responsive.outcome.1"
          ]
        },
        {
          "id": "web-accessibility-responsive.keyboard",
          "title": "Thao tác bàn phím và focus",
          "explanation": "Mọi hành động tương tác đều cần thao tác được bằng bàn phím, với focus luôn nhìn thấy và dễ dự đoán. Khi hộp thoại mở, focus chuyển vào hộp thoại rồi trở về điều khiển đã mở nó khi đóng lại. Xóa outline mà không có dấu hiệu thay thế sẽ khiến vị trí đang hoạt động bị ẩn.",
          "sourceIds": [
            "src.html-standard",
            "src.wcag"
          ],
          "outcomeIds": [
            "web-accessibility-responsive.outcome.2"
          ]
        },
        {
          "id": "web-accessibility-responsive.reflow",
          "title": "Tái bố cục thích ứng và nội dung dễ đọc",
          "explanation": "Bố cục thích ứng với không gian có sẵn mà không che thông tin thiết yếu hay buộc người dùng cuộn hai chiều khi không cần thiết. Phóng to chữ, nhãn dài và bản địa hóa có thể làm lộ giả định về kích thước cố định. Hãy đặt ràng buộc theo nội dung và thử ở khung nhìn hẹp nhất được hỗ trợ.",
          "sourceIds": [
            "src.html-standard",
            "src.wcag"
          ],
          "outcomeIds": [
            "web-accessibility-responsive.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.html-standard",
        "src.wcag"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.html-standard",
          "supports": "Cấu trúc ngữ nghĩa và tên điều khiển; Thao tác bàn phím và focus; Tái bố cục thích ứng và nội dung dễ đọc",
          "coreIdeaIds": [
            "web-accessibility-responsive.semantics",
            "web-accessibility-responsive.keyboard",
            "web-accessibility-responsive.reflow"
          ]
        },
        {
          "sourceId": "src.wcag",
          "supports": "Cấu trúc ngữ nghĩa và tên điều khiển; Thao tác bàn phím và focus; Tái bố cục thích ứng và nội dung dễ đọc",
          "coreIdeaIds": [
            "web-accessibility-responsive.semantics",
            "web-accessibility-responsive.keyboard",
            "web-accessibility-responsive.reflow"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Giao diện dễ tiếp cận và thích ứng",
      "sourceIds": [
        "src.html-standard",
        "src.wcag"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "web-platform-fundamentals",
    "title": "Nền tảng Web",
    "summary": "Hiểu cách tài liệu, CSS, hành vi trình duyệt, sự kiện, accessibility và request mạng kết hợp để tạo giao diện web.",
    "content": {
      "scope": "Nền tảng trình duyệt cho phát triển ứng dụng phía client, tập trung vào ngữ nghĩa tài liệu, bố cục CSS, DOM và event, accessibility cùng vòng đời request/render.",
      "inScope": [
        "HTML ngữ nghĩa, form và tương tác có thể tiếp cận",
        "Cascade, layout CSS và khả năng thích ứng",
        "DOM event, thực thi trong trình duyệt và request/tài nguyên cơ bản"
      ],
      "outOfScope": [
        "Mô hình component của framework cụ thể",
        "Cách trình duyệt được cài đặt bên trong",
        "Hệ thống thiết kế trực quan nâng cao hoặc mọi thuộc tính CSS"
      ],
      "outcomes": [
        {
          "id": "web-platform-fundamentals.outcome.1",
          "description": "Chọn phần tử HTML theo ý nghĩa và hành vi của chúng"
        },
        {
          "id": "web-platform-fundamentals.outcome.2",
          "description": "Giải thích event propagation và thay đổi trạng thái"
        },
        {
          "id": "web-platform-fundamentals.outcome.3",
          "description": "Điều chỉnh bố cục theo giới hạn viewport"
        },
        {
          "id": "web-platform-fundamentals.outcome.4",
          "description": "Nhận biết ảnh hưởng accessibility và hiệu năng từ lựa chọn UI"
        }
      ],
      "coreIdeas": [
        {
          "id": "web.semantic",
          "title": "Tài liệu và form có ngữ nghĩa",
          "explanation": "Phần tử HTML cung cấp cấu trúc và ý nghĩa để trình duyệt, công nghệ hỗ trợ và công cụ tìm kiếm diễn giải. Control gốc hỗ trợ bàn phím và form khi được dùng đúng. Một vùng chứa chung có thể click thường cần tự bổ sung nhiều hành vi, dễ thiếu sót.",
          "sourceIds": [
            "src.learn.web-semantic"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.1"
          ]
        },
        {
          "id": "web.css",
          "title": "Cascade và bố cục thích ứng",
          "explanation": "Quy tắc CSS tham gia cascade, kế thừa và specificity; flexbox hoặc grid diễn đạt quan hệ giữa các phần tử. Thiết kế responsive điều chỉnh theo không gian và nội dung hiện có, thay vì giả định viewport cố định.",
          "sourceIds": [
            "src.learn.web-layout"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.2"
          ]
        },
        {
          "id": "web.events",
          "title": "DOM event và trạng thái trình duyệt",
          "explanation": "Tương tác người dùng tạo event đi qua DOM. Bubbling cho phép phần tử cha xử lý thao tác từ phần tử con; chỉ chặn propagation khi đó thật sự là hành vi mong muốn. Trạng thái giao diện nên theo nguồn dữ liệu chuẩn, tránh lưu thêm bản sao dễ lệch.",
          "sourceIds": [
            "src.mdn"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.3"
          ]
        },
        {
          "id": "web.a11y",
          "title": "Accessibility là hành vi của nền tảng",
          "explanation": "Tương tác có thể tiếp cận phụ thuộc vào role, tên, thứ tự focus, thao tác bàn phím và thông báo trạng thái. Phần tử gốc thường có mặc định tốt. ARIA có thể làm rõ control tùy biến nhưng không biến phần tử trơ thành control hoàn chỉnh.",
          "sourceIds": [
            "src.learn.web-accessibility"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.4"
          ]
        },
        {
          "id": "web.lifecycle",
          "title": "Render, tài nguyên và request",
          "explanation": "Trình duyệt phân tích tài liệu, tải tài nguyên phụ thuộc, chạy script, xử lý input và render cập nhật. Độ trễ mạng cùng công việc đồng bộ kéo dài ảnh hưởng độ phản hồi. UI nên phân biệt đang tải, thành công, không có dữ liệu và lỗi.",
          "sourceIds": [
            "src.learn.web-fetch"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.web-semantic",
        "src.learn.web-layout",
        "src.mdn",
        "src.learn.web-accessibility",
        "src.learn.web-fetch"
      ],
      "granularityRationale": "Khái niệm nền tảng trình duyệt dùng chung giữa các framework frontend và giúp người học hiểu điều framework đang bao bọc. API framework và thực hành thiết kế chi tiết có phạm vi riêng.",
      "reviewQuestionRationale": "Câu hỏi tập trung vào hành vi trình duyệt và kết quả tương tác có thể tiếp cận, có thể áp dụng qua nhiều công nghệ.",
      "learningReferences": [
        {
          "sourceId": "src.learn.web-semantic",
          "supports": "Tài liệu và form có ngữ nghĩa",
          "coreIdeaIds": [
            "web.semantic"
          ]
        },
        {
          "sourceId": "src.learn.web-layout",
          "supports": "Cascade và bố cục thích ứng",
          "coreIdeaIds": [
            "web.css"
          ]
        },
        {
          "sourceId": "src.mdn",
          "supports": "DOM event và trạng thái trình duyệt",
          "coreIdeaIds": [
            "web.events"
          ]
        },
        {
          "sourceId": "src.learn.web-accessibility",
          "supports": "Accessibility là hành vi của nền tảng",
          "coreIdeaIds": [
            "web.a11y"
          ]
        },
        {
          "sourceId": "src.learn.web-fetch",
          "supports": "Render, tài nguyên và request",
          "coreIdeaIds": [
            "web.lifecycle"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Web",
      "sourceIds": [
        "src.learn.web-semantic",
        "src.learn.web-layout",
        "src.mdn",
        "src.learn.web-accessibility",
        "src.learn.web-fetch"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  }
];
