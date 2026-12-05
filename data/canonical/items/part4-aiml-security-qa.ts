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
          "description": "Cài đặt Cache-Aside: đọc cache, khi miss đọc nguồn authoritative rồi fill cache; payload có thể là profile Hash hoặc leaderboard Sorted Set với freshness/eviction policy rõ ràng."
        }
      ],
      "coreIdeas": [
        {
          "id": "redis.in-memory-speed",
          "title": "Chọn cấu trúc Redis theo thao tác và giới hạn memory",
          "explanation": "Redis giữ dữ liệu làm việc chủ yếu trong memory và hỗ trợ cấu trúc với phép thao tác atomic theo command; không mặc định mọi việc Redis đều chạy trên một thread hay không dùng disk. String lưu giá trị/đếm bằng INCR; Hash biểu đạt field của object; List giữ thứ tự để push/pop; Set phù hợp membership duy nhất; Sorted Set gắn member với score để xếp hạng. Chọn theo thao tác cần làm, không serialize mọi thứ thành một JSON lớn rồi đọc/ghi cả object. Giới hạn memory và eviction policy ảnh hưởng dữ liệu nào có thể bị bỏ; command đắt hoặc key quá lớn làm tăng latency.",
          "sourceIds": [
            "src.official.redis",
            "enrich.p4.redis.types"
          ],
          "outcomeIds": [
            "redis.outcome.structures"
          ]
        },
        {
          "id": "redis.sorted-set-ranking",
          "title": "Sorted Set (ZSet) duy trì các phần tử duy nhất được sắp xếp theo điểm số score",
          "explanation": "Sorted Set giữ member duy nhất và score số, hỗ trợ truy vấn theo rank/score. ZADD cập nhật điểm cho cùng member thay vì tạo bản sao; ZRANGE lấy khoảng, còn các member có score bằng nhau dùng tie order của Redis, không tự là thứ tự thời gian nghiệp vụ. Độ phức tạp phụ thuộc command và số kết quả; lấy toàn bộ leaderboard lớn vẫn tốn băng thông/memory. List push/pop hữu ích cho thứ tự đơn giản nhưng queue tin cậy còn cần ack/recovery, không mặc định LPUSH/RPOP đảm bảo không mất việc. Khi Redis chỉ cache leaderboard được dựng từ database, cache miss cần đọc nguồn authoritative rồi fill ZSet theo policy; khi score đổi, invalidate/rebuild hoặc cập nhật theo một cơ chế nhất quán với commit. TTL giới hạn freshness nhưng không thay nguồn bền vững, và request đọc trong lúc rebuild có thể thấy snapshot cũ.",
          "sourceIds": [
            "src.official.redis",
            "enrich.p4.redis.types"
          ],
          "outcomeIds": [
            "redis.outcome.cache-aside"
          ]
        },
        {
          "id": "redis-data-structures.idea.cache-aside",
          "title": "Cache-aside giữ database là nguồn chính với freshness policy",
          "explanation": "Đọc cache bằng key có namespace/tenant; khi miss, đọc nguồn chính rồi ghi cache cùng TTL. Sau database commit, invalidate/update cache theo policy; TTL chỉ giới hạn tuổi và vẫn có race giữa đọc/ghi. Nhiều miss cùng key gây stampede: dùng single-flight/lock có timeout hoặc refresh sớm, nhưng không biến cache thành điều kiện bắt buộc để đọc nguồn chính. Redis có RDB snapshot và AOF với trade-off tốc độ/độ bền; cache phải dựng lại được, còn dữ liệu làm source-of-truth cần recovery và persistence đã kiểm chứng. Write-through là ghi qua lớp phối hợp cập nhật cache/DB, vẫn phải xác định owner và hành vi khi một phía lỗi.",
          "sourceIds": [
            "enrich.p4.redis.cache",
            "enrich.p4.redis.persistence"
          ],
          "outcomeIds": [
            "redis.outcome.cache-aside"
          ]
        }
      ],
      "sourceIds": [
        "src.official.redis",
        "enrich.p4.redis.types",
        "enrich.p4.redis.cache",
        "enrich.p4.redis.persistence"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.redis",
          "supports": "Tài liệu Redis mô tả cấu trúc dữ liệu và hành vi command; Sorted Set giữ member duy nhất kèm score có thứ tự.",
          "coreIdeaIds": [
            "redis.in-memory-speed",
            "redis.sorted-set-ranking"
          ]
        },
        {
          "sourceId": "enrich.p4.redis.types",
          "supports": "Chọn cấu trúc theo thao tác, memory và truy vấn; Sorted Set phù hợp xếp hạng theo score.",
          "coreIdeaIds": [
            "redis.in-memory-speed",
            "redis.sorted-set-ranking"
          ]
        },
        {
          "sourceId": "enrich.p4.redis.cache",
          "supports": "Cache-aside đọc nguồn authoritative khi miss, fill cache với TTL và xử lý freshness/invalidation.",
          "coreIdeaIds": [
            "redis-data-structures.idea.cache-aside"
          ]
        },
        {
          "sourceId": "enrich.p4.redis.persistence",
          "supports": "Persistence và recovery cần theo mức durability của dữ liệu; cache có thể tái dựng, source-of-truth thì không mặc định.",
          "coreIdeaIds": [
            "redis-data-structures.idea.cache-aside"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "redis-data-structures.review.01",
          "prompt": "Leaderboard cần xếp hạng theo điểm và lấy một khoảng hạng; nên dùng kiểu Redis nào?",
          "answer": "Sorted Set: mỗi thành viên có điểm số và có thể truy vấn theo thứ tự.",
          "explanation": "Điểm số tạo thứ tự còn thành viên duy nhất tránh trùng một người trong bảng xếp hạng.",
          "coreIdeaIds": [
            "redis.sorted-set-ranking"
          ]
        },
        {
          "id": "redis-data-structures.review.02",
          "prompt": "Nhiều request cùng miss một khóa ngay sau khi TTL hết. Rủi ro nào tăng?",
          "answer": "Cache stampede: nhiều request đồng thời dồn xuống database; gộp lượt tải hoặc điều phối làm mới.",
          "explanation": "TTL làm dữ liệu hết hạn nhưng không giới hạn số request cùng tải lại từ nguồn.",
          "coreIdeaIds": [
            "redis-data-structures.idea.cache-aside"
          ]
        },
        {
          "id": "redis-data-structures.review.03",
          "prompt": "Database đã cập nhật hồ sơ nhưng Redis vẫn trả giá trị cũ. Cần bổ sung điều gì?",
          "answer": "Chính sách vô hiệu hóa/cập nhật cache hoặc TTL phù hợp yêu cầu freshness.",
          "explanation": "Cache-Aside không tự đồng bộ hai nơi; ứng dụng phải chọn chính sách nhất quán.",
          "coreIdeaIds": [
            "redis-data-structures.idea.cache-aside"
          ]
        },
        {
          "id": "redis-data-structures.review.04",
          "prompt": "Có thể coi Redis cache là nguồn dữ liệu bền vững sau khi khởi động lại không?",
          "answer": "Chỉ khi persistence và khôi phục đáp ứng yêu cầu; cache thông thường phải có thể dựng lại.",
          "explanation": "Độ bền phụ thuộc cấu hình và failure model, không suy ra từ việc Redis đang giữ giá trị.",
          "coreIdeaIds": [
            "redis-data-structures.idea.cache-aside"
          ]
        },
        {
          "id": "redis-data-structures.review.05",
          "prompt": "Hai tenant có cùng user ID nên đụng một cache key. Nên đổi cách tạo khóa ra sao?",
          "answer": "Đưa tenant và định danh tài nguyên vào khóa để tách phạm vi dữ liệu.",
          "explanation": "Khóa thiếu tenant có thể trả nhầm dữ liệu giữa hai khách hàng.",
          "coreIdeaIds": [
            "redis-data-structures.idea.cache-aside"
          ]
        }
      ],
      "examples": [
        {
          "title": "Hash cho hồ sơ và TTL",
          "explanation": "Hash cập nhật từng field; TTL giới hạn tuổi cache nhưng không thay invalidate sau khi nguồn chính commit.",
          "code": "HSET profile:tenant-42:user-7 name \"Linh\" tier \"free\"\nEXPIRE profile:tenant-42:user-7 300",
          "language": "redis"
        },
        {
          "title": "Sorted Set cho bảng xếp hạng",
          "explanation": "Score được cập nhật cho member hiện có; truy vấn chỉ lấy khoảng hạng cần hiển thị.",
          "code": "ZADD leaderboard:tenant-42 120 user-7\nZRANGE leaderboard:tenant-42 0 9 REV WITHSCORES",
          "language": "redis"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cấu trúc dữ liệu trong bộ nhớ Redis và Các mẫu thiết kế Caching",
      "sourceIds": [
        "src.official.redis",
        "enrich.p4.redis.types",
        "enrich.p4.redis.cache",
        "enrich.p4.redis.persistence"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Giải thích ownership, move/Copy và áp dụng borrowing trong safe Rust để ngăn tham chiếu không hợp lệ và data race; phân biệt data race với race condition nghiệp vụ."
        },
        {
          "id": "rust-ownership.outcome.lifetimes",
          "description": "Giải thích cách lifetime annotations và phạm vi borrow xác định thời điểm tham chiếu còn hợp lệ."
        }
      ],
      "coreIdeas": [
        {
          "id": "rust.ownership-rules",
          "title": "Mỗi giá trị trong Rust chỉ có đúng một biến làm owner tại một thời điểm",
          "explanation": "Mỗi giá trị có owner; khi owner ra khỏi scope, Rust gọi `Drop` để giải phóng tài nguyên. `String` thường move khi gán, còn kiểu triển khai `Copy` như `i32` sao chép giá trị. Cân nhắc: xem trait `Copy` để biết tên cũ còn dùng được sau phép gán.",
          "sourceIds": [
            "src.official.rust",
            "enrich.p4.rust.ownership"
          ],
          "outcomeIds": [
            "rust-ownership.outcome.borrowing"
          ]
        },
        {
          "id": "rust.borrowing-rules",
          "title": "Tại một thời điểm: hoặc nhiều tham chiếu bất biến, hoặc duy nhất một tham chiếu biến đổi",
          "explanation": "Có thể có nhiều shared borrow hoặc một mutable borrow trong phạm vi chồng lấn theo quy tắc aliasing của Rust. Điều này ngăn nhiều lớp lỗi truy cập trong safe Rust nhưng không chứng minh toàn ứng dụng không có mọi race condition. Cân nhắc: kết thúc borrow trước mutation có thể làm reference mất hiệu lực.",
          "sourceIds": [
            "src.official.rust",
            "enrich.p4.rust.ownership"
          ],
          "outcomeIds": [
            "rust-ownership.outcome.borrowing",
            "rust-ownership.outcome.lifetimes"
          ]
        },
        {
          "id": "rust.lifetimes-compile",
          "title": "Lifetimes không kéo dài thời gian sống, mà chứng minh tính hợp lệ của tham chiếu",
          "explanation": "Lifetime annotation mô tả quan hệ hợp lệ giữa tham chiếu và giúp compiler kiểm tra chúng không vượt quá vòng đời dữ liệu được mượn. Annotation không gia hạn scope hoặc tạo owner. Cân nhắc: trả tham chiếu tới biến cục bộ vẫn sai vì biến bị drop khi hàm kết thúc.",
          "sourceIds": [
            "src.official.rust",
            "enrich.p4.rust.ownership"
          ],
          "outcomeIds": [
            "rust-ownership.outcome.lifetimes"
          ]
        }
      ],
      "sourceIds": [
        "src.official.rust",
        "enrich.p4.rust.ownership"
      ],
      "examples": [
        {
          "title": "Mượn chuỗi thay vì chuyển owner",
          "explanation": "Hàm chỉ đọc dữ liệu qua slice nên bên gọi tiếp tục dùng String.",
          "code": "fn label(value: &str) -> usize { value.len() }\nlet name = String::from(\"Rust\");\nlet size = label(&name);\nprintln!(\"{name}: {size}\");",
          "language": "rust"
        },
        {
          "title": "Copy khác move",
          "explanation": "String chuyển quyền sở hữu; i32 triển khai Copy nên phép gán giữ biến cũ dùng được.",
          "code": "let title = String::from(\"NexEdu\");\nlet moved = title;\nlet count = 3_i32;\nlet copied = count;\nprintln!(\"{copied}\");",
          "language": "rust"
        }
      ],
      "reviewQuestions": [
        {
          "id": "rust-ownership-borrowing.review.01",
          "prompt": "Vì sao gán `String` thường move, còn `i32` vẫn dùng được qua tên cũ?",
          "answer": "`String` chuyển quyền sở hữu nếu không triển khai `Copy`; `i32` là kiểu `Copy` nên giá trị được sao chép.",
          "explanation": "Phân biệt semantics của kiểu thay vì giả định mọi phép gán đều chuyển quyền sở hữu.",
          "coreIdeaIds": [
            "rust.ownership-rules"
          ]
        },
        {
          "id": "rust-ownership-borrowing.review.02",
          "prompt": "Hàm chỉ cần đọc nội dung `String`, không nhận quyền sở hữu. Nên dùng tham số nào?",
          "answer": "Mượn `&str` hoặc `&String`; bên gọi vẫn sở hữu giá trị.",
          "explanation": "Borrow cho phép đọc dữ liệu trong lifetime hợp lệ mà không chuyển trách nhiệm giải phóng.",
          "coreIdeaIds": [
            "rust.borrowing-rules"
          ]
        },
        {
          "id": "rust-ownership-borrowing.review.03",
          "prompt": "Một `&T` còn được dùng sau khi tạo `&mut T`. Vì sao compiler từ chối?",
          "answer": "Trong khoảng mượn biến đổi còn hiệu lực, không thể đồng thời có alias đọc xung đột.",
          "explanation": "Quy tắc aliasing giới hạn các tham chiếu chồng lấn; borrow thường kết thúc ở lần dùng cuối.",
          "coreIdeaIds": [
            "rust.borrowing-rules"
          ]
        },
        {
          "id": "rust-ownership-borrowing.review.04",
          "prompt": "Hàm tạo `String` cục bộ rồi trả tham chiếu tới nó. Thêm lifetime annotation có sửa được không?",
          "answer": "Không; biến cục bộ bị drop khi hàm trả về, annotation không kéo dài thời gian sống của dữ liệu.",
          "explanation": "Lifetime mô tả quan hệ giữa tham chiếu, không cấp phát hay gia hạn vùng nhớ.",
          "coreIdeaIds": [
            "rust.lifetimes-compile"
          ]
        },
        {
          "id": "rust-ownership-borrowing.review.05",
          "prompt": "Đang lặp bất biến qua `Vec` nhưng trong vòng lặp lại `push`. Cách sửa phù hợp?",
          "answer": "Kết thúc lượt mượn trước khi sửa, hoặc gom phần tử mới rồi thêm sau vòng lặp.",
          "explanation": "Iterator đang mượn vector; mutation có thể thay đổi cấu trúc mà iterator dựa vào.",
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
        },
        {
          "sourceId": "enrich.p4.rust.ownership",
          "supports": "Mỗi giá trị trong Rust chỉ có đúng một biến làm owner tại một thời điểm; Tại một thời điểm: hoặc nhiều tham chiếu bất biến, hoặc duy nhất một tham chiếu biến đổi; Lifetimes không kéo dài thời gian sống, mà chứng minh tính hợp lệ của tham chiếu",
          "coreIdeaIds": [
            "rust.ownership-rules",
            "rust.borrowing-rules",
            "rust.lifetimes-compile"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống Ownership, Borrowing và Lifetimes trong Rust",
      "sourceIds": [
        "src.official.rust",
        "enrich.p4.rust.ownership"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Thiết kế trừu tượng hóa bằng trait và generic; chọn static hoặc dynamic dispatch theo nhu cầu, cân nhắc chi phí runtime, code size và khả năng mở rộng."
        },
        {
          "id": "rust-traits-error-handling.out.2",
          "description": "Thiết kế lỗi recoverable bằng Result và propagation; xác định invariant/panic thay vì hứa không bao giờ panic."
        }
      ],
      "coreIdeas": [
        {
          "id": "rust-traits-error-handling.idea.traits",
          "title": "Chia sẻ hành vi với Traits",
          "explanation": "Trait định nghĩa hành vi dùng chung. Generic `T: Trait` thường được monomorphize để dispatch tĩnh; `dyn Trait` dùng dispatch động khi cần kiểu triển khai được chọn lúc chạy và thỏa yêu cầu tương thích với trait object. Chọn generic cho kiểu cụ thể, trait object cho tập triển khai động; không mặc định dispatch tĩnh luôn miễn phí. Derive macro sinh phần cài đặt trait như `Debug`, `Clone`, `PartialEq` khi kiểu dữ liệu và các trường đáp ứng yêu cầu của trait. Hành vi riêng có thể cần tự cài đặt; kiểm tra khả năng derive của từng trait thay vì cho rằng mọi trait đều hỗ trợ.",
          "sourceIds": [
            "src.official.rust",
            "enrich.p4.rust.types"
          ],
          "outcomeIds": [
            "rust-traits-error-handling.out.1"
          ]
        },
        {
          "id": "rust-traits-error-handling.idea.errors",
          "title": "Mô hình lỗi kiểu dữ liệu Result",
          "explanation": "`Result<T,E>` biểu diễn thành công hoặc lỗi có kiểu. Rust khuyến khích xử lý giá trị kết quả nhưng caller vẫn có thể bỏ qua với cảnh báo `must_use`; panic phù hợp hơn cho invariant bị phá vỡ hoặc lỗi không thể tiếp tục an toàn. Cân nhắc: `?` trả lỗi tương thích lên caller, không tự log hay xử lý xong lỗi.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-traits-error-handling.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.rust",
        "enrich.p4.rust.types"
      ],
      "examples": [
        {
          "title": "Lan truyền lỗi có chủ đích",
          "explanation": "`?` trả lỗi tương thích lên caller; hàm ở biên chọn cách log hoặc chuyển thành response.",
          "code": "fn load() -> Result<Record, StoreError> {\n    let row = store.read()?;\n    Ok(row)\n}",
          "language": "rust"
        },
        {
          "title": "Trait object cho backend runtime",
          "explanation": "Trait object cho phép chọn implementation lúc chạy, trong khi generic thường dispatch tĩnh.",
          "code": "fn persist(store: &dyn Store, row: &Record) -> Result<(), Error> {\n    store.write(row)\n}",
          "language": "rust"
        }
      ],
      "reviewQuestions": [
        {
          "id": "rust-traits-error-handling.review.01",
          "prompt": "Hai backend cùng triển khai `Store`; hàm generic `save<T: Store>` mang lại điều gì?",
          "answer": "Hợp đồng hành vi được compiler kiểm tra; generic thường được monomorphize và gọi tĩnh.",
          "explanation": "Trait bound nêu năng lực cần có; generic giữ kiểu cụ thể để compiler sinh mã tương ứng.",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.traits"
          ]
        },
        {
          "id": "rust-traits-error-handling.review.02",
          "prompt": "Lỗi backend là tình huống caller có thể phục hồi. Vì sao trả `Result` thay vì panic?",
          "answer": "Caller có thể phân nhánh hoặc thử lại; panic dành cho lỗi bất biến/chương trình không thể tiếp tục an toàn.",
          "explanation": "Phân biệt lỗi dự kiến với lỗi lập trình giúp chọn recovery phù hợp.",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.errors"
          ]
        },
        {
          "id": "rust-traits-error-handling.review.03",
          "prompt": "Toán tử `?` có tự ghi log hoặc xử lý xong lỗi không?",
          "answer": "Không; nó trả lỗi sớm với chuyển đổi tương thích, còn caller phía trên quyết định báo cáo hay phục hồi.",
          "explanation": "`?` rút gọn việc lan truyền lỗi, không loại bỏ trách nhiệm xử lý.",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.errors"
          ]
        },
        {
          "id": "rust-traits-error-handling.review.04",
          "prompt": "Khi nào enum lỗi có kiểu hữu ích hơn `Box<dyn Error>`?",
          "answer": "Khi caller cần match các loại lỗi ổn định để chọn hành động cụ thể.",
          "explanation": "Enum làm rõ các trường hợp trong API; kiểu động linh hoạt hơn nhưng ít nhánh tĩnh rõ ràng.",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.errors"
          ]
        },
        {
          "id": "rust-traits-error-handling.review.05",
          "prompt": "Có `dyn Store` nhưng vẫn gọi tĩnh như generic được không?",
          "answer": "Không; trait object dùng dispatch động, generic với kiểu cụ thể thường dùng dispatch tĩnh.",
          "explanation": "Chọn trait object khi cần đa hình lúc chạy và chấp nhận chi phí/quy tắc object-safety tương ứng.",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.traits"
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
        },
        {
          "sourceId": "enrich.p4.rust.types",
          "supports": "Chia sẻ hành vi với Traits",
          "coreIdeaIds": [
            "rust-traits-error-handling.idea.traits"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Rust Traits, Generics & Robust Error Handling",
      "sourceIds": [
        "src.official.rust",
        "enrich.p4.rust.types"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Phân biệt giá trị có thể vắng mặt bằng Option với lỗi có thể phục hồi bằng Result; dùng toán tử `?` để truyền lỗi hoặc trạng thái None trong kiểu trả về tương thích."
        }
      ],
      "coreIdeas": [
        {
          "id": "rust.enums-data",
          "title": "Enums trong Rust có thể mang dữ liệu riêng biệt cho từng biến thể",
          "explanation": "Enum Rust là sum type: mỗi variant có thể mang dữ liệu khác nhau, còn `match` exhaustive giúp rà mọi trường hợp khi kiểu đổi. Cân nhắc: mô hình hóa trạng thái đơn hàng bằng tập variant hữu hạn để compiler chỉ ra nhánh cần cập nhật.",
          "sourceIds": [
            "src.official.rust"
          ],
          "outcomeIds": [
            "rust-types.outcome.adts"
          ]
        },
        {
          "id": "rust.no-null",
          "title": "Option biểu đạt thiếu giá trị trong safe API",
          "explanation": "Option<T> biểu đạt Some(value) hoặc None trong hệ kiểu để caller xử lý trường hợp thiếu bằng match/if let/map. Reference &T trong safe Rust không là null, nhưng raw pointers/FFI và unsafe vẫn có thể chứa null; Option không loại mọi con trỏ null khỏi chương trình. unwrap/expect trên None panic, nên dùng khi invariant thật sự được bảo đảm hoặc chuyển thiếu dữ liệu thành lỗi có chủ đích.",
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
          "explanation": "Toán tử `?` trong hàm tương thích trả lỗi sớm hoặc lấy giá trị thành công; lỗi có thể được chuyển đổi nếu có `From` phù hợp. Cân nhắc: caller vẫn quyết định log, trả response hay thử lại.",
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
          "supports": "Rust enums and Option represent explicit variants/absence; Result and ? propagate recoverable errors. Raw pointers and unsafe/FFI retain separate nullability concerns.",
          "coreIdeaIds": [
            "rust.enums-data",
            "rust.no-null",
            "rust.question-mark"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "rust-type-system.review.01",
          "prompt": "Đơn hàng chỉ có Pending, Paid, Refunded. Vì sao enum tốt hơn chuỗi tự do?",
          "answer": "Enum giới hạn trạng thái và exhaustive `match` giúp phát hiện nhánh cần cập nhật khi thêm biến thể.",
          "explanation": "Chuỗi tự do dễ chứa lỗi chính tả hoặc trạng thái chưa định nghĩa mà compiler không biết.",
          "coreIdeaIds": [
            "rust.enums-data"
          ]
        },
        {
          "id": "rust-type-system.review.02",
          "prompt": "Nickname có thể vắng mặt. `Option<String>` buộc caller làm gì?",
          "answer": "Phân biệt và xử lý `Some` với `None` trước khi dùng giá trị.",
          "explanation": "Tính vắng mặt hiện trong kiểu nên không thể vô tình dùng như giá trị chắc chắn có.",
          "coreIdeaIds": [
            "rust.no-null"
          ]
        },
        {
          "id": "rust-type-system.review.03",
          "prompt": "Dùng `unwrap()` có phù hợp với dữ liệu thiếu dự kiến trong production không?",
          "answer": "Không; `None` sẽ panic. Hãy match hoặc chuyển absence thành lỗi phù hợp.",
          "explanation": "`unwrap` chỉ hợp khi invariant đã được chứng minh; input bên ngoài cần xử lý nhánh thiếu.",
          "coreIdeaIds": [
            "rust.no-null"
          ]
        },
        {
          "id": "rust-type-system.review.04",
          "prompt": "Trong hàm trả `Result`, `?` gặp `Err` thì chuyện gì xảy ra?",
          "answer": "Hàm trả lỗi sớm, hoặc chuyển lỗi sang kiểu tương thích.",
          "explanation": "Caller tiếp theo vẫn quyết định ghi nhận, hiển thị hay thử lại lỗi.",
          "coreIdeaIds": [
            "rust.question-mark"
          ]
        },
        {
          "id": "rust-type-system.review.05",
          "prompt": "Thêm biến thể mới vào enum giúp exhaustive match phát hiện điều gì?",
          "answer": "Các nhánh chưa định nghĩa cách xử lý trạng thái mới.",
          "explanation": "Compiler rà các điểm tiêu thụ enum để giảm nguy cơ bỏ sót trường hợp.",
          "coreIdeaIds": [
            "rust.enums-data"
          ]
        }
      ],
      "examples": [
        {
          "title": "Enum trạng thái có dữ liệu",
          "explanation": "Mỗi variant mang payload phù hợp và match phải bao phủ các trường hợp.",
          "code": "enum Order { Pending, Paid { receipt: String }, Refunded { reason: String } }",
          "language": "rust"
        },
        {
          "title": "Option cho trường có thể vắng mặt",
          "explanation": "Caller xử lý None rõ ràng thay vì giả định field luôn tồn tại.",
          "code": "fn nickname(user: &User) -> Option<&str> {\n    user.nickname.as_deref()\n}",
          "language": "rust"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống kiểu Rust: Structs, Enums, Pattern Matching và Error Handling",
      "sourceIds": [
        "src.official.rust"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Injection xảy ra khi dữ liệu không tin cậy bị diễn giải như cú pháp của interpreter. Dùng parameterized queries cho giá trị, allow-list cho identifier động và output/context encoding phù hợp với loại interpreter; validation hữu ích nhưng không thay biện pháp cấu trúc. Tìm mọi sink như SQL, shell, template và HTML, không chỉ form input.",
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
      ],
      "reviewQuestions": [
        {
          "id": "software-security-fundamentals.review.01",
          "prompt": "Giao diện ẩn nút xóa với non-admin nhưng API vẫn nhận DELETE. Thiếu kiểm soát nào?",
          "answer": "Authorization phía server cho endpoint và tài nguyên cụ thể.",
          "explanation": "Giao diện chỉ hỗ trợ trải nghiệm; client có thể bị sửa nên quyền phải kiểm tra ở ranh giới tin cậy.",
          "coreIdeaIds": [
            "sec.authz"
          ]
        },
        {
          "id": "software-security-fundamentals.review.02",
          "prompt": "Giá trị SQL đã bind, nhưng tên file nối thẳng vào lệnh shell. Injection đã được chặn chưa?",
          "answer": "Chưa; binding SQL chỉ bảo vệ truy vấn SQL. Dùng API an toàn hoặc tách đối số và allow-list ở ranh giới shell.",
          "explanation": "Mỗi interpreter có cú pháp riêng; biện pháp của một ngữ cảnh không bảo vệ sink khác.",
          "coreIdeaIds": [
            "sec.injection"
          ]
        },
        {
          "id": "software-security-fundamentals.review.03",
          "prompt": "Log lỗi vô tình ghi bearer token. Cần xử lý thế nào?",
          "answer": "Che token, giới hạn quyền và thời gian lưu log; rotate credential nếu có thể đã bị lộ.",
          "explanation": "Log hỗ trợ chẩn đoán nhưng không được trở thành kho credential thứ hai.",
          "coreIdeaIds": [
            "sec.secrets"
          ]
        },
        {
          "id": "software-security-fundamentals.review.04",
          "prompt": "Dependency gián tiếp có CVE nhưng chưa rõ đường khai thác. Nên triage ra sao?",
          "answer": "Kiểm tra phiên bản bị ảnh hưởng, khả năng tiếp cận trong luồng chạy và tác động; sau đó nâng cấp hoặc ghi giảm thiểu cụ thể.",
          "explanation": "CVE là tín hiệu cần đánh giá, không tự chứng minh ứng dụng bị khai thác hoặc có thể bỏ qua.",
          "coreIdeaIds": [
            "sec.dependencies"
          ]
        },
        {
          "id": "software-security-fundamentals.review.05",
          "prompt": "Trước khi threat-model tính năng upload, cần nhận diện những gì?",
          "answer": "Tài sản, actor, trust boundary, parser, lưu trữ, giới hạn kích thước và chính sách truy cập.",
          "explanation": "Các điểm chuyển vùng tin cậy và tài nguyên giá trị giúp tìm đường lạm dụng thực tế.",
          "coreIdeaIds": [
            "sec.threat"
          ]
        }
      ],
      "examples": [
        {
          "title": "Authorization gắn với resource",
          "explanation": "Role cho biết nhóm actor; service vẫn kiểm tra actor có quyền trên course đã tải hay không.",
          "code": "const course = await courses.get(courseId)\nassertCanEdit(actor, course)",
          "language": "typescript"
        },
        {
          "title": "Parameter hóa và ranh giới khác",
          "explanation": "SQL binding bảo vệ SQL value; shell command cần API/argument boundary riêng.",
          "code": "db.query(\"SELECT * FROM users WHERE id = $1\", [userId])",
          "language": "typescript"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "software-testing",
    "title": "Nền tảng Kiểm thử Phần mềm",
    "summary": "Thiết kế kiểm thử có ích để thu thập bằng chứng về hành vi qua phạm vi phù hợp, phân vùng tương đương/giá trị biên, dữ liệu thử, assertion và vòng phản hồi.",
    "content": {
      "scope": "Nền tảng trung lập ngôn ngữ cho kiểm thử hành vi phần mềm, gồm cấp độ test, phân vùng tương đương và giá trị biên, cách ly, fixture, assertion, test double, ranh giới tích hợp và bảo trì.",
      "inScope": [
        "Mục đích kiểm thử, rủi ro, phân vùng tương đương và phân tích giá trị biên",
        "Assertion, fixture, cách ly và phân biệt test double (Dummy, Fake, Stub, Spy, Mock)",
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
          "explanation": "Một test tốt nêu điều kiện, hành động và kết quả quan sát được theo ngôn ngữ của hành vi cần giữ. Thiết kế ca kiểm thử từ phân vùng tương đương (equivalence partitioning) và phân tích giá trị biên (boundary-value analysis) giúp chọn đầu vào đại diện và các điểm chuyển ngưỡng dễ lỗi off-by-one. Assertion có ích khi thất bại chỉ ra khác biệt có ý nghĩa (ví dụ phân biệt `TypeError` cho sai kiểu với `RangeError` cho sai miền giá trị); kiểm tra quá nhiều chi tiết triển khai làm test dễ vỡ.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost",
            "src.testing-syllabus-v4-0-1",
            "demo.node.assert"
          ],
          "outcomeIds": [
            "software-testing.outcome.1"
          ]
        },
        {
          "id": "test.boundary-equivalence",
          "title": "Phân vùng tương đương và phân tích giá trị biên",
          "explanation": "Phân vùng tương đương chia miền đầu vào thành các lớp hợp lệ và không hợp lệ sao cho mỗi lớp có hành vi xử lý giống nhau; phân tích giá trị biên tập trung vào các điểm ngay tại ranh giới và sát hai bên ranh giới (ví dụ `499_999` và `500_000` cho ngưỡng miễn phí vận chuyển `>= 500_000`, hoặc `0` và `1` cho số lượng nguyên dương). Kỹ thuật này phát hiện lỗi so sánh `<` vs `<=` hoặc xử lý đầu vào không hợp lệ mà không phải thử vét cạn mọi giá trị.",
          "sourceIds": [
            "src.testing-syllabus-v4-0-1",
            "demo.node.assert"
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
            "src.learn.test-e2e-cost",
            "src.testing-syllabus-v4-0-1"
          ],
          "outcomeIds": [
            "software-testing.outcome.2"
          ]
        },
        {
          "id": "test.isolation",
          "title": "Fixture, cách ly và tính xác định",
          "explanation": "Fixture cung cấp trạng thái cần thiết cho test. Trạng thái dùng chung có thể khiến thứ tự chạy ảnh hưởng kết quả; thời gian, random và mạng cũng tạo nguồn không xác định. Hãy cô lập dữ liệu, kiểm tra an toàn trước khi dọn dẹp (`if (fixture)`) và làm các phụ thuộc như đồng hồ/ngẫu nhiên trở nên tường minh.",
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
          "explanation": "Test double là đối tượng thay thế collaborator để cô lập hành vi: Dummy chỉ lấp tham số, Fake có triển khai đơn giản hoạt động được (như in-memory store), Stub trả về dữ liệu định sẵn, Spy ghi nhận lượt gọi và Mock mang theo expectation tương tác. Dùng double tại ranh giới chậm hoặc không xác định (như đồng hồ hệ thống, tỷ giá bên ngoài) và giữ integration test cho wiring/serialization/schema thật. Mock quá sâu vào method nội bộ dễ khóa test vào cấu trúc hiện tại thay vì behavior.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost",
            "demo.testing.test-double"
          ],
          "outcomeIds": [
            "software-testing.outcome.3"
          ]
        },
        {
          "id": "test.limits",
          "title": "Coverage, flaky test và giới hạn bằng chứng",
          "explanation": "Coverage đo phần mã được chạy chứ không đo chất lượng assertion hay mọi trạng thái biên đã kiểm tra. Test chập chờn (flaky) làm giảm niềm tin và khiến nhóm quen bỏ qua tín hiệu. Mỗi test chỉ cung cấp bằng chứng trong phạm vi đầu vào, môi trường và thuộc tính nó kiểm tra, không thay thế kiểm chứng tải thực tế hay phản hồi người dùng thật.",
          "sourceIds": [
            "src.learn.test-pyramid",
            "src.learn.test-e2e-cost",
            "src.testing-syllabus-v4-0-1"
          ],
          "outcomeIds": [
            "software-testing.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.test-pyramid",
        "src.learn.test-e2e-cost",
        "demo.testing.test-double",
        "demo.node.assert",
        "src.testing-syllabus-v4-0-1"
      ],
      "granularityRationale": "Chiến lược kiểm thử và cách diễn giải bằng chứng dùng lại được giữa ngôn ngữ và vai trò. Assertion hay API framework riêng lẻ là nội dung bên trong năng lực chung này.",
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "learningReferences": [
        {
          "sourceId": "src.learn.test-pyramid",
          "supports": "Tháp kiểm thử, phân bổ phạm vi unit/integration/E2E và cách ly fixture theo chi phí/tốc độ",
          "coreIdeaIds": [
            "test.scope",
            "test.isolation"
          ]
        },
        {
          "sourceId": "src.learn.test-e2e-cost",
          "supports": "Chi phí bảo trì, tính flaky của E2E và giới hạn bằng chứng của bộ kiểm thử tự động",
          "coreIdeaIds": [
            "test.scope",
            "test.limits"
          ]
        },
        {
          "sourceId": "src.testing-syllabus-v4-0-1",
          "supports": "Phân vùng tương đương, phân tích giá trị biên, mục tiêu kiểm thử và giới hạn coverage theo CTFL v4.0.1",
          "coreIdeaIds": [
            "test.behavior",
            "test.boundary-equivalence",
            "test.scope",
            "test.limits"
          ]
        },
        {
          "sourceId": "demo.testing.test-double",
          "supports": "Phân loại Dummy, Fake, Stub, Spy và Mock cùng nguyên tắc dùng double tại ranh giới phù hợp",
          "coreIdeaIds": [
            "test.doubles"
          ]
        },
        {
          "sourceId": "demo.node.assert",
          "supports": "Kiểm chứng giá trị trả về và loại ngoại lệ mong đợi bằng node:assert/strict",
          "coreIdeaIds": [
            "test.behavior",
            "test.boundary-equivalence"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "software-testing.review.01",
          "prompt": "Unit test đều qua nhưng migration đổi nhầm tên cột. Cần thêm bằng chứng nào?",
          "answer": "Kiểm tra migration/integration trên database rồi đối chiếu schema đích.",
          "explanation": "Unit test không chạy qua engine migration hoặc schema thực nên bỏ sót lỗi ở boundary.",
          "coreIdeaIds": [
            "test.scope"
          ]
        },
        {
          "id": "software-testing.review.02",
          "prompt": "Test đếm private method hai lần nhưng response sai. Nên assert điều gì?",
          "answer": "Kết quả quan sát được hoặc public contract; chỉ assert tương tác khi chính nó là contract.",
          "explanation": "Test gắn vào chi tiết nội bộ dễ gãy khi refactor mà không bảo vệ hành vi cần giữ.",
          "coreIdeaIds": [
            "test.behavior"
          ]
        },
        {
          "id": "software-testing.review.03",
          "prompt": "Test B chỉ qua nếu test A đã insert row. Cần đổi gì?",
          "answer": "Fixture riêng và cleanup trạng thái dùng chung để test độc lập, không phụ thuộc thứ tự.",
          "explanation": "Phụ thuộc ngầm gây chập chờn giữa máy, worker hoặc thứ tự thực thi.",
          "coreIdeaIds": [
            "test.isolation"
          ]
        },
        {
          "id": "software-testing.review.04",
          "prompt": "Mock xác nhận logic service nhưng không bắt lỗi serialize/wiring. Nên bổ sung gì?",
          "answer": "Integration hoặc contract test tập trung vào boundary serialize/wiring.",
          "explanation": "Mock bỏ qua thành phần thật nên không chứng minh hợp đồng giữa chúng.",
          "coreIdeaIds": [
            "test.doubles"
          ]
        },
        {
          "id": "software-testing.review.05",
          "prompt": "Bộ E2E test tự động chạy trên môi trường staging đều pass. Kết quả này chưa chứng minh được điều gì?",
          "answer": "Chưa chứng minh hệ thống chịu tải thực tế, không còn lỗi biên chưa được viết test, hay mức độ hữu dụng với người dùng thật.",
          "explanation": "Kiểm thử chức năng tự động chỉ xác nhận các kịch bản và assertion đã định nghĩa trong điều kiện staging; hiệu năng dưới tải thật và trải nghiệm người dùng cần phép đo riêng.",
          "coreIdeaIds": [
            "test.limits"
          ]
        },
        {
          "id": "software-testing.demo.review.1",
          "prompt": "Test chỉ so cùng hàm với chính nó có phát hiện bug không?",
          "answer": "Gần như không; cần expected behavior độc lập.",
          "explanation": "Assertion phải có oracle rõ thay vì lặp implementation.",
          "coreIdeaIds": [
            "test.behavior"
          ]
        },
        {
          "id": "software-testing.demo.review.2",
          "prompt": "Chính sách miễn phí vận chuyển áp dụng cho đơn từ 500.000đ (`>= 500_000`). Vì sao test tại 499.999đ và 500.000đ có giá trị hơn test tại 100.000đ và 900.000đ?",
          "answer": "Vì 499.999đ và 500.000đ nằm sát hai phía ngưỡng chuyển đổi, giúp phát hiện lỗi so sánh nhầm `>` thành `>=`.",
          "explanation": "Phân tích giá trị biên (BVA) đánh trúng lỗi off-by-one ngay tại ranh giới, trong khi các điểm nằm sâu trong phân vùng không phân biệt được `>` với `>=`.",
          "coreIdeaIds": [
            "test.boundary-equivalence"
          ]
        },
        {
          "id": "software-testing.demo.review.3",
          "prompt": "Test dùng shared fixture và phụ thuộc thứ tự gây gì?",
          "answer": "Flaky và khó tái hiện khi chạy riêng/song song.",
          "explanation": "Tạo tiền đề độc lập, cleanup chỉ fixture thuộc run.",
          "coreIdeaIds": [
            "test.isolation"
          ]
        },
        {
          "id": "software-testing.demo.review.4",
          "prompt": "Mock payment API có chứng minh tiền thật đã chuyển không?",
          "answer": "Không.",
          "explanation": "Phải gắn claim với evidence đã chạy, không đánh tráo simulation thành settlement.",
          "coreIdeaIds": [
            "test.doubles"
          ]
        },
        {
          "id": "software-testing.demo.review.5",
          "prompt": "Coverage 100% có chứng minh không còn bug không?",
          "answer": "Không; coverage đo đoạn mã được chạy, không đo chất lượng oracle hay mọi tổ hợp đầu vào.",
          "explanation": "Ưu tiên kiểm chứng nhánh rủi ro, giá trị biên và điều kiện lỗi có ý nghĩa.",
          "coreIdeaIds": [
            "test.limits"
          ]
        },
        {
          "id": "software-testing.demo.review.6",
          "prompt": "Test bugfix nên thất bại trước sửa vì sao?",
          "answer": "Để chứng minh nó tái hiện regression thay vì chỉ chạy qua.",
          "explanation": "RED đúng lý do rồi GREEN giúp đánh giá test có giá trị.",
          "coreIdeaIds": [
            "test.behavior"
          ]
        },
        {
          "id": "software-testing.demo.review.7",
          "prompt": "Test flaky có nên retry mãi để lấy xanh không?",
          "answer": "Không; tìm root cause về synchronization, state hoặc runtime.",
          "explanation": "Retry có giới hạn có thể giảm noise, không xóa defect hoặc evidence failure.",
          "coreIdeaIds": [
            "test.limits"
          ]
        },
        {
          "id": "software-testing.demo.review.8",
          "prompt": "E2E nên bao mọi phép tính nhỏ không?",
          "answer": "Không; dùng cấp test phù hợp, giữ journeys quan trọng ở E2E.",
          "explanation": "E2E tốn setup và khó định vị lỗi, nhưng cần cho boundary thực.",
          "coreIdeaIds": [
            "test.scope"
          ]
        },
        {
          "id": "software-testing.demo.review.9",
          "prompt": "Clock thực làm test expiry không ổn định: giải pháp unit nào?",
          "answer": "Kiểm soát thời gian qua clock fixture/fake timer đúng semantics.",
          "explanation": "Integration vẫn cần xác minh deadline thực theo phạm vi phù hợp.",
          "coreIdeaIds": [
            "test.isolation"
          ]
        },
        {
          "id": "software-testing.demo.review.10",
          "prompt": "Stub luôn success có kiểm error handling không?",
          "answer": "Không; thêm failure cases đúng contract quan trọng.",
          "explanation": "Không cần mọi tổ hợp giả định, nhưng không bỏ đường mất dữ liệu/quyền.",
          "coreIdeaIds": [
            "test.doubles"
          ]
        },
        {
          "id": "software-testing.demo.review.11",
          "prompt": "Trong phân loại test double, loại nào cung cấp triển khai đơn giản nhưng chạy thật được (ví dụ repository lưu trong bộ nhớ) thay cho dependency phức tạp?",
          "answer": "Fake.",
          "explanation": "Fake có logic hoạt động thực sự nhưng đơn giản hóa cho test; Stub chỉ trả giá trị định sẵn còn Mock kiểm tra kỳ vọng lời gọi.",
          "options": [
            "Dummy",
            "Stub",
            "Fake",
            "Spy"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "test.doubles"
          ]
        },
        {
          "id": "software-testing.demo.review.12",
          "prompt": "Một ô nhập tuổi hợp lệ nhận số nguyên trong đoạn `[1, 120]`. Bộ giá trị biên 2-point tối thiểu quanh ranh giới gồm những giá trị nào?",
          "answer": "0, 1, 120, 121.",
          "explanation": "Giá trị biên 2-point lấy đúng tại biên (1, 120) và giá trị sát ngoài biên (0, 121) để kiểm tra cả cận dưới và cận trên.",
          "options": [
            "1, 50, 100, 120",
            "0, 1, 120, 121",
            "-100, 0, 60, 200",
            "1, 2, 119, 120"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "test.boundary-equivalence"
          ]
        },
        {
          "id": "software-testing.demo.review.13",
          "prompt": "Khi kiểm tra `validateQuantity(0)` với `node:assert/strict`, cách assert nào đảm bảo hàm ném đúng loại lỗi `RangeError` thay vì bỏ sót khi hàm không ném lỗi?",
          "answer": "`assert.throws(() => validateQuantity(0), RangeError)`.",
          "explanation": "Truyền callback vào `assert.throws` cùng lớp lỗi kỳ vọng giúp bắt chính xác loại exception và fail ngay nếu hàm trả về bình thường.",
          "options": [
            "assert.equal(validateQuantity(0), RangeError)",
            "assert.throws(validateQuantity(0), RangeError)",
            "assert.throws(() => validateQuantity(0), RangeError)",
            "assert.doesNotThrow(() => validateQuantity(0))"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "test.behavior"
          ]
        },
        {
          "id": "software-testing.demo.review.14",
          "prompt": "Nếu `beforeEach` ném lỗi trước khi gán `fixture`, tại sao `afterEach` cần kiểm tra `if (fixture)` trước khi gọi `removeFixture(fixture)`?",
          "answer": "Để tránh lỗi thứ cấp `TypeError` khi cleanup che mất nguyên nhân lỗi ban đầu trong `beforeEach`.",
          "explanation": "Cleanup không an toàn trên biến `undefined` sẽ sinh exception mới trong hook `afterEach`, làm khó chẩn đoán lỗi gốc.",
          "options": [
            "Để bỏ qua hoàn toàn mọi lỗi xảy ra trong test case",
            "Để tránh lỗi thứ cấp khi dọn dẹp tài nguyên chưa được khởi tạo che mất lỗi gốc",
            "Để chia sẻ cùng một fixture cho các test chạy sau",
            "Để framework tự động chuyển unit test thành integration test"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "test.isolation"
          ]
        }
      ],
      "examples": [
        {
          "title": "Integration test migration",
          "explanation": "Áp migration lên database cô lập rồi xác nhận tên cột, constraint và dữ liệu sau chuyển đổi.",
          "code": "await migrate(testDatabase)\nexpect(await columns(testDatabase, \"courses\")).toContain(\"published_at\")",
          "language": "typescript"
        },
        {
          "title": "Fixture độc lập",
          "explanation": "Mỗi test tạo resource riêng và kiểm tra an toàn trước khi dọn dẹp, tránh lỗi cleanup nếu setup thất bại giữa chừng.",
          "code": "let fixture: CourseFixture | undefined;\nbeforeEach(async () => {\n  fixture = await seedCourse();\n});\nafterEach(async () => {\n  if (fixture) {\n    await removeFixture(fixture);\n    fixture = undefined;\n  }\n});",
          "language": "typescript"
        },
        {
          "title": "Regression cho quantity bằng 0",
          "explanation": "Hàm giỏ hàng từng nhận quantity = 0 và báo tổng hợp lệ. Yêu cầu: phân biệt TypeError khi không phải số nguyên an toàn với RangeError khi <= 0; viết test mong reject, quan sát RED trên bản lỗi rồi GREEN sau fix.",
          "language": "javascript",
          "code": "import assert from \"node:assert/strict\";\n\nfunction validateQuantity(quantity) {\n  if (!Number.isSafeInteger(quantity)) {\n    throw new TypeError(\"Quantity must be a safe integer\");\n  }\n  if (quantity <= 0) {\n    throw new RangeError(\"Quantity must be greater than 0\");\n  }\n  return quantity;\n}\n\nassert.equal(validateQuantity(1), 1);\nassert.throws(() => validateQuantity(0), RangeError);\nassert.throws(() => validateQuantity(-1), RangeError);\nassert.throws(() => validateQuantity(1.5), TypeError);",
          "expectedResult": "Các assertions pass với contract quantity nguyên dương. Để kiểm giá trị regression, thử bỏ nhánh kiểm tra `<= 0` trong lab: assertion cho 0 phải fail vì không ném RangeError; đây là unit evidence, không thay thế HTTP/persistence test."
        }
      ],
      "practice": [
        {
          "id": "software-testing.demo.practice",
          "title": "Thực hành: Boundary test phí ship, fake clock và rủi ro tích hợp",
          "instructions": "1) Viết hàm `calculateShippingFee(orderTotal, isVip)` miễn phí vận chuyển (0đ) khi `isVip` hoặc `orderTotal >= 500_000`, ngược lại 30_000đ, và ném `RangeError`/`TypeError` khi `orderTotal` âm hoặc không phải số hữu hạn; dùng `node:assert/strict` viết test phủ các phân vùng tương đương và giá trị biên (`499_999`, `500_000`, `0`, `-1`, `NaN`). 2) Thiết kế unit test dùng fake clock hoặc stub cho hàm `isPromoActive(now, expiresAt)` để test trước biên, đúng mốc hết hạn và sau biên mà không phụ thuộc đồng hồ thật. 3) Liệt kê 2 rủi ro ở boundary tích hợp (như làm tròn kiểu numeric trong DB hoặc serialization JSON) mà bộ unit test trên không chứng minh được và nêu integration test hẹp tương ứng.",
          "sourceIds": [
            "src.testing-syllabus-v4-0-1",
            "demo.testing.test-double",
            "demo.node.assert"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Kiểm thử Phần mềm",
      "sourceIds": [
        "src.learn.test-pyramid",
        "src.learn.test-e2e-cost",
        "demo.testing.test-double",
        "demo.node.assert",
        "src.testing-syllabus-v4-0-1"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; practical enrichment independently authored 2026-12-04",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Chẩn đoán data skew và memory pressure, so sánh join/AQE theo plan và metric thay vì hứa loại mọi skew."
        }
      ],
      "coreIdeas": [
        {
          "id": "spark-catalyst-optimization.idea.catalyst",
          "title": "Trình tối ưu hóa Catalyst",
          "explanation": "Catalyst phân giải và tối ưu logical plan rồi chọn physical plan cho Spark SQL/DataFrame. Predicate pushdown và column pruning giảm scan khi datasource hỗ trợ; UDF hoặc predicate không tương thích có thể ngăn tối ưu. Dùng explain để nhận join strategy, Exchange/shuffle, scan và filter; estimated rows không phải actual runtime. Spark UI cung cấp stage/task metric để đối chiếu. Tungsten/whole-stage codegen giảm overhead ở nhiều operator khi áp dụng, không đảm bảo mọi pipeline được vector hóa hoặc nhanh hơn một tỷ lệ cố định.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.tuning"
          ],
          "outcomeIds": [
            "spark-catalyst-optimization.out.1"
          ]
        },
        {
          "id": "spark-catalyst-optimization.idea.joins",
          "title": "Tối ưu hóa các phép Join lớn",
          "explanation": "Broadcast phù hợp build side vừa memory, sort-merge/hash shuffle join có chi phí khác theo kích thước và phân phối key. AQE dùng thống kê runtime để đổi một số strategy, coalesce partition hoặc xử lý skew khi cấu hình/plan cho phép; không loại mọi skew. Nếu một key áp đảo, xem lại join grain, lọc trước, xử lý heavy key hoặc salting có kiểm chứng rồi ghép đúng kết quả. Hint ép strategy có thể thành rủi ro khi bảng tăng. Đo shuffle bytes, spill, p95 task duration và skew thay vì tăng executor mù quáng.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.tuning"
          ],
          "outcomeIds": [
            "spark-catalyst-optimization.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark",
        "enrich.p4.spark.tuning"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Trình tối ưu hóa Catalyst; Tối ưu hóa các phép Join lớn",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.catalyst",
            "spark-catalyst-optimization.idea.joins"
          ]
        },
        {
          "sourceId": "enrich.p4.spark.tuning",
          "supports": "Trình tối ưu hóa Catalyst; Tối ưu hóa các phép Join lớn",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.catalyst",
            "spark-catalyst-optimization.idea.joins"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spark-catalyst-optimization.review.01",
          "prompt": "Physical plan có shuffle lớn sau join. Cần đo gì?",
          "answer": "Shuffle bytes, kích thước/độ lệch partition, thời gian stage, cardinality và physical plan.",
          "explanation": "Lượng shuffle cho biết chi phí mạng; phân bố giúp phân biệt skew với join lớn vốn có.",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.catalyst"
          ]
        },
        {
          "id": "spark-catalyst-optimization.review.02",
          "prompt": "Dimension table có vẻ đủ nhỏ để broadcast. Rủi ro nào cần giới hạn?",
          "answer": "Bảng tăng vượt bộ nhớ executor có thể gây áp lực hoặc làm job lỗi.",
          "explanation": "Broadcast nhân bản dữ liệu trên executor nên cần kiểm soát kích thước.",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.joins"
          ]
        },
        {
          "id": "spark-catalyst-optimization.review.03",
          "prompt": "Row estimate khác xa số thực. Nên kiểm tra gì trước khi ép join strategy?",
          "answer": "Statistics, skew và predicate selectivity; sau đó so sánh plan mới.",
          "explanation": "Optimizer dựa vào ước lượng nên nên cải thiện thông tin đầu vào trước khi khóa plan.",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.catalyst"
          ]
        },
        {
          "id": "spark-catalyst-optimization.review.04",
          "prompt": "Broadcast hint cải thiện một lần chạy. Có nên giữ vĩnh viễn không?",
          "answer": "Chỉ khi có ngưỡng kích thước và tiếp tục đo; dữ liệu tăng có thể làm hint mất an toàn.",
          "explanation": "Hint giới hạn planner trong khi kích thước bảng và bộ nhớ thay đổi.",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.joins"
          ]
        },
        {
          "id": "spark-catalyst-optimization.review.05",
          "prompt": "Một join key chiếm đa số hàng và một partition nghẽn. Đây là dấu hiệu gì?",
          "answer": "Data skew; đo phân bố key rồi chọn xử lý skew hoặc repartition.",
          "explanation": "Một partition nặng có thể quyết định thời gian stage dù trung bình toàn job bình thường.",
          "coreIdeaIds": [
            "spark-catalyst-optimization.idea.catalyst"
          ]
        }
      ],
      "examples": [
        {
          "title": "Đọc plan và runtime metrics",
          "explanation": "So plan node với shuffle, spill, skew và task duration trước khi ép strategy.",
          "code": "joined.explain(\"formatted\")\n# Compare Exchange/shuffle nodes with Spark UI stage metrics",
          "language": "python"
        },
        {
          "title": "Giới hạn broadcast theo kích thước",
          "explanation": "Lọc/cắt cột dimension trước; đo memory trên executor thay vì dựa vào tên bảng nhỏ.",
          "code": "small_dim = dim.select(\"id\", \"label\").filter(\"active = true\")\nfacts.join(broadcast(small_dim), \"id\")",
          "language": "python"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Apache Spark: Bộ tối ưu hóa Catalyst & Tuning Hiệu năng",
      "sourceIds": [
        "src.official.spark",
        "enrich.p4.spark.tuning"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "spark-rdd-dataframes",
    "title": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
    "summary": "Tính toán dữ liệu quy mô lớn trên bộ nhớ phân tán bằng Spark DataFrame API, Catalyst Optimizer và xử lý lỗi shuffle.",
    "content": {
      "scope": "Apache Spark: kiến trúc Driver + Cluster Manager + Executors, RDD vs DataFrames, Spark SQL, Catalyst Optimizer, AQE, Transformations vs Actions, Narrow vs Wide dependencies, Shuffle.",
      "inScope": [
        "Kiến trúc phân tán Driver + Cluster Manager + Executors: Cluster Manager cấp phát tài nguyên, Driver lập DAG/điều phối và Executors thực thi task trên partition",
        "Sử dụng DataFrame API với Catalyst Optimizer (4 pha tối ưu) và Adaptive Query Execution (AQE)",
        "Phân biệt narrow transformation (map, filter) và wide transformation gây shuffle (RDD groupByKey so với DataFrame groupBy().agg(), join)",
        "Tối ưu hóa bộ nhớ, phân vùng dữ liệu và broadcast join (`spark.sql.autoBroadcastJoinThreshold`) để tránh lỗi OutOfMemory trên Executor"
      ],
      "outOfScope": [
        "Lập trình Spark GraphX đồ thị nâng cao; phần phân tích sâu tối ưu Catalyst, Tungsten và xử lý skew nâng cao được tách sang mục spark-catalyst-optimization."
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
          "explanation": "Ứng dụng Spark gồm ba vai trò: Driver lập SparkContext/SparkSession và điều phối DAG, Cluster Manager (YARN, Kubernetes, Standalone) cấp phát tài nguyên, còn Executors chạy task và giữ dữ liệu cache trên từng partition. RDD là abstraction phân tán bậc thấp (trong đó `groupByKey()` trên RDD shuffle toàn bộ các cặp `(key, value)` qua mạng trước khi gộp nên dễ gây OOM, khác với DataFrame `groupBy().agg()` hoặc `reduceByKey()` có gộp cục bộ trước shuffle). DataFrame có schema để Catalyst Optimizer tối ưu qua 4 pha: Analysis (phân giải cột/kiểu), Logical Optimization (predicate pushdown, constant folding), Physical Planning (chọn chiến lược scan/join) và Code Generation. Transformation chạy lazy; chỉ action (`count`, `write`, `collect`) mới kích hoạt thực thi, và tránh `collect()` trên dữ liệu lớn vì kéo hết về Driver. Narrow dependency dùng partition cục bộ; wide dependency tạo shuffle boundary. Persist khi lineage được tái sử dụng nhiều lần và `unpersist()` sau khi xong.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.overview",
            "demo.spark.sql-guide",
            "demo.spark.cluster-overview"
          ],
          "outcomeIds": [
            "spark.outcome.dataframe"
          ]
        },
        {
          "id": "spark.broadcast-join",
          "title": "Broadcast join đổi shuffle phía lớn lấy truyền và giữ bảng nhỏ",
          "explanation": "Broadcast hash join gửi bảng build nhỏ tới toàn bộ Executors để nối cục bộ với từng partition của bảng lớn, loại bỏ shuffle trên bảng lớn. Ngưỡng tự động mặc định được kiểm soát bởi `spark.sql.autoBroadcastJoinThreshold` (mặc định 10MB; đặt `-1` để tắt auto-broadcast), nhưng quyết định phụ thuộc kích thước bảng ước lượng và không miễn nhiễm OOM nếu bảng giải nén phình to trên Executor. Broadcast hash join cũng bị giới hạn theo loại outer join: ví dụ `LEFT OUTER JOIN` chỉ broadcast được bảng bên phải (không thể broadcast bảng giữ bên trái), còn `FULL OUTER JOIN` không dùng được broadcast hash join. Từ Spark 3+, Adaptive Query Execution (AQE) dùng thống kê thực tế lúc chạy để tự chuyển join sang broadcast khi một nhánh sau filter đủ nhỏ, gộp shuffle partition quá nhỏ và tự tách skew partition. Luôn kiểm tra `.explain('formatted')` và Spark UI thay vì ép hint mù quáng.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.tuning",
            "demo.spark.sql-guide",
            "demo.spark.cluster-overview"
          ],
          "outcomeIds": [
            "spark.outcome.shuffle-tuning"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark",
        "enrich.p4.spark.overview",
        "enrich.p4.spark.tuning",
        "demo.spark.sql-guide",
        "demo.spark.cluster-overview"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Spark RDD guide: RDD operations, transformations, actions, groupByKey vs reduceByKey và hành vi thực thi DAG.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "sourceId": "enrich.p4.spark.overview",
          "supports": "DAG lazy transformations, actions, persistence và ranh giới shuffle giữa narrow và wide dependencies.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "sourceId": "enrich.p4.spark.tuning",
          "supports": "Ngưỡng spark.sql.autoBroadcastJoinThreshold, join hints, AQE và xử lý skew.",
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "sourceId": "demo.spark.sql-guide",
          "supports": "DataFrame API, schema, 4 pha Catalyst Optimizer, Adaptive Query Execution (AQE) và giới hạn outer-join broadcast.",
          "coreIdeaIds": [
            "spark.lazy-transformations",
            "spark.broadcast-join"
          ]
        },
        {
          "sourceId": "demo.spark.cluster-overview",
          "supports": "Kiến trúc cụm Driver + Cluster Manager + Executors và phân phối task/memory trên cluster.",
          "coreIdeaIds": [
            "spark.lazy-transformations",
            "spark.broadcast-join"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spark-rdd-dataframes.review.01",
          "prompt": "Transformation chưa chạy tới khi `write` hoặc `collect`. Vì sao?",
          "answer": "Spark thực thi lazy; action mới kích hoạt DAG.",
          "explanation": "Transformation được ghép kế hoạch trước khi cần kết quả hoặc side effect.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.review.02",
          "prompt": "Dimension nhỏ join fact lớn. Cách nào tránh shuffle hai phía?",
          "answer": "Broadcast join nếu dimension nhỏ và vừa ngân sách bộ nhớ executor.",
          "explanation": "Chỉ bảng nhỏ được gửi tới executor, tránh phân phối lại fact table.",
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "id": "spark-rdd-dataframes.review.03",
          "prompt": "Hai action tính lại lineage đắt. Có thể làm gì?",
          "answer": "Persist/cache nếu tái sử dụng đủ để bù chi phí; unpersist khi xong.",
          "explanation": "Cache giảm tính toán lặp nhưng chiếm tài nguyên và không có lợi cho dữ liệu dùng một lần.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.review.04",
          "prompt": "Python UDF chậm hơn biểu thức dựng sẵn. Nguyên nhân?",
          "answer": "Ranh giới Python và hàm khó phân tích có thể giảm cơ hội tối ưu/vector hóa.",
          "explanation": "Biểu thức dựng sẵn nằm trong mô hình planner hiểu được và tránh chi phí runtime Python.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.review.05",
          "prompt": "Khi nào DataFrame phù hợp hơn RDD?",
          "answer": "Khi xử lý quan hệ có schema và hưởng lợi từ Catalyst; dùng RDD khi cần điều khiển thấp.",
          "explanation": "DataFrame cung cấp cấu trúc cho planner; RDD linh hoạt hơn nhưng ít tối ưu tự động.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.1",
          "prompt": "Vì sao `rdd.groupByKey()` dễ gây OOM hơn DataFrame `groupBy().agg()` khi cùng tính tổng theo key?",
          "answer": "`rdd.groupByKey()` shuffle toàn bộ value của từng key qua mạng trước khi xử lý; còn `groupBy().agg()` được Catalyst tối ưu với partial aggregation cục bộ trước khi shuffle.",
          "explanation": "Gộp cục bộ tại map-side làm giảm mạnh lượng dữ liệu truyền qua mạng và bộ nhớ giữ danh sách giá trị trên Executor.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.2",
          "prompt": "Vì sao count rồi write có thể đọc nguồn hai lần?",
          "answer": "Hai actions có thể thực thi lineage riêng khi chưa cache/persist thích hợp.",
          "explanation": "Cache phải được materialize và chỉ đáng dùng khi tái sử dụng bù được chi phí bộ nhớ/ghi đĩa.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.3",
          "prompt": "collect trên dataset hàng trăm GB nguy hiểm ở đâu?",
          "answer": "Đưa mọi row về driver, có thể hết bộ nhớ.",
          "explanation": "Dùng aggregation phân tán hoặc lấy mẫu/limit có chủ đích, không tăng driver memory như giải pháp mặc định.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.4",
          "prompt": "Bảng dimension 10GB có nên broadcast chỉ vì nhỏ hơn fact?",
          "answer": "Không; kích thước sau giải mã và bộ nhớ mỗi executor mới quyết định tính phù hợp.",
          "explanation": "Broadcast nhân bản dữ liệu tới executors; hint không miễn rủi ro OOM.",
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.5",
          "prompt": "Join bị chậm vì một key chiếm 60% dữ liệu: thêm partitions đủ không?",
          "answer": "Chưa chắc; skew key vẫn dồn nhiều dữ liệu, cần đo và cân nhắc AQE, preaggregation hoặc salting.",
          "explanation": "Salting làm đổi cách join và có thể nhân dữ liệu nếu không thiết kế đúng.",
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.6",
          "prompt": "repartition khác coalesce khi giảm số file ra sao?",
          "answer": "repartition thường shuffle để phân phối lại; coalesce thường giảm partitions mà hạn chế shuffle.",
          "explanation": "Coalesce quá mạnh có thể làm ít task và mất parallelism.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.7",
          "prompt": "Với `fact_orders.join(dim_users, 'user_id', 'left')`, tại sao Spark không thể broadcast `fact_orders` dù `dim_users` lớn hơn?",
          "answer": "Trong `LEFT OUTER JOIN`, toàn bộ hàng của bảng trái (`fact_orders`) phải được giữ lại ngay cả khi không khớp; broadcast bảng trái sẽ không phát hiện được hàng nào của bảng trái không khớp trên mọi partition.",
          "explanation": "Broadcast hash join chỉ áp dụng cho build side có thể đóng vai trò bảng tra cứu (bên phải của LEFT JOIN, bên trái của RIGHT JOIN, và không hỗ trợ FULL OUTER JOIN).",
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.8",
          "prompt": "dropDuplicates theo order_id có chọn bản cập nhật mới nhất không?",
          "answer": "Không có bảo đảm đó; cần thứ tự version/time và tie-breaker rõ ràng.",
          "explanation": "Deduplication khác việc chọn latest record theo nghiệp vụ.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.9",
          "prompt": "Broadcast hint có chứng minh query nhanh hơn không?",
          "answer": "Không; đo representative data và đọc physical plan cùng runtime metrics.",
          "explanation": "Chiến lược tối ưu thay đổi theo kích thước, skew và cấu hình.",
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.10",
          "prompt": "Cache rồi bỏ tham chiếu Python có chắc giải phóng cache không?",
          "answer": "Không; chủ động unpersist khi không còn dùng.",
          "explanation": "Cache do Spark quản lý trên executors, không chỉ theo tuổi biến ở driver.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.11",
          "prompt": "Trong kiến trúc cụm Apache Spark, thành phần nào cấp phát tài nguyên cụm (CPU/memory cho Executor) cho ứng dụng?",
          "answer": "Cluster Manager.",
          "explanation": "Cluster Manager (YARN, Kubernetes, Standalone) cấp phát Executors; Driver biên dịch DAG và giao task cho Executors chạy.",
          "options": [
            "Driver",
            "Cluster Manager",
            "Executor",
            "Catalyst Optimizer"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.12",
          "prompt": "Thứ tự 4 pha chuẩn của Catalyst Optimizer trong Spark SQL là gì?",
          "answer": "Analysis → Logical Optimization → Physical Planning → Code Generation.",
          "explanation": "Catalyst phân giải schema trước (Analysis), áp rule tối ưu logic, sinh và chọn physical plan tốt nhất rồi sinh bytecode (Code Generation).",
          "options": [
            "Code Generation → Analysis → Physical Planning → Logical Optimization",
            "Analysis → Logical Optimization → Physical Planning → Code Generation",
            "Physical Planning → Analysis → Code Generation → Logical Optimization",
            "Logical Optimization → Physical Planning → Analysis → Code Generation"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.13",
          "prompt": "Loại join nào KHÔNG thể thực hiện bằng Broadcast Hash Join trong Spark SQL?",
          "answer": "FULL OUTER JOIN.",
          "explanation": "FULL OUTER JOIN cần giữ các hàng không khớp từ cả hai phía nên không thể broadcast một phía lên từng Executor độc lập.",
          "options": [
            "INNER JOIN",
            "LEFT OUTER JOIN (broadcast bảng phải)",
            "RIGHT OUTER JOIN (broadcast bảng trái)",
            "FULL OUTER JOIN"
          ],
          "correctOption": 3,
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        },
        {
          "id": "spark-rdd-dataframes.demo.review.14",
          "prompt": "Tham số `spark.sql.autoBroadcastJoinThreshold` dùng để kiểm soát điều gì?",
          "answer": "Kích thước tối đa (tính theo byte, mặc định 10MB) của một bảng để Spark tự động chọn Broadcast Join.",
          "explanation": "Nếu ước lượng kích thước bảng nhỏ hơn hoặc bằng ngưỡng này (và không bị `-1`), planner chọn BroadcastHashJoin thay vì SortMergeJoin.",
          "options": [
            "Số lượng partition tối đa sau khi shuffle",
            "Kích thước tối đa của bảng để Spark tự động dùng Broadcast Join (đặt -1 để tắt)",
            "Dung lượng RAM tối đa của Driver khi gọi collect()",
            "Thời gian timeout tối đa cho mỗi Executor task"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "spark.broadcast-join"
          ]
        }
      ],
      "examples": [
        {
          "title": "Transformation lazy tới action",
          "explanation": "Khi gọi `filter` và `groupBy().count()`, Spark chỉ xây dựng và tối ưu logical/physical plan (Catalyst đẩy điều kiện lọc xuống trước shuffle); job chỉ thực sự chạy trên Executors khi action `write.parquet` được gọi và ghi thẳng ra lưu trữ phân tán mà không kéo dữ liệu về Driver.",
          "code": "result = events.filter(\"valid = true\").groupBy(\"type\").count()\nresult.write.parquet(output_path)",
          "language": "python",
          "expectedResult": "Thư mục `output_path` nhận các tệp Parquet chứa cột `(type, count)` chỉ tính trên các bản ghi `valid = true`; Driver không giữ toàn bộ dữ liệu kết quả trong RAM."
        },
        {
          "title": "Persist khi cùng lineage được dùng lại",
          "explanation": "Nếu gọi hai action độc lập trên `expensive` mà không `persist()`, Spark sẽ chạy lại toàn bộ DAG từ nguồn hai lần. `persist()` lưu kết quả trung gian trên Executors để tái sử dụng cho báo cáo và cảnh báo, rồi `unpersist()` giải phóng bộ nhớ sau khi xong.",
          "code": "cached = expensive.persist()\nuse_for_report(cached)\nuse_for_alerts(cached)\ncached.unpersist()",
          "language": "python",
          "expectedResult": "Lineage `expensive` chỉ được tính một lần ở action đầu (`use_for_report`), action thứ hai đọc lại partition đã cache và bộ nhớ Executor được giải phóng sau `unpersist()`."
        },
        {
          "title": "Tổng đơn hàng và kiểm tra grain trước join",
          "explanation": "Phân tích hai khách có nhiều dòng hàng; cần một hàng doanh thu trên mỗi khách. Yêu cầu: aggregate trước khi join dimension, kiểm unique key dimension bằng `F.col('count') > 1` và tránh collect dữ liệu lớn. Chạy với PySpark đã cài và SparkSession hiện có.",
          "language": "python",
          "code": "from pyspark.sql import functions as F\n\nlines = spark.createDataFrame([(1, 100), (1, 50), (2, 80)], ['customer_id', 'amount'])\ncustomers = spark.createDataFrame([(1, 'An'), (2, 'Binh')], ['customer_id', 'name'])\nassert customers.groupBy('customer_id').count().filter(F.col('count') > 1).count() == 0\ntotals = lines.groupBy('customer_id').agg(F.sum('amount').alias('revenue'))\nresult = totals.join(customers, 'customer_id')\nassert result.count() == 2\nresult.orderBy('customer_id').show()",
          "expectedResult": "Bảng `.show()` in ra 2 hàng theo cột `customer_id | revenue | name`: `(1, 150, 'An')` (khách 1 doanh thu 150) và `(2, 80, 'Binh')` (khách 2 doanh thu 80). Check uniqueness trước join ngăn fan-out. Các `count()` là actions có chi phí; workload thật nên đặt kiểm tra chất lượng ở boundary phù hợp và không ép broadcast khi chưa đo kích thước."
        }
      ],
      "practice": [
        {
          "id": "spark-rdd-dataframes.demo.practice",
          "title": "Thực hành: Deduplicate đơn hàng bằng Window và đọc Explain Plan",
          "instructions": "Tạo DataFrame `order_events` gồm nhiều bản ghi trùng `order_id` với các cột `(order_id, customer_id, status, updated_at, event_id)` và DataFrame nhỏ `customers(customer_id, tier)`. 1) Dùng `Window.partitionBy('order_id').orderBy(F.col('updated_at').desc(), F.col('event_id').desc())` cùng `F.row_number()` để giữ đúng bản ghi mới nhất mỗi `order_id` (lọc `rn == 1` rồi drop cột phụ). 2) Join kết quả với `customers` theo `customer_id` và gọi `.explain('formatted')`. 3) Quan sát sự xuất hiện của node `Exchange` (shuffle cho Window) và `BroadcastHashJoin` hoặc `SortMergeJoin`; thử đặt `spark.conf.set('spark.sql.autoBroadcastJoinThreshold', '-1')` rồi chạy lại `.explain('formatted')` để đối chiếu kế hoạch thực thi.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.overview",
            "enrich.p4.spark.tuning",
            "demo.spark.sql-guide",
            "demo.spark.cluster-overview"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
      "sourceIds": [
        "src.official.spark",
        "enrich.p4.spark.overview",
        "enrich.p4.spark.tuning",
        "demo.spark.sql-guide",
        "demo.spark.cluster-overview"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
      ],
      "reviewQuestions": [
        {
          "id": "spring-boot-foundations.review.01",
          "prompt": "Hai bean cùng interface khiến injection mơ hồ. Cấu hình nên chỉ rõ gì?",
          "answer": "Chọn có chủ đích bằng qualifier/primary hoặc điều kiện cấu hình.",
          "explanation": "Container cần biết bean nào đáp ứng điểm tiêm; lựa chọn ngầm có thể đổi khi thêm implementation.",
          "coreIdeaIds": [
            "sb.di"
          ]
        },
        {
          "id": "spring-boot-foundations.review.02",
          "prompt": "Production profile chứa password đã commit. Profile có bảo vệ secret chưa?",
          "answer": "Chưa; nạp secret lúc chạy từ secret store và bỏ khỏi source/log.",
          "explanation": "Profile chọn cấu hình chứ không mã hóa hay giới hạn truy cập secret.",
          "coreIdeaIds": [
            "sb.config"
          ]
        },
        {
          "id": "spring-boot-foundations.review.03",
          "prompt": "Thêm starter làm endpoint đổi qua auto-configuration. Cần kiểm tra gì?",
          "answer": "Điều kiện auto-config, bean, filter/security và API contract bằng test.",
          "explanation": "Auto-configuration is conditional on classpath, properties and existing beans; inspect the condition report and effective configuration before changing the dependency set.",
          "coreIdeaIds": [
            "sb.config"
          ]
        },
        {
          "id": "spring-boot-foundations.review.04",
          "prompt": "Vì sao controller nên inject service thay vì tự tạo implementation?",
          "answer": "Container quản lý wiring/lifecycle và cho phép thay collaborator có kiểm soát trong test.",
          "explanation": "Tự tạo dependency bỏ qua cấu hình, proxy hoặc decorator do Spring quản lý.",
          "coreIdeaIds": [
            "sb.di"
          ]
        },
        {
          "id": "spring-boot-foundations.review.05",
          "prompt": "Test profile trỏ database development dùng chung. Còn thiếu ranh giới nào?",
          "answer": "Database/config riêng cùng danh tính và dữ liệu test có phạm vi giới hạn.",
          "explanation": "Profile không cô lập dữ liệu nên test có thể sửa trạng thái người khác.",
          "coreIdeaIds": [
            "sb.config"
          ]
        }
      ],
      "examples": [
        {
          "title": "Constructor injection rõ dependency",
          "explanation": "Constructor làm collaborator bắt buộc hiện rõ và dễ thay trong unit test.",
          "code": "@Service\nclass CatalogService(private val repository: CatalogRepository)",
          "language": "kotlin"
        },
        {
          "title": "Externalized configuration",
          "explanation": "Cùng artifact nhận URL/credential theo môi trường lúc chạy; secret không commit trong properties.",
          "code": "spring.datasource.url=${DATABASE_URL}\nspring.datasource.username=${DATABASE_USER}",
          "language": "properties"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Spring Boot",
      "sourceIds": [
        "spring.boot.4_1_reference"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-boot-operations.review.01",
          "prompt": "DB chập chờn làm liveness fail và pod restart. Probe nào dùng sai?",
          "answer": "Liveness; readiness ngừng traffic khi dependency thiết yếu chưa sẵn sàng.",
          "explanation": "Restart process không sửa DB và còn giảm capacity; liveness dành cho process không hồi phục.",
          "coreIdeaIds": [
            "sbo.actuator"
          ]
        },
        {
          "id": "spring-boot-operations.review.02",
          "prompt": "Actuator công khai environment values. Cần kiểm soát nào?",
          "answer": "Chỉ expose endpoint cần và bảo vệ bằng authentication/network policy.",
          "explanation": "Endpoint vận hành có thể tiết lộ cấu hình hoặc cho phép thao tác quản trị.",
          "coreIdeaIds": [
            "sbo.actuator"
          ]
        },
        {
          "id": "spring-boot-operations.review.03",
          "prompt": "Executable archive khởi động thất bại vì không tìm được main class. Cần kiểm tra gì?",
          "answer": "Kiểm tra Spring Boot Maven plugin/repackage goal, main-class discovery và artifact đã build.",
          "explanation": "Executable archive phụ thuộc bước repackage đúng plugin/build; đừng suy ra lỗi từ heap khi chưa có bằng chứng.",
          "coreIdeaIds": [
            "sbo.package"
          ]
        },
        {
          "id": "spring-boot-operations.review.04",
          "prompt": "Health trả 200 dù checkout không chạy được. Probe bỏ sót gì?",
          "answer": "Dependency hoặc capability thiết yếu; định nghĩa rõ phạm vi health check.",
          "explanation": "Probe tổng quát không chứng minh mọi năng lực mà traffic cần đều hoạt động.",
          "coreIdeaIds": [
            "sbo.actuator"
          ]
        },
        {
          "id": "spring-boot-operations.review.05",
          "prompt": "Database URL khác giữa staging và production. Nên đặt giá trị ở đâu?",
          "answer": "Đưa cấu hình môi trường ra property source/runtime environment, không nhúng vào artifact.",
          "explanation": "Một artifact có thể triển khai nhiều môi trường nếu giá trị cấu hình được cấp riêng lúc chạy; secret cần nguồn bảo vệ phù hợp.",
          "coreIdeaIds": [
            "sbo.package"
          ]
        }
      ],
      "examples": [
        {
          "title": "Readiness và liveness có mục đích khác",
          "explanation": "Readiness điều khiển traffic; liveness không nên fail chỉ vì dependency bên ngoài tạm gián đoạn.",
          "code": "management.endpoint.health.probes.enabled=true\nmanagement.endpoints.web.exposure.include=health,info",
          "language": "properties"
        },
        {
          "title": "Đóng gói executable archive",
          "explanation": "Maven repackage tạo archive chạy được; cấp cấu hình và secret ở runtime.",
          "code": "mvn package\njava -jar target/app.jar",
          "language": "shell"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
            "spring.data.jpa.transactions.4_1_1",
            "enrich.spring.data"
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
            "postgresql.18.isolation",
            "enrich.spring.data"
          ],
          "outcomeIds": [
            "spring-boot-persistence.outcome.transaction"
          ]
        }
      ],
      "sourceIds": [
        "spring.data.jpa.transactions.4_1_1",
        "postgresql.18.isolation",
        "enrich.spring.data"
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
        },
        {
          "sourceId": "enrich.spring.data",
          "supports": "Repository API không phải nơi đặt toàn bộ use case; Transaction chỉ bao bọc invariant cần tính nguyên tử",
          "coreIdeaIds": [
            "sbp.repository",
            "sbp.transaction"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-boot-persistence.review.01",
          "prompt": "Database commit thành công nhưng publish Kafka thất bại. `@Transactional` có bao cả Kafka không?",
          "answer": "Không; transaction chỉ bao database đã cấu hình. Dùng outbox và consumer idempotent qua broker.",
          "explanation": "Hai hệ thống không chung transaction mặc định nên có thể chỉ một phía thành công.",
          "coreIdeaIds": [
            "sbp.transaction"
          ]
        },
        {
          "id": "spring-boot-persistence.review.02",
          "prompt": "Transactional method gọi method khác cùng object. Vì sao annotation bên trong có thể không tác dụng?",
          "answer": "Self-invocation không đi qua Spring proxy; chuyển boundary hoặc gọi qua proxy phù hợp.",
          "explanation": "Spring AOP thường áp dụng advice ở lời gọi qua proxy, không ở lời gọi nội bộ.",
          "coreIdeaIds": [
            "sbp.transaction"
          ]
        },
        {
          "id": "spring-boot-persistence.review.03",
          "prompt": "Checked exception thoát transactional method thì chắc chắn rollback không?",
          "answer": "Không theo quy tắc mặc định phổ biến; cấu hình `rollbackFor` nếu contract yêu cầu.",
          "explanation": "Quy tắc rollback phụ thuộc loại exception và cấu hình.",
          "coreIdeaIds": [
            "sbp.transaction"
          ]
        },
        {
          "id": "spring-boot-persistence.review.04",
          "prompt": "Transaction giữ row lock khi chờ payment provider. Rủi ro nào tăng?",
          "answer": "Thời gian giữ lock, contention và ảnh hưởng khi remote call timeout; giữ transaction ngắn.",
          "explanation": "Network latency vẫn giữ connection/lock dù nằm ngoài quyền kiểm soát DB.",
          "coreIdeaIds": [
            "sbp.transaction"
          ]
        },
        {
          "id": "spring-boot-persistence.review.05",
          "prompt": "Controller serialize lazy entity sau khi service kết thúc và gặp lỗi. Nên đổi boundary nào?",
          "answer": "Fetch dữ liệu cần rồi map DTO trong persistence boundary đã định.",
          "explanation": "Entity lazy phụ thuộc persistence context; API nên trả model đã chuẩn bị.",
          "coreIdeaIds": [
            "sbp.repository"
          ]
        }
      ],
      "examples": [
        {
          "title": "Transaction trong service boundary",
          "explanation": "Giữ thay đổi database ngắn; ghi outbox cùng transaction rồi publish/retry riêng.",
          "code": "@Transactional\nfun submit(command: Command) { repository.save(command.toEntity()); outbox.save(Event.from(command)) }",
          "language": "kotlin"
        },
        {
          "title": "Không gọi remote khi giữ lock",
          "explanation": "Commit trạng thái pending trước, gọi provider ngoài transaction rồi đối soát kết quả bằng idempotency key.",
          "code": "val attempt = transactions.createPending(orderId, key)\nprovider.charge(attempt)",
          "language": "kotlin"
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring Data JPA persistence and transaction boundaries",
      "sourceIds": [
        "spring.data.jpa.transactions.4_1_1",
        "postgresql.18.isolation",
        "enrich.spring.data"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Spring Security xử lý request qua các filter chain có thứ tự; matcher quyết định chain nào áp dụng và authentication filter/provider xác thực actor. Route match hoặc role hợp lệ không tự chứng minh quyền sở hữu resource. Ứng dụng: kiểm thử thứ tự matcher và luồng xác thực trên từng endpoint.",
          "sourceIds": [
            "spring.boot.4_1.security",
            "enrich.spring.security"
          ],
          "outcomeIds": [
            "spring-boot-security.outcome.authentication"
          ]
        },
        {
          "id": "sbs.ownership",
          "title": "Authentication không chứng minh ownership",
          "explanation": "Role mô tả nhóm quyền tổng quát; authorization vẫn phải kiểm tra actor trên resource cụ thể, như ownership của course. Chỉ tin identity header khi ingress bảo đảm header do gateway đáng tin inject. Ứng dụng: đổi course ID không được vượt qua kiểm tra quyền ở service.",
          "sourceIds": [
            "spring.boot.4_1.security",
            "owasp.rest_security",
            "enrich.spring.security"
          ],
          "outcomeIds": [
            "spring-boot-security.outcome.resource-authorization"
          ]
        }
      ],
      "sourceIds": [
        "spring.boot.4_1.security",
        "owasp.rest_security",
        "enrich.spring.security"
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
        },
        {
          "sourceId": "enrich.spring.security",
          "supports": "Filter chain thiết lập ranh giới request được xác thực; Authentication không chứng minh ownership",
          "coreIdeaIds": [
            "sbs.filter-chain",
            "sbs.ownership"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-boot-security.review.01",
          "prompt": "Instructor A đổi course ID để sửa course của instructor B. Service phải kiểm tra gì?",
          "answer": "Quyền actor A trên course đã nạp, gồm ownership/resource policy, không chỉ role Instructor.",
          "explanation": "Role mô tả nhóm actor; quyền trên từng bản ghi cần xác minh riêng.",
          "coreIdeaIds": [
            "sbs.ownership"
          ]
        },
        {
          "id": "spring-boot-security.review.02",
          "prompt": "Client gửi identity header giả như gateway khi nối thẳng service. Có tin header không?",
          "answer": "Không; giới hạn ingress và chỉ tin identity do gateway xác thực inject.",
          "explanation": "Header chỉ có thẩm quyền khi client không thể giả làm gateway.",
          "coreIdeaIds": [
            "sbs.filter-chain"
          ]
        },
        {
          "id": "spring-boot-security.review.03",
          "prompt": "UI ẩn nút sửa nhưng API nhận PATCH trực tiếp. Lỗi ở đâu?",
          "answer": "Authorization chỉ ở UI; enforce lại tại API/service boundary.",
          "explanation": "Người gọi có thể bỏ UI và gửi request trực tiếp.",
          "coreIdeaIds": [
            "sbs.ownership"
          ]
        },
        {
          "id": "spring-boot-security.review.04",
          "prompt": "Request có role Instructor. Điều đó cho phép sửa mọi course không?",
          "answer": "Không; vẫn phải kiểm tra ownership hoặc permission trên đúng course.",
          "explanation": "Role không chứng minh actor được phép sửa resource của request.",
          "coreIdeaIds": [
            "sbs.ownership"
          ]
        },
        {
          "id": "spring-boot-security.review.05",
          "prompt": "Matcher rộng cho phép request trước matcher hẹp. Cần xem gì?",
          "answer": "Thứ tự/phạm vi `SecurityFilterChain` và matcher; nhánh đầu tiên khớp có thể quyết định policy.",
          "explanation": "Matcher chồng lấn có thể áp dụng policy rộng hơn dự kiến.",
          "coreIdeaIds": [
            "sbs.filter-chain"
          ]
        }
      ],
      "examples": [
        {
          "title": "Authentication không thay ownership",
          "explanation": "Actor đã xác thực vẫn cần quyền trên resource cụ thể trước mutation.",
          "code": "val course = courses.get(courseId)\nauthorizer.requireCanEdit(actor, course)",
          "language": "kotlin"
        },
        {
          "title": "Matcher theo thứ tự",
          "explanation": "Rule public cụ thể đặt trước rule bảo vệ rộng; test route thực tế và boundary gateway.",
          "code": "http.authorizeHttpRequests { it\n  .requestMatchers(\"/health\").permitAll()\n  .anyRequest().authenticated()\n}",
          "language": "kotlin"
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Spring Security authentication and authorization",
      "sourceIds": [
        "spring.boot.4_1.security",
        "owasp.rest_security",
        "enrich.spring.security"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
            "java.junit.6_1_3",
            "enrich.spring.testing"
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
            "postgresql.18.isolation",
            "enrich.spring.testing"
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
        "postgresql.18.isolation",
        "enrich.spring.testing"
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
        },
        {
          "sourceId": "enrich.spring.testing",
          "supports": "Unit test và context test trả lời câu hỏi khác nhau; Chọn database test cho claim cần kiểm tra",
          "coreIdeaIds": [
            "sbt.unit-context",
            "sbt.persistence"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-boot-testing.review.01",
          "prompt": "Test service không cần DB thật nên khởi tạo gì?",
          "answer": "Unit test với collaborator thay thế; chỉ nạp context đầy đủ để kiểm tra wiring/config.",
          "explanation": "Context rộng làm test chậm và che quy tắc đơn vị cần xác nhận.",
          "coreIdeaIds": [
            "sbt.unit-context"
          ]
        },
        {
          "id": "spring-boot-testing.review.02",
          "prompt": "Repository query phụ thuộc dialect SQL. H2 test qua có chứng minh production đúng không?",
          "answer": "Không; test integration trên engine/dialect tương ứng hoặc môi trường tương đương.",
          "explanation": "Database khác cú pháp, kiểu và planner; H2 không tái hiện hết hành vi.",
          "coreIdeaIds": [
            "sbt.persistence"
          ]
        },
        {
          "id": "spring-boot-testing.review.03",
          "prompt": "`@SpringBootTest` kiểm tra gì unit test không bao phủ?",
          "answer": "Wiring, auto-configuration, filter và thành phần tích hợp của context.",
          "explanation": "Đây là bằng chứng cho cấu hình hợp thành, không thay unit test logic nhỏ.",
          "coreIdeaIds": [
            "sbt.unit-context"
          ]
        },
        {
          "id": "spring-boot-testing.review.04",
          "prompt": "Test để lại row khiến lần sau fail. Cần bảo vệ gì?",
          "answer": "Fixture cô lập và cleanup/transaction phù hợp với cách ứng dụng ghi dữ liệu.",
          "explanation": "Test phải ổn định khi chạy lặp/song song, không dựa trạng thái sót.",
          "coreIdeaIds": [
            "sbt.persistence"
          ]
        },
        {
          "id": "spring-boot-testing.review.05",
          "prompt": "Mock xác nhận repository được gọi nhưng query trả sai dữ liệu. Cần test nào?",
          "answer": "Integration test repository trên database với dữ liệu kiểm soát.",
          "explanation": "Mock chứng minh lời gọi chứ không chứng minh SQL, mapping hay transaction thực.",
          "coreIdeaIds": [
            "sbt.persistence"
          ]
        }
      ],
      "examples": [
        {
          "title": "Unit test service cô lập",
          "explanation": "Fake repository giúp test quy tắc service mà không khởi tạo toàn application context.",
          "code": "val repository = InMemoryCourseRepository()\nval service = CourseService(repository)",
          "language": "kotlin"
        },
        {
          "title": "Test repository trên dialect đích",
          "explanation": "Dùng database test tương ứng khi query dựa vào cú pháp hoặc semantics riêng của engine.",
          "code": "@DataJpaTest\n@AutoConfigureTestDatabase(replace = NONE)",
          "language": "kotlin"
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
        "postgresql.18.isolation",
        "enrich.spring.testing"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-boot-web.review.01",
          "prompt": "Request đi qua Spring MVC tới response theo những bước nào?",
          "answer": "DispatcherServlet chọn handler, bind/validate argument, controller gọi logic rồi serialize response.",
          "explanation": "Tách luồng giúp khoanh lỗi ở routing, binding, business logic hay serialization.",
          "coreIdeaIds": [
            "sbw.mvc-flow"
          ]
        },
        {
          "id": "spring-boot-web.review.02",
          "prompt": "Payload sai constraint nhưng controller vẫn xử lý. Cần thêm gì?",
          "answer": "Validation tại boundary và ánh xạ lỗi thành response contract phù hợp.",
          "explanation": "Kiểm tra sớm ngăn input sai đi sâu vào logic.",
          "coreIdeaIds": [
            "sbw.validation"
          ]
        },
        {
          "id": "spring-boot-web.review.03",
          "prompt": "Controller trả entity persistence trực tiếp. Rủi ro API nào?",
          "answer": "Schema nội bộ hoặc quan hệ lazy có thể lộ; dùng DTO giữ contract ổn định.",
          "explanation": "Entity đổi theo database có thể phá API hoặc lộ field ngoài dự kiến.",
          "coreIdeaIds": [
            "sbw.mvc-flow"
          ]
        },
        {
          "id": "spring-boot-web.review.04",
          "prompt": "Endpoint trả 500 cho input thiếu trường bắt buộc. Nên sửa ở đâu?",
          "answer": "Bind/validate request và trả lỗi client rõ ràng trước business logic.",
          "explanation": "Input sai dự kiến cần phân biệt với sự cố nội bộ.",
          "coreIdeaIds": [
            "sbw.validation"
          ]
        },
        {
          "id": "spring-boot-web.review.05",
          "prompt": "Làm sao giữ shape lỗi nhất quán giữa controller?",
          "answer": "Dùng exception handler tập trung ánh xạ lỗi sang status/body contract.",
          "explanation": "Xử lý tập trung tránh mỗi endpoint tạo cấu trúc lỗi riêng.",
          "coreIdeaIds": [
            "sbw.mvc-flow"
          ]
        }
      ],
      "examples": [
        {
          "title": "Validate request trước side effect",
          "explanation": "Binding/validation báo lỗi input sớm; authorization resource vẫn là bước riêng.",
          "code": "data class CreateCourse(@field:NotBlank val title: String)\n@PostMapping fun create(@Valid @RequestBody body: CreateCourse) = service.create(body)",
          "language": "kotlin"
        },
        {
          "title": "Map lỗi theo API contract",
          "explanation": "Exception handler trả status và error code ổn định mà không lộ stack trace.",
          "code": "@RestControllerAdvice\nclass ApiErrors { @ExceptionHandler(InvalidInput::class) fun invalid(e: InvalidInput) = ResponseEntity.badRequest().body(ApiError(\"INVALID_INPUT\")) }",
          "language": "kotlin"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Phát hiện N+1 và chọn projection, fetch strategy hoặc batching phù hợp; xác nhận số query, pagination và lượng dữ liệu trả về."
        }
      ],
      "coreIdeas": [
        {
          "id": "spring.transactional-proxy",
          "title": "@Transactional tạo ra proxy quản lý commit hoặc rollback tự động",
          "explanation": "Trong proxy-based Spring transaction management, interception thường xảy ra ở lời gọi qua proxy; self-invocation không đi qua proxy nên có thể bỏ qua advice. Rollback mặc định phổ biến áp dụng với unchecked exception/error, còn checked exception cần cấu hình theo yêu cầu. Giữ transaction boundary trên public service operation và tránh remote I/O khi đang giữ lock/connection.",
          "sourceIds": [
            "src.official.spring-boot",
            "enrich.spring.data"
          ],
          "outcomeIds": [
            "spring-jpa.outcome.transactions"
          ]
        },
        {
          "id": "spring.n-plus-one-problem",
          "title": "Bài toán N+1 phát sinh khi truy cập quan hệ Lazy trong vòng lặp",
          "explanation": "N+1 xuất hiện khi nạp một tập parent rồi lazy-load quan hệ riêng cho từng hàng. `JOIN FETCH`/EntityGraph có thể giảm round trip cho quan hệ phù hợp, nhưng fetch nhiều collection có thể nhân hàng, tốn bộ nhớ hoặc làm pagination sai/không hiệu quả. Projection chỉ lấy trường cần; batch fetching gom một số lần tải; query riêng theo nhu cầu cũng có thể phù hợp. Chọn theo cardinality, số collection và pagination, rồi kiểm SQL/query count trên workload thật; không có một chiến lược loại N+1 triệt để cho mọi shape.",
          "sourceIds": [
            "src.official.spring-boot",
            "enrich.spring.data"
          ],
          "outcomeIds": [
            "spring-jpa.outcome.n-plus-one"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spring-boot",
        "enrich.spring.data"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spring-boot",
          "supports": "Ngữ cảnh tích hợp Spring Boot với Spring Data; transaction proxy, fetch strategy và N+1 tra chương Spring Framework/Data JPA chuyên biệt.",
          "coreIdeaIds": [
            "spring.transactional-proxy",
            "spring.n-plus-one-problem"
          ]
        },
        {
          "sourceId": "enrich.spring.data",
          "supports": "@Transactional tạo ra proxy quản lý commit hoặc rollback tự động; Bài toán N+1 phát sinh khi truy cập quan hệ Lazy trong vòng lặp",
          "coreIdeaIds": [
            "spring.transactional-proxy",
            "spring.n-plus-one-problem"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-data-jpa.review.01",
          "prompt": "Trang 20 course tạo 21 query để tải instructor. Đây là vấn đề gì?",
          "answer": "N+1 query; chọn projection, fetch join/entity graph hoặc batch theo quan hệ, rồi đo số query và lượng hàng.",
          "explanation": "Fetch join có thể giảm round trip nhưng collection join nhân hàng và ảnh hưởng pagination; quyết định phụ thuộc cardinality và query shape.",
          "coreIdeaIds": [
            "spring.n-plus-one-problem"
          ]
        },
        {
          "id": "spring-data-jpa.review.02",
          "prompt": "`@Transactional` trên method private được gọi nội bộ. Có chắc transaction mở không?",
          "answer": "Không; proxy thường không áp dụng cho self-invocation/private call; đặt boundary qua bean proxy.",
          "explanation": "Annotation có hiệu lực khi lời gọi đi qua cơ chế proxy đang dùng.",
          "coreIdeaIds": [
            "spring.transactional-proxy"
          ]
        },
        {
          "id": "spring-data-jpa.review.03",
          "prompt": "DTO cần ba trường từ nhiều bảng. Có cần nạp toàn entity graph không?",
          "answer": "Không; projection có thể lấy ba trường cần thiết mà không nạp toàn bộ entity graph.",
          "explanation": "Giảm dữ liệu chuyển và tránh vô tình khởi tạo nhiều quan hệ; kiểm query plan và nhu cầu cập nhật trước khi chọn DTO projection.",
          "coreIdeaIds": [
            "spring.n-plus-one-problem"
          ]
        },
        {
          "id": "spring-data-jpa.review.04",
          "prompt": "Transaction gọi API ngoài trước commit. Vì sao nên xem lại?",
          "answer": "Remote latency kéo dài lock/connection; side effect provider không rollback cùng DB.",
          "explanation": "Tách side effect qua outbox khi phù hợp giúp giữ transaction DB ngắn.",
          "coreIdeaIds": [
            "spring.transactional-proxy"
          ]
        },
        {
          "id": "spring-data-jpa.review.05",
          "prompt": "Entity đổi trong persistence context quản lý nhưng không gọi `save`. JPA có thể làm gì?",
          "answer": "Dirty checking có thể ghi khi flush/commit, tùy lifecycle/context.",
          "explanation": "Managed entity không cần lệnh save riêng cho mọi thay đổi.",
          "coreIdeaIds": [
            "spring.transactional-proxy"
          ]
        }
      ],
      "examples": [
        {
          "title": "Projection cho danh sách",
          "explanation": "Đọc đúng các trường của view để tránh load graph không cần thiết.",
          "code": "@Query(\"select new CourseRow(c.id, c.title) from Course c\")\nfun findRows(): List<CourseRow>",
          "language": "kotlin"
        },
        {
          "title": "Batch loading khi cần quan hệ",
          "explanation": "Batching có thể giảm round trip mà tránh join collection làm nhân hàng/pagination sai.",
          "code": "@BatchSize(size = 32)\n@OneToMany(mappedBy = \"course\")\nval lessons: List<Lesson>",
          "language": "kotlin"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Truy cập dữ liệu với Spring Data JPA và Hibernate",
      "sourceIds": [
        "src.official.spring-boot",
        "enrich.spring.data"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Security filter chain được chọn theo request matcher và cấu hình cơ chế xác thực, xử lý exception và phân quyền. Trong luồng đăng nhập, `AuthenticationManager` điều phối các provider để kiểm tra thông tin xác thực. Với resource server JWT, filter xác minh token theo cấu hình rồi tạo `Authentication` trong security context; không chỉ decode payload. Method security cần bật `@EnableMethodSecurity`; `@PreAuthorize` kiểm tra authority trước khi gọi phương thức. Quyền sở hữu tài nguyên vẫn cần kiểm tra tại tầng domain. Kiểm tra cả public route, protected route, token hết hạn và matcher chồng lấn để tránh cấu hình vô tình cho qua.",
          "sourceIds": [
            "src.official.spring-boot",
            "enrich.spring.security",
            "enrich.p4.spring.authentication"
          ],
          "outcomeIds": [
            "spring-sec.outcome.filter-chain"
          ]
        },
        {
          "id": "spring.stateless-jwt",
          "title": "Kiến trúc stateless không lưu trữ session người dùng trong RAM của server",
          "explanation": "JWT cần kiểm chữ ký, issuer, audience, expiry và claim theo policy; stateless không tự cung cấp thu hồi tức thời hay quyền trên từng bản ghi. Ứng dụng: service vẫn xác minh tenant/ownership trên resource được yêu cầu.",
          "sourceIds": [
            "src.official.spring-boot",
            "enrich.spring.security",
            "enrich.p4.spring.method-security"
          ],
          "outcomeIds": [
            "spring-sec.outcome.jwt"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spring-boot",
        "enrich.spring.security",
        "enrich.p4.spring.method-security",
        "enrich.p4.spring.authentication"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spring-boot",
          "supports": "Ngữ cảnh tích hợp Spring Boot; cơ chế servlet filter chain, xác minh JWT và method security tra các chương Spring Security riêng bên dưới.",
          "coreIdeaIds": [
            "spring.security-filter-chain",
            "spring.stateless-jwt"
          ]
        },
        {
          "sourceId": "enrich.spring.security",
          "supports": "Kiến trúc servlet filter chain và ranh giới giữa xác thực với phân quyền.",
          "coreIdeaIds": [
            "spring.security-filter-chain",
            "spring.stateless-jwt"
          ]
        },
        {
          "sourceId": "enrich.p4.spring.authentication",
          "supports": "AuthenticationManager, provider và luồng xác thực thông tin đăng nhập.",
          "coreIdeaIds": [
            "spring.security-filter-chain"
          ]
        },
        {
          "sourceId": "enrich.p4.spring.method-security",
          "supports": "Bật method security và kiểm tra quyền trước khi gọi phương thức bằng PreAuthorize.",
          "coreIdeaIds": [
            "spring.stateless-jwt"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "spring-security-jwt.review.01",
          "prompt": "JWT đúng chữ ký nhưng user bị khóa. Cần kiểm gì khác?",
          "answer": "Issuer/audience/expiry và trạng thái tài khoản theo policy.",
          "explanation": "Chữ ký xác nhận token không bị sửa nhưng không phản ánh mọi thay đổi sau khi phát hành.",
          "coreIdeaIds": [
            "spring.stateless-jwt"
          ]
        },
        {
          "id": "spring-security-jwt.review.02",
          "prompt": "Request xác thực trong Spring Security đi qua thành phần nào?",
          "answer": "Filter chain nhận credential, AuthenticationManager/Provider xác minh rồi tạo Authentication trong SecurityContext.",
          "explanation": "Pipeline giúp tách lỗi xác thực khỏi quyết định authorization.",
          "coreIdeaIds": [
            "spring.security-filter-chain"
          ]
        },
        {
          "id": "spring-security-jwt.review.03",
          "prompt": "JWT có role Admin nhưng actor truy cập record tenant khác. Đã đủ quyền chưa?",
          "answer": "Chưa; service vẫn kiểm tra quyền trên resource/tenant cụ thể.",
          "explanation": "Claim role không chứng minh ownership của dữ liệu đang truy cập.",
          "coreIdeaIds": [
            "spring.stateless-jwt"
          ]
        },
        {
          "id": "spring-security-jwt.review.04",
          "prompt": "JWT bị đánh cắp trước expiry. Thu hồi tức thời có tự xảy ra không?",
          "answer": "Không; cần TTL ngắn, denylist/version hoặc cơ chế thu hồi phù hợp.",
          "explanation": "Stateless token cần thiết kế riêng cho trạng thái thu hồi.",
          "coreIdeaIds": [
            "spring.stateless-jwt"
          ]
        },
        {
          "id": "spring-security-jwt.review.05",
          "prompt": "Endpoint public bị matcher protected rộng bắt trước. Rà soát gì?",
          "answer": "Thứ tự/độ cụ thể matcher trong filter chain rồi test request thực tế.",
          "explanation": "Matcher chồng lấn có thể áp dụng policy sai.",
          "coreIdeaIds": [
            "spring.security-filter-chain"
          ]
        }
      ],
      "examples": [
        {
          "title": "Xác minh claim token",
          "explanation": "Issuer, audience và expiry là một phần của validation trước khi authentication được thiết lập.",
          "code": "jwtDecoder.setJwtValidator(DelegatingOAuth2TokenValidator(issuerValidator, audienceValidator, timestampValidator))",
          "language": "kotlin"
        },
        {
          "title": "Phân quyền sau xác thực",
          "explanation": "Sau khi tạo Authentication, service vẫn kiểm tra tenant/resource policy.",
          "code": "authorizer.requireCanRead(principal, document)",
          "language": "kotlin"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bảo mật Spring Boot: Spring Security, JWT và OAuth2 Resource Server",
      "sourceIds": [
        "src.official.spring-boot",
        "enrich.spring.security",
        "enrich.p4.spring.method-security",
        "enrich.p4.spring.authentication"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "sql",
    "title": "SQL",
    "summary": "Truy vấn dữ liệu quan hệ bằng lọc WHERE, NULL ba giá trị logic, join bảo toàn grain và tổng hợp GROUP BY/HAVING; các phần DML, transaction, schema evolution và index được đào sâu ở các mục SQL chuyên biệt.",
    "content": {
      "scope": "Nền tảng truy vấn SELECT quan hệ cho lập trình viên ứng dụng và người làm dữ liệu (ưu tiên chuẩn ISO SQL, ghi rõ đặc thù PostgreSQL/SQLite khi cần). Thao tác DML, transaction/isolation, tiến hóa schema, query plan/index và truy vấn nâng cao được tách sang các mục SQL kế tiếp.",
      "inScope": [
        "Cấu trúc bảng, khóa chính/ngoại cơ bản và truy vấn SELECT, ORDER BY, LIMIT",
        "Logic ba trị với NULL (TRUE, FALSE, UNKNOWN), IS NULL và cạm bẫy NOT IN",
        "INNER JOIN, LEFT JOIN, phân biệt điều kiện trong ON với WHERE và bảo toàn row grain",
        "Tổng hợp với GROUP BY, HAVING, COUNT(*)/COUNT(col) và COALESCE(SUM(...), 0)"
      ],
      "outOfScope": [
        "Transaction, isolation và ràng buộc ghi chuyên sâu (xem mục sql-transactions)",
        "DDL tiến hóa schema, backfill và migration (xem mục sql-schema-evolution)",
        "Index, đọc EXPLAIN plan và tham số hóa chống SQL Injection (xem sql-query-plans, sql-safe-queries)",
        "Window function, CTE đệ quy và quản trị/kiến trúc database phân tán (xem sql-advanced-queries)"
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
          "explanation": "`NULL` biểu thị giá trị chưa biết/thiếu, nên phép so sánh thông thường (`=`, `<>`) cho `UNKNOWN`; `WHERE` chỉ giữ biểu thức `TRUE`. Dùng `IS NULL` (hoặc `IS NOT DISTINCT FROM` khi so sánh null-safe trong SQL chuẩn/PostgreSQL, `IS` trong SQLite), và kiểm tra kỹ `NOT IN` vì một phần tử NULL trong tập con làm toàn bộ điều kiện thành UNKNOWN. Luôn đặt `ORDER BY` với tie-breaker duy nhất trước `LIMIT` nếu cần thứ tự xác định.",
          "sourceIds": [
            "postgresql.18.tutorial.select",
            "postgresql.18.tutorial",
            "demo.sql.exercises.basic",
            "demo.sqlite.select"
          ],
          "outcomeIds": [
            "sql.outcome.select-null"
          ]
        },
        {
          "id": "sql.joins-grain",
          "title": "Join có thể đổi số hàng dù cú pháp hợp lệ",
          "explanation": "Xác định grain và key trước khi join. Nếu một đơn hàng có nhiều dòng hàng, join `orders` sang `order_items` tạo một hàng cho mỗi line; tổng tiền trên `orders` sẽ bị nhân bản nếu cộng sau join. Hãy aggregate bảng con về đúng grain hoặc tính từ bảng chi tiết trước, rồi kiểm tra count/key và cardinality. `LEFT JOIN` giữ hàng bên trái khi không khớp, nhưng đặt điều kiện lọc cột bên phải vào `WHERE` sẽ loại bỏ cả các hàng không khớp vốn có giá trị `NULL` ở phía phải.",
          "sourceIds": [
            "postgresql.18.joins",
            "demo.sqlite.select"
          ],
          "outcomeIds": [
            "sql.outcome.joins-grain"
          ]
        },
        {
          "id": "sql.aggregation",
          "title": "GROUP BY gom hàng ở một grain mới",
          "explanation": "`WHERE` lọc hàng đầu vào trước nhóm; `GROUP BY` tạo một hàng mỗi nhóm; `HAVING` lọc kết quả nhóm sau khi tổng hợp. Theo chuẩn SQL, mọi cột không nằm trong hàm tổng hợp ở `SELECT` phải có mặt trong `GROUP BY` (một số engine như SQLite cho phép chọn cột ngoài `GROUP BY` với kết quả không xác định ngoài `MIN`/`MAX`). Theo chuẩn ISO SQL, `SUM()` trên tập rỗng trả về `NULL` (trong khi `COUNT(*)` trả `0`), nên dùng `COALESCE(SUM(...), 0)` khi nghiệp vụ cần `0`.",
          "sourceIds": [
            "postgresql.18.tutorial.aggregation",
            "postgresql.18.tutorial",
            "demo.sql.exercises.basic",
            "demo.sqlite.select"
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
        "postgresql.18.tutorial.aggregation",
        "demo.sql.exercises.basic",
        "demo.sqlite.select"
      ],
      "granularityRationale": "Truy vấn quan hệ (SELECT, NULL ba trị, JOIN bảo toàn grain và GROUP BY/HAVING) tạo thành nền tảng SQL dùng chung giữa các vai trò; transaction, schema migration, query plan và bảo mật tham số được tách thành các mục chuyên sâu.",
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "learningReferences": [
        {
          "sourceId": "postgresql.18.tutorial.select",
          "supports": "NULL làm predicate có giá trị chưa biết, lọc WHERE và thứ tự ORDER BY",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial",
          "supports": "Nền tảng đọc bảng, lọc ba giá trị logic và tổng hợp trong SQL",
          "coreIdeaIds": [
            "sql.select-null",
            "sql.aggregation"
          ]
        },
        {
          "sourceId": "postgresql.18.joins",
          "supports": "INNER JOIN, LEFT JOIN, ON vs WHERE và bảo toàn grain khi nối bảng",
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.aggregation",
          "supports": "GROUP BY, HAVING, COUNT(*)/COUNT(col) và chuẩn NULL của SUM",
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        },
        {
          "sourceId": "demo.sql.exercises.basic",
          "supports": "Bài tập thực hành SELECT, WHERE, NULL và aggregation trên bộ dữ liệu câu lạc bộ (pgexercises)",
          "coreIdeaIds": [
            "sql.select-null",
            "sql.aggregation"
          ]
        },
        {
          "sourceId": "demo.sqlite.select",
          "supports": "Đặc tả SELECT, JOIN, GROUP BY và đối chiếu điểm giống/khác giữa các SQL dialect",
          "coreIdeaIds": [
            "sql.select-null",
            "sql.joins-grain",
            "sql.aggregation"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "sql.review.01",
          "prompt": "Điều kiện `WHERE nickname = NULL` không tìm hàng NULL. Vì sao?",
          "answer": "NULL là giá trị chưa biết; so sánh `=` cho UNKNOWN, cần `IS NULL`.",
          "explanation": "WHERE chỉ giữ TRUE nên UNKNOWN bị loại.",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.review.02",
          "prompt": "JOIN làm một order lặp ba lần sau nối order_items. Tổng tiền bị nhân ba. Lỗi gì?",
          "answer": "Grain đổi từ một hàng/order sang một hàng/item; tổng hợp trước hoặc giữ đúng khóa.",
          "explanation": "Xác định ý nghĩa mỗi hàng để tránh lặp do quan hệ một-nhiều.",
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "id": "sql.review.03",
          "prompt": "Muốn lọc nhóm có tổng doanh thu trên ngưỡng. Đặt điều kiện ở đâu?",
          "answer": "HAVING sau GROUP BY để lọc kết quả aggregate.",
          "explanation": "WHERE lọc hàng đầu vào trước khi nhóm được tính.",
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        },
        {
          "id": "sql.review.04",
          "prompt": "LEFT JOIN cần giữ mọi customer nhưng WHERE lọc cột bảng phải. Điều gì xảy ra?",
          "answer": "WHERE loại hàng không khớp, gần như INNER JOIN; cân nhắc đặt điều kiện trong ON.",
          "explanation": "Hàng bổ sung NULL ở phía phải không vượt điều kiện WHERE thông thường.",
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "id": "sql.review.05",
          "prompt": "`COUNT(*)` và `COUNT(email)` khác gì khi email NULL?",
          "answer": "COUNT(*) đếm hàng; COUNT(email) chỉ đếm value email khác NULL.",
          "explanation": "Chọn biểu thức đúng với đại lượng cần đếm.",
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        },
        {
          "id": "sql.demo.review.1",
          "prompt": "WHERE status <> 'cancelled' có giữ status NULL không?",
          "answer": "Không; so sánh với NULL cho unknown và WHERE chỉ giữ true.",
          "explanation": "Nếu cần giữ NULL phải viết rõ OR status IS NULL theo nghiệp vụ.",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.demo.review.2",
          "prompt": "Khi cần kiểm tra hai cột có thể chứa `NULL` bằng nhau (coi `NULL` bằng `NULL` và `NULL` khác `'paid'`), toán tử chuẩn SQL nào an toàn hơn `=`?",
          "answer": "`IS NOT DISTINCT FROM` (hoặc `IS` trong SQLite); không viết `a = b` vì `NULL = NULL` trả `UNKNOWN`.",
          "explanation": "`IS NOT DISTINCT FROM` trả về boolean `TRUE`/`FALSE` xác định thay vì `UNKNOWN`, tránh bỏ sót hàng có cả hai phía đều `NULL`.",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.demo.review.3",
          "prompt": "Viết `FROM orders JOIN customers` mà quên điều kiện `ON` (hoặc dùng `CROSS JOIN` nhầm) gây ra kết quả gì?",
          "answer": "Tích Descartes (Cartesian product): mỗi hàng của `orders` ghép với toàn bộ hàng của `customers`, làm số hàng tăng thành `M * N`.",
          "explanation": "Luôn dùng cú pháp ANSI `JOIN ... ON ...` tường minh và kiểm tra cardinality đầu ra so với grain mong muốn.",
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "id": "sql.demo.review.4",
          "prompt": "Trong PostgreSQL và chuẩn ISO SQL, điều gì xảy ra nếu `SELECT customer_id, status, SUM(total)` chỉ `GROUP BY customer_id` mà `status` không phụ thuộc hàm vào `customer_id`?",
          "answer": "Câu lệnh bị từ chối với lỗi cú pháp/nhóm (`must appear in the GROUP BY clause or be used in an aggregate function`).",
          "explanation": "Mỗi nhóm có thể có nhiều giá trị `status`; SQL chuẩn chặn sự mơ hồ này thay vì chọn ngẫu nhiên một hàng như SQLite hoặc MySQL chế độ cũ.",
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        },
        {
          "id": "sql.demo.review.5",
          "prompt": "Vì sao không thể dùng alias vừa đặt ở `SELECT` (ví dụ `SELECT price * qty AS line_total`) bên trong mệnh đề `WHERE line_total > 100`?",
          "answer": "Vì theo thứ tự đánh giá logic của SQL, `FROM/JOIN` và `WHERE` chạy trước `SELECT`, nên alias của `SELECT` chưa tồn tại ở bước `WHERE`.",
          "explanation": "Thứ tự logic là `FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT`; dùng lại biểu thức gốc trong `WHERE` hoặc bọc qua CTE/subquery.",
          "coreIdeaIds": [
            "sql.select-null",
            "sql.aggregation"
          ]
        },
        {
          "id": "sql.demo.review.6",
          "prompt": "NOT IN có một giá trị NULL trong subquery có thể gây gì?",
          "answer": "Các phép so sánh có thể trở thành unknown nên loại cả hàng tưởng là không khớp.",
          "explanation": "Dùng NOT EXISTS với điều kiện tương quan rõ và quy định null semantics.",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.demo.review.7",
          "prompt": "LIMIT 10 không ORDER BY trả cùng 10 hàng mỗi lần không?",
          "answer": "Không có bảo đảm; thêm ORDER BY có tie-breaker duy nhất nếu cần ổn định.",
          "explanation": "Thứ tự vật lý hoặc index không là hợp đồng thứ tự của kết quả SQL.",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.demo.review.8",
          "prompt": "DISTINCT có phải cách chuẩn sửa join bị nhân không?",
          "answer": "Không; phải kiểm tra cardinality và grain trước.",
          "explanation": "DISTINCT có thể che lỗi và xóa những dòng nghiệp vụ thực sự khác nhau.",
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "id": "sql.demo.review.9",
          "prompt": "SUM trên tập không có hàng trả 0 không?",
          "answer": "Không; theo chuẩn ISO SQL (bao gồm PostgreSQL, SQLite, MySQL), SUM trên tập rỗng trả NULL; dùng COALESCE(SUM(...), 0) khi nghiệp vụ cần 0.",
          "explanation": "COUNT(*) trả 0 còn SUM/AVG/MIN/MAX trả NULL; không suy mọi hàm aggregate đều cho 0.",
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        },
        {
          "id": "sql.demo.review.10",
          "prompt": "So sánh created_at = ngày có lấy toàn bộ ngày không?",
          "answer": "Nếu cột timestamp, thường không; dùng khoảng từ đầu ngày tới đầu ngày kế tiếp theo timezone đã chọn.",
          "explanation": "Khoảng nửa mở xử lý phần giây tốt hơn chốt 23:59:59.",
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.demo.review.11",
          "prompt": "Bảng `users` có 3 hàng với `role` lần lượt là `'admin'`, `'member'` và `NULL`. Câu lệnh `SELECT COUNT(*) FROM users WHERE role <> 'admin';` trả về mấy hàng?",
          "answer": "1 hàng (`'member'`).",
          "explanation": "So sánh `NULL <> 'admin'` cho kết quả `UNKNOWN`, nên `WHERE` loại bỏ hàng `NULL` và chỉ giữ `'member'`.",
          "options": [
            "0",
            "1",
            "2",
            "3"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sql.select-null"
          ]
        },
        {
          "id": "sql.demo.review.12",
          "prompt": "Khi không có hàng nào thỏa `WHERE`, biểu thức `SELECT COUNT(*), SUM(amount) FROM orders WHERE 1 = 0;` trả về gì theo chuẩn ISO SQL?",
          "answer": "COUNT(*) = 0 và SUM(amount) = NULL.",
          "explanation": "`COUNT(*)` luôn trả số nguyên `0` trên tập rỗng, còn `SUM` trả `NULL` nên cần `COALESCE` nếu muốn `0`.",
          "options": [
            "COUNT(*) = 0, SUM(amount) = 0",
            "COUNT(*) = NULL, SUM(amount) = NULL",
            "COUNT(*) = 0, SUM(amount) = NULL",
            "Không trả về hàng nào"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "sql.aggregation"
          ]
        },
        {
          "id": "sql.demo.review.13",
          "prompt": "Muốn liệt kê TẤT CẢ khách hàng (kể cả khách chưa có đơn `paid`), cách viết nào giữ đúng các khách chưa có đơn `paid`?",
          "answer": "`FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'`.",
          "explanation": "Đặt `o.status = 'paid'` trong `ON` chỉ lọc phía nối; nếu đặt ở `WHERE`, các hàng có `o.status IS NULL` sẽ bị loại sạch.",
          "options": [
            "FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid'",
            "FROM customers c INNER JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'",
            "FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'",
            "FROM orders o LEFT JOIN customers c ON o.customer_id = c.id WHERE o.status = 'paid'"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "sql.joins-grain"
          ]
        },
        {
          "id": "sql.demo.review.14",
          "prompt": "Bảng `orders` (1) nối 1-nhiều với `order_items` (N) và nối 1-nhiều với `payments` (M). Để tính tổng tiền hàng và tổng tiền đã trả của mỗi đơn không bị nhân chéo, cách nào đúng?",
          "answer": "Tổng hợp `order_items` theo `order_id` và tổng hợp `payments` theo `order_id` trong hai subquery/CTE riêng rồi mới `LEFT JOIN` vào `orders`.",
          "explanation": "Pre-aggregate từng nhánh nhiều về grain `order_id` giúp hai phép join thành 1-1, loại bỏ nhân chéo `N * M`.",
          "options": [
            "JOIN cả 3 bảng trực tiếp rồi dùng SUM(DISTINCT ...)",
            "Tổng hợp từng bảng con theo order_id trước rồi mới LEFT JOIN vào orders",
            "Dùng CROSS JOIN rồi chia cho số dòng",
            "Chỉ dùng GROUP BY theo payment_id"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sql.joins-grain",
            "sql.aggregation"
          ]
        }
      ],
      "examples": [
        {
          "title": "NULL và ba giá trị logic",
          "explanation": "Dùng IS NULL; phép so sánh với NULL không trả TRUE/FALSE thông thường.",
          "code": "SELECT id FROM users WHERE nickname IS NULL;",
          "language": "sql"
        },
        {
          "title": "Aggregate theo grain",
          "explanation": "WHERE lọc hàng trước nhóm, HAVING lọc kết quả aggregate sau nhóm.",
          "code": "SELECT customer_id, SUM(total)\nFROM orders\nWHERE status = 'paid'\nGROUP BY customer_id\nHAVING SUM(total) > 100;",
          "language": "sql"
        },
        {
          "title": "[PostgreSQL] Báo cáo đơn kể cả chưa có thanh toán",
          "explanation": "Bộ phận chăm sóc khách cần mọi đơn và số tiền đã thanh toán: order 1 có cả paid và pending, order 2 chưa có bản ghi payment nào, order 3 chỉ có payment trạng thái pending. Yêu cầu: giữ đủ cả order 2 và order 3 với tổng 0, không cộng pending payment. Tự dự đoán điều gì xảy ra nếu chuyển `p.status = 'paid'` xuống `WHERE`.",
          "language": "sql",
          "code": "WITH orders(id) AS (VALUES (1), (2), (3)),\npayments(order_id, status, amount) AS (\n  VALUES (1, 'paid', 100), (1, 'pending', 20), (3, 'pending', 50)\n)\nSELECT o.id, COALESCE(SUM(p.amount), 0) AS paid\nFROM orders o\nLEFT JOIN payments p\n  ON p.order_id = o.id AND p.status = 'paid'\nGROUP BY o.id\nORDER BY o.id;",
          "expectedResult": "id 1 paid 100; id 2 paid 0; id 3 paid 0. Predicate trong ON giữ cả đơn chưa có payment (order 2) lẫn đơn chỉ có payment pending (order 3). Nếu chuyển `p.status = 'paid'` xuống WHERE, cả order 2 và order 3 đều bị loại vì cột phía phải sau LEFT JOIN là NULL."
        }
      ],
      "practice": [
        {
          "id": "sql.demo.practice",
          "title": "Thực hành: Truy vấn doanh thu nhiều bảng và bài tập pgexercises",
          "instructions": "1) Với lược đồ `customers(id, name)`, `orders(id, customer_id, status)` và `order_items(id, order_id, qty, unit_price)`, hãy viết truy vấn trả về mọi khách hàng cùng tổng doanh thu từ các đơn `status = 'paid'` (khách chưa có đơn trả 0 nhờ `LEFT JOIN` + `COALESCE`, không bị nhân bản khi một đơn có nhiều `order_items`), và một biến thể dùng `HAVING` chỉ lọc khách có doanh thu > 500. 2) Hoàn thành các bài tập `SELECT`, `WHERE`, `NULL` và `Aggregate` trong mục Basic của PostgreSQL Exercises (`https://pgexercises.com/questions/basic/`) trước khi xem đáp án, đồng thời ghi chú điểm khác biệt nhỏ giữa dialect PostgreSQL và SQLite (như `GROUP BY` strictness và `IS NOT DISTINCT FROM` vs `IS`).",
          "sourceIds": [
            "postgresql.18.tutorial.select",
            "postgresql.18.tutorial",
            "postgresql.18.joins",
            "postgresql.18.tutorial.aggregation",
            "demo.sql.exercises.basic",
            "demo.sqlite.select"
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
        "postgresql.18.tutorial.aggregation",
        "demo.sql.exercises.basic",
        "demo.sqlite.select"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
    }
  },
  {
    "id": "sql-advanced-queries",
    "title": "Subquery, CTE và window function",
    "summary": "Chia truy vấn nhiều bước với CTE/WITH RECURSIVE, LATERAL và window function (PARTITION/ORDER/ROWS-RANGE-GROUPS) mà vẫn giữ đúng grain đầu ra.",
    "content": {
      "scope": "Subquery, LATERAL table expressions, CTE thường/đệ quy (WITH RECURSIVE) và window function trong PostgreSQL 18; giữ nguyên tắc row grain trước khi tối ưu query.",
      "inScope": [
        "Subquery, CTE (`WITH`) và `LATERAL` subquery tham chiếu hàng trước đó trong `FROM`",
        "CTE đệ quy (`WITH RECURSIVE` dùng `UNION ALL` kèm điều kiện dừng độ sâu / `CYCLE`)",
        "Window function với `PARTITION BY`, `ORDER BY` và frame `ROWS`, `RANGE`, `GROUPS`"
      ],
      "outOfScope": [
        "Tuning vật hóa CTE (`MATERIALIZED` vs `NOT MATERIALIZED`), query rewrite nâng cao và planner-specific optimization."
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
          "explanation": "Subquery và CTE (`WITH`) đặt tên cho bước lọc/tổng hợp trung gian theo grain và khóa rõ ràng trước khi join (đặc biệt khi tổng hợp theo nhóm để tránh nhân hàng). `LATERAL` cho phép subquery hoặc hàm trả tập trong `FROM` tham chiếu cột của bảng đứng trước nó (ví dụ lấy top-N giao dịch gần nhất cho từng khách). `WITH RECURSIVE` gồm nhánh neo (anchor) nối `UNION ALL` với nhánh đệ quy để duyệt cây/đồ thị; luôn đặt giới hạn độ sâu (`depth < N`) hoặc mệnh đề `CYCLE` (PostgreSQL 14+) để chặn vòng lặp vô hạn. PostgreSQL có quy tắc inline/materialize CTE theo phiên bản nên không mặc định CTE tự nhanh hơn subquery.",
          "sourceIds": [
            "sql.postgresql18.with",
            "postgresql.18.tutorial.select",
            "postgresql.18.tutorial.aggregation",
            "demo.pg18.table-expressions"
          ],
          "outcomeIds": [
            "sql-advanced-queries.outcome.subquery-cte"
          ]
        },
        {
          "id": "saq.window",
          "title": "Window function tính trên nhóm nhưng không gộp dòng",
          "explanation": "Khác `GROUP BY`, window function giữ nguyên từng hàng đầu vào và gắn thêm giá trị tính trên cửa sổ. `PARTITION BY` chia nhóm; `ORDER BY` định thứ tự; còn frame chọn tập hàng trong cửa sổ: `ROWS` đếm số dòng vật lý, `RANGE` gom theo khoảng giá trị `ORDER BY` (mặc định khi có `ORDER BY` là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, nên các dòng đồng giá trị — peer rows — bị cộng gộp cùng lúc), còn `GROUPS` đếm theo số nhóm peer rows riêng biệt. Luôn chỉ định `ROWS BETWEEN ...` và tie-breaker duy nhất khi cần running total hay moving sum xác định.",
          "sourceIds": [
            "postgresql.18.tutorial.windows",
            "postgresql.18.tutorial.aggregation",
            "demo.pg18.window-syntax"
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
        "postgresql.18.tutorial.aggregation",
        "demo.pg18.window-syntax",
        "demo.pg18.table-expressions"
      ],
      "learningReferences": [
        {
          "sourceId": "sql.postgresql18.with",
          "supports": "Cú pháp CTE, WITH RECURSIVE dùng UNION ALL và bảo vệ chống chu trình/CYCLE",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.select",
          "supports": "Subquery và cấu trúc SELECT làm bước trung gian theo grain",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.aggregation",
          "supports": "Tổng hợp theo nhóm ở bước trung gian để bảo toàn grain trước khi join hoặc đối chiếu với window",
          "coreIdeaIds": [
            "saq.intermediate-grain",
            "saq.window"
          ]
        },
        {
          "sourceId": "postgresql.18.tutorial.windows",
          "supports": "Giới thiệu window function OVER, PARTITION BY, ORDER BY không gộp dòng",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "sourceId": "demo.pg18.window-syntax",
          "supports": "Đặc tả chính thức frame ROWS, RANGE và GROUPS cùng xử lý peer rows",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "sourceId": "demo.pg18.table-expressions",
          "supports": "Subquery trong FROM, LATERAL join và kiểm soát grain biểu thức bảng",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "sql-advanced-queries.review.01",
          "prompt": "Xếp hạng nhân viên trong từng phòng ban mà giữ từng hàng: dùng gì?",
          "answer": "Window function như `ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC)`.",
          "explanation": "Window tính trên partition nhưng không gộp hàng như GROUP BY.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.review.02",
          "prompt": "Tổng hợp mỗi customer rồi JOIN order_items làm lặp tổng. Sửa gì?",
          "answer": "Giữ grain customer: aggregate items trước khi join hoặc dùng subquery đúng khóa.",
          "explanation": "Aggregate bị nhân bản khi join sang grain chi tiết.",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.review.03",
          "prompt": "`ROW_NUMBER` và `RANK` khác gì khi hai người đồng điểm?",
          "answer": "ROW_NUMBER cấp số riêng; RANK cho đồng hạng và để khoảng trống kế tiếp.",
          "explanation": "Chọn theo tie rule nghiệp vụ và thêm tie-breaker nếu cần thứ tự ổn định.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.review.04",
          "prompt": "So doanh thu từng tháng với tháng trước. Window function nào hữu ích?",
          "answer": "`LAG` theo thứ tự tháng trong từng nhóm.",
          "explanation": "Window giữ hàng hiện tại, không cần tự join bảng với chính nó.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.review.05",
          "prompt": "CTE nhiều tầng khó kiểm tra. Cách nào giảm sai grain?",
          "answer": "Đặt tên bước theo grain và xác nhận cardinality sau mỗi join/aggregate.",
          "explanation": "CTE hữu ích khi mỗi bước làm rõ dữ liệu đại diện và khóa.",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.1",
          "prompt": "ROW_NUMBER và DENSE_RANK khác gì khi đồng điểm?",
          "answer": "ROW_NUMBER cấp số riêng từng hàng; DENSE_RANK cho cùng hạng và không để khoảng trống hạng tiếp theo.",
          "explanation": "ROW_NUMBER cần tie-breaker ổn định nếu phải chọn duy nhất một người.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.2",
          "prompt": "Window SUM mặc định có thể tăng theo nhóm đồng giá trị không?",
          "answer": "Có; frame mặc định khi có ORDER BY là RANGE nên gồm các peer rows đồng giá trị.",
          "explanation": "Dùng ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW và tie-breaker khi muốn cộng theo từng dòng xác định.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.3",
          "prompt": "CTE có tự làm query nhanh hơn không?",
          "answer": "Không; đó là công cụ tổ chức biểu thức, kế hoạch còn phụ thuộc engine và cách optimizer xử lý.",
          "explanation": "Đọc EXPLAIN và đo, không lấy việc tách CTE làm bằng chứng hiệu năng.",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.4",
          "prompt": "Có lọc ROW_NUMBER() trực tiếp trong WHERE cùng SELECT ở PostgreSQL không?",
          "answer": "Không; tính trong subquery/CTE rồi lọc ở query ngoài.",
          "explanation": "Window được tính sau WHERE của cấp query đó.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.5",
          "prompt": "LAG(amount) của dòng đầu partition trả gì khi không có default?",
          "answer": "NULL.",
          "explanation": "Nếu thay bằng 0 phải giải thích ý nghĩa vì không có hàng trước khác một hàng có giá trị 0.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.6",
          "prompt": "Tính doanh thu và số refund bằng hai JOIN nhiều-nhiều gây lỗi gì?",
          "answer": "Hai tập con nhân chéo; preaggregate từng tập về order_id rồi join.",
          "explanation": "Grain trung gian giúp lập luận đúng trước khi tối ưu.",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.7",
          "prompt": "Lấy giao dịch mới nhất mỗi khách cần gì ngoài ORDER BY thời gian?",
          "answer": "PARTITION BY khách và tie-breaker như transaction_id khi timestamp trùng.",
          "explanation": "Không có tie-breaker thì kết quả có thể thay đổi giữa các kế hoạch.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.8",
          "prompt": "EXISTS khác JOIN khi chỉ cần khách có ít nhất một đơn?",
          "answer": "EXISTS kiểm tra tồn tại mà không nhân hàng khách theo số đơn.",
          "explanation": "JOIN vẫn phù hợp nếu cần dữ liệu từng đơn, nhưng mục tiêu truy vấn phải rõ.",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.9",
          "prompt": "Tỷ lệ trên tổng dùng window giúp gì?",
          "answer": "Giữ từng dòng và tính mẫu số trên partition, ví dụ amount / SUM(amount) OVER (...).",
          "explanation": "Phải tránh chia 0 và kiểm soát numeric/integer division theo engine.",
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.10",
          "prompt": "Recursive CTE duyệt cây cần chống điều gì?",
          "answer": "Chu trình và độ sâu/khối lượng ngoài dự kiến bằng depth guard hoặc CYCLE.",
          "explanation": "Dữ liệu không bảo đảm là cây thì traversal không giới hạn có thể chạy quá lâu hoặc lặp vô hạn.",
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.11",
          "prompt": "Hai dòng liên tiếp có cùng ngày `2026-01-01` với `amount` là 100 và 150. Khi chạy `SUM(amount) OVER (ORDER BY created_at)` (không viết frame tường minh), giá trị cộng dồn ở dòng thứ nhất là bao nhiêu?",
          "answer": "250, vì frame mặc định khi có `ORDER BY` là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, gộp mọi peer rows cùng `created_at`.",
          "explanation": "Muốn cộng tuần tự từng dòng riêng biệt phải viết rõ `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` và bổ sung tie-breaker trong `ORDER BY`.",
          "options": [
            "100",
            "150",
            "250",
            "NULL"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "saq.window"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.12",
          "prompt": "Khi cần truy vấn 3 đơn hàng gần nhất cho từng khách hàng bằng subquery có `LIMIT 3` tham chiếu `c.id` của bảng `customers c` đứng trước trong `FROM`, từ khóa nào bắt buộc phải dùng?",
          "answer": "`LEFT JOIN LATERAL (...) ON true` (hoặc `CROSS JOIN LATERAL`).",
          "explanation": "`LATERAL` cho phép subquery trong `FROM` truy cập cột của bảng đứng trước nó trong cùng mệnh đề `FROM`.",
          "options": [
            "NATURAL JOIN",
            "LATERAL",
            "WITH RECURSIVE",
            "CROSS APPLY WITHOUT ON"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.13",
          "prompt": "Trong PostgreSQL `WITH RECURSIVE`, hai thành phần cấu trúc bắt buộc và cách bảo vệ khỏi dữ liệu có chu trình là gì?",
          "answer": "Nhánh neo (non-recursive term) nối bằng `UNION`/`UNION ALL` với nhánh đệ quy tự tham chiếu CTE, kèm điều kiện giới hạn `depth` hoặc mệnh đề `CYCLE`.",
          "explanation": "Dùng `UNION ALL` khi không cần khử trùng ở mỗi bước để tránh tốn sort/hash, kết hợp `WHERE depth < max_depth` hoặc `CYCLE id SET is_cycle USING path`.",
          "options": [
            "Chỉ có nhánh đệ quy, không cần nhánh neo",
            "Nhánh neo + UNION/UNION ALL + nhánh đệ quy, kèm depth limit hoặc CYCLE",
            "Hai câu SELECT nối bằng INTERSECT",
            "Window function OVER (PARTITION BY parent_id)"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "saq.intermediate-grain"
          ]
        },
        {
          "id": "sql-advanced-queries.demo.review.14",
          "prompt": "Sự khác biệt giữa frame `ROWS BETWEEN 1 PRECEDING AND CURRENT ROW` và `GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW` là gì?",
          "answer": "`ROWS` lấy 1 dòng vật lý đứng trước dòng hiện tại; `GROUPS` lấy toàn bộ nhóm giá trị `ORDER BY` đứng trước (có thể gồm nhiều dòng đồng giá trị) cộng với nhóm hiện tại.",
          "explanation": "PostgreSQL hỗ trợ cả `ROWS`, `RANGE` (khoảng chênh giá trị) và `GROUPS` (số nhóm peer rows).",
          "options": [
            "Không khác nhau, cả hai đều đếm số dòng vật lý",
            "ROWS đếm dòng vật lý; GROUPS đếm số nhóm giá trị ORDER BY (peer groups)",
            "GROUPS chỉ dùng được với GROUP BY",
            "ROWS luôn bao gồm tất cả peer rows trùng giá trị"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "saq.window"
          ]
        }
      ],
      "examples": [
        {
          "title": "Window giữ lại từng hàng",
          "explanation": "Partition theo phòng ban và xếp thứ tự mà không gộp employee rows.",
          "code": "SELECT employee_id, department_id,\n  ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC, employee_id ASC) AS rn\nFROM employees;",
          "language": "sql"
        },
        {
          "title": "Lấy giá trị hàng trước",
          "explanation": "LAG giúp so sánh kỳ hiện tại với kỳ liền trước trong cùng nhóm.",
          "code": "SELECT month, revenue,\n  revenue - LAG(revenue) OVER (ORDER BY month) AS change\nFROM monthly_sales;",
          "language": "sql"
        },
        {
          "title": "[PostgreSQL] Giao dịch mới nhất có timestamp trùng",
          "explanation": "Hai giao dịch cùng khách có cùng thời gian nhập; dashboard cần đúng một giao dịch mới nhất, xác định ổn định. Yêu cầu: ROW_NUMBER partition theo khách, tie-break theo ID và lọc ở cấp ngoài.",
          "language": "sql",
          "code": "WITH tx(id, customer_id, created_at, amount) AS (VALUES\n  (10, 1, TIMESTAMP '2026-01-01 10:00', 100),\n  (11, 1, TIMESTAMP '2026-01-01 10:00', 150),\n  (12, 2, TIMESTAMP '2026-01-02 10:00', 80)\n),\nranked AS (\n  SELECT tx.*, ROW_NUMBER() OVER (\n    PARTITION BY customer_id ORDER BY created_at DESC, id DESC\n  ) AS rn\n  FROM tx\n)\nSELECT customer_id, id, amount FROM ranked WHERE rn = 1 ORDER BY customer_id;",
          "expectedResult": "Khách 1 chọn id 11, amount 150; khách 2 chọn id 12, amount 80. Đây là quy ước ID lớn thắng khi timestamp bằng nhau, không phải bằng chứng nghiệp vụ event xảy ra sau."
        },
        {
          "title": "[PostgreSQL] Running total với ROWS BETWEEN và duyệt cây với WITH RECURSIVE",
          "explanation": "Phần 1 minh họa sự khác biệt giữa `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` (tính tuần tự từng dòng) với mặc định `RANGE` khi trùng `created_at`. Phần 2 minh họa `WITH RECURSIVE` dùng `UNION ALL` kèm `depth < 5` và `CYCLE` để duyệt cây danh mục an toàn.",
          "language": "sql",
          "code": "WITH tx(id, customer_id, created_at, amount) AS (VALUES\n  (1, 1, DATE '2026-01-01', 100),\n  (2, 1, DATE '2026-01-01', 150),\n  (3, 1, DATE '2026-01-02', 50)\n)\nSELECT id, amount,\n  SUM(amount) OVER (PARTITION BY customer_id ORDER BY created_at, id\n    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_rows,\n  SUM(amount) OVER (PARTITION BY customer_id ORDER BY created_at) AS running_range_default\nFROM tx ORDER BY id;\n\nWITH RECURSIVE categories(id, parent_id, name) AS (VALUES\n  (1, NULL::int, 'Tech'), (2, 1, 'Backend'), (3, 2, 'SQL')\n),\ntree AS (\n  SELECT id, parent_id, name, 0 AS depth FROM categories WHERE parent_id IS NULL\n  UNION ALL\n  SELECT c.id, c.parent_id, c.name, t.depth + 1\n  FROM categories c JOIN tree t ON c.parent_id = t.id\n  WHERE t.depth < 5\n) CYCLE id SET is_cycle USING path\nSELECT id, name, depth FROM tree WHERE NOT is_cycle ORDER BY depth, id;",
          "expectedResult": "Ở phần 1, `running_rows` cho kết quả 100, 250, 300; còn `running_range_default` cho 250, 250, 300 vì id 1 và id 2 trùng ngày `2026-01-01`. Ở phần 2, `tree` trả về `(1, 'Tech', 0)`, `(2, 'Backend', 1)`, `(3, 'SQL', 2)` và dừng an toàn nếu dữ liệu có vòng lặp."
        }
      ],
      "practice": [
        {
          "id": "sql-advanced-queries.demo.practice",
          "title": "Thực hành: Moving sum với ROWS BETWEEN và duyệt cây danh mục với WITH RECURSIVE",
          "instructions": "1) Trên bảng giao dịch `(id, customer_id, created_at, amount)` có nhiều giao dịch trùng ngày, viết truy vấn tính tổng trượt 3 giao dịch gần nhất bằng `SUM(amount) OVER (PARTITION BY customer_id ORDER BY created_at, id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)` và đối chiếu kết quả nếu thay `ROWS` bằng `RANGE` hoặc `GROUPS`. 2) Viết truy vấn `WITH RECURSIVE` với `UNION ALL` để duyệt cây `categories(id, parent_id, name)` xuất kèm đường dẫn phân cấp và `depth`; thử chèn thêm một cạnh tạo chu trình và kiểm chứng điều kiện `depth < 10` hoặc mệnh đề `CYCLE` ngăn vòng lặp vô hạn.",
          "sourceIds": [
            "sql.postgresql18.with",
            "postgresql.18.tutorial.select",
            "postgresql.18.tutorial.windows",
            "postgresql.18.tutorial.aggregation",
            "demo.pg18.window-syntax",
            "demo.pg18.table-expressions"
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
        "postgresql.18.tutorial.aggregation",
        "demo.pg18.window-syntax",
        "demo.pg18.table-expressions"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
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
          "description": "Hiểu cấu trúc B-tree/composite index và dùng EXPLAIN/EXPLAIN ANALYZE để kiểm tra lựa chọn scan, estimated/actual rows cùng I/O trên workload đại diện."
        },
        {
          "id": "sql-index.outcome.composite",
          "description": "Thiết kế composite B-tree theo equality trước range/order, hiểu leftmost prefix và trade-off ghi/lưu trữ; dùng EXPLAIN ANALYZE để xác minh index phù hợp với plan và workload."
        }
      ],
      "coreIdeas": [
        {
          "id": "sql.btree-structure",
          "title": "Chỉ mục B-Tree giảm độ phức tạp tìm kiếm từ O(N) xuống O(log N)",
          "explanation": "B-tree giữ khóa theo thứ tự và hỗ trợ equality/range lookup. Với index `(tenant_id, created_at)`, predicate equality trên `tenant_id` có thể thu hẹp phạm vi rồi range/order trên `created_at` khai thác phần tiếp theo; thứ tự cột quan trọng vì planner chủ yếu dùng leftmost prefix. Chọn cột theo workload, selectivity và chiều sort; `INCLUDE` có thể cover một số projection nhưng làm index lớn hơn. Sau khi thiết kế composite index, dùng EXPLAIN để xác minh planner có khai thác nó trên workload đại diện không. Mỗi index thêm chi phí ghi, storage và maintenance. Cách lưu trữ clustered tùy engine: InnoDB tổ chức hàng theo B-tree của khóa chính; leaf của secondary index chứa khóa chính để tìm hàng. PostgreSQL thường lưu hàng trong heap riêng với index; `CLUSTER` sắp xếp lại bảng một lần theo index nhưng không giữ thứ tự đó sau các lần ghi tiếp theo.",
          "sourceIds": [
            "src.official.postgresql",
            "src.official.mysql",
            "enrich.p4.mysql.clustered"
          ],
          "outcomeIds": [
            "sql-index.outcome.explain"
          ]
        },
        {
          "id": "sql.explain-analyze",
          "title": "EXPLAIN hiển thị ước lượng của bộ tối ưu; EXPLAIN ANALYZE thực sự chạy câu lệnh để đo lường",
          "explanation": "`EXPLAIN` cho biết plan node và estimates; `EXPLAIN ANALYZE` thực thi statement rồi báo actual rows/time. So sánh Seq Scan/Index Scan, estimate với actual và buffers để xác minh composite index có cải thiện truy vấn mục tiêu; chênh lệch lớn gợi ý statistics hoặc cardinality assumption cần xem lại. Kết quả phụ thuộc cache, concurrency và engine/version; `ANALYZE` mutation cần được cân nhắc vì statement thực sự chạy.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "sql-index.outcome.composite"
          ]
        }
      ],
      "sourceIds": [
        "src.official.postgresql",
        "src.official.mysql",
        "enrich.p4.mysql.clustered"
      ],
      "examples": [
        {
          "title": "Equality prefix rồi range",
          "explanation": "Composite index đặt điều kiện equality trước range/order để khai thác leftmost prefix phù hợp.",
          "code": "CREATE INDEX orders_tenant_created_idx ON orders (tenant_id, created_at DESC);",
          "language": "sql"
        },
        {
          "title": "Đối chiếu estimate và actual",
          "explanation": "EXPLAIN ANALYZE chạy query; tránh chạy mutation nếu chưa kiểm soát side effect.",
          "code": "EXPLAIN (ANALYZE, BUFFERS)\nSELECT id FROM orders WHERE tenant_id = 42 AND created_at >= DATE '2026-01-01';",
          "language": "sql"
        }
      ],
      "reviewQuestions": [
        {
          "id": "sql-indexing-query-plans.review.01",
          "prompt": "B-tree `(tenant_id, created_at)` ích ra sao cho lọc tenant rồi sort ngày?",
          "answer": "Prefix tenant_id định vị phạm vi; created_at kế tiếp có thể hỗ trợ thứ tự.",
          "explanation": "Thứ tự index quyết định prefix và order nào dùng được.",
          "coreIdeaIds": [
            "sql.btree-structure"
          ]
        },
        {
          "id": "sql-indexing-query-plans.review.02",
          "prompt": "`EXPLAIN ANALYZE` ước lượng 10 hàng nhưng thực tế 500 nghìn. Kiểm tra gì?",
          "answer": "Statistics, selectivity, skew và predicate; so plan sau khi cập nhật thống kê.",
          "explanation": "Sai cardinality có thể khiến planner chọn join plan không hợp lượng dữ liệu.",
          "coreIdeaIds": [
            "sql.explain-analyze"
          ]
        },
        {
          "id": "sql-indexing-query-plans.review.03",
          "prompt": "Index giúp SELECT nhưng làm ghi chậm. Vì sao?",
          "answer": "Insert/update/delete cũng phải duy trì index và dung lượng lưu trữ.",
          "explanation": "Index đổi chi phí ghi để tối ưu một số đường đọc.",
          "coreIdeaIds": [
            "sql.btree-structure"
          ]
        },
        {
          "id": "sql-indexing-query-plans.review.04",
          "prompt": "Index có cột đầu `status`, query chỉ lọc `created_at`. Có chắc hiệu quả?",
          "answer": "Không; B-tree thường khai thác leftmost prefix; xem plan và cân nhắc index khác.",
          "explanation": "Không thể suy hiệu quả chỉ vì cột xuất hiện đâu đó trong index.",
          "coreIdeaIds": [
            "sql.btree-structure"
          ]
        },
        {
          "id": "sql-indexing-query-plans.review.05",
          "prompt": "Plan đổi sau khi data tăng. Đối chiếu gì trước khi thêm hint?",
          "answer": "Actual rows, estimate, reads/buffers, thời gian và statistics hiện tại.",
          "explanation": "Plan phụ thuộc quy mô, phân bố, cấu hình; đo trước khi ép planner.",
          "coreIdeaIds": [
            "sql.explain-analyze"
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
        },
        {
          "sourceId": "src.official.mysql",
          "supports": "Ngữ cảnh query planning của engine; cơ chế clustered/secondary index của InnoDB tra chương MySQL riêng.",
          "coreIdeaIds": [
            "sql.btree-structure"
          ]
        },
        {
          "sourceId": "enrich.p4.mysql.clustered",
          "supports": "Clustered primary-key storage và secondary indexes của InnoDB; đối chiếu với heap và CLUSTER của PostgreSQL.",
          "coreIdeaIds": [
            "sql.btree-structure"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chỉ mục SQL và Phân tích Kế hoạch Thực thi (EXPLAIN)",
      "sourceIds": [
        "src.official.postgresql",
        "src.official.mysql",
        "enrich.p4.mysql.clustered"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "sql-query-plans",
    "title": "Index và đọc query plan",
    "summary": "Dùng EXPLAIN để hiểu lựa chọn planner, thiết kế composite/expression index theo selectivity và so số đo đại diện trước khi thêm index.",
    "content": {
      "scope": "Index trên bảng heap (B-Tree, composite index, expression index), thống kê planner (`ANALYZE`) và đọc `EXPLAIN` / `EXPLAIN (ANALYZE, BUFFERS)` trong PostgreSQL 18. Cấu trúc B-Tree chi tiết và tuning planner production nâng cao nằm ngoài phạm vi mục này.",
      "inScope": [
        "Chi phí đọc/ghi/lưu trữ của index trên bảng heap, composite index và expression index (`lower(email)`)",
        "EXPLAIN estimates, plan nodes, chiến lược join (Nested Loop, Hash Join, Merge Join) và thống kê `ANALYZE`",
        "Đo actual execution và `BUFFERS` (mặc định bật cùng `EXPLAIN (ANALYZE)` từ PostgreSQL 18)"
      ],
      "outOfScope": [
        "Tối ưu index đa workload production và tuning cấu hình planner nâng cao; cấu trúc cây B-Tree chi tiết và kỹ thuật đọc EXPLAIN chuyên sâu được mở rộng ở mục sql-indexing-query-plans."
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
          "explanation": "Index trên bảng heap được cập nhật mỗi khi `INSERT`/`UPDATE`/`DELETE` chạm tới cột được đánh index, làm tăng dung lượng lưu trữ, WAL và write latency. Với composite B-Tree index `(tenant_id, created_at)`, thứ tự cột quyết định phạm vi sử dụng: đặt cột lọc bằng (`=`) và có tính chọn lọc phù hợp trước cột lọc khoảng (`>=`, `<`) hoặc `ORDER BY`. Khi truy vấn lọc trên biểu thức như `WHERE lower(email) = $1`, index thường trên `email` không tự khớp mà cần expression index `(lower(email))`. Planner có thể chọn `Seq Scan` nếu bảng nhỏ hoặc điều kiện trả tỷ lệ hàng lớn.",
          "sourceIds": [
            "postgresql.18.indexes",
            "demo.pg18.indexes-multicolumn",
            "demo.pg18.indexes-expressional"
          ],
          "outcomeIds": [
            "sql-query-plans.outcome.index-tradeoff"
          ]
        },
        {
          "id": "sqp.explain",
          "title": "EXPLAIN estimate không phải thời gian chạy",
          "explanation": "`EXPLAIN` chỉ hiển thị cây plan ước lượng cùng cost/rows theo thống kê (`pg_statistic`), không phải milliseconds; autovacuum không tự phân tích `TEMP TABLE`, nên cần chạy `ANALYZE` thủ công trên bảng tạm trước khi đọc plan. `EXPLAIN (ANALYZE)` thực sự chạy câu lệnh để trả actual rows/time — và từ PostgreSQL 18, `EXPLAIN (ANALYZE)` mặc định bật `BUFFERS` để thấy ngay số block `shared hit`/`read`. Đọc các chiến lược join (`Nested Loop` cho tập ngoài nhỏ + index tra cứu trong, `Hash Join` cho tập vừa/lớn không có thứ tự sẵn, `Merge Join` khi hai phía đã sắp xếp) cùng chênh lệch `estimated` vs `actual rows`.",
          "sourceIds": [
            "postgresql.18.explain",
            "demo.pg18.planner-stats"
          ],
          "outcomeIds": [
            "sql-query-plans.outcome.explain"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.indexes",
        "postgresql.18.explain",
        "demo.pg18.indexes-multicolumn",
        "demo.pg18.indexes-expressional",
        "demo.pg18.planner-stats"
      ],
      "learningReferences": [
        {
          "sourceId": "postgresql.18.indexes",
          "supports": "Tổng quan index trên bảng heap, chi phí ghi/lưu trữ và lựa chọn scan",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "sourceId": "postgresql.18.explain",
          "supports": "Đọc EXPLAIN estimates vs EXPLAIN (ANALYZE, BUFFERS) và các node scan/join",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "sourceId": "demo.pg18.indexes-multicolumn",
          "supports": "Quy tắc thiết kế thứ tự cột trong B-Tree composite index theo selectivity và range/order",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "sourceId": "demo.pg18.indexes-expressional",
          "supports": "Tạo expression index như lower(email) khớp với biểu thức trong WHERE",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "sourceId": "demo.pg18.planner-stats",
          "supports": "Thống kê phân bố dữ liệu (ANALYZE, pg_statistic), selectivity và cách planner chọn join/scan",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "sql-query-plans.review.01",
          "prompt": "Index tồn tại nhưng query vẫn sequential scan. Bước đầu?",
          "answer": "Đọc plan/cardinality và kiểm tra selectivity, predicate, statistics, cấu hình.",
          "explanation": "Sequential scan có thể rẻ hơn khi query lấy phần lớn bảng.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.review.02",
          "prompt": "`EXPLAIN ANALYZE` chỉ ước lượng hay thực sự chạy?",
          "answer": "Nó thực thi query để đo; câu lệnh ghi có thể gây side effect.",
          "explanation": "Phân biệt EXPLAIN và ANALYZE để không vô tình chạy mutation.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.review.03",
          "prompt": "Index nhanh ở staging nhưng chậm sau khi data đổi. Điều gì khác?",
          "answer": "Phân bố/selectivity hoặc statistics; đo lại trên data đại diện.",
          "explanation": "Index usefulness phụ thuộc data và workload.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.review.04",
          "prompt": "Index tăng tốc báo cáo nhưng làm batch insert chậm. Quyết định dựa gì?",
          "answer": "Đo tổng workload đọc/ghi, latency và storage rồi cân lợi ích.",
          "explanation": "Mỗi index tăng chi phí ghi; query nhanh hơn không đồng nghĩa hệ thống tốt hơn.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.review.05",
          "prompt": "Plan estimate thấp hơn actual nhiều lần. Thông tin nào cũ?",
          "answer": "Statistics/cardinality estimate; kiểm tra thống kê và chạy lại plan.",
          "explanation": "Optimizer dùng thống kê phân bố để ước lượng chi phí phương án.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.1",
          "prompt": "EXPLAIN ANALYZE UPDATE có chỉ xem plan không?",
          "answer": "Không; ANALYZE thực sự chạy câu lệnh.",
          "explanation": "Chỉ thử trên target được phép; rollback không đảo mọi side effect ngoài transaction.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.2",
          "prompt": "Bảng 20 hàng chọn sequential scan có chắc thiếu index không?",
          "answer": "Không; quét ít hàng có thể rẻ hơn truy cập index rồi heap.",
          "explanation": "Mục tiêu là chi phí và latency phù hợp, không ép mọi plan thành index scan.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.3",
          "prompt": "estimated rows=10 nhưng actual rows=100000 gợi ý gì?",
          "answer": "Ước lượng selectivity sai; xem statistics, phân phối dữ liệu, tương quan và predicate.",
          "explanation": "Đừng chỉ tăng bộ nhớ trước khi hiểu cardinality.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.4",
          "prompt": "Composite index (tenant_id, created_at) có tối ưu mọi filter created_at không?",
          "answer": "Không thể bảo đảm; thứ tự cột và điều kiện query quyết định phạm vi hữu ích.",
          "explanation": "Kiểm tra plan theo workload thực thay vì suy từ việc cột có trong index.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.5",
          "prompt": "Thêm 10 index cho một bảng ghi nhiều có chi phí gì?",
          "answer": "Tăng lưu trữ, cập nhật index, WAL và bảo trì.",
          "explanation": "Chọn index dựa trên query quan trọng và bỏ index dư sau khi đo ảnh hưởng.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.6",
          "prompt": "actual time của node có loops=100 nên đọc thế nào?",
          "answer": "Thời gian/rows hiển thị thường là trung bình mỗi lần thực thi; phải xét loops.",
          "explanation": "Không cộng mù thời gian cha và con vì chúng có thể bao hàm nhau.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.7",
          "prompt": "Một lần chạy nhanh sau warm cache chứng minh production nhanh không?",
          "answer": "Không; cần dữ liệu đại diện, nhiều lần đo và điều kiện cache/concurrency rõ.",
          "explanation": "Latency chịu ảnh hưởng I/O, locks và tải đồng thời, không chỉ plan shape.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.8",
          "prompt": "WHERE lower(email)=... có luôn dùng index email thường không?",
          "answer": "Không mặc định; cân nhắc expression index `(lower(email))` hoặc chuẩn hóa dữ liệu khi lưu.",
          "explanation": "Biểu thức truy vấn và index phải khớp nhau; uniqueness còn phụ thuộc quy tắc nghiệp vụ.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.9",
          "prompt": "Sort tràn đĩa trong plan nên xử lý ngay bằng tăng work_mem toàn cục không?",
          "answer": "Không; xem kích thước tập, index/thứ tự, query và concurrency trước.",
          "explanation": "work_mem có thể nhân theo nhiều thao tác và sessions, dễ làm tổng bộ nhớ vượt dự kiến.",
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.10",
          "prompt": "Index-only scan có bảo đảm không đọc heap không?",
          "answer": "Không; PostgreSQL còn kiểm visibility và có thể phải heap fetch.",
          "explanation": "Đọc Heap Fetches và visibility map, không suy từ tên node.",
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.11",
          "prompt": "Truy vấn phổ biến nhất là `WHERE tenant_id = $1 AND status = 'paid' AND created_at >= $2 ORDER BY created_at`. Thứ tự cột nào cho composite B-Tree index tối ưu nhất cho điều kiện lọc và sắp xếp này?",
          "answer": "`(tenant_id, status, created_at)`.",
          "explanation": "Đặt hai cột lọc bằng (`=`) lên đầu để thu hẹp vào một dải liên tục duy nhất theo `created_at`, vừa lọc khoảng vừa giữ sẵn thứ tự.",
          "options": [
            "(created_at, status, tenant_id)",
            "(tenant_id, status, created_at)",
            "(status, created_at, tenant_id)",
            "Tạo 3 index đơn lẻ tách biệt cho từng cột"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.12",
          "prompt": "Khi truy vấn tìm người dùng bằng `WHERE lower(email) = lower($1)` trên bảng đã có `INDEX (email)`, cần tạo gì để PostgreSQL dùng được index?",
          "answer": "Tạo expression index `CREATE INDEX users_lower_email_idx ON users (lower(email));`.",
          "explanation": "B-Tree trên `email` lưu giá trị phân biệt hoa/thường nên không khớp biểu thức `lower(email)` trong `WHERE`.",
          "options": [
            "Dùng thêm từ khóa ANALYZE trước câu SELECT",
            "Tạo expression index trên (lower(email))",
            "Đổi ORDER BY email ASC",
            "Tăng work_mem lên gấp đôi"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sqp.index"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.13",
          "prompt": "Trong PostgreSQL, chiến lược join nào thường phù hợp nhất khi hai bảng kích thước vừa/lớn nối với nhau theo điều kiện bằng (`=`) và không có index hay thứ tự sắp xếp sẵn ở phía tra cứu?",
          "answer": "Hash Join.",
          "explanation": "Hash Join dựng bảng băm trên phía nhỏ hơn trong bộ nhớ (`work_mem`) rồi quét phía còn lại một lượt; Nested Loop hợp với tập ngoài rất nhỏ có index ở trong, còn Merge Join cần hai đầu vào đã sắp xếp.",
          "options": [
            "Nested Loop không có index",
            "Hash Join",
            "Index Only Scan",
            "Bitmap Heap Scan"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sqp.explain"
          ]
        },
        {
          "id": "sql-query-plans.demo.review.14",
          "prompt": "Tại sao phải chạy `ANALYZE` thủ công ngay sau khi nạp dữ liệu vào `TEMP TABLE`, và từ PostgreSQL 18 `EXPLAIN (ANALYZE)` có thêm mặc định nào?",
          "answer": "Vì autovacuum bỏ qua `TEMP TABLE` nên không tự cập nhật thống kê; từ PG 18 `EXPLAIN (ANALYZE)` mặc định bật `BUFFERS`.",
          "explanation": "Không có `ANALYZE`, planner dùng thống kê mặc định lệch xa thực tế; bật `BUFFERS` giúp đọc ngay số page đọc từ cache (`shared hit`) hay đĩa (`shared read`).",
          "options": [
            "Autovacuum bỏ qua TEMP TABLE; PG 18 bật sẵn BUFFERS trong EXPLAIN (ANALYZE)",
            "TEMP TABLE tự động tạo mọi composite index; PG 18 tắt cost estimate",
            "ANALYZE khóa bảng vĩnh viễn; PG 18 biến EXPLAIN thành chỉ ước lượng",
            "TEMP TABLE không dùng được EXPLAIN; PG 18 chỉ hỗ trợ JSON format"
          ],
          "correctOption": 0,
          "coreIdeaIds": [
            "sqp.explain"
          ]
        }
      ],
      "examples": [
        {
          "title": "[PostgreSQL] Cost là estimate, không phải milliseconds",
          "explanation": "Cú pháp `EXPLAIN (ANALYZE, BUFFERS)` thuộc PostgreSQL (từ PG 18, `EXPLAIN (ANALYZE)` bật sẵn `BUFFERS`); đọc node, actual rows, buffers và thời gian thực trên dữ liệu đại diện.",
          "code": "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM events WHERE account_id = 7;",
          "language": "sql"
        },
        {
          "title": "Index có write/storage cost",
          "explanation": "Đo read benefit so với tăng dung lượng và chi phí duy trì khi ghi; đặt cột lọc bằng trước cột khoảng thời gian.",
          "code": "CREATE INDEX events_account_created_idx ON events (account_id, created_at);",
          "language": "sql"
        },
        {
          "title": "[PostgreSQL] Đọc estimate với ANALYZE trên TEMP TABLE",
          "explanation": "API lọc tenant và khoảng thời gian bị chậm trên bảng lớn. Yêu cầu: chạy `ANALYZE demo_orders;` vì autovacuum bỏ qua `TEMP TABLE`, xem `EXPLAIN` estimate và cân nhắc composite index theo workload. Snippet chỉ dùng `EXPLAIN`, không `ANALYZE` khi thực thi; không suy latency cố định từ fixture hai hàng.",
          "language": "sql",
          "code": "CREATE TEMP TABLE demo_orders(id integer, tenant_id integer, created_at timestamp);\nINSERT INTO demo_orders VALUES (1, 7, '2026-01-01'), (2, 8, '2026-01-02');\nCREATE INDEX demo_orders_tenant_time ON demo_orders(tenant_id, created_at);\nANALYZE demo_orders;\nEXPLAIN SELECT id FROM demo_orders\nWHERE tenant_id = 7\n  AND created_at >= TIMESTAMP '2026-01-01'\n  AND created_at < TIMESTAMP '2026-02-01';",
          "expectedResult": "Kết quả là plan ước lượng với thống kê thực từ `ANALYZE demo_orders;`, không phải milliseconds thực. Trên bảng 2 hàng, planner vẫn có thể chọn `Seq Scan` hợp lý vì đọc 1 page rẻ hơn đi qua index. Để đo actual buffers/time cần `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu đại diện."
        }
      ],
      "practice": [
        {
          "id": "sql-query-plans.demo.practice",
          "title": "Thực hành: So sánh EXPLAIN (ANALYZE, BUFFERS) trên bảng 50.000 dòng bị lệch phân bố",
          "instructions": "Tạo bảng tạm `orders_bench(id, tenant_id, email, created_at)` và nạp 50.000 dòng bằng `generate_series`, trong đó `tenant_id = 1` chiếm 90% số dòng và `tenant_id = 2` chiếm 1% số dòng. 1) Chạy `ANALYZE orders_bench;` rồi chạy `EXPLAIN (ANALYZE, BUFFERS)` cho truy vấn tìm theo `tenant_id` và khoảng `created_at` cũng như truy vấn `WHERE lower(email) = 'vip@example.com'` trước khi tạo index. 2) Tạo composite index `(tenant_id, created_at)` và expression index `(lower(email))`, chạy `ANALYZE orders_bench;`, rồi chạy lại `EXPLAIN (ANALYZE, BUFFERS)` cho cả `tenant_id = 1` và `tenant_id = 2`. 3) Ghi nhận sự chuyển đổi giữa `Seq Scan`, `Index Scan` và `Bitmap Heap Scan`, so sánh `shared hit`/`read` buffers và giải thích vì sao `tenant_id = 1` (90% bảng) có thể vẫn chọn `Seq Scan`.",
          "sourceIds": [
            "postgresql.18.indexes",
            "postgresql.18.explain",
            "demo.pg18.indexes-multicolumn",
            "demo.pg18.indexes-expressional",
            "demo.pg18.planner-stats"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL indexes and query execution plans",
      "sourceIds": [
        "postgresql.18.indexes",
        "postgresql.18.explain",
        "demo.pg18.indexes-multicolumn",
        "demo.pg18.indexes-expressional",
        "demo.pg18.planner-stats"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
    }
  },
  {
    "id": "sql-safe-queries",
    "title": "Parameter binding và SQL injection",
    "summary": "Truyền giá trị bằng prepared statement/parameter binding và xử lý identifier động, LIKE wildcard, mảng tham số cùng phạm vi authorization.",
    "content": {
      "scope": "Ranh giới query/data (CWE-89), parameterized query (`$1`, `PREPARE`), array binding (`ANY($1::int[])`), LIKE escaping và allow-list identifier/sort direction trong SQL ứng dụng.",
      "inScope": [
        "Prepared statements và parameter binding cho giá trị (Node.js `node-postgres` `$1` và `PREPARE`)",
        "Allow-list cho table/column/sort direction, escape ký tự wildcard `LIKE` và array binding `ANY($1::int[])`",
        "Phân biệt phòng chống SQL Injection (CWE-89) với authorization/tenant scope"
      ],
      "outOfScope": [
        "Thiết kế hệ thống phân quyền RBAC/ABAC đầy đủ, secrets management và database privilege review."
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
          "explanation": "Prepared/parameterized query (như `PREPARE` ở tầng SQL hoặc `$1, $2` trong `node-postgres`) gửi cấu trúc câu lệnh để parser lập cây cú pháp trước, sau đó truyền giá trị bind riêng nên đầu vào không thể thay đổi ngữ nghĩa lệnh SQL (ngăn chặn CWE-89). Placeholder chỉ đại diện cho giá trị dữ liệu (literals), không dùng được cho tên bảng, tên cột hay từ khóa. Tự escape chuỗi thủ công dễ sai theo encoding và dialect nên không thay thế parameter binding.",
          "sourceIds": [
            "sql.owasp.injection-prevention",
            "demo.node-pg.params",
            "demo.pg18.prepare",
            "demo.cwe89"
          ],
          "outcomeIds": [
            "sql-safe-queries.outcome.parameterization"
          ]
        },
        {
          "id": "ssq.identifiers-and-scope",
          "title": "Allow-list identifier, xử lý LIKE/mảng và tách biệt authorization",
          "explanation": "Với thành phần không bind được như tên cột `ORDER BY` hay chiều sắp xếp `ASC`/`DESC`, ứng dụng phải ánh xạ từ allow-list/enum cố định do server sở hữu (`Object.hasOwn`). Bind tham số cho `LIKE`/`ILIKE` vẫn coi `%`, `_` và ký tự thoát là wildcard, nên cần escape chúng kèm `ESCAPE '\\'` khi tìm chuỗi literal. Với danh sách lọc động trong PostgreSQL, truyền mảng qua `WHERE category_id = ANY($1::int[])` (có kiểm tra kích thước tối đa) thay vì nối chuỗi `IN (...)`. Cuối cùng, parameterized query chỉ khóa biên cú pháp SQL; kiểm soát tenant và quyền sở hữu (`WHERE tenant_id = $1`) phải lấy từ actor đã xác thực trên server.",
          "sourceIds": [
            "sql.owasp.injection-prevention",
            "demo.node-pg.params",
            "demo.cwe89"
          ],
          "outcomeIds": [
            "sql-safe-queries.outcome.parameterization"
          ]
        }
      ],
      "sourceIds": [
        "sql.owasp.injection-prevention",
        "demo.node-pg.params",
        "demo.pg18.prepare",
        "demo.cwe89"
      ],
      "learningReferences": [
        {
          "sourceId": "sql.owasp.injection-prevention",
          "supports": "Tách code và data, prepared statements, allow-list identifier và xử lý ORDER BY/LIKE",
          "coreIdeaIds": [
            "ssq.bind-values",
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "sourceId": "demo.node-pg.params",
          "supports": "Truyền tham số $1 và array binding trong Node.js với node-postgres",
          "coreIdeaIds": [
            "ssq.bind-values",
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "sourceId": "demo.pg18.prepare",
          "supports": "Cơ chế PREPARE và tách cấu trúc câu lệnh SQL với giá trị bind trong PostgreSQL",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "sourceId": "demo.cwe89",
          "supports": "Phân loại điểm yếu SQL Injection (CWE-89), bề mặt sink động và giới hạn so với authorization",
          "coreIdeaIds": [
            "ssq.bind-values",
            "ssq.identifiers-and-scope"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "sql-safe-queries.review.01",
          "prompt": "User nhập chuỗi tìm kiếm có dấu nháy. Cách đưa vào SQL an toàn?",
          "answer": "Dùng bound parameter thay vì ghép input vào câu lệnh.",
          "explanation": "Database phân biệt value với cú pháp SQL nên input không thành biểu thức thực thi.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.review.02",
          "prompt": "Tên cột sort do request chọn. Có thể bind tên cột như value không?",
          "answer": "Thường không; ánh xạ lựa chọn vào allow-list identifier hợp lệ.",
          "explanation": "Parameter đại diện value, không thay tên cột hoặc keyword.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.review.03",
          "prompt": "Query đã parameterized nhưng thiếu tenant filter. Binding có bảo vệ quyền không?",
          "answer": "Không; binding ngăn injection, authorization/tenant scope phải enforce riêng.",
          "explanation": "An toàn cú pháp không đồng nghĩa dữ liệu nằm trong phạm vi được phép.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.review.04",
          "prompt": "Một test dấu nháy có đủ chứng minh SQL an toàn không?",
          "answer": "Không; dùng parameterized API và rà dynamic SQL/interpreter sink.",
          "explanation": "Một payload không bao phủ mọi cú pháp và mọi sink.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.review.05",
          "prompt": "Stored procedure nối input thành dynamic SQL. Có tự an toàn không?",
          "answer": "Không; dynamic SQL vẫn cần bind value và allow-list identifier.",
          "explanation": "Nơi thực thi không đổi nguy cơ input thành cú pháp.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.1",
          "prompt": "Cơ chế `PREPARE` hoặc extended query protocol bảo vệ khỏi CWE-89 bằng cách nào?",
          "answer": "Parse và lập kế hoạch cấu trúc câu lệnh SQL trước, sau đó mới truyền giá trị tham số ở pha bind nên giá trị không thể biến thành cú pháp lệnh.",
          "explanation": "Dù chuỗi giá trị chứa `' OR 1=1 --`, server vẫn chỉ xử lý nó như một scalar literal trong cây cú pháp đã khóa.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.2",
          "prompt": "Escape dấu nháy thủ công có thay prepared statement không?",
          "answer": "Không; dùng API bind của driver cho values.",
          "explanation": "Tự escape dễ sai theo encoding, dialect và context.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.3",
          "prompt": "Bind chuỗi tìm kiếm có tự vô hiệu wildcard LIKE không?",
          "answer": "Không; phần SQL an toàn hơn nhưng % và _ vẫn có nghĩa pattern nếu không escape theo yêu cầu.",
          "explanation": "Injection safety khác semantics tìm kiếm literal.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.4",
          "prompt": "Dùng ORM có tự động miễn nhiễm SQL Injection không nếu gọi API kiểu `rawUnsafe` / `knex.raw(\"... ${input}\")`?",
          "answer": "Không; mọi hàm thực thi raw SQL có nối/nội suy chuỗi JS đều mở lại lỗ hổng CWE-89.",
          "explanation": "Khi bắt buộc viết raw SQL trong ORM, phải dùng API hỗ trợ tham số bind hoặc tagged template parameterization chứ không nội suy chuỗi.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.5",
          "prompt": "Khi tìm sản phẩm theo tên chứa chuỗi người dùng nhập `100%_off` bằng `ILIKE`, cần xử lý tham số ra sao để không khớp nhầm mọi ký tự?",
          "answer": "Escape các ký tự `\\`, `%`, `_` thành `\\\\`, `\\%`, `\\_` ở tham số bind và ghi rõ `ESCAPE '\\'` trong mệnh đề `ILIKE`.",
          "explanation": "Nếu không escape wildcard, dấu `_` khớp mọi ký tự đơn còn `%` khớp mọi chuỗi dài, dễ gây sai kết quả hoặc quét bảng tốn tài nguyên.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.6",
          "prompt": "Query IN với danh sách động có nên join chuỗi ID không?",
          "answer": "Không; trong PostgreSQL dùng array parameter như `WHERE id = ANY($1::int[])` (hoặc placeholders theo driver) và validate mảng rỗng cùng kích thước tối đa.",
          "explanation": "Nối chuỗi ID mở nguy cơ injection khi thiếu kiểm kiểu và tạo ra vô số plan cache khác nhau; `ANY($1::int[])` giữ câu lệnh cố định và kiểm soát độ dài mảng.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.7",
          "prompt": "Câu query đã bind có an toàn để log toàn bộ parameters không?",
          "answer": "Không; parameters có thể chứa dữ liệu nhạy cảm hoặc secrets.",
          "explanation": "Log metadata đã redact và correlation ID thay dữ liệu nguyên bản.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.8",
          "prompt": "Second-order injection xảy ra khi dữ liệu đã lưu được dùng thế nào?",
          "answer": "Dữ liệu lấy từ DB bị nối thành SQL mới như cú pháp.",
          "explanation": "Nguồn đã lưu không tự biến untrusted value thành trusted SQL.",
          "coreIdeaIds": [
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.9",
          "prompt": "Cho phép người dùng chạy SELECT tùy ý có an toàn chỉ vì read-only không?",
          "answer": "Không; có thể đọc dữ liệu ngoài quyền hoặc chạy query tốn tài nguyên.",
          "explanation": "Cần allowlist, quyền DB tối thiểu, isolation, timeout và giới hạn kết quả theo scope.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.10",
          "prompt": "Vì sao không nên gộp nhiều cột khác kiểu dữ liệu (như `price` số và `name` chuỗi) vào cùng một biểu thức `ORDER BY CASE WHEN $1 = 'price' THEN price ELSE name END`?",
          "answer": "Vì hai nhánh `CASE` phải ép về cùng một kiểu dữ liệu (thường lỗi runtime hoặc ép số thành chuỗi làm '9' > '10').",
          "explanation": "Allow-list từng cặp cột/hướng sắp xếp hợp lệ ở ứng dụng rõ ràng, đúng kiểu và tận dụng được index theo cột sắp xếp.",
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.11",
          "prompt": "Tại sao `client.query('SELECT * FROM orders ORDER BY $1', ['created_at'])` không sắp xếp theo cột `created_at` như mong đợi?",
          "answer": "Vì `$1` được bind như một hằng chuỗi `'created_at'` chứ không phải tên cột identifier.",
          "explanation": "Database đánh giá mọi hàng với cùng một hằng chuỗi (hoặc báo lỗi vị trí số nguyên), nên không thể dùng placeholder cho tên cột/bảng.",
          "options": [
            "Do PostgreSQL chỉ hỗ trợ placeholder `$1` trong mệnh đề `WHERE`",
            "Do `$1` được bind như hằng giá trị `'created_at'` chứ không phải identifier cột",
            "Do thiếu `ASC` hoặc `DESC` sau `$1`",
            "Do `node-postgres` tự động xóa mệnh đề `ORDER BY`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "ssq.bind-values",
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.12",
          "prompt": "Cách truyền một mảng `categoryIds: number[]` an toàn và tái sử dụng query plan tốt nhất trong PostgreSQL với `node-postgres` là gì?",
          "answer": "Dùng `WHERE category_id = ANY($1::int[])` với tham số `[categoryIds]` (sau khi kiểm tra độ dài mảng).",
          "explanation": "So với nối chuỗi hoặc sinh `($1, $2, ...)` biến thiên theo độ dài, `ANY($1::int[])` giữ nguyên văn bản SQL và tách biệt hoàn toàn mảng dữ liệu.",
          "options": [
            "`WHERE category_id IN (${categoryIds.join(',')})`",
            "`WHERE category_id IN ($1)` với chuỗi `'1,2,3'`",
            "`WHERE category_id = ANY($1::int[])` truyền mảng số nguyên qua `[categoryIds]`",
            "`PREPARE` câu SQL mới cho từng độ dài mảng bằng ghép chuỗi"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.13",
          "prompt": "Một endpoint nhận `orderId` từ URL và chạy `SELECT * FROM orders WHERE id = $1`. Lỗ hổng nào VẪN có thể xảy ra dù câu SQL không bị SQL Injection?",
          "answer": "Broken Object-Level Authorization (IDOR): người dùng có thể đọc đơn hàng của tenant/user khác nếu thiếu `AND tenant_id = $2` lấy từ phiên xác thực tin cậy.",
          "explanation": "Parameter binding chống CWE-89 (thay đổi cú pháp SQL), không tự động thực thi kiểm quyền dữ liệu.",
          "options": [
            "Không thể có lỗ hổng nào vì đã dùng `$1`",
            "Người dùng đọc được đơn hàng của tenant/tài khoản khác do thiếu điều kiện authorization/tenant scope",
            "PostgreSQL tự động nối chuỗi `$1` thành dynamic SQL",
            "Driver bỏ qua `WHERE` khi dùng prepared statement"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        },
        {
          "id": "sql-safe-queries.demo.review.14",
          "prompt": "Khi người dùng nhập từ khóa `50%` vào ô tìm kiếm dùng `WHERE title ILIKE $1 ESCAPE '\\'`, chuỗi tham số nên truyền vào `$1` là gì để tìm đúng chữ `50%`?",
          "answer": "`'%50\\%%'` (escape `%` người dùng nhập thành `\\%` rồi mới bọc `%` ở hai đầu).",
          "explanation": "Escape ký tự đặc biệt trước khi thêm wildcard bao ngoài giúp `%` trong input được hiểu là ký tự thường.",
          "options": [
            "`'%50%%'`",
            "`'%50\\%%'`",
            "`'50%'`",
            "`'%50\\%'`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "ssq.identifiers-and-scope"
          ]
        }
      ],
      "examples": [
        {
          "title": "[PostgreSQL] Bind dữ liệu người dùng với node-postgres",
          "explanation": "Driver gửi câu lệnh với `$1` và mảng tham số riêng biệt tới protocol PostgreSQL (tương tự `PREPARE`), đảm bảo giá trị người dùng nhập không bao giờ bị diễn giải thành cú pháp SQL.",
          "code": "const { rows } = await pool.query(\n  'SELECT id, email FROM users WHERE email = $1',\n  [emailInput]\n);",
          "language": "typescript",
          "expectedResult": "Chuỗi `emailInput` dù chứa `' OR 1=1 --` vẫn chỉ được so sánh như giá trị chuỗi thuần túy với cột `email`."
        },
        {
          "title": "Allow-list cho cả cột sort và chiều sắp xếp",
          "explanation": "Identifier và từ khóa `ASC`/`DESC` không bind được qua `$1`; ánh xạ cả hai từ allow-list cố định phía server với fallback hoặc từ chối rõ ràng.",
          "code": "const SORT_COLUMNS = { newest: 'created_at', price: 'price_cents', name: 'title' } as const;\nconst SORT_DIRS = { asc: 'ASC', desc: 'DESC' } as const;\n\nfunction resolveOrderBy(sortKey: string, dirKey: string): string {\n  const col = Object.hasOwn(SORT_COLUMNS, sortKey) ? SORT_COLUMNS[sortKey as keyof typeof SORT_COLUMNS] : SORT_COLUMNS.newest;\n  const dir = Object.hasOwn(SORT_DIRS, dirKey) ? SORT_DIRS[dirKey as keyof typeof SORT_DIRS] : SORT_DIRS.desc;\n  return `${col} ${dir}, id ${dir}`;\n}",
          "language": "typescript"
        },
        {
          "title": "[PostgreSQL] Danh sách đơn theo actor, ANY($2) và sort allow-list",
          "explanation": "API nhận sort key, danh sách trạng thái lọc và cần giới hạn đúng đơn của actor đã xác thực. Yêu cầu: bind `actorId` từ session server, bind mảng `statuses` qua `ANY($2::text[])` và chọn identifier từ allow-list.",
          "language": "typescript",
          "code": "async function listOrders(pool: Pool, actorId: string, statuses: string[], sortKey: string, dirKey: string) {\n  const columns = { newest: 'created_at', amount: 'total_cents' } as const;\n  const dirs = { asc: 'ASC', desc: 'DESC' } as const;\n  if (!Object.hasOwn(columns, sortKey) || !Object.hasOwn(dirs, dirKey)) {\n    throw new Error('Invalid sort option');\n  }\n  if (statuses.length === 0 || statuses.length > 10) {\n    throw new Error('Invalid status filter');\n  }\n  const col = columns[sortKey as keyof typeof columns];\n  const dir = dirs[dirKey as keyof typeof dirs];\n  return pool.query(\n    `SELECT id, total_cents FROM orders WHERE owner_id = $1 AND status = ANY($2::text[]) ORDER BY ${col} ${dir}, id ${dir} LIMIT 20`,\n    [actorId, statuses]\n  );\n}",
          "expectedResult": "`actorId` và `statuses` được bind như dữ liệu; `sortKey`/`dirKey` chỉ map sang các token cố định đã duyệt. Không dùng `actorId` lấy từ query string thay actor tin cậy."
        }
      ],
      "practice": [
        {
          "id": "sql-safe-queries.demo.practice",
          "title": "Thực hành: Refactor truy vấn tìm kiếm sản phẩm đa điều kiện an toàn",
          "instructions": "Cho đoạn mã lỗi nối chuỗi sau: ``pool.query(`SELECT id, name, price_cents FROM products WHERE tenant_id = ${req.query.tenantId} AND name ILIKE '%${req.query.q}%' AND category_id IN (${req.query.cats}) ORDER BY ${req.query.sort} ${req.query.dir}`)``. Hãy viết lại hàm `searchProducts(pool, actorTenantId, input)` sửa đồng thời 4 điểm: 1) Lấy `actorTenantId` từ phiên xác thực phía server và bind `$1` (bỏ `req.query.tenantId`). 2) Escape `\\`, `%`, `_` trong `input.q` trước khi bọc `%...%` với `name ILIKE $2 ESCAPE '\\'`. 3) Chuyển danh sách `categoryIds` thành `category_id = ANY($3::int[])` kèm kiểm tra mảng số nguyên hợp lệ và giới hạn độ dài. 4) Map `sort` và `dir` qua allow-list tĩnh phía server rồi kiểm thử với input chứa `' OR 1=1 --`, `100%_off` và `sort = '1; DROP TABLE products'`. ",
          "sourceIds": [
            "sql.owasp.injection-prevention",
            "demo.node-pg.params",
            "demo.pg18.prepare",
            "demo.cwe89"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL parameterization and injection prevention",
      "sourceIds": [
        "sql.owasp.injection-prevention",
        "demo.node-pg.params",
        "demo.pg18.prepare",
        "demo.cwe89"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
    }
  },
  {
    "id": "sql-schema-evolution",
    "title": "DDL và migration an toàn",
    "summary": "Tạo constraint, kiểm soát ACCESS EXCLUSIVE lock và tiến hóa schema qua expand/backfill/validate/contract tương thích với ứng dụng đang chạy.",
    "content": {
      "scope": "DDL/DML cơ bản, kiểm soát lock (`ACCESS EXCLUSIVE`, `lock_timeout`), constraint hai pha (`NOT VALID` + `VALIDATE CONSTRAINT`), `CREATE INDEX CONCURRENTLY`, lịch sử migration có thứ tự, backfill theo batch và expand/contract.",
      "inScope": [
        "DDL vs DML, `ACCESS EXCLUSIVE` lock queue starvation, `lock_timeout` và PG 11+ metadata-only constant `DEFAULT`",
        "Đặt ràng buộc an toàn bằng `CHECK ... NOT VALID` + `VALIDATE CONSTRAINT` và `CREATE INDEX CONCURRENTLY`",
        "Versioned migration và quy trình Expand -> Backfill/Dual-compatibility -> Contract"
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
          "explanation": "`INSERT`, `UPDATE` và `DELETE` sửa hàng dữ liệu; `CREATE TABLE`, `ALTER TABLE` và `DROP` sửa cấu trúc/schema. Nhiều lệnh `ALTER TABLE` trong PostgreSQL cần `ACCESS EXCLUSIVE` lock: nếu lệnh DDL bị kẹt chờ một giao dịch đọc dài kết thúc, mọi `SELECT`/`INSERT` đến sau sẽ bị xếp hàng chờ phía sau nó (lock queue starvation), nên luôn đặt `SET lock_timeout = '2s'` để fail-fast. Từ PostgreSQL 11+, `ADD COLUMN ... DEFAULT <constant>` chỉ cập nhật metadata mà không rewrite toàn bảng (khác với biểu thức volatile như `random()` hoặc `clock_timestamp()`). Để thêm constraint trên bảng lớn mà không chặn ghi lâu, dùng `ADD CONSTRAINT ... CHECK (...) NOT VALID` (chỉ giữ lock ngắn kiểm hàng mới) rồi chạy `VALIDATE CONSTRAINT` (chỉ cần `SHARE UPDATE EXCLUSIVE` cho phép đọc/ghi song song); khi dựng index dùng `CREATE INDEX CONCURRENTLY` ngoài transaction block.",
          "sourceIds": [
            "postgresql.18.constraints",
            "sql.gitlab.expand-contract",
            "demo.pg18.explicit-locking",
            "demo.pg18.alter-table",
            "demo.pg18.create-index-concurrently"
          ],
          "outcomeIds": [
            "sql-schema-evolution.outcome.ddl-dml"
          ]
        },
        {
          "id": "sse.migrations",
          "title": "Compatibility phải tồn tại trong cả thời gian rollout",
          "explanation": "Versioned migration ghi bước schema đã áp dụng để môi trường tiến theo cùng thứ tự. Với thay đổi phá tương thích (đổi tên/tách cột hoặc siết NOT NULL), chia thành 3 pha: Expand (thêm cột mới nullable, giữ cột cũ để app cũ vẫn chạy), Backfill & Validate (chuyển dữ liệu theo batch nhỏ tránh lock dài/WAL bloat, triển khai code đọc/ghi chuyển tiếp, đặt `CHECK (col IS NOT NULL) NOT VALID` rồi `VALIDATE CONSTRAINT`, tạo index bằng `CONCURRENTLY`), và Contract (chỉ drop cột cũ sau khi mọi web/worker/job đã chuyển và qua cửa sổ theo dõi). Rollback DDL không tự hoàn nguyên dữ liệu đã mất.",
          "sourceIds": [
            "sql.flyway.migrations",
            "sql.gitlab.expand-contract",
            "demo.pg18.alter-table",
            "demo.pg18.create-index-concurrently"
          ],
          "outcomeIds": [
            "sql-schema-evolution.outcome.migrations"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.constraints",
        "sql.gitlab.expand-contract",
        "sql.flyway.migrations",
        "demo.pg18.explicit-locking",
        "demo.pg18.alter-table",
        "demo.pg18.create-index-concurrently"
      ],
      "learningReferences": [
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Cơ chế ràng buộc CHECK/NOT NULL/FOREIGN KEY và xác thực tính toàn vẹn dữ liệu",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "sourceId": "sql.gitlab.expand-contract",
          "supports": "Quy trình Expand-Migrate-Contract, backfill theo batch và tương thích ngược khi rolling deploy",
          "coreIdeaIds": [
            "sse.ddl-dml",
            "sse.migrations"
          ]
        },
        {
          "sourceId": "sql.flyway.migrations",
          "supports": "Versioned migration theo thứ tự, checksum lịch sử và không sửa file đã chạy",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "sourceId": "demo.pg18.explicit-locking",
          "supports": "ACCESS EXCLUSIVE lock, hiện tượng lock queue starvation và dùng SET lock_timeout",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "sourceId": "demo.pg18.alter-table",
          "supports": "ADD COLUMN với constant DEFAULT không rewrite bảng (PG 11+) và CHECK ... NOT VALID / VALIDATE CONSTRAINT",
          "coreIdeaIds": [
            "sse.ddl-dml",
            "sse.migrations"
          ]
        },
        {
          "sourceId": "demo.pg18.create-index-concurrently",
          "supports": "Dựng index không chặn đọc/ghi ngoài transaction block và xử lý index INVALID nếu lỗi",
          "coreIdeaIds": [
            "sse.ddl-dml",
            "sse.migrations"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "sql-schema-evolution.review.01",
          "prompt": "Thêm cột nullable và cập nhật dữ liệu cũ là thao tác gì?",
          "answer": "DDL đổi cấu trúc; DML sửa hàng dữ liệu.",
          "explanation": "Phân biệt giúp dự đoán lock, thời gian và cách rollout.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.review.02",
          "prompt": "Migration rename cột khi app cũ vẫn chạy. Rủi ro gì?",
          "answer": "App cũ còn đọc/ghi tên cũ và có thể hỏng lúc deploy chồng lấp.",
          "explanation": "Schema và app không đổi cùng lúc trong rolling deploy.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.review.03",
          "prompt": "Rollout thay cột không downtime qua nhiều app version thế nào?",
          "answer": "Thêm schema tương thích, deploy code chuyển tiếp, backfill/verify rồi bỏ cột cũ.",
          "explanation": "Expand-migrate-contract giữ các phiên bản đang chạy tương thích.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.review.04",
          "prompt": "Migration đã chạy ở môi trường dùng chung. Vì sao không sửa file cũ?",
          "answer": "Môi trường khác có thể đã dùng nội dung/checksum cũ; tạo migration mới.",
          "explanation": "Migration là chuỗi có thứ tự cần tái lập nhất quán.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.review.05",
          "prompt": "Backfill nhiều triệu row trong transaction dài có rủi ro gì?",
          "answer": "Lock/log và rollback nặng, ảnh hưởng workload; cân nhắc chia batch.",
          "explanation": "Kích thước transaction ảnh hưởng phục hồi và vận hành.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.1",
          "prompt": "Vì sao chạy `ALTER TABLE` trên bảng bận mà không đặt `lock_timeout` có thể làm tê liệt cả traffic đọc (`SELECT`) lẫn ghi (`INSERT/UPDATE`)?",
          "answer": "Vì `ALTER TABLE` xin `ACCESS EXCLUSIVE` lock; nếu phải chờ một query dài đang giữ lock nhẹ hơn, mọi truy vấn `SELECT`/`INSERT` đến sau đều bị kẹt xếp hàng phía sau `ALTER TABLE` (lock queue starvation).",
          "explanation": "Đặt `SET lock_timeout = '2s'` giúp DDL thất bại nhanh và thử lại ở khung giờ thấp tải thay vì làm nghẽn toàn bộ connection pool.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.2",
          "prompt": "Thêm NOT NULL vào cột có dữ liệu NULL nên làm ngay không?",
          "answer": "Không; kiểm dữ liệu, backfill có kiểm soát rồi áp `CHECK (col IS NOT NULL) NOT VALID` và `VALIDATE CONSTRAINT` trước khi siết `NOT NULL`.",
          "explanation": "Cách hai pha giảm thời gian giữ `ACCESS EXCLUSIVE` lock vì `VALIDATE CONSTRAINT` chỉ cần `SHARE UPDATE EXCLUSIVE`.",
          "coreIdeaIds": [
            "sse.migrations",
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.3",
          "prompt": "Từ PostgreSQL 11+, vì sao `ALTER TABLE ... ADD COLUMN status text NOT NULL DEFAULT 'pending'` diễn ra rất nhanh trên bảng hàng chục triệu dòng, còn `DEFAULT random()` lại chậm?",
          "answer": "Vì với hằng số (constant) như `'pending'`, PostgreSQL 11+ chỉ lưu giá trị mặc định vào catalog metadata mà không cần rewrite toàn bộ bảng; còn biểu thức volatile như `random()` buộc phải tính riêng cho từng hàng nên phải rewrite toàn bảng.",
          "explanation": "Nhận biết tính chất metadata-only của constant `DEFAULT` giúp tránh rewrite bảng ngoài ý muốn trong giờ cao điểm.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.4",
          "prompt": "Rollback migration xóa cột có khôi phục dữ liệu cột đó không?",
          "answer": "Không tự động; cần backup/snapshot hoặc kế hoạch phục hồi dữ liệu đã được thử.",
          "explanation": "Down migration không đồng nghĩa data recovery.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.5",
          "prompt": "Dual write sang cột cũ/mới có tự bảo đảm nhất quán không?",
          "answer": "Không; phải định nghĩa atomicity, source of truth và đối soát.",
          "explanation": "Một phía ghi lỗi có thể tạo divergence ngay trong giai đoạn tương thích.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.6",
          "prompt": "CREATE INDEX CONCURRENTLY PostgreSQL có chạy trong transaction block không?",
          "answer": "Không; cần bước triển khai riêng ngoài transaction và kiểm tra trạng thái `indisvalid` nếu thất bại.",
          "explanation": "Concurrent không có nghĩa không tốn I/O/CPU hoặc không cần theo dõi.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.7",
          "prompt": "Khi nào được xóa cột cũ trong expand-contract?",
          "answer": "Sau khi mọi readers/writers/jobs đã chuyển, backfill được đối soát và recovery window được chấp nhận.",
          "explanation": "Không chỉ xét web app; batch, reporting và integrations cũng là consumers.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.8",
          "prompt": "Migration chạy hai lần có nên tạo dữ liệu trùng không?",
          "answer": "Không; dùng migration ledger hoặc điều kiện idempotent phù hợp và kiểm tra partial failure.",
          "explanation": "IF NOT EXISTS không chứng minh object đã có đúng định nghĩa mong muốn.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.9",
          "prompt": "Đổi cents sang decimal currency cần kiểm gì?",
          "answer": "Quy tắc đơn vị, rounding, precision, overflow và đối soát tổng trước/sau.",
          "explanation": "Schema type hợp lệ vẫn có thể chứa số tiền sai 100 lần.",
          "coreIdeaIds": [
            "sse.migrations"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.10",
          "prompt": "Transaction DDL có giúp bỏ qua kiểm tra lock không?",
          "answer": "Không; DDL vẫn có thể chờ và giữ locks ảnh hưởng traffic.",
          "explanation": "Cần lock timeout, kế hoạch rollout và điều kiện dừng phù hợp.",
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.11",
          "prompt": "Tại sao khi thêm `CHECK (total_cents >= 0)` lên bảng lớn trong PostgreSQL, ta nên chạy `ADD CONSTRAINT ... NOT VALID` trước rồi mới chạy `VALIDATE CONSTRAINT`?",
          "answer": "`ADD CONSTRAINT ... NOT VALID` không quét dữ liệu cũ nên chỉ giữ `ACCESS EXCLUSIVE` rất ngắn; `VALIDATE CONSTRAINT` quét bảng với `SHARE UPDATE EXCLUSIVE` nên không chặn `SELECT`, `INSERT`, `UPDATE`, `DELETE`.",
          "explanation": "Hàng mới ghi sau bước 1 vẫn bị kiểm tra ràng buộc ngay lập tức trong khi dữ liệu lịch sử được xác thực dần ở bước 2.",
          "options": [
            "`NOT VALID` bỏ qua việc kiểm tra dữ liệu mới chèn sau đó",
            "`NOT VALID` tránh quét bảng dưới `ACCESS EXCLUSIVE`, còn `VALIDATE CONSTRAINT` chỉ cần `SHARE UPDATE EXCLUSIVE` cho phép đọc/ghi song song",
            "`VALIDATE CONSTRAINT` tự động xóa mọi hàng vi phạm điều kiện",
            "`NOT VALID` biến constraint thành chỉ mục B-Tree"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.12",
          "prompt": "Lệnh `SET lock_timeout = '2s';` đặt ngay trước `ALTER TABLE` có tác dụng gì?",
          "answer": "Hủy lệnh `ALTER TABLE` nếu nó không lấy được lock trong 2 giây, ngăn tình trạng xếp hàng làm nghẽn các truy vấn đọc/ghi đến sau.",
          "explanation": "Thất bại nhanh giúp deploy tự động dừng an toàn thay vì gây nghẽn toàn bộ hệ thống.",
          "options": [
            "Tăng thời gian giữ lock của `ALTER TABLE` lên 2 giây",
            "Hủy câu lệnh nếu chờ lock quá 2 giây để tránh lock queue starvation cho traffic khác",
            "Tự động bỏ qua mọi lock khi sửa bảng",
            "Giới hạn thời gian chạy tối đa của câu `SELECT` sau khi migration xong"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.13",
          "prompt": "Nếu `CREATE INDEX CONCURRENTLY` bị hủy hoặc gặp lỗi giữa chừng (ví dụ lỗi trùng khóa với `UNIQUE`), index để lại trong hệ thống có trạng thái gì và cần xử lý ra sao?",
          "answer": "Index bị đánh dấu `INVALID` (vẫn tốn chi phí cập nhật khi ghi nhưng planner không dùng cho truy vấn); cần `DROP INDEX CONCURRENTLY` và dựng lại sau khi sửa nguyên nhân.",
          "explanation": "Kiểm tra `pg_index.indisvalid = false` sau sự cố thay vì để sót index `INVALID` âm thầm làm chậm mọi thao tác ghi.",
          "options": [
            "PostgreSQL tự động xóa index dở dang ngay lập tức",
            "Index vẫn ở trạng thái `INVALID`, làm chậm thao tác ghi nhưng không phục vụ đọc; cần `DROP INDEX CONCURRENTLY` rồi tạo lại",
            "Index tự chuyển sang hợp lệ ở lần `VACUUM` kế tiếp",
            "Planner vẫn dùng index đó cho các câu `SELECT` bình thường"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "sse.ddl-dml"
          ]
        },
        {
          "id": "sql-schema-evolution.demo.review.14",
          "prompt": "Trong quy trình Expand -> Backfill/Dual-compatibility -> Contract để thay thế cột `full_name` bằng `display_name`, bước nào KHÔNG được thực hiện cùng đợt deploy với bước thêm cột mới?",
          "answer": "`ALTER TABLE ... DROP COLUMN full_name` (pha Contract).",
          "explanation": "Phải giữ `full_name` cho đến khi mọi phiên bản app cũ tắt hẳn, backfill được đối soát hoàn tất và qua cửa sổ theo dõi rollback an toàn.",
          "options": [
            "`ALTER TABLE ... ADD COLUMN display_name text`",
            "Deploy code mới đọc ưu tiên `display_name` (fallback `full_name`) và ghi đồng bộ cả hai cột",
            "Backfill dữ liệu lịch sử theo từng batch nhỏ",
            "`ALTER TABLE ... DROP COLUMN full_name`"
          ],
          "correctOption": 3,
          "coreIdeaIds": [
            "sse.migrations"
          ]
        }
      ],
      "examples": [
        {
          "title": "[PostgreSQL] Expand, migrate, contract",
          "explanation": "Deploy schema còn tương thích trước, backfill, chuyển consumer rồi mới drop cột cũ (timestamptz là kiểu PostgreSQL cho TIMESTAMP WITH TIME ZONE).",
          "code": "ALTER TABLE courses ADD COLUMN published_at timestamptz;",
          "language": "sql"
        },
        {
          "title": "Backfill theo batch",
          "explanation": "Khung minh họa; :last_id và :batch_end là tên tham số giả lập, không phải cú pháp chạy trực tiếp. Khi triển khai, bind giá trị an toàn bằng placeholder của driver/database.",
          "code": "UPDATE courses SET published_at = created_at\nWHERE published_at IS NULL\n  AND id > :last_id AND id <= :batch_end;",
          "language": "sql"
        },
        {
          "title": "[PostgreSQL] Tách tên hiển thị theo 3 pha Expand -> Validate -> Contract",
          "explanation": "Phiên bản cũ dùng `full_name`, phiên bản mới chuyển sang `display_name`. Mã SQL dưới đây tách thành 3 pha với `lock_timeout`, backfill theo batch, ràng buộc `NOT VALID` + `VALIDATE CONSTRAINT` và `CONCURRENTLY` (lưu ý chạy `CREATE INDEX CONCURRENTLY` ngoài block transaction DDL).",
          "language": "sql",
          "code": "-- Pha 1 (Expand): tương thích ngược với app cũ\nSET lock_timeout = '2s';\nALTER TABLE users ADD COLUMN IF NOT EXISTS display_name text;\n\n-- Pha 2 (Backfill theo batch + Validate không chặn ghi)\n-- Chạy lặp từng batch qua worker với tham số bind $1, $2:\nUPDATE users SET display_name = full_name\nWHERE id > $1 AND id <= $2 AND display_name IS NULL;\n\nSET lock_timeout = '2s';\nALTER TABLE users ADD CONSTRAINT users_display_name_not_null\n  CHECK (display_name IS NOT NULL) NOT VALID;\nALTER TABLE users VALIDATE CONSTRAINT users_display_name_not_null;\n-- Chạy ngoài transaction block:\n-- CREATE INDEX CONCURRENTLY IF NOT EXISTS users_display_name_idx ON users (display_name);\n\n-- Pha 3 (Contract): chỉ chạy sau khi mọi app/job đã ngừng đọc/ghi full_name\n-- SET lock_timeout = '2s';\n-- ALTER TABLE users DROP COLUMN full_name;",
          "expectedResult": "Ở Pha 1 và Pha 2, cả app cũ (dùng `full_name`) lẫn app mới (dùng `display_name`) đều chạy an toàn; ràng buộc `NOT NULL` được kiểm tra mà không khóa đọc/ghi toàn bảng. Pha 3 được giữ ở trạng thái comment cho đến khi mọi consumer chuyển xong và qua cửa sổ rollback."
        }
      ],
      "practice": [
        {
          "id": "sql-schema-evolution.demo.practice",
          "title": "Thực hành: Thiết kế bộ migration 3 file Expand -> Backfill & Validate -> Contract",
          "instructions": "Xây dựng 3 file SQL cho bảng `users(id, full_name, created_at)` khi cần tách/thay thế `full_name` sang `display_name NOT NULL` có index tìm kiếm: 1) `V001_expand.sql`: đặt `lock_timeout = '2s'`, thêm cột `display_name text` (nullable), và nêu cách cập nhật tầng ứng dụng để dual-write và fallback đọc `COALESCE(display_name, full_name)`. 2) `V002_backfill_and_validate.sql`: viết truy vấn backfill phân trang theo keyset `(id > $1 AND id <= $2)`, kiểm tra `COUNT(*) WHERE display_name IS NULL` bằng 0, sau đó áp `CHECK (display_name IS NOT NULL) NOT VALID`, chạy `VALIDATE CONSTRAINT`, và đặt lệnh `CREATE INDEX CONCURRENTLY` (kèm ghi chú không bọc trong `BEGIN/COMMIT`). 3) `V003_contract.sql`: viết lệnh `DROP COLUMN full_name` kèm checklist điều kiện tiên quyết (không còn query/worker/view phụ thuộc `full_name`, đã qua cửa sổ rollback an toàn).",
          "sourceIds": [
            "postgresql.18.constraints",
            "sql.gitlab.expand-contract",
            "sql.flyway.migrations",
            "demo.pg18.explicit-locking",
            "demo.pg18.alter-table",
            "demo.pg18.create-index-concurrently"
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
        "sql.flyway.migrations",
        "demo.pg18.explicit-locking",
        "demo.pg18.alter-table",
        "demo.pg18.create-index-concurrently"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
    }
  },
  {
    "id": "sql-transactions",
    "title": "Transaction, isolation và ràng buộc dữ liệu",
    "summary": "Giữ invariant qua commit/rollback/savepoint, chọn mức isolation cùng khóa dòng `SELECT ... FOR UPDATE` và đặt integrity rule trong schema.",
    "content": {
      "scope": "Transaction block (`BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`), mức isolation trong PostgreSQL (`READ COMMITTED`, `REPEATABLE READ`, `SERIALIZABLE`), khóa dòng `SELECT ... FOR UPDATE` và các constraint phổ biến; giữ transaction ngắn và tách network I/O ra ngoài.",
      "inScope": [
        "`BEGIN`, `COMMIT`, `ROLLBACK` và `SAVEPOINT` / `ROLLBACK TO SAVEPOINT`",
        "Isolation (`READ COMMITTED`, `REPEATABLE READ`, `SERIALIZABLE`), `SELECT ... FOR UPDATE` và concurrency anomalies",
        "Primary/foreign/unique/check constraints và `ON CONFLICT DO NOTHING`"
      ],
      "outOfScope": [
        "Distributed/XA transaction, saga pattern, tuning lock production; phần lý thuyết chuyên sâu về 4 mức isolation chuẩn SQL và MVCC được trình bày riêng ở mục sql-transactions-acid."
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
          "explanation": "Đặt nhiều statement liên quan trong `BEGIN ... COMMIT` để commit nguyên tử hoặc `ROLLBACK` khi invariant không giữ được; dùng `SAVEPOINT` và `ROLLBACK TO SAVEPOINT` khi cần khôi phục cục bộ một bước trong transaction đang mở (savepoint không tự commit độc lập). Về isolation trong PostgreSQL: `READ COMMITTED` (mặc định) lấy snapshot mới cho từng statement; `REPEATABLE READ` giữ một snapshot xuyên suốt transaction và báo lỗi serialization (`40001`) nếu ghi xung đột; `SERIALIZABLE` dùng SSI để ngăn cả write skew. Khi cần đọc rồi cập nhật cùng hàng trong giao dịch nhiều bước, dùng `SELECT ... FOR UPDATE` (theo thứ tự khóa nhất quán để tránh deadlock) và retry toàn bộ transaction có giới hạn nếu gặp `40001`/`40P01`.",
          "sourceIds": [
            "postgresql.18.isolation",
            "demo.pg18.tutorial-tx",
            "demo.pg18.savepoint"
          ],
          "outcomeIds": [
            "sql-transactions.outcome.transaction"
          ]
        },
        {
          "id": "stx.constraints",
          "title": "Constraint bảo vệ dữ liệu tại nơi lưu",
          "explanation": "Primary key định danh hàng, foreign key yêu cầu quan hệ tồn tại, unique ngăn trùng theo cột/nhóm (có thể kết hợp `ON CONFLICT DO NOTHING` cho idempotency), còn `CHECK` và `NOT NULL` giới hạn miền (ví dụ `CHECK (balance >= 0)`). Database áp dụng các ràng buộc này cho mọi client có quyền ghi, giúp bảo vệ invariant cấu trúc khi nhiều service hoặc job cùng cập nhật. Constraint không thay authorization hoặc quy tắc cross-row phức tạp.",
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
        "postgresql.18.constraints",
        "demo.pg18.tutorial-tx",
        "demo.pg18.savepoint"
      ],
      "learningReferences": [
        {
          "sourceId": "postgresql.18.isolation",
          "supports": "Mức READ COMMITTED, REPEATABLE READ, SERIALIZABLE và khóa dòng SELECT ... FOR UPDATE",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Constraint bảo vệ dữ liệu tại nơi lưu (PRIMARY KEY, UNIQUE, FOREIGN KEY, CHECK, NOT NULL)",
          "coreIdeaIds": [
            "stx.constraints"
          ]
        },
        {
          "sourceId": "demo.pg18.tutorial-tx",
          "supports": "Cú pháp và vòng đời BEGIN, COMMIT, ROLLBACK trong PostgreSQL",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "sourceId": "demo.pg18.savepoint",
          "supports": "Đặc tả SAVEPOINT và ROLLBACK TO SAVEPOINT bên trong một transaction đang mở",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "sql-transactions.review.01",
          "prompt": "Hai request cùng đọc balance 100 rồi trừ 80. Vì sao kiểm tra app chưa đủ?",
          "answer": "Cả hai có thể qua kiểm tra trước ghi; dùng update có điều kiện/locking/isolation và xử lý conflict.",
          "explanation": "Read-modify-write tách rời tạo race; bảo vệ quyết định nguyên tử gần data.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.review.02",
          "prompt": "Debit thành công nhưng credit lỗi giữa chừng. Transaction cần gì?",
          "answer": "Atomicity: commit cả hai hoặc rollback cả hai.",
          "explanation": "Invariant chuyển tiền không được để một nửa giao dịch thành công.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.review.03",
          "prompt": "Nhiều request tạo cùng email. UNIQUE constraint giúp gì?",
          "answer": "Database chỉ cho phép một giá trị hợp lệ dù app pre-check gặp race.",
          "explanation": "Constraint là lớp bảo vệ cuối cùng tại nơi lưu data.",
          "coreIdeaIds": [
            "stx.constraints"
          ]
        },
        {
          "id": "sql-transactions.review.04",
          "prompt": "Deadlock hủy transaction. Caller nên làm gì?",
          "answer": "Retry toàn transaction có giới hạn nếu thao tác an toàn/idempotent và lỗi retryable.",
          "explanation": "Retry riêng một statement có thể bỏ bước hoặc lặp side effect ngoài transaction.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.review.05",
          "prompt": "Có nên giữ transaction khi chờ payment provider qua mạng?",
          "answer": "Thường không; giữ transaction ngắn và phối hợp bằng idempotency/outbox.",
          "explanation": "Remote latency giữ khóa/connection và không rollback cùng database.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.1",
          "prompt": "Hai request cùng đọc stock=1 rồi ghi stock=0 có bán vượt không?",
          "answer": "Có thể; dùng conditional atomic update hoặc locking cùng transaction nghiệp vụ.",
          "explanation": "Read-check-write ở ứng dụng không tự chống race.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.2",
          "prompt": "Transaction có thay được UNIQUE(order_id, payment_ref) không?",
          "answer": "Không; transaction đơn lẻ không tự cấm hai transactions tạo cùng khóa nghiệp vụ.",
          "explanation": "Constraint bảo vệ invariant giữa các writers.",
          "coreIdeaIds": [
            "stx.constraints"
          ]
        },
        {
          "id": "sql-transactions.demo.review.3",
          "prompt": "Serializable conflict nên retry mỗi câu SQL hay toàn transaction?",
          "answer": "Thường retry toàn transaction bằng snapshot mới, với bounded policy và side effects được bảo vệ.",
          "explanation": "Retry một statement có thể dùng quyết định đã tính từ snapshot cũ.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.4",
          "prompt": "Read Committed PostgreSQL có giữ cùng snapshot cho mọi SELECT trong transaction không?",
          "answer": "Không; mỗi statement có thể thấy committed data mới.",
          "explanation": "Nếu cần snapshot ổn định phải chọn isolation phù hợp và hiểu anomaly còn lại.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.5",
          "prompt": "Khi cần đọc số dư hiện tại rồi thực hiện nhiều bước kiểm tra trước khi `UPDATE` trong PostgreSQL, `SELECT ... FOR UPDATE` giải quyết vấn đề gì?",
          "answer": "Khóa hàng đã chọn đến khi transaction kết thúc để các transaction khác không sửa hoặc khóa chồng lên cùng hàng đó trước khi ta ghi xong.",
          "explanation": "Nếu chỉ `SELECT` thường ở `READ COMMITTED`, dữ liệu có thể bị thay đổi ngay sau khi đọc; vẫn cần thứ tự khóa nhất quán để tránh deadlock.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.6",
          "prompt": "Giữ transaction mở khi người dùng suy nghĩ gây gì?",
          "answer": "Locks và tài nguyên bị giữ lâu, tăng contention và timeout.",
          "explanation": "Thu thập input trước; transaction chỉ bao phần thay đổi dữ liệu cần atomic.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.7",
          "prompt": "CHECK(balance >= 0) có thay mọi kiểm tra chuyển tiền không?",
          "answer": "Không; còn ownership, currency, đủ tiền, hai tài khoản và ledger invariants.",
          "explanation": "Constraint là lớp bảo vệ cuối cùng, không toàn bộ nghiệp vụ.",
          "coreIdeaIds": [
            "stx.constraints"
          ]
        },
        {
          "id": "sql-transactions.demo.review.8",
          "prompt": "Hai transaction lock tài khoản theo thứ tự ngược nhau có thể gặp gì?",
          "answer": "Deadlock; lock theo thứ tự nhất quán và xử lý deadlock retry có giới hạn.",
          "explanation": "Database chọn một transaction làm nạn nhân; ứng dụng vẫn cần recovery đúng.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.9",
          "prompt": "Client timeout khi COMMIT có nghĩa rollback chắc chắn không?",
          "answer": "Không; kết quả có thể bất định và cần lookup bằng idempotency key/receipt.",
          "explanation": "Retry effect mới có thể tạo bản ghi hoặc thanh toán trùng.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.10",
          "prompt": "Savepoint có commit độc lập phần trước nó không?",
          "answer": "Không; rollback to savepoint chỉ quay lại một phần, toàn transaction vẫn phải commit.",
          "explanation": "Savepoint hỗ trợ phục hồi cục bộ nhưng không tạo durability riêng.",
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.11",
          "prompt": "Trong PostgreSQL, điểm khác biệt chính giữa `READ COMMITTED` và `REPEATABLE READ` là gì?",
          "answer": "`READ COMMITTED` lấy snapshot mới cho mỗi statement, còn `REPEATABLE READ` giữ cố định snapshot từ đầu transaction và ném lỗi serialization (`40001`) nếu ghi vào hàng đã bị transaction khác sửa và commit sau đó.",
          "explanation": "Vì `REPEATABLE READ` có thể thất bại với `40001`, tầng ứng dụng cần retry toàn transaction một cách an toàn/idempotent.",
          "options": [
            "`READ COMMITTED` luôn khóa toàn bộ bảng khi chạy `SELECT`",
            "`READ COMMITTED` thấy dữ liệu commit mới ở mỗi statement; `REPEATABLE READ` giữ snapshot đầu transaction và báo lỗi khi xung đột ghi",
            "`REPEATABLE READ` tự động gộp hai transaction xung đột mà không báo lỗi",
            "Cả hai mức hoạt động giống hệt nhau trong PostgreSQL"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.12",
          "prompt": "Transaction 1 chuyển tiền từ ví 1 sang ví 2, cùng lúc Transaction 2 chuyển từ ví 2 sang ví 1. Cách nào phòng tránh deadlock hiệu quả nhất khi dùng `SELECT ... FOR UPDATE`?",
          "answer": "Luôn khóa các hàng theo thứ tự ID tăng dần (`LEAST(from_id, to_id)` trước, `GREATEST(from_id, to_id)` sau) hoặc dùng một câu `SELECT ... WHERE id IN ($1, $2) ORDER BY id FOR UPDATE`.",
          "explanation": "Khóa theo thứ tự toàn phần nhất quán loại bỏ chu trình chờ vòng tròn giữa các transaction đồng thời.",
          "options": [
            "Tắt tất cả ràng buộc `CHECK` trên bảng ví",
            "Luôn khóa tài khoản nguồn trước, tài khoản đích sau",
            "Khóa các tài khoản theo thứ tự ID tăng dần (`ORDER BY id FOR UPDATE`)",
            "Chuyển sang mức `READ UNCOMMITTED`"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.13",
          "prompt": "Trong một transaction đang mở, bạn chạy `INSERT A`, tạo `SAVEPOINT sp1`, chạy `INSERT B` bị lỗi, rồi chạy `ROLLBACK TO SAVEPOINT sp1; INSERT C; COMMIT;`. Kết quả cuối cùng trong DB là gì?",
          "answer": "Cả `A` và `C` được lưu; `B` bị hủy.",
          "explanation": "`ROLLBACK TO SAVEPOINT` xóa lỗi của transaction state để tiếp tục phần còn lại của transaction, sau đó `COMMIT` ghi bền vững `A` và `C`.",
          "options": [
            "Chỉ `A` được lưu, `C` không chạy được",
            "Cả `A` và `C` được lưu, `B` bị hoàn tác",
            "Toàn bộ transaction bị rollback, không có gì được lưu",
            "Chỉ `C` được lưu"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "stx.atomicity"
          ]
        },
        {
          "id": "sql-transactions.demo.review.14",
          "prompt": "Sự kết hợp `CHECK (balance >= 0)` trên bảng `wallets` và `UNIQUE (idempotency_key)` kèm `ON CONFLICT DO NOTHING` trên bảng `transfers` bảo vệ được điều gì?",
          "answer": "Database chặn số dư âm ngay cả khi có bug ứng dụng/race, đồng thời tránh xử lý lặp một yêu cầu chuyển tiền gửi lại cùng `idempotency_key`.",
          "explanation": "Ràng buộc ở tầng lưu trữ giữ invariant bất kể bao nhiêu worker hoặc request đồng thời chạy.",
          "options": [
            "Tự động giải quyết vấn đề hết timeout mạng với bên thứ ba",
            "Ngăn số dư âm và chống ghi trùng giao dịch khi retry cùng `idempotency_key`",
            "Thay thế hoàn toàn `BEGIN ... COMMIT`",
            "Tăng tốc độ đọc cho mọi truy vấn `SELECT`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "stx.constraints",
            "stx.atomicity"
          ]
        }
      ],
      "examples": [
        {
          "title": "Update có điều kiện",
          "explanation": ":id là named-bind placeholder minh họa, không phải cú pháp SQL portable; dùng placeholder theo driver (ví dụ PostgreSQL $1), không nối chuỗi. Kiểm tra row count để xử lý kết quả statement nguyên tử.",
          "code": "UPDATE accounts SET balance = balance - 80\nWHERE id = :id AND balance >= 80;",
          "language": "sql"
        },
        {
          "title": "Unique constraint chống race",
          "explanation": "Dùng constraint ở database và map conflict thành kết quả API phù hợp.",
          "code": "ALTER TABLE users ADD CONSTRAINT users_email_unique UNIQUE (email);",
          "language": "sql"
        },
        {
          "title": "[PostgreSQL] Đặt chỗ không bán vượt tồn kho",
          "explanation": "Hai người tranh một chỗ học cuối cùng. Yêu cầu: chỉ request cập nhật được một hàng mới được tạo reservation trong cùng transaction; request còn lại báo hết chỗ. Thêm `DROP TABLE IF EXISTS` để chạy lặp lại an toàn trong cùng session.",
          "language": "sql",
          "code": "DROP TABLE IF EXISTS demo_seat;\nCREATE TEMP TABLE demo_seat(course_id integer PRIMARY KEY, remaining integer NOT NULL CHECK (remaining >= 0));\nINSERT INTO demo_seat VALUES (1, 1);\n\nBEGIN;\nUPDATE demo_seat SET remaining = remaining - 1\nWHERE course_id = 1 AND remaining > 0\nRETURNING remaining;\nCOMMIT;\n\nBEGIN;\nUPDATE demo_seat SET remaining = remaining - 1\nWHERE course_id = 1 AND remaining > 0\nRETURNING remaining;\nCOMMIT;",
          "expectedResult": "Lần đầu trả remaining 0, lần sau không trả hàng. Ứng dụng phải kiểm rowCount, tạo reservation atomic và dùng idempotency key để retry không trừ hai lần; demo tuần tự không chứng minh mọi race đã được kiểm thử."
        }
      ],
      "practice": [
        {
          "id": "sql-transactions.demo.practice",
          "title": "Thực hành: Chuyển tiền ví đồng thời 2 phiên với CHECK, ON CONFLICT và ordered locking",
          "instructions": "Tạo bảng `wallets(id int PRIMARY KEY, balance bigint NOT NULL CHECK (balance >= 0))` và `transfers(idempotency_key text PRIMARY KEY, from_id int, to_id int, amount bigint NOT NULL CHECK (amount > 0))`. 1) Viết khối SQL transaction chuyển tiền an toàn: chèn `transfers` với `ON CONFLICT (idempotency_key) DO NOTHING RETURNING idempotency_key` (nếu không trả hàng thì dừng idempotent), sau đó khóa cả hai ví theo thứ tự tăng dần (`SELECT id, balance FROM wallets WHERE id IN ($1, $2) ORDER BY id FOR UPDATE`), kiểm tra `balance >= amount` trên ví nguồn rồi mới trừ ví nguồn và cộng ví đích. 2) Mở 2 phiên `psql` song song chạy chuyển chéo `1 -> 2` và `2 -> 1` (tạm dừng trước khi commit ở phiên 1) để xác minh không xảy ra deadlock và `CHECK (balance >= 0)` từ chối khi rút quá số dư. 3) Thử thêm `SAVEPOINT` cho một bước ghi log tùy chọn có thể lỗi mà vẫn `COMMIT` phần chuyển tiền chính.",
          "sourceIds": [
            "postgresql.18.isolation",
            "postgresql.18.constraints",
            "demo.pg18.tutorial-tx",
            "demo.pg18.savepoint"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL transactions, isolation and data integrity constraints",
      "sourceIds": [
        "postgresql.18.isolation",
        "postgresql.18.constraints",
        "demo.pg18.tutorial-tx",
        "demo.pg18.savepoint"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; independently authored practical enrichment 2026-12-04, existing source/version boundaries retained",
      "editorId": "nexedu.knowledge-demo-enrichment"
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
          "explanation": "ACID mô tả các thuộc tính transaction: atomicity nhóm thay đổi thành công hoặc thất bại; consistency giữ invariant đã khai báo; isolation điều chỉnh ảnh hưởng giữa thao tác đồng thời; durability giữ commit theo bảo đảm database/cấu hình. ACID không tự định nghĩa business rule, phục hồi mọi thảm họa hay exactly-once giữa nhiều service. Kiểm tra constraints và failure model thật của engine thay vì suy ra mọi semantics chỉ từ nhãn ACID.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "sql-acid.outcome.isolation"
          ]
        },
        {
          "id": "sql.mvcc-readers-writers",
          "title": "MVCC hỗ trợ đọc snapshot đồng thời với ghi; lock và isolation vẫn ảnh hưởng khả năng tiến triển",
          "explanation": "PostgreSQL dùng MVCC; ở Read Committed mỗi statement có snapshot mới, còn Serializable phát hiện một số lịch sử không tương đương chạy tuần tự và có thể abort để bảo vệ tính đúng. Reader thường không chặn writer, nhưng update/delete vẫn lấy lock; hai writer có thể chờ hoặc deadlock. Lấy khóa theo thứ tự nhất quán giảm chu trình chờ nhưng không loại hết deadlock. Caller cần xử lý serialization/deadlock failure bằng retry toàn transaction có giới hạn, đồng thời bảo vệ side effect bằng idempotency/outbox. Các engine và isolation level có chi tiết khác nhau; kiểm tra tài liệu/version của database đích.",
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
          "title": "Isolation trong PostgreSQL",
          "explanation": "Serializable có thể abort transaction để giữ lịch sử serializable; caller cần retry an toàn.",
          "code": "BEGIN ISOLATION LEVEL SERIALIZABLE;\nUPDATE accounts SET balance = balance - 10 WHERE id = 1;\nCOMMIT;",
          "language": "sql"
        },
        {
          "title": "Lock theo cùng thứ tự",
          "explanation": "Các luồng chuyển tiền khóa account theo thứ tự ID để giảm chu trình chờ; vẫn xử lý deadlock.",
          "code": "SELECT id FROM accounts WHERE id IN (:source, :target) ORDER BY id FOR UPDATE;",
          "language": "sql"
        }
      ],
      "reviewQuestions": [
        {
          "id": "sql-transactions-acid.review.01",
          "prompt": "Durability sau commit có tự thay backup/disaster recovery không?",
          "answer": "Không; phục hồi còn phụ thuộc backup, replication và failure model cấu hình.",
          "explanation": "Durability không tự đảm bảo khôi phục mọi sự cố hoặc xóa nhầm.",
          "coreIdeaIds": [
            "sql.acid-core"
          ]
        },
        {
          "id": "sql-transactions-acid.review.02",
          "prompt": "ACID consistency tự tạo business rule chưa khai báo không?",
          "answer": "Không; nó giữ constraint/invariant hệ thống định nghĩa.",
          "explanation": "Database cần được cung cấp rule bằng constraint hoặc logic phù hợp.",
          "coreIdeaIds": [
            "sql.acid-core"
          ]
        },
        {
          "id": "sql-transactions-acid.review.03",
          "prompt": "Trong PostgreSQL, Read Committed và Serializable khác nhau thế nào khi hai transaction cùng cập nhật?",
          "answer": "Read Committed lấy snapshot theo statement và có thể cho mỗi statement thấy commit mới; Serializable kiểm tra lịch sử tương đương tuần tự và có thể abort một transaction.",
          "explanation": "Chọn isolation theo invariant và xử lý serialization failure bằng retry toàn transaction an toàn; không xem tên mức cô lập là bảo đảm chung cho mọi engine.",
          "coreIdeaIds": [
            "sql.mvcc-readers-writers"
          ]
        },
        {
          "id": "sql-transactions-acid.review.04",
          "prompt": "Hai transaction khóa account theo thứ tự ngược nhau và deadlock. Thiết kế nào giảm nguy cơ?",
          "answer": "Khóa/cập nhật các resource theo cùng thứ tự nhất quán; vẫn xử lý deadlock retryable khi database hủy một transaction.",
          "explanation": "Thứ tự khóa thống nhất giảm chu trình chờ nhưng không xóa mọi nguyên nhân deadlock; retry cần giới hạn và không lặp side effect ngoài transaction.",
          "coreIdeaIds": [
            "sql.mvcc-readers-writers"
          ]
        },
        {
          "id": "sql-transactions-acid.review.05",
          "prompt": "Database transaction có atomic commit Kafka message không?",
          "answer": "Không; dùng transactional outbox và consumer idempotent qua hai hệ thống.",
          "explanation": "ACID database không tự mở rộng sang broker độc lập.",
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
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Giao dịch cơ sở dữ liệu, Thuộc tính ACID và Mức độ cô lập (Isolation Levels)",
      "sourceIds": [
        "src.official.postgresql"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
            "src.nist-stat",
            "enrich.statistics.distribution"
          ],
          "outcomeIds": [
            "statistics-experimental-reasoning.outcome.1"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.sampling",
          "title": "Độ bất định do lấy mẫu",
          "explanation": "Ước lượng từ mẫu thay đổi vì một mẫu khác có thể cho kết quả khác. Mẫu lớn hơn thường giảm bất định ngẫu nhiên nhưng không sửa được cách thu thập thiên lệch, nhóm bị thiếu hay phép đo không nhất quán. Khoảng tin cậy 95% có nghĩa là quy trình lấy mẫu và dựng khoảng sẽ bao phủ tham số cố định trong 95% lần lặp dài hạn dưới các giả định của mô hình; đây không phải xác suất 95% rằng tham số cố định nằm trong khoảng đã quan sát. Khoảng tin cậy của hai nhóm chồng lấn hay không chồng lấn tự nó không thay thế phép so sánh trực tiếp phù hợp với thiết kế. Hãy nêu tổng thể, cách lấy mẫu và giả định trước khi diễn giải khoảng.",
          "sourceIds": [
            "src.nist-stat",
            "enrich.statistics.sampling",
            "enrich.statistics.interval"
          ],
          "outcomeIds": [
            "statistics-experimental-reasoning.outcome.2",
            "statistics-experimental-reasoning.outcome.3"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.experiment",
          "title": "So sánh và giới hạn suy luận nhân quả",
          "explanation": "Chênh lệch quan sát được tự nó không chứng minh một thay đổi gây ra kết quả. Phân nhóm ngẫu nhiên có thể giảm yếu tố gây nhiễu nếu thực hiện đúng, còn chỉ số bảo vệ giúp phát hiện tác dụng phụ có hại. P-value là xác suất quan sát được kết quả hiện tại hoặc cực đoan hơn nếu giả thuyết không và các giả định kiểm định đúng; nó không phải xác suất giả thuyết không đúng. Báo cáo độ lớn hiệu ứng cùng khoảng bất định và bối cảnh thực tiễn, không chỉ việc p-value vượt ngưỡng. Đăng ký trước kết quả chính, cách phân tích và quy tắc dừng để hạn chế lựa chọn kết quả sau khi xem dữ liệu.",
          "sourceIds": [
            "src.nist-stat",
            "enrich.statistics.hypotheses",
            "enrich.statistics.experiment"
          ],
          "outcomeIds": [
            "statistics-experimental-reasoning.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.nist-stat",
        "enrich.statistics.distribution",
        "enrich.statistics.sampling",
        "enrich.statistics.interval",
        "enrich.statistics.hypotheses",
        "enrich.statistics.experiment"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "learningReferences": [
        {
          "sourceId": "src.nist-stat",
          "supports": "Đối chiếu thống kê tổng quát từ corpus gốc. NIST đang trả HTTP 502 trong kiểm tra 2026-10-14; dùng các chương OpenStax bên dưới để đọc sâu. Không coi URL này đã kiểm chứng truy cập.",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.variation",
            "statistics-experimental-reasoning.sampling",
            "statistics-experimental-reasoning.experiment"
          ]
        },
        {
          "sourceId": "enrich.statistics.distribution",
          "supports": "Biến thiên và phân phối",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.variation"
          ]
        },
        {
          "sourceId": "enrich.statistics.sampling",
          "supports": "Độ bất định do lấy mẫu",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.sampling"
          ]
        },
        {
          "sourceId": "enrich.statistics.interval",
          "supports": "Độ bất định do lấy mẫu",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.sampling"
          ]
        },
        {
          "sourceId": "enrich.statistics.hypotheses",
          "supports": "So sánh và giới hạn suy luận nhân quả",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.experiment"
          ]
        },
        {
          "sourceId": "enrich.statistics.experiment",
          "supports": "So sánh và giới hạn suy luận nhân quả",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.experiment"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "statistics-experimental-reasoning.review.01",
          "prompt": "Hai release mean latency bằng nhau nhưng p99 khác. Nên báo cáo gì?",
          "answer": "Phân bố/percentile, cỡ mẫu và điều kiện đo; mean che tail behavior.",
          "explanation": "Người dùng phần đuôi có thể chậm hơn dù trung bình không đổi.",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.variation"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.review.02",
          "prompt": "Mẫu lớn nhưng chỉ desktop users. Khoảng tin cậy hẹp sửa bias không?",
          "answer": "Không; cỡ mẫu không sửa selection/coverage bias.",
          "explanation": "Độ chính xác trong mẫu không bảo đảm mẫu đại diện tổng thể.",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.sampling"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.review.03",
          "prompt": "Conversion tăng sau launch nhưng không control group. Đã chứng minh nhân quả?",
          "answer": "Chưa; trend và yếu tố gây nhiễu còn có thể giải thích thay đổi.",
          "explanation": "So sánh trước-sau không tách feature effect khỏi thay đổi cùng thời điểm.",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.experiment"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.review.04",
          "prompt": "Đo 30 metric rồi chỉ công bố metric tốt nhất. Rủi ro gì?",
          "answer": "Multiple comparisons/selective reporting; định trước outcome chính và quy tắc dừng.",
          "explanation": "Thử nhiều giả thuyết làm tăng xác suất thấy kết quả tốt do ngẫu nhiên.",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.experiment"
          ]
        },
        {
          "id": "statistics-experimental-reasoning.review.05",
          "prompt": "Hai confidence interval chồng lấn có chứng minh không có effect không?",
          "answer": "Không; dùng phép so sánh trực tiếp phù hợp thiết kế và giả định dữ liệu.",
          "explanation": "Chồng lấn khoảng riêng không tương đương kiểm định chênh lệch.",
          "coreIdeaIds": [
            "statistics-experimental-reasoning.sampling"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tail latency và phân phối",
          "explanation": "Báo percentile cùng cỡ mẫu/điều kiện đo để nhận diện nhóm chậm.",
          "code": "p50=120ms  p95=340ms  p99=910ms  n=50000",
          "language": "text"
        },
        {
          "title": "Định trước outcome",
          "explanation": "Chốt metric chính, stopping rule và nhóm so sánh trước khi quan sát kết quả.",
          "code": "primary_metric = \"checkout_completed\"\ncontrol = randomized_holdout",
          "language": "text"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thống kê và tư duy thực nghiệm",
      "sourceIds": [
        "src.nist-stat",
        "enrich.statistics.distribution",
        "enrich.statistics.sampling",
        "enrich.statistics.interval",
        "enrich.statistics.hypotheses",
        "enrich.statistics.experiment"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Giải thích đánh đổi giữa linearizability và bảo đảm trả lời mọi request khi có network partition; chọn cách phản hồi lỗi hoặc dữ liệu có thể cũ theo invariant của từng thao tác."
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
          "explanation": "CAP nói trong lúc xảy ra network partition, một hệ thống phân tán phải đánh đổi giữa trả lời nhất quán theo mô hình đã chọn và luôn trả lời; consistency/availability ở đây có định nghĩa kỹ thuật cụ thể. Khi mạng bình thường, định lý không nói chỉ được chọn hai trong ba thuộc tính mọi lúc. Thiết kế cần nêu hành vi khi partition và loại dữ liệu/operation có thể stale hoặc bị từ chối.",
          "sourceIds": [
            "src.official.martin-fowler-microservices",
            "enrich.more.system.cap"
          ],
          "outcomeIds": [
            "sys-design.outcome.cap"
          ]
        },
        {
          "id": "sys.stateless-scalability",
          "title": "Stateless giảm phụ thuộc replica, capacity vẫn có bottleneck",
          "explanation": "Stateless service không giữ state phiên cần thiết chỉ trong memory của một replica, nên request có thể tới replica bất kỳ. Scale out thêm replica giúp capacity khi workload chia được, nhưng database lock/connection, cache, queue và downstream quota có thể trở thành bottleneck. Scale up tăng tài nguyên một máy với giới hạn phần cứng; scale out thêm node nhưng tăng coordination/observability. Session/data vẫn tồn tại ở store có policy consistency phù hợp. Dùng health check, capacity measurement và graceful drain; không hứa mở rộng vô hạn chỉ nhờ thêm máy.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "sys-design.outcome.scale-out"
          ]
        },
        {
          "id": "system-design-principles.idea.availability",
          "title": "Availability, SPOF và PACELC cần phạm vi rõ",
          "explanation": "High availability giảm downtime bằng redundancy và failover tại failure domain phù hợp; hai replica dùng cùng database đơn vẫn chia sẻ SPOF. Replication không thay backup và không tự xử lý schema/xóa sai. CAP xét consistency theo một bản ghi/operation và availability khi network partition; ngoài partition, PACELC nhắc trade-off latency với consistency. Eventual consistency cần định nghĩa độ stale, read-your-writes hoặc conflict resolution phù hợp từng thao tác, không áp cùng lựa chọn cho checkout và feed tin.",
          "sourceIds": [
            "src.official.martin-fowler-microservices",
            "enrich.more.system.pacelc",
            "enrich.more.system.reliability"
          ],
          "outcomeIds": [
            "sys-design.outcome.cap",
            "sys-design.outcome.scale-out"
          ]
        }
      ],
      "sourceIds": [
        "src.official.martin-fowler-microservices",
        "enrich.more.system.cap",
        "enrich.more.system.pacelc",
        "enrich.more.system.reliability"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.martin-fowler-microservices",
          "supports": "Ngữ cảnh phân rã dịch vụ, quyền sở hữu dữ liệu và tự động hóa vận hành. Định lý CAP/PACELC và giới hạn scaling tra các nguồn chuyên biệt bên dưới; thêm máy chủ không loại bỏ bottleneck.",
          "coreIdeaIds": [
            "sys.cap-tradeoff",
            "sys.stateless-scalability",
            "system-design-principles.idea.availability"
          ]
        },
        {
          "sourceId": "enrich.more.system.cap",
          "supports": "Phát biểu CAP và giới hạn của consistency/availability khi có network partition",
          "coreIdeaIds": [
            "sys.cap-tradeoff"
          ]
        },
        {
          "sourceId": "enrich.more.system.pacelc",
          "supports": "PACELC mô tả trade-off latency-consistency ngoài partition",
          "coreIdeaIds": [
            "system-design-principles.idea.availability"
          ]
        },
        {
          "sourceId": "enrich.more.system.reliability",
          "supports": "Độ tin cậy, miền lỗi, phục hồi và tính sẵn sàng trong vận hành.",
          "coreIdeaIds": [
            "system-design-principles.idea.availability"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "system-design-principles.review.01",
          "prompt": "Trong network partition, ghi balance bằng stale state hay từ chối?",
          "answer": "Chọn theo invariant và hậu quả; với balance thường từ chối ghi sai.",
          "explanation": "CAP mô tả trade-off khi partition; quyết định phụ thuộc ý nghĩa dữ liệu.",
          "coreIdeaIds": [
            "sys.cap-tradeoff"
          ]
        },
        {
          "id": "system-design-principles.review.02",
          "prompt": "Thêm API replicas nhưng DB bão hòa. Scale API có giải quyết không?",
          "answer": "Không nhất thiết; replica có thể tăng tải DB. Tìm bottleneck rồi xử lý đúng nơi.",
          "explanation": "Throughput bị giới hạn bởi thành phần nghẽn.",
          "coreIdeaIds": [
            "sys.stateless-scalability"
          ]
        },
        {
          "id": "system-design-principles.review.03",
          "prompt": "Chuyển session sang Redis có scale vô hạn không?",
          "answer": "Không; Redis có giới hạn capacity/availability và thành dependency chung.",
          "explanation": "Bỏ state khỏi replica có thể chuyển bottleneck chứ không xóa giới hạn.",
          "coreIdeaIds": [
            "sys.stateless-scalability"
          ]
        },
        {
          "id": "system-design-principles.review.04",
          "prompt": "CAP nói không thể có consistency và availability khi mạng khỏe không?",
          "answer": "Không; trade-off xét trong tình huống partition.",
          "explanation": "Không biến CAP thành quy tắc áp dụng bất kể điều kiện mạng.",
          "coreIdeaIds": [
            "sys.cap-tradeoff"
          ]
        },
        {
          "id": "system-design-principles.review.05",
          "prompt": "Khi nào eventual-consistent read model chấp nhận được?",
          "answer": "Khi độ trễ phù hợp use case; invariant quan trọng cần đường ghi rõ.",
          "explanation": "Chấp nhận stale chỉ khi nghiệp vụ chịu được khoảng trễ đó.",
          "coreIdeaIds": [
            "sys.cap-tradeoff"
          ]
        }
      ],
      "examples": [
        {
          "title": "Chọn stale hay reject theo invariant",
          "explanation": "Feed có thể chịu stale ngắn; số dư cần tránh ghi dựa trên snapshot cũ.",
          "code": "if (!versionMatches) return conflict();\nreturn applyDebit atomically;",
          "language": "text"
        },
        {
          "title": "Tìm bottleneck trước scale",
          "explanation": "Theo dõi connection pool, query latency và queue depth để chọn capacity change.",
          "code": "api_rps=1200\ndb_pool_wait_p95=480ms\nqueue_lag=low",
          "language": "text"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nguyên lý Thiết kế Hệ thống Phân tán: Khả năng Mở rộng, Sẵn sàng và Định lý CAP",
      "sourceIds": [
        "src.official.martin-fowler-microservices",
        "enrich.more.system.cap",
        "enrich.more.system.pacelc",
        "enrich.more.system.reliability"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "tailwind-utility-first",
    "title": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
    "summary": "Xây dựng giao diện nhất quán bằng utility classes, mobile-first breakpoints, dark mode và design tokens (@theme trong Tailwind v4 / tailwind.config ở v3).",
    "content": {
      "scope": "Tailwind CSS v3/v4, Utility-first, CSS cascade layers (`@layer utilities`), xử lý xung đột class (`tailwind-merge`), Responsive mobile-first variants (`sm`, `md`, `lg`), State variants (`hover`, `focus-visible`), Dark mode và Design Tokens (`@import \"tailwindcss\"; @theme` ở v4 và `tailwind.config.*` ở v3).",
      "inScope": [
        "Áp dụng utility classes cho spacing, typography, flexbox/grid và hiểu CSS cascade layers (`@layer`) cùng xử lý xung đột class",
        "Responsive mobile-first prefixes (`sm:`, `md:`, `lg:` theo `min-width`) và state variants (`hover:`, `focus-visible:`, `dark:`)",
        "Khai báo design tokens bằng `@theme` trong Tailwind v4 (và `tailwind.config.*` ở dự án v3) kèm static class mapping cho scanner"
      ],
      "outOfScope": [
        "Viết hàng ngàn dòng CSS tùy biến ghi đè `!important` hoặc xây hệ thống CSS-in-JS riêng."
      ],
      "outcomes": [
        {
          "id": "tailwind.outcome.utilities",
          "description": "Soạn UI bằng utility class được build phát hiện và sinh CSS cần dùng; kích thước bundle phụ thuộc source scan, cấu hình và plugin."
        },
        {
          "id": "tailwind.outcome.variants",
          "description": "Dùng breakpoint/state variants và semantic theme tokens để hỗ trợ layout responsive, dark mode và các trạng thái tương tác."
        }
      ],
      "coreIdeas": [
        {
          "id": "tw.utility-first",
          "title": "Utility-first xây dựng giao diện từ các khối nguyên tử thay vì các class trừu tượng",
          "explanation": "Tailwind ghép utility như `flex`, `gap-4`, `text-sm` ngay tại markup. Scanner chỉ sinh CSS cho tên class hoàn chỉnh xuất hiện trong mã nguồn, nên không ghép chuỗi động kiểu `bg-${color}-500` mà dùng bảng ánh xạ tĩnh đầy đủ. Hệ thống tuân theo mobile-first progression (`grid-cols-1` cho màn hình nhỏ, nâng dần ở `md:grid-cols-2`, `lg:grid-cols-3` theo `min-width`). Về CSS cascade, Tailwind đặt utilities trong `@layer utilities`: khi hai class cùng thuộc tính xuất hiện trên một phần tử (ví dụ `p-4 p-2` hoặc component nhận prop `className`), thứ tự khai báo trong stylesheet do build sinh ra — chứ không phải thứ tự trong chuỗi `className` — mới quyết định thắng thua; dùng `tailwind-merge` (hoặc variant props tách bạch) để loại bỏ xung đột có chủ đích.",
          "sourceIds": [
            "src.official.tailwindcss",
            "enrich.p4.tailwind.detection",
            "demo.tailwind.responsive"
          ],
          "outcomeIds": [
            "tailwind.outcome.utilities"
          ]
        },
        {
          "id": "tw.constraints-system",
          "title": "Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
          "explanation": "Trong Tailwind v4 (CSS-first), các token được khai báo trực tiếp trong file CSS bằng `@import \"tailwindcss\";` và `@theme { --color-surface: #ffffff; --color-foreground: #0f172a; }` để tự sinh utility tương ứng (`bg-surface`, `text-foreground`), khác với cách cấu hình JavaScript/TypeScript qua `tailwind.config.*` ở Tailwind v3. Về `dark:`, mặc định Tailwind dựa trên `prefers-color-scheme`, hoặc cấu hình theo class/attribute (v4 dùng `@custom-variant dark (&:where(.dark, .dark *));`, v3 dùng `darkMode: 'class'`). Dùng semantic tokens giúp đổi theme tập trung và vẫn phải kiểm tra contrast trên mọi trạng thái.",
          "sourceIds": [
            "src.official.tailwindcss",
            "enrich.p4.tailwind.detection",
            "demo.tailwind.theme",
            "demo.tailwind.responsive",
            "demo.tailwind.dark-mode"
          ],
          "outcomeIds": [
            "tailwind.outcome.variants"
          ]
        }
      ],
      "sourceIds": [
        "src.official.tailwindcss",
        "enrich.p4.tailwind.detection",
        "demo.tailwind.theme",
        "demo.tailwind.responsive",
        "demo.tailwind.dark-mode"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.tailwindcss",
          "supports": "Triết lý utility-first, CSS cascade layers và cấu hình Tailwind v3/v4",
          "coreIdeaIds": [
            "tw.utility-first",
            "tw.constraints-system"
          ]
        },
        {
          "sourceId": "enrich.p4.tailwind.detection",
          "supports": "Cơ chế static content scanning và quy tắc không nối chuỗi tên class động",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "sourceId": "demo.tailwind.theme",
          "supports": "Khai báo design tokens bằng @theme trong Tailwind CSS v4 (so với tailwind.config ở v3)",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "sourceId": "demo.tailwind.responsive",
          "supports": "Mobile-first breakpoints (sm, md, lg) và xây dựng lưới responsive",
          "coreIdeaIds": [
            "tw.utility-first",
            "tw.constraints-system"
          ]
        },
        {
          "sourceId": "demo.tailwind.dark-mode",
          "supports": "Chiến lược dark: theo prefers-color-scheme hoặc class/data attribute",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "tailwind-utility-first.review.01",
          "prompt": "Class ghép `bg-` với màu runtime biến mất trong production. Vì sao?",
          "answer": "Scanner không thấy class hoàn chỉnh; dùng mapping tĩnh hoặc safelist có kiểm soát.",
          "explanation": "Content scan nhận class có trong source, không suy ra chuỗi tạo runtime.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.review.02",
          "prompt": "Spacing và màu lặp ở nhiều trang. Abstraction nào đáng cân nhắc?",
          "answer": "Semantic token hoặc component nếu đó là quyết định thiết kế ổn định.",
          "explanation": "Tập trung giá trị giúp đổi theme; không cần abstraction chỉ vì class dài.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.review.03",
          "prompt": "Utility-first có bỏ nhu cầu hiểu CSS cascade không?",
          "answer": "Không; utility vẫn tham gia cascade/specificity với CSS tùy chỉnh.",
          "explanation": "Cách viết class không đổi quy tắc ưu tiên của trình duyệt.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.review.04",
          "prompt": "Text token thiếu contrast trong dark theme. Nên xử lý thế nào?",
          "answer": "Dùng semantic token theo theme rồi đo contrast ở từng trạng thái.",
          "explanation": "Token cần biểu đạt ý nghĩa để mỗi theme chọn màu dễ đọc.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.review.05",
          "prompt": "Khi nào tách component hữu ích hơn CSS abstraction?",
          "answer": "Khi markup/behavior được dùng lại và đổi cùng nhau, không chỉ vì class list dài.",
          "explanation": "Component gom contract và hành vi; cú pháp dài chưa chứng minh cần reuse.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.1",
          "prompt": "Component Button có sẵn `px-4 py-2` và nhận thêm prop `className=\"px-8\"`, nhưng nút vẫn giữ padding `px-4`. Vì sao và xử lý ra sao?",
          "answer": "Do CSS cascade quyết định theo thứ tự rule trong stylesheet chứ không theo thứ tự chuỗi trong HTML `className`; dùng `tailwind-merge` (hoặc API `variant`/`size` riêng) để loại bỏ class bị ghi đè.",
          "explanation": "Trong cùng `@layer utilities`, class nào xuất hiện sau trong file CSS sinh ra sẽ thắng nếu có cùng specificity; `tailwind-merge` hiểu nhóm thuộc tính Tailwind để giữ lại `px-8` và bỏ `px-4`.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.2",
          "prompt": "Dùng arbitrary hex khắp app có ảnh hưởng gì?",
          "answer": "Làm màu rời design tokens và khó đổi theme nhất quán.",
          "explanation": "Ưu tiên semantic tokens hiện hữu trước giá trị tùy ý.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.3",
          "prompt": "md:flex nghĩa chỉ flex ở màn hình mobile không?",
          "answer": "Không; breakpoint modifier thường áp min-width từ ngưỡng cấu hình.",
          "explanation": "Đọc theme/breakpoint project, không suy tên thiết bị.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.4",
          "prompt": "Class focus-visible giúp gì cho button?",
          "answer": "Hiển thị focus rõ cho keyboard theo cơ chế browser.",
          "explanation": "Không xóa outline mà thiếu thay thế truy cập được.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.5",
          "prompt": "Dark mode có thể chỉ đổi text nhưng giữ nền trắng không?",
          "answer": "Cần kiểm toàn bộ cặp nền/chữ và states theo tokens.",
          "explanation": "Đổi một thuộc tính không bảo đảm contrast hoặc identity theme.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.6",
          "prompt": "Utility nhiều có nên tạo wrapper cho từng div không?",
          "answer": "Không; chỉ trích component khi có vai trò/reuse thực.",
          "explanation": "Không đổi lớp abstraction chỉ vì class string dài.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.7",
          "prompt": "Spacing scale chung giúp gì?",
          "answer": "Giữ nhịp khoảng cách và các quyết định thiết kế nhất quán.",
          "explanation": "Token là constraint hữu ích, không bảo đảm layout đúng mọi viewport.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.8",
          "prompt": "hidden và sr-only có cùng tác động accessibility không?",
          "answer": "Không; hidden thường loại khỏi layout/tree, sr-only giữ nội dung cho screen reader.",
          "explanation": "Chọn theo mục đích thông tin, tránh nội dung focusable bị ẩn sai.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.9",
          "prompt": "overflow-x-auto đặt body có sửa root cause card tràn không?",
          "answer": "Không; có thể chỉ che lỗi container/intrinsic sizing.",
          "explanation": "Đặt scroll tại vùng code/table cần thiết và min-width đúng nơi.",
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.10",
          "prompt": "Copy class từ version khác có chắc tương thích không?",
          "answer": "Không; đối chiếu version/config và migration docs.",
          "explanation": "Tên utility/theme API có thể thay, cần build và kiểm rendering.",
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.11",
          "prompt": "Trong Tailwind CSS v4, cách chuẩn để khai báo semantic token `--color-brand` sao cho tự sinh utility `bg-brand`, `text-brand` là gì?",
          "answer": "Khai báo trong block `@theme { --color-brand: ...; }` ngay trong file CSS sau `@import \"tailwindcss\";`.",
          "explanation": "Tailwind v4 chuyển sang cấu hình CSS-first qua `@theme`, thay thế phần lớn nhu cầu viết `theme.extend` trong `tailwind.config.js` ở v3.",
          "options": [
            "Tạo file `tailwind.config.js` là cách duy nhất trong v4",
            "Dùng `@import \"tailwindcss\";` kèm `@theme { --color-brand: #2563eb; }` trong CSS",
            "Viết trực tiếp CSS inline `style={{ '--color-brand': ... }}` để sinh utility class",
            "Dùng `!important` trên class `.brand`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.12",
          "prompt": "Phần tử có `class=\"p-3 md:p-6 lg:p-8\"`. Theo cơ chế mobile-first của Tailwind, ở màn hình rộng `375px` giá trị padding áp dụng là gì?",
          "answer": "`p-3` (0.75rem), vì class không có tiền tố áp dụng cho mọi kích thước và chỉ bị ghi đè khi đạt ngưỡng `min-width` của `md:` trở lên.",
          "explanation": "Không nên dùng `sm:` cho mobile; `sm:` áp dụng từ `min-width: 40rem` (640px) trở lên.",
          "options": [
            "Không có padding nào vì thiếu `xs:p-3`",
            "`p-3`, sau đó `md:p-6` ghi đè từ ngưỡng `md` và `lg:p-8` ghi đè từ ngưỡng `lg`",
            "`p-8`, vì `lg:p-8` đứng cuối chuỗi",
            "Chỉ áp dụng `md:p-6`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.13",
          "prompt": "Đoạn JSX `className={\\`text-${tone}-700 bg-${tone}-100\\`}` chạy tốt ở dev nếu tình cờ có chỗ khác dùng, nhưng mất style khi đổi màu mới. Cách sửa chuẩn là gì?",
          "answer": "Tạo bảng ánh xạ tĩnh với tên class viết đầy đủ (ví dụ `{ ok: 'bg-emerald-100 text-emerald-800', warn: 'bg-amber-100 text-amber-800' }`).",
          "explanation": "Scanner phân tích mã nguồn tĩnh theo token hoàn chỉnh nên không tự suy diễn kết quả nội suy chuỗi runtime.",
          "options": [
            "Giữ nguyên nội suy chuỗi và thêm `console.log(className)`",
            "Ánh xạ trạng thái sang object chứa chuỗi utility viết đầy đủ nguyên vẹn",
            "Chuyển sang nối chuỗi bằng `+` thay vì template literal",
            "Xóa `@import \"tailwindcss\";`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tw.utility-first"
          ]
        },
        {
          "id": "tailwind-utility-first.demo.review.14",
          "prompt": "Trong Tailwind v4, nếu muốn `dark:` kích hoạt theo class `.dark` gắn trên `<html>` (nút gạt thủ công) thay vì chỉ theo `prefers-color-scheme` của hệ điều hành, cần khai báo chỉ thị CSS nào?",
          "answer": "`@custom-variant dark (&:where(.dark, .dark *));`.",
          "explanation": "Ở Tailwind v3 dùng `darkMode: 'class'` trong `tailwind.config.*`; ở Tailwind v4 cấu hình ngay trong CSS bằng `@custom-variant`.",
          "options": [
            "`@theme dark { ... }`",
            "`@custom-variant dark (&:where(.dark, .dark *));`",
            "`@layer dark { .dark {} }`",
            "`@media (dark-mode: true)`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tw.constraints-system"
          ]
        }
      ],
      "examples": [
        {
          "title": "Responsive layout và @theme tokens (Tailwind v4)",
          "explanation": "Khai báo semantic tokens trong `@theme` để sinh `bg-surface` / `text-foreground`; grid chuyển từ 1 cột (mobile) sang 2 cột từ breakpoint `md:` và hỗ trợ `dark:`.",
          "code": "/* styles.css (Tailwind v4) */\n@import \"tailwindcss\";\n@theme {\n  --color-surface: #ffffff;\n  --color-foreground: #0f172a;\n}\n\n<!-- markup -->\n<main class=\"grid grid-cols-1 gap-4 md:grid-cols-2 bg-surface text-foreground dark:bg-slate-950 dark:text-slate-100\">\n  <section class=\"rounded-lg border border-slate-200 p-4 dark:border-slate-800\">Nội dung</section>\n</main>",
          "language": "html"
        },
        {
          "title": "Mapping class động tĩnh",
          "explanation": "Scanner thấy từng class hoàn chỉnh; tránh ghép tên class từ chuỗi runtime không nằm trong source.",
          "code": "const tone = { success: 'bg-green-600', danger: 'bg-red-600' } as const\nconst className = tone[result]",
          "language": "typescript"
        },
        {
          "title": "Map trạng thái sang classes hoàn chỉnh",
          "explanation": "Badge trạng thái dùng `bg-${status}-500` nên build thiếu CSS. Yêu cầu: map state hữu hạn sang các utility palette chuẩn viết đầy đủ (kèm biến thể `dark:`) để chạy trực tiếp trong dự án Tailwind mà không phụ thuộc token tùy chỉnh chưa định nghĩa.",
          "language": "tsx",
          "code": "type BadgeState = \"ready\" | \"waiting\";\n\nconst variants: Record<BadgeState, string> = {\n  ready: \"bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200\",\n  waiting: \"bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200\",\n};\n\nexport function StatusBadge({ state }: { state: BadgeState }) {\n  const classes = Object.hasOwn(variants, state) ? variants[state] : variants.waiting;\n  return (\n    <span className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${classes}`}>\n      {state === \"ready\" ? \"Sẵn sàng\" : \"Đang chờ\"}\n    </span>\n  );\n}",
          "expectedResult": "Scanner phát hiện đủ mọi utility class trong `variants`; state lạ fallback an toàn sang `waiting`. Vẫn cần build và kiểm contrast thực tế ở cả light và dark mode."
        }
      ],
      "practice": [
        {
          "id": "tailwind-utility-first.demo.practice",
          "title": "Thực hành: Xây dựng lưới CourseCard responsive với @theme tokens và static lookup map",
          "instructions": "1) Tạo file CSS Tailwind v4 khai báo `@import \"tailwindcss\";` cùng `@theme` định nghĩa tối thiểu `--color-surface`, `--color-brand` và `--color-ink`, kèm `@custom-variant dark (&:where(.dark, .dark *));`. 2) Xây dựng component `CourseCard` trong lưới `grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3`, hỗ trợ `dark:`, dùng `focus-visible:ring-2` cho nút hành động và nhận `className` tùy chọn được gộp qua `tailwind-merge` (`twMerge`). 3) Dùng bảng ánh xạ tĩnh `Record<'published' | 'draft' | 'archived', string>` chứa tên class hoàn chỉnh cho badge trạng thái (không nội suy chuỗi động) và xác minh qua build thực tế rằng toàn bộ utility xuất hiện trong CSS đầu ra.",
          "sourceIds": [
            "src.official.tailwindcss",
            "enrich.p4.tailwind.detection",
            "demo.tailwind.theme",
            "demo.tailwind.responsive",
            "demo.tailwind.dark-mode"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
      "sourceIds": [
        "src.official.tailwindcss",
        "enrich.p4.tailwind.detection",
        "demo.tailwind.theme",
        "demo.tailwind.responsive",
        "demo.tailwind.dark-mode"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; practical enrichment independently authored 2026-12-04",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "terraform-hcl-state",
    "title": "Hạ tầng dưới dạng mã với Terraform: Ngôn ngữ HCL và State Management",
    "summary": "Khởi tạo và quản lý hạ tầng đám mây khai báo bằng HCL (`resource`, `variable`, `output`, `for_each`, `depends_on`, `moved`), hiểu `terraform.tfstate` và native S3 state locking (`use_lockfile = true`).",
    "content": {
      "scope": "Terraform, HCL syntax (`resource`, `variable`, `output`, `for_each`, `depends_on`, `moved`), providers, chu trình `init`/`plan`/`apply`/`destroy`, và remote state S3 với native state locking (`use_lockfile = true` từ Terraform 1.10+; `dynamodb_table` đã deprecated).",
      "inScope": [
        "Khai báo tài nguyên hạ tầng bằng HCL (`resource`, `variable`, `output`, `for_each`, `depends_on`)",
        "Chu trình `terraform fmt`, `validate`, `init`, `plan`, `apply`, `destroy` và refactor địa chỉ bằng block `moved {}`",
        "Lưu trữ remote state trên S3 với native locking (`use_lockfile = true`, Terraform 1.10+; lưu ý `dynamodb_table` đã deprecated)",
        "Xử lý drift hạ tầng giữa mã nguồn, tệp state và thực tế trên cloud"
      ],
      "outOfScope": [
        "Viết custom Terraform Provider bằng Go; kiến trúc child modules tái sử dụng và chiến lược tách nhiều môi trường bằng workspaces/directory được trình bày ở mục terraform-modules-workspaces."
      ],
      "outcomes": [
        {
          "id": "terraform.outcome.plan-apply",
          "description": "Dùng `terraform plan` để xem đề xuất thay đổi tại thời điểm refresh; review drift, thay đổi phá hủy và dữ liệu trước apply."
        },
        {
          "id": "terraform.outcome.state",
          "description": "Cấu hình state backend/locking có hỗ trợ để tránh thao tác state đồng thời; tách quyền truy cập và môi trường bằng boundary phù hợp."
        }
      ],
      "coreIdeas": [
        {
          "id": "tf.declarative-iac",
          "title": "Terraform mô tả trạng thái mong muốn (desired state), không phải các bước thực hiện mệnh lệnh",
          "explanation": "Terraform so desired configuration trong HCL với state và provider refresh để tạo plan. Phụ thuộc giữa các resource phần lớn được suy ra tự động qua biểu thức tham chiếu thuộc tính; chỉ dùng `depends_on` khi có phụ thuộc ngầm ngoài tham chiếu trực tiếp (như IAM policy phải có hiệu lực trước khi chạy tài nguyên phụ thuộc). Dùng `for_each` với `map`/`set` ổn định theo key thay cho `count` khi tạo nhiều bản sao để việc xóa một phần tử ở giữa không làm dịch index và recreate hàng loạt. Khi đổi tên resource address hoặc chuyển vào `for_each`/module, khai báo block `moved { from = ... to = ... }` để Terraform cập nhật state mà không destroy/recreate tài nguyên. Với thay đổi phá hủy (`-/+`), luôn kiểm tra saved plan và backup trước khi apply.",
          "sourceIds": [
            "src.official.terraform",
            "src.terraform",
            "demo.terraform.resources-syntax",
            "demo.terraform.refactoring"
          ],
          "outcomeIds": [
            "terraform.outcome.plan-apply"
          ]
        },
        {
          "id": "tf.state-single-source-truth",
          "title": "Tệp state là bản đồ liên kết giữa mã nguồn Terraform và tài nguyên thực trên đám mây",
          "explanation": "State ánh xạ resource address với ID thực trên provider và có thể lưu cả giá trị nhạy cảm ở dạng plain text trong JSON (nên không commit state lên Git và không coi `sensitive = true` trên variable/output là mã hóa state). Với S3 remote backend, bật `encrypt = true`, S3 Bucket Versioning, phân quyền IAM tối thiểu và dùng native S3 locking `use_lockfile = true` (được hỗ trợ từ Terraform 1.10+ thông qua tệp `.tflock` dùng conditional write trên S3, trong khi `dynamodb_table` đã deprecated). State lock chỉ tuần tự hóa thao tác state, không tự cô lập IAM account hay thay thế tách riêng backend key/account giữa staging và production.",
          "sourceIds": [
            "src.official.terraform",
            "src.terraform",
            "enrich.p4.terraform.state",
            "demo.terraform.backend-s3"
          ],
          "outcomeIds": [
            "terraform.outcome.state"
          ]
        }
      ],
      "sourceIds": [
        "src.official.terraform",
        "src.terraform",
        "enrich.p4.terraform.state",
        "demo.terraform.resources-syntax",
        "demo.terraform.backend-s3",
        "demo.terraform.refactoring"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.terraform",
          "supports": "Tổng quan HCL, chu trình init/plan/apply và ranh giới cấu hình với state",
          "coreIdeaIds": [
            "tf.declarative-iac",
            "tf.state-single-source-truth"
          ]
        },
        {
          "sourceId": "src.terraform",
          "supports": "Tài liệu ngôn ngữ Terraform về biểu thức, desired state và quản lý state",
          "coreIdeaIds": [
            "tf.declarative-iac",
            "tf.state-single-source-truth"
          ]
        },
        {
          "sourceId": "enrich.p4.terraform.state",
          "supports": "Vai trò của state, lưu ý dữ liệu nhạy cảm trong state và drift",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "sourceId": "demo.terraform.resources-syntax",
          "supports": "Cú pháp resource, variable, output, depends_on, for_each và lifecycle trong HCL",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "sourceId": "demo.terraform.backend-s3",
          "supports": "Cấu hình S3 backend với use_lockfile = true (Terraform 1.10+), deprecation của dynamodb_table và phân quyền",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "sourceId": "demo.terraform.refactoring",
          "supports": "Dùng block moved {} để refactor địa chỉ resource hoặc for_each mà không phá hủy tài nguyên",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "terraform-hcl-state.review.01",
          "prompt": "Plan đề xuất thay production database. Trước apply cần kiểm tra gì?",
          "answer": "Ảnh hưởng phá hủy/mất data, backup và phục hồi; không apply mù.",
          "explanation": "Plan mô tả thay đổi dự kiến chứ không chứng minh replace an toàn.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.review.02",
          "prompt": "Cloud resource còn nhưng Terraform state mất. Có nên apply ngay?",
          "answer": "Không; đối soát/import resource để tránh tạo trùng hoặc phá hủy.",
          "explanation": "Cấu hình không biết object đang tồn tại nếu state mapping mất.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.review.03",
          "prompt": "Hai kỹ sư deploy cùng backend. State lock bảo vệ gì?",
          "answer": "Tuần tự hóa thao tác state; không thay review plan hay kiểm soát quyền.",
          "explanation": "Lock tránh ghi đè state nhưng không xác nhận thay đổi đúng.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.review.04",
          "prompt": "Remote backend có đủ bảo vệ secret trong state không?",
          "answer": "Chưa; cần thêm encryption, IAM và kiểm soát saved plan/log.",
          "explanation": "Backend từ xa không tự cấu hình mọi lớp truy cập artifact.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.review.05",
          "prompt": "Cloud bị đổi thủ công lệch config. Bước an toàn đầu tiên?",
          "answer": "Chạy plan đã refresh, hiểu drift rồi reconcile có chủ đích.",
          "explanation": "Plan cho thấy hậu quả dự định trước khi Terraform sửa resource.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.1",
          "prompt": "terraform plan có tự apply resources không?",
          "answer": "Không; plan mô tả hành động dự kiến.",
          "explanation": "Apply vẫn cần quyền và kiểm target/freshness theo policy.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.2",
          "prompt": "State lưu gì ngoài tên resources?",
          "answer": "Mapping identity và attributes có thể nhạy cảm.",
          "explanation": "Không publish state hoặc output secret chỉ vì variable đánh sensitive.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.3",
          "prompt": "Từ Terraform 1.10+, khi cấu hình `backend \"s3\"`, vì sao nên dùng `use_lockfile = true` thay cho `dynamodb_table`?",
          "answer": "Vì S3 backend đã hỗ trợ native state locking trực tiếp trên S3 bằng conditional writes (`use_lockfile = true`), không cần tạo và vận hành bảng DynamoDB riêng (thuộc tính `dynamodb_table` đã bị deprecated).",
          "explanation": "Giảm hạ tầng phụ thuộc ngoài S3 trong khi vẫn đảm bảo tuần tự hóa khóa state; vẫn cần bật S3 Versioning và quyền IAM phù hợp trên bucket.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.4",
          "prompt": "Resource hiển thị -/+ trong plan cần chú ý gì?",
          "answer": "Có thể là replacement gồm destroy/create.",
          "explanation": "Kiểm dữ liệu/dependencies và lifecycle trước khi cho phép.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.5",
          "prompt": "State lock có phải DB transaction bao mọi cloud effect không?",
          "answer": "Không; provider operations ngoài state backend.",
          "explanation": "Partial apply có thể cần reconcile, không giả rollback tự động.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.6",
          "prompt": "depends_on thay thế mọi reference dependency không?",
          "answer": "Không; references thường tạo dependency; explicit chỉ cho dependency ẩn có lý do.",
          "explanation": "Thêm quá rộng làm plan serial hoặc data unknown không cần thiết.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.7",
          "prompt": "Sửa state JSON bằng tay để plan đẹp hơn có an toàn không?",
          "answer": "Không; dùng công cụ owner phù hợp, backup và review scope.",
          "explanation": "Sai mapping có thể gây destroy/recreate nhầm tài nguyên.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.8",
          "prompt": "Đổi for_each key có giữ nguyên identity resource không?",
          "answer": "Không tự động; cần moved/import mapping khi phù hợp.",
          "explanation": "Key tham gia địa chỉ resource trong state.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.9",
          "prompt": "Mark output sensitive có mã hóa state không?",
          "answer": "Không; chủ yếu kiểm hiển thị output.",
          "explanation": "Backend vẫn cần access control/encryption/retention.",
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.10",
          "prompt": "Provider version không pin gây gì?",
          "answer": "Plan/behavior có thể đổi khi nâng dependency.",
          "explanation": "Lock và constraints phù hợp giúp tái lập; vẫn kiểm provider updates.",
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.11",
          "prompt": "Từ Terraform 1.10+, cấu hình nào bật native S3 state locking ngay trong `backend \"s3\"` mà không cần DynamoDB?",
          "answer": "`use_lockfile = true`.",
          "explanation": "Terraform dùng S3 conditional writes tạo lockfile `.tflock` bên cạnh file state; thuộc tính `dynamodb_table` đã được đánh dấu deprecated.",
          "options": [
            "`dynamodb_lock = true`",
            "`use_lockfile = true`",
            "`enable_s3_mutex = true`",
            "`state_lock = \"native\"`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.12",
          "prompt": "Khi quản lý danh sách bucket `[\"logs\", \"assets\", \"backups\"]`, vì sao `for_each = toset(var.buckets)` an toàn hơn `count = length(var.buckets)` nếu sau này bạn xóa `\"logs\"` ở đầu danh sách?",
          "answer": "Với `for_each`, địa chỉ resource gắn với key chuỗi (`[\"assets\"]`, `[\"backups\"]`) nên chỉ `[\"logs\"]` bị xóa; còn `count` đánh index `[0]`, `[1]`, `[2]` làm các phần tử sau bị dịch index và có thể bị destroy/recreate.",
          "explanation": "`for_each` giữ định danh tài nguyên ổn định theo map key hoặc set value.",
          "options": [
            "`for_each` không lưu tài nguyên vào `terraform.tfstate`",
            "`for_each` định danh theo key ổn định nên không làm dịch index các phần tử còn lại",
            "`count` chỉ tạo được tối đa 2 resource",
            "`for_each` tự động bỏ qua `terraform plan`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.13",
          "prompt": "Khi muốn đổi tên một resource từ `aws_s3_bucket.app_data` sang `aws_s3_bucket.course_assets` trong mã HCL mà KHÔNG làm Terraform xóa bucket cũ và tạo mới, bạn nên thêm block nào vào code?",
          "answer": "`moved { from = aws_s3_bucket.app_data  to = aws_s3_bucket.course_assets }`.",
          "explanation": "Block `moved {}` khai báo việc đổi địa chỉ ngay trong code HCL để kiểm duyệt qua PR và chạy an toàn trong `plan`/`apply` tiếp theo.",
          "options": [
            "`lifecycle { prevent_destroy = false }`",
            "`moved { from = aws_s3_bucket.app_data  to = aws_s3_bucket.course_assets }`",
            "`depends_on = [aws_s3_bucket.app_data]`",
            "`terraform destroy -target=aws_s3_bucket.app_data`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tf.declarative-iac"
          ]
        },
        {
          "id": "terraform-hcl-state.demo.review.14",
          "prompt": "Hạn chế quan trọng của `terraform workspace` khi dùng để phân tách `staging` và `production` là gì?",
          "answer": "`terraform workspace` chỉ tách tệp state trong cùng một backend, không tự tách AWS account, IAM credentials hay cấu hình bảo mật giữa staging và production.",
          "explanation": "Môi trường production thường cần tách backend/bucket riêng, role IAM riêng và tài khoản riêng thay vì chỉ đổi tên workspace.",
          "options": [
            "Workspace không hỗ trợ `terraform plan`",
            "Workspace chỉ tách file state trên cùng backend, không tự cô lập IAM credentials hay cloud account",
            "Workspace tự động mã hóa mọi secret thành KMS key riêng",
            "Workspace chỉ dùng được với local backend"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "tf.state-single-source-truth"
          ]
        }
      ],
      "examples": [
        {
          "title": "Review plan có thay đổi phá hủy",
          "explanation": "Nếu plan đề xuất replace database, dừng để xác minh address, nguyên nhân diff, backup và khôi phục trước khi apply.",
          "code": "terraform plan -out=review.tfplan\nterraform show review.tfplan",
          "language": "shell"
        },
        {
          "title": "Tách môi trường, state backend và quyền truy cập",
          "explanation": "`terraform workspace` chỉ đổi khóa state trên cùng một backend chứ không tự tách IAM credentials hay AWS account; với môi trường nhạy cảm (như production), ưu tiên cấu hình backend riêng (`-backend-config`), credentials và IAM role độc lập.",
          "code": "terraform init -reconfigure -backend-config=env/staging.s3.tfbackend\nterraform plan -var-file=env/staging.tfvars",
          "language": "shell"
        },
        {
          "title": "Cấu hình HCL hoàn chỉnh với S3 use_lockfile, for_each và block moved",
          "explanation": "Minh họa cấu hình HCL chuẩn dùng S3 backend với native locking (`use_lockfile = true`, Terraform 1.10+), `variable`, `resource` dùng `for_each`, `output` và block `moved {}` để refactor tên resource mà không destroy tài nguyên.",
          "language": "hcl",
          "code": "terraform {\n  required_version = \">= 1.10\"\n  backend \"s3\" {\n    bucket       = \"nexedu-tfstate-dev\"\n    key          = \"network/terraform.tfstate\"\n    region       = \"ap-southeast-1\"\n    encrypt      = true\n    use_lockfile = true\n  }\n}\n\nvariable \"bucket_names\" {\n  type    = set(string)\n  default = [\"assets\", \"logs\"]\n}\n\nresource \"aws_s3_bucket\" \"storage\" {\n  for_each = var.bucket_names\n  bucket   = \"nexedu-${each.key}-dev\"\n}\n\nmoved {\n  from = aws_s3_bucket.legacy_assets\n  to   = aws_s3_bucket.storage[\"assets\"]\n}\n\noutput \"bucket_arns\" {\n  value = { for k, b in aws_s3_bucket.storage : k => b.arn }\n}",
          "expectedResult": "`terraform fmt -check` và `terraform validate` hợp lệ; khi chạy `terraform plan` (trên state đã có `aws_s3_bucket.legacy_assets`), Terraform báo di chuyển (`moved`) sang `aws_s3_bucket.storage[\"assets\"]` thay vì destroy/create mới."
        }
      ],
      "practice": [
        {
          "id": "terraform-hcl-state.demo.practice",
          "title": "Thực hành: Viết HCL hoàn chỉnh, kiểm tra fmt/validate và refactor bằng moved {}",
          "instructions": "Tạo một thư mục HCL độc lập (chạy cục bộ không cần gọi cloud apply thật hoặc dùng `terraform init -backend=false`): 1) Khai báo `terraform { required_version = \">= 1.10\" backend \"s3\" { ... encrypt = true  use_lockfile = true } }` (không dùng `dynamodb_table` đã deprecated). 2) Khai báo `variable` có `validation` cho danh sách dịch vụ (`set(string)`), `resource` dùng `for_each` và `depends_on` cho một tài nguyên phụ thuộc ngầm, cùng `output` trả về map tên/ID. 3) Thêm block `moved {}` mô phỏng đổi tên resource address sang `for_each[\"key\"]`. 4) Chạy `terraform fmt -check` và `terraform validate` để xác nhận cú pháp hợp lệ, đồng thời kiểm tra `.gitignore` không bao giờ commit `*.tfstate` hoặc `*.tfplan`.",
          "sourceIds": [
            "src.official.terraform",
            "src.terraform",
            "enrich.p4.terraform.state",
            "demo.terraform.resources-syntax",
            "demo.terraform.backend-s3",
            "demo.terraform.refactoring"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hạ tầng dưới dạng mã với Terraform: Ngôn ngữ HCL và State Management",
      "sourceIds": [
        "src.official.terraform",
        "src.terraform",
        "enrich.p4.terraform.state",
        "demo.terraform.resources-syntax",
        "demo.terraform.backend-s3",
        "demo.terraform.refactoring"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; practical enrichment independently authored 2026-12-04",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Tách state context theo môi trường và cấu hình backend locking nếu được hỗ trợ; không xem workspace là cô lập account/credential."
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
          "explanation": "State ghi mapping giữa Terraform address và object provider, có thể chứa dữ liệu nhạy cảm nên cần backend access control/encryption/versioning. Workspace tạo state context khác trong cùng cấu hình/backend; nó không tự tách cloud account, IAM, credentials hay quyền blast radius. Backend locking chỉ hoạt động theo capability/cấu hình backend. Với ranh giới production mạnh, dùng backend/account/credentials tách riêng thay vì chỉ dựa vào workspace.",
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
          "title": "Composable network module",
          "explanation": "Module mạng nhận dải subnet và tag làm input rồi trả về ID của subnet. Module sử dụng phụ thuộc vào output thay vì địa chỉ resource nội bộ của module.",
          "code": "module \"network\" {\n  source = \"../modules/network\"\n  cidr_block = var.cidr_block\n  subnet_count = 3\n}\n\nmodule \"service\" {\n  source = \"../modules/service\"\n  subnet_ids = module.network.subnet_ids\n}",
          "language": "hcl"
        },
        {
          "title": "Separate production state boundary",
          "explanation": "Dùng backend key và danh tính đám mây riêng cho production. Workspace tách state context nhưng không tự cô lập quyền của account hoặc credential.",
          "code": "terraform {\n  backend \"s3\" {\n    bucket = \"nexedu-tfstate\"\n    key = \"production/network.tfstate\"\n    dynamodb_table = \"terraform-locks\"\n    encrypt = true\n  }\n}",
          "language": "hcl"
        }
      ],
      "reviewQuestions": [
        {
          "id": "terraform-modules-workspaces.review.01",
          "prompt": "Module có nhiều flag không liên quan. Vấn đề thiết kế nào?",
          "answer": "Interface trộn trách nhiệm; chia theo resource và contract mạch lạc.",
          "explanation": "Module dùng lại tốt khi có mục đích rõ, không chỉ gom config.",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.modules"
          ]
        },
        {
          "id": "terraform-modules-workspaces.review.02",
          "prompt": "Hai workspace dùng chung backend key. Điều gì có thể xảy ra?",
          "answer": "Hai môi trường cùng chạm một state; tách key/backend theo môi trường.",
          "explanation": "Workspace không cô lập state nếu backend vẫn dùng cùng key.",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.state"
          ]
        },
        {
          "id": "terraform-modules-workspaces.review.03",
          "prompt": "Terraform workspace có cô lập IAM account không?",
          "answer": "Không; nó tách ngữ cảnh state, account/credential cần ranh giới riêng.",
          "explanation": "Tách state không đồng nghĩa tách quyền và tài nguyên cloud.",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.state"
          ]
        },
        {
          "id": "terraform-modules-workspaces.review.04",
          "prompt": "State lock còn sau crash. Trước force-unlock xác minh gì?",
          "answer": "Không có apply đang chạy và đã nhận diện tác vụ giữ lock.",
          "explanation": "Mở khóa khi writer hoạt động có thể cho hai thao tác cùng sửa state.",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.state"
          ]
        },
        {
          "id": "terraform-modules-workspaces.review.05",
          "prompt": "Module change đề nghị replace resource. Review gồm gì?",
          "answer": "State address/move, phạm vi replace, retention data và migration plan.",
          "explanation": "Địa chỉ/lifecycle đổi có thể khiến resource bị tạo lại.",
          "coreIdeaIds": [
            "terraform-modules-workspaces.idea.modules"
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
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Terraform Modules, State Management & Workspaces",
      "sourceIds": [
        "src.official.terraform"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "TDD lặp red–green–refactor ở phạm vi nhỏ: viết test cho behavior observable và xác nhận nó fail vì thiếu behavior, cài đặt tối thiểu để pass, rồi cải thiện cấu trúc. Test đầu tiên cũng phơi bày API khó dùng trước khi nhiều code phụ thuộc vào nó. Ví dụ: test yêu cầu `placeOrder` từ chối tồn kho âm; sau khi thấy lỗi đúng, thêm validation rồi refactor mà giữ contract. Không cần viết toàn bộ suite trước implementation.",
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
          "explanation": "Stub trả kết quả điều khiển được, fake có implementation đơn giản, spy ghi nhận tương tác, mock đặt expectation. Dùng double ở boundary cần cô lập; giữ integration/contract test để xác nhận adapter thật. Assertion về interaction phù hợp khi side effect là contract (ví dụ charge đúng một lần), còn assertion private call thường khóa test vào chi tiết cài đặt.",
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
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "test-driven-development.review.01",
          "prompt": "Regression test pass trước khi sửa bug. Cần kiểm tra gì?",
          "answer": "Test tái hiện behavior thiếu và fail vì đúng nguyên nhân trước fix.",
          "explanation": "Test luôn xanh chưa chứng minh bắt được lỗi vừa báo.",
          "coreIdeaIds": [
            "test.tdd-design-tool"
          ]
        },
        {
          "id": "test-driven-development.review.02",
          "prompt": "Test đã fail đúng symptom. Bước tiếp theo?",
          "answer": "Sửa tối thiểu để test xanh, rồi refactor trong khi giữ test xanh.",
          "explanation": "Chu kỳ ngắn gắn test với thay đổi và bảo vệ behavior.",
          "coreIdeaIds": [
            "test.tdd-design-tool"
          ]
        },
        {
          "id": "test-driven-development.review.03",
          "prompt": "Assertion gọi private helper dễ vỡ vì sao?",
          "answer": "Nó gắn test vào cấu trúc nội bộ thay vì kết quả quan sát được.",
          "explanation": "Refactor có thể đổi cài đặt mà giữ contract người dùng.",
          "coreIdeaIds": [
            "test.tdd-design-tool"
          ]
        },
        {
          "id": "test-driven-development.review.04",
          "prompt": "TDD có nghĩa viết mọi test trước mọi implementation không?",
          "answer": "Không; lặp bước nhỏ theo behavior: red, green, refactor.",
          "explanation": "Vòng ngắn phản hồi nhanh và hạn chế giả định chưa kiểm chứng.",
          "coreIdeaIds": [
            "test.tdd-design-tool"
          ]
        },
        {
          "id": "test-driven-development.review.05",
          "prompt": "Khi nào interaction assertion có giá trị hơn output assertion?",
          "answer": "Khi interaction là contract, ví dụ chỉ charge payment một lần.",
          "explanation": "Output đúng có thể che side effect quan trọng bị lặp.",
          "coreIdeaIds": [
            "test.mocks-vs-stubs"
          ]
        }
      ],
      "examples": [
        {
          "title": "Red–green–refactor cho tồn kho",
          "explanation": "Test fail trước khi validation tồn tại; sau đó thêm behavior tối thiểu rồi giữ test xanh khi refactor.",
          "code": "it('rejects an order larger than stock', () => {\n  expect(() => placeOrder({ stock: 2, quantity: 3 })).toThrow(InsufficientStock)\n})",
          "language": "typescript"
        },
        {
          "title": "Stub boundary, tích hợp adapter thật",
          "explanation": "Stub điều khiển lỗi provider trong unit test; integration test riêng xác nhận mapping request/response của adapter.",
          "code": "const gateway = { charge: async () => ({ status: 'declined' }) }\nawait checkout(gateway, order)",
          "language": "typescript"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Phát triển hướng kiểm thử (TDD) và Các kỹ thuật Test Doubles",
      "sourceIds": [
        "src.official.istqb"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "typescript-fundamentals",
    "title": "Nền tảng TypeScript",
    "summary": "Dùng hệ kiểu structural, discriminated union/narrowing, generic và strict TSConfig của TypeScript để mô hình hóa hợp đồng hàm/module, đồng thời xác thực dữ liệu runtime từ nguồn `unknown`.",
    "content": {
      "scope": "Nền tảng thực hành cho ứng dụng TypeScript: suy luận kiểu, object structural (`readonly`), union và narrowing (`never`), generic, module (`import type`/`export type`), cờ `strict` trong `tsconfig.json` và xác thực dữ liệu runtime.",
      "inScope": [
        "Type inference, object structural (`readonly`), `satisfies`, `noUncheckedIndexedAccess`",
        "Union, narrowing, exhaustive check với `never`, hàm và generic",
        "Ranh giới module (`import type`/`export type`), `tsconfig` (`strict`) và xác thực dữ liệu runtime từ `unknown`"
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
          "explanation": "TypeScript kiểm tra các thành viên tương thích của giá trị (structural typing) thay vì bắt buộc trùng tên type. Inference suy kiểu từ biểu thức, còn toán tử `satisfies` kiểm tra biểu thức khớp hợp đồng mà vẫn giữ nguyên kiểu cụ thể đã suy luận. Dùng `readonly` (như `readonly T[]`) để ngăn mutation ngoài ý muốn lúc biên dịch, lưu ý đây là kiểm tra tĩnh chứ không deep-freeze lúc chạy.",
          "sourceIds": [
            "src.typescript",
            "src.official.typescript",
            "src.learn.ts-everyday",
            "demo.ts.objects"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.1"
          ]
        },
        {
          "id": "ts.unions",
          "title": "Union và narrowing",
          "explanation": "Discriminated union mô tả một trong nhiều biến thể hữu hạn qua thuộc tính tag (như `kind` hoặc `ok`). Kiểm tra tag, `typeof`, `in` giúp control-flow narrowing thu hẹp kiểu trước khi đọc field riêng; kết hợp hàm `assertNever(x: never): never` trong nhánh `default` để compiler báo lỗi ngay khi thêm biến thể mới mà quên xử lý.",
          "sourceIds": [
            "src.typescript",
            "src.official.typescript",
            "src.learn.ts-everyday"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.2"
          ]
        },
        {
          "id": "ts.generics",
          "title": "Generic và hợp đồng dùng lại",
          "explanation": "Generic tham số hóa kiểu của hàm hoặc cấu trúc dữ liệu (`<T>`, constraint `extends`) để bảo toàn mối quan hệ giữa đầu vào và đầu ra thay vì rơi về `any`. Type parameter bị xóa khi biên dịch sang JavaScript nên không thể dùng `T` để kiểm tra `instanceof` lúc chạy; chỉ dùng generic khi mẫu cấu trúc thực sự tái sử dụng.",
          "sourceIds": [
            "src.typescript-generics",
            "src.official.typescript"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.3"
          ]
        },
        {
          "id": "ts.runtime",
          "title": "Kiểu lúc biên dịch và dữ liệu runtime",
          "explanation": "Kiểu TypeScript bị xóa khi emit nên không kiểm tra JSON từ mạng hoặc file. Bật `\"strict\": true` (gồm `strictNullChecks`, `noImplicitAny`) và cân nhắc `noUncheckedIndexedAccess` để bắt truy cập mảng/record có thể `undefined`. Parse dữ liệu ngoài biên thành `unknown`, validate hình dạng/giá trị bằng hàm kiểm tra runtime rồi mới trả về kiểu đã thu hẹp; tránh `as` hoặc `!` để ép compiler tin dữ liệu chưa kiểm chứng.",
          "sourceIds": [
            "src.typescript",
            "src.official.typescript",
            "demo.ts.tsconfig-strict"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.4"
          ]
        },
        {
          "id": "ts.modules",
          "title": "Module và ranh giới API",
          "explanation": "Module tổ chức dependency và hợp đồng API giữa các tệp. Dùng `import type` và `export type` để tách phụ thuộc chỉ tồn tại lúc biên dịch khỏi mã JavaScript phát sinh (quan trọng khi bật `verbatimModuleSyntax` hoặc `isolatedModules`), và giữ kiểu gần miền nghiệp vụ thay vì khai báo ambient toàn cục dễ lệch thực tế runtime.",
          "sourceIds": [
            "src.typescript",
            "src.official.typescript",
            "demo.ts.modules"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.typescript",
        "src.typescript-generics",
        "src.official.typescript",
        "src.learn.ts-everyday",
        "demo.ts.objects",
        "demo.ts.modules",
        "demo.ts.tsconfig-strict"
      ],
      "granularityRationale": "Mô hình kiểu và module chung của TypeScript phục vụ cả ứng dụng trình duyệt lẫn máy chủ. Hook của framework, build pipeline và API runtime có phạm vi riêng, không phải các Unit nhỏ của ngôn ngữ.",
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "learningReferences": [
        {
          "sourceId": "src.official.typescript",
          "supports": "Tổng quan hệ kiểu TypeScript 5.x, ranh giới biên dịch/runtime và tổ chức chương trình",
          "coreIdeaIds": [
            "ts.structural",
            "ts.unions",
            "ts.generics",
            "ts.runtime",
            "ts.modules"
          ]
        },
        {
          "sourceId": "src.learn.ts-everyday",
          "supports": "Kiểu cơ bản, suy luận kiểu, object type và union type hằng ngày",
          "coreIdeaIds": [
            "ts.structural",
            "ts.unions"
          ]
        },
        {
          "sourceId": "src.typescript",
          "supports": "Control-flow narrowing, discriminated unions, exhaustive never và thu hẹp unknown",
          "coreIdeaIds": [
            "ts.unions",
            "ts.runtime"
          ]
        },
        {
          "sourceId": "src.typescript-generics",
          "supports": "Type parameters, constraints và bảo toàn quan hệ kiểu trong generic",
          "coreIdeaIds": [
            "ts.generics"
          ]
        },
        {
          "sourceId": "demo.ts.objects",
          "supports": "Structural object types, thuộc tính readonly và index signatures",
          "coreIdeaIds": [
            "ts.structural"
          ]
        },
        {
          "sourceId": "demo.ts.modules",
          "supports": "Cú pháp ESM/module trong TypeScript và import type / export type",
          "coreIdeaIds": [
            "ts.modules"
          ]
        },
        {
          "sourceId": "demo.ts.tsconfig-strict",
          "supports": "Nhóm cờ strict trong tsconfig.json (strictNullChecks, noImplicitAny) tại ranh giới an toàn kiểu",
          "coreIdeaIds": [
            "ts.runtime"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "typescript-fundamentals.review.01",
          "prompt": "JSON API bị cast thành `User` rồi crash vì thiếu `id`. Vì sao compiler không bắt?",
          "answer": "Type assertion bị xóa khi chạy và không validate; parse `unknown` tại boundary.",
          "explanation": "TypeScript kiểm source đã khai báo chứ không tự kiểm payload mạng.",
          "coreIdeaIds": [
            "ts.runtime"
          ]
        },
        {
          "id": "typescript-fundamentals.review.02",
          "prompt": "Success và Failure có field khác nhau. Discriminant tag giúp gì?",
          "answer": "Kiểm tag thu hẹp union để chỉ đọc field của biến thể hiện tại.",
          "explanation": "Control-flow analysis suy kiểu sau khi tag được kiểm tra.",
          "coreIdeaIds": [
            "ts.unions"
          ]
        },
        {
          "id": "typescript-fundamentals.review.03",
          "prompt": "Hai interface khác tên nhưng cùng field bắt buộc. Value có thể tương thích?",
          "answer": "Có; TypeScript chủ yếu kiểm cấu trúc thành viên cần thiết.",
          "explanation": "Structural typing cho phép object có shape phù hợp dù tên type khác.",
          "coreIdeaIds": [
            "ts.structural"
          ]
        },
        {
          "id": "typescript-fundamentals.review.04",
          "prompt": "Thay generic identity bằng `any` làm mất gì?",
          "answer": "Quan hệ kiểu input/output; generic `T` giữ quan hệ cho caller.",
          "explanation": "`any` tắt kiểm tra thay vì mô tả kiểu vào và ra.",
          "coreIdeaIds": [
            "ts.generics"
          ]
        },
        {
          "id": "typescript-fundamentals.review.05",
          "prompt": "Declaration file khai báo function không có trong emitted JS. Hậu quả?",
          "answer": "Type check có thể qua nhưng runtime import thiếu; declaration phải khớp module thực.",
          "explanation": "File kiểu mô tả contract chứ không tạo implementation lúc chạy.",
          "coreIdeaIds": [
            "ts.modules"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.1",
          "prompt": "Cờ `noUncheckedIndexedAccess` và toán tử `satisfies` giải quyết hai vấn đề khác nhau nào?",
          "answer": "`noUncheckedIndexedAccess` buộc kết quả truy cập `arr[i]` hoặc `dict[key]` có thêm `| undefined` để tránh lỗi runtime khi khóa vắng mặt; `satisfies` kiểm tra biểu thức khớp một type mà vẫn giữ nguyên kiểu literal chi tiết được suy luận.",
          "explanation": "Ví dụ `const routes = { home: '/' } satisfies Record<string, string>` vẫn giữ key `'home'` thay vì mở rộng thành `string` như khai báo `: Record<string, string>`.",
          "coreIdeaIds": [
            "ts.structural",
            "ts.runtime"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.2",
          "prompt": "Discriminated union giúp xử lý result thế nào?",
          "answer": "Narrow theo tag như success để chỉ truy cập fields hợp lệ.",
          "explanation": "Tag phải được validate nếu đến từ boundary ngoài chương trình.",
          "coreIdeaIds": [
            "ts.unions"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.3",
          "prompt": "Object có fields thừa luôn không gán được type không?",
          "answer": "Không; structural typing và excess-property checks phụ thuộc context.",
          "explanation": "Đừng coi TypeScript là exact-object validation runtime.",
          "coreIdeaIds": [
            "ts.structural"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.4",
          "prompt": "Generic T có tự tồn tại runtime để kiểm instance không?",
          "answer": "Không; type parameters bị erase.",
          "explanation": "Cần runtime value/schema nếu muốn kiểm dữ liệu.",
          "coreIdeaIds": [
            "ts.generics"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.5",
          "prompt": "Non-null assertion ! có ngăn null runtime không?",
          "answer": "Không.",
          "explanation": "Nó bỏ cảnh báo checker, nên chỉ dùng khi invariant đã được chứng minh.",
          "coreIdeaIds": [
            "ts.unions"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.6",
          "prompt": "unknown khác any khi xử lý API response thế nào?",
          "answer": "unknown đòi narrowing trước dùng; any bỏ nhiều kiểm tra.",
          "explanation": "unknown khuyến khích validation nhưng vẫn cần code kiểm thật.",
          "coreIdeaIds": [
            "ts.runtime"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.7",
          "prompt": "Hàm generic trả T có thể trả object tùy ý rồi cast không?",
          "answer": "Không an toàn; T có thể có yêu cầu chặt hơn object đó.",
          "explanation": "Giữ quan hệ input/output thật thay vì dùng cast che mismatch.",
          "coreIdeaIds": [
            "ts.generics"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.8",
          "prompt": "import type giúp gì?",
          "answer": "Khai báo dependency chỉ cho type, không cần runtime import tương ứng.",
          "explanation": "Còn phụ thuộc compiler/module config, không thay package export contract.",
          "coreIdeaIds": [
            "ts.modules"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.9",
          "prompt": "switch xử lý union thiếu nhánh mới phát hiện thế nào?",
          "answer": "Dùng exhaustive check với never khi phù hợp.",
          "explanation": "Điều này bảo vệ compile-time union; data runtime lạ vẫn cần validation.",
          "coreIdeaIds": [
            "ts.unions"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.10",
          "prompt": "Readonly object có deep-freeze runtime không?",
          "answer": "Không; readonly là kiểm tra type và thường nông theo khai báo.",
          "explanation": "Không suy security/immutability runtime từ annotation.",
          "coreIdeaIds": [
            "ts.structural"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.11",
          "prompt": "Vì sao nên gán kiểu `unknown` thay vì `any` cho kết quả `JSON.parse(raw)`?",
          "answer": "`unknown` bắt buộc phải narrow/validate cấu trúc trước khi truy cập thuộc tính, trong khi `any` cho phép truy cập mọi thuộc tính mà không có kiểm tra kiểu.",
          "explanation": "`unknown` là top type an toàn tại ranh giới dữ liệu ngoài.",
          "options": [
            "`unknown` tự động chạy schema validation lúc chạy",
            "`unknown` buộc kiểm tra/narrow trước khi dùng thuộc tính, còn `any` tắt kiểm tra kiểu",
            "`unknown` tạo class runtime cho dữ liệu JSON",
            "`any` không biên dịch được sang JavaScript"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "ts.runtime"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.12",
          "prompt": "Khi thêm một biến thể mới vào `type Status = 'idle' | 'loading' | 'error' | 'success'`, cấu trúc nào giúp trình biên dịch báo lỗi ngay tại các câu `switch (status)` chưa xử lý `'success'`?",
          "answer": "Nhánh `default: return assertNever(status)` với `function assertNever(x: never): never`.",
          "explanation": "Nếu mọi nhánh cũ đã xử lý hết, chỉ còn `'success'` lọt vào `default`; `'success'` không gán được cho `never` nên compiler báo lỗi.",
          "options": [
            "Viết `default: return undefined as any`",
            "Đặt `default: return assertNever(status)` với tham số kiểu `never`",
            "Dùng `if (status)` thay cho `switch`",
            "Tắt cờ `strictNullChecks` trong `tsconfig.json`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "ts.unions"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.13",
          "prompt": "Khi bật `verbatimModuleSyntax` trong `tsconfig.json`, `export type { ApiResult } from './types'` có tác dụng gì?",
          "answer": "Xóa hoàn toàn dòng export này khỏi file `.js` phát sinh, tránh giữ lại import/export runtime rỗng hoặc gây lỗi khi file đích chỉ chứa type.",
          "explanation": "`import type` / `export type` đánh dấu rõ ranh giới chỉ phục vụ type-checking.",
          "options": [
            "Giữ nguyên object `ApiResult` trong bundle JavaScript để dùng runtime",
            "Đảm bảo symbol chỉ dùng ở tầng type bị loại bỏ sạch khỏi JavaScript phát sinh",
            "Tự động tạo validator JSON cho `ApiResult`",
            "Biến interface thành class tại runtime"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "ts.modules"
          ]
        },
        {
          "id": "typescript-fundamentals.demo.review.14",
          "prompt": "Trong `tsconfig.json`, bật `\"strict\": true` đồng thời kích hoạt những cờ quan trọng nào dưới đây?",
          "answer": "`strictNullChecks`, `noImplicitAny`, `strictFunctionTypes`, `strictBindCallApply`, v.v. (nhưng KHÔNG tự bật `noUncheckedIndexedAccess`).",
          "explanation": "`strict: true` là bộ cờ nền tảng bắt buộc cho code TypeScript an toàn; `noUncheckedIndexedAccess` là cờ bổ sung riêng nếu muốn an toàn khi index mảng/object.",
          "options": [
            "`strictNullChecks` và `noImplicitAny`",
            "Tự động bật cả `allowJs` và tắt kiểm tra kiểu",
            "Chỉ bật kiểm tra syntax ESLint",
            "Bật sẵn `noUncheckedIndexedAccess` và tắt `strictNullChecks`"
          ],
          "correctOption": 0,
          "coreIdeaIds": [
            "ts.runtime"
          ]
        }
      ],
      "examples": [
        {
          "title": "Thu hẹp union tại ranh giới",
          "explanation": "Dùng discriminant trước khi đọc field riêng; dữ liệu từ mạng vẫn cần kiểm tra runtime.",
          "code": "type Reply = { kind: 'ok'; value: string } | { kind: 'error'; message: string };\nfunction text(reply: Reply) {\n  if (reply.kind === 'ok') return reply.value;\n  return reply.message;\n}",
          "language": "typescript"
        },
        {
          "title": "Generic giữ quan hệ kiểu với readonly array",
          "explanation": "Nhận `readonly T[]` giúp hàm dùng được cho cả mảng thường lẫn `as const` tuple mà vẫn bảo toàn kiểu phần tử đầu vào/đầu ra lúc biên dịch.",
          "code": "function first<T>(items: readonly T[]): T | undefined {\n  return items[0];\n}\nconst id = first([1, 2, 3] as const); // 1 | 2 | 3 | undefined",
          "language": "typescript"
        },
        {
          "title": "Parse response trước khi narrowing",
          "explanation": "API trả `unknown` cho số chỗ còn lại. Yêu cầu: chấp nhận object có `remaining` nguyên không âm, từ chối `null`/array/sai kiểu; kiểm tra kết quả bằng điều kiện ném lỗi tường minh thay cho `console.assert`.",
          "language": "typescript",
          "code": "function parseRemaining(value: unknown): { remaining: number } {\n  if (!value || typeof value !== \"object\" || Array.isArray(value) || !(\"remaining\" in value)) {\n    throw new TypeError(\"Invalid payload\");\n  }\n  const remaining = value.remaining;\n  if (typeof remaining !== \"number\" || !Number.isSafeInteger(remaining) || remaining < 0) {\n    throw new TypeError(\"Invalid remaining\");\n  }\n  return { remaining };\n}\n\nconst parsed = parseRemaining({ remaining: 2 });\nif (parsed.remaining !== 2) {\n  throw new Error(\"Expected remaining to equal 2\");\n}",
          "expectedResult": "Payload hợp lệ trả `{ remaining: 2 }`; giá trị không hợp lệ (`null`, `[]`, `-1`, `1.5`, thiếu trường) ném `TypeError` thực sự. Hàm xác thực hình dạng/giá trị, không chứng minh quyền truy cập của caller."
        },
        {
          "title": "Exhaustive check với never cho discriminated union",
          "explanation": "Khi mở rộng union `ApiResult<T>`, hàm `assertNever` ép compiler phát hiện nhánh bị thiếu ngay lúc kiểm tra kiểu.",
          "language": "typescript",
          "code": "type ApiResult<T> =\n  | { ok: true; data: T }\n  | { ok: false; error: string };\n\nfunction assertNever(value: never): never {\n  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`);\n}\n\nfunction formatResult<T>(res: ApiResult<T>, render: (v: T) => string): string {\n  switch (res.ok) {\n    case true:\n      return render(res.data);\n    case false:\n      return `Lỗi: ${res.error}`;\n    default:\n      return assertNever(res);\n  }\n}",
          "expectedResult": "Kiểu trả về được kiểm tra đầy đủ mọi biến thể; nếu thêm `{ ok: 'pending' }` vào `ApiResult` mà chưa cập nhật `switch`, `tsc` báo lỗi ngay tại dòng `assertNever(res)`."
        }
      ],
      "practice": [
        {
          "id": "typescript-fundamentals.demo.practice",
          "title": "Thực hành: Xây dựng parseApiResult<T>, assertNever và export type với strict: true",
          "instructions": "Tạo hai module TypeScript biên dịch dưới `tsconfig.json` bật `\"strict\": true` (và thử bật thêm `\"noUncheckedIndexedAccess\": true`): 1) Trong `contracts.ts`, định nghĩa và `export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string }`, cùng hàm `assertNever(x: never): never`. 2) Trong `parser.ts` (dùng `import type { ApiResult } from './contracts'`), viết hàm generic `parseApiResult<T>(raw: unknown, validateData: (v: unknown) => T): ApiResult<T>` kiểm tra `raw` không dùng `as`, thu hẹp nhánh `ok === true` (gọi `validateData`) và `ok === false` (`typeof error === 'string'`), ném `TypeError` nếu payload sai cấu trúc. 3) Viết một hàm tiêu thụ dùng `switch (result.ok)` kết thúc bằng `default: return assertNever(result)` và kiểm chứng với `tsc --noEmit` rằng bỏ sót nhánh sẽ lỗi biên dịch.",
          "sourceIds": [
            "src.typescript",
            "src.typescript-generics",
            "src.official.typescript",
            "src.learn.ts-everyday",
            "demo.ts.objects",
            "demo.ts.modules",
            "demo.ts.tsconfig-strict"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng TypeScript",
      "sourceIds": [
        "src.typescript",
        "src.typescript-generics",
        "src.official.typescript",
        "src.learn.ts-everyday",
        "demo.ts.objects",
        "demo.ts.modules",
        "demo.ts.tsconfig-strict"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; practical enrichment independently authored 2026-12-04",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "vue-reactivity-composition",
    "title": "Hệ thống phản ứng Vue 3 và Composition API",
    "summary": "Nắm vững cơ chế Reactivity dựa trên Proxy, chọn `ref()` làm API chính, sử dụng `computed`, `watch`/`watchEffect` kèm cleanup và đóng gói logic thành composable trong `<script setup>`.",
    "content": {
      "scope": "Vue 3 Reactivity system, `ref` (API khuyến nghị chính cho cả giá trị nguyên thủy và object), cạm bẫy của `reactive`, `computed`, `watch`/`watchEffect` với `onCleanup`, `<script setup>` và composables.",
      "inScope": [
        "Hiểu cách JavaScript Proxy theo dõi truy cập và biến đổi thuộc tính trong Vue 3",
        "Dùng `ref()` làm API chính cho cả giá trị nguyên thủy lẫn object, và nhận diện cạm bẫy của `reactive()` (mất tracking khi destructure hoặc gán lại cả object)",
        "`computed()` tự động lưu bộ nhớ đệm (cached) cho trạng thái dẫn xuất",
        "Theo dõi side effect với `watch`/`watchEffect`, `onCleanup` và đóng gói composables trong `<script setup>`"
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
          "explanation": "Tài liệu chính thức Vue 3 khuyến nghị `ref()` làm API chính cho cả primitive lẫn object/array: trong `<script setup>` truy cập qua `.value` (giúp thấy rõ tham chiếu phản ứng và thay được cả object mà không mất liên kết), còn trong template tự động unwrap. `reactive()` chỉ bọc được object/array, dễ mất reactive tracking khi destructure thuộc tính primitive (trừ khi dùng `toRefs`/`toRef`) hoặc khi gán đè cả biến. `computed()` tính và cache giá trị dẫn xuất theo các dependency được đọc, tránh tính lặp không cần thiết.",
          "sourceIds": [
            "src.official.vue",
            "enrich.p4.vue.reactivity",
            "demo.vue.computed"
          ],
          "outcomeIds": [
            "vue-reactivity.outcome.ref-reactive"
          ]
        },
        {
          "id": "vue.composition-api",
          "title": "Composition API nhóm các đoạn mã có cùng tính năng lại với nhau",
          "explanation": "Composition API trong `<script setup>` gom state, `computed` và side effect theo từng tính năng và cho phép tách thành composable (`useXxx`) tái sử dụng giữa nhiều component mà mỗi lần gọi tạo state riêng. Dùng `watch` (chỉ định nguồn rõ, mặc định lazy) hoặc `watchEffect` (tự theo dõi dependency, chạy ngay) cho side effect như gọi API/timer; đăng ký `onCleanup` (ví dụ `controller.abort()`, `clearTimeout`) và xử lý ngoại lệ `AbortError` để không để lại unhandled rejection hoặc race condition khi nguồn đổi liên tục.",
          "sourceIds": [
            "src.official.vue",
            "enrich.p4.vue.watch",
            "demo.vue.composables"
          ],
          "outcomeIds": [
            "vue-reactivity.outcome.composables"
          ]
        }
      ],
      "sourceIds": [
        "src.official.vue",
        "enrich.p4.vue.reactivity",
        "enrich.p4.vue.watch",
        "demo.vue.computed",
        "demo.vue.composables"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.vue",
          "supports": "Tổng quan hệ thống phản ứng Vue 3, <script setup> và Composition API",
          "coreIdeaIds": [
            "vue.reactivity-proxy",
            "vue.composition-api"
          ]
        },
        {
          "sourceId": "enrich.p4.vue.reactivity",
          "supports": "Cơ chế Proxy, khuyến nghị dùng ref() làm API chính và cạm bẫy destructure của reactive()",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "sourceId": "demo.vue.computed",
          "supports": "Computed properties có cache theo dependency và phân biệt với method/watcher",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "sourceId": "enrich.p4.vue.watch",
          "supports": "Phân biệt watch vs watchEffect và cơ chế hủy side effect với onCleanup",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "sourceId": "demo.vue.composables",
          "supports": "Quy ước thiết kế composable (useXxx), cô lập state theo lời gọi và cleanup vòng đời",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "vue-reactivity-composition.review.01",
          "prompt": "Composable destructure primitive từ reactive object rồi UI ngừng cập nhật. Vì sao?",
          "answer": "Destructure có thể tách giá trị khỏi liên kết; trả ref/computed phù hợp.",
          "explanation": "Proxy theo dõi property; primitive tách ra không tự nối dependency.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.review.02",
          "prompt": "Tổng tiền suy ra từ reactive inputs. Có nên copy vào state rồi watch không?",
          "answer": "Thường không; dùng computed để giữ một nguồn sự thật.",
          "explanation": "State trùng dễ lệch nếu một đường cập nhật bị bỏ quên.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.review.03",
          "prompt": "Composable đăng ký window event listener. Cần cleanup gì?",
          "answer": "Gỡ listener khi component/scope dispose để tránh leak và handler trùng.",
          "explanation": "Composable dùng lại có thể để side effect nếu không dọn lifecycle.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.review.04",
          "prompt": "Reactive property đổi sau khi render đọc nó. Proxy Vue làm gì?",
          "answer": "Theo dõi lần đọc như dependency và trigger effect/render khi ghi.",
          "explanation": "Tracking nối dữ liệu với nơi sử dụng để cập nhật UI tương ứng.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.review.05",
          "prompt": "Module-level ref được nhiều component import. Phạm vi state là gì?",
          "answer": "Singleton chia sẻ; chỉ dùng có chủ ý, còn state riêng thì tạo theo component.",
          "explanation": "Vị trí khởi tạo quyết định lifecycle và phạm vi chia sẻ.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.1",
          "prompt": "Vì sao tài liệu chính thức Vue 3 khuyến nghị `ref()` làm API chính cho cả object thay vì chỉ `reactive()`?",
          "answer": "`ref()` hoạt động với mọi kiểu dữ liệu, giữ được reactivity khi gán lại cả object (`state.value = newObj`), truyền qua tham số hàm hoặc destructure từ composable mà không bị đứt tracking.",
          "explanation": "`reactive()` không gán lại được cả tham chiếu gốc và dễ mất kết nối khi destructure thuộc tính nguyên thủy, nên dùng `ref()` làm mặc định ít bẫy hơn.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.2",
          "prompt": "ref primitive được đọc trong script thế nào?",
          "answer": "Qua .value; template có cơ chế unwrapping theo ngữ cảnh.",
          "explanation": "Không suy mọi nested ref đều unwrap giống nhau.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.3",
          "prompt": "computed có nên gửi request POST trong getter không?",
          "answer": "Không; getter nên biểu diễn derived state không side effects.",
          "explanation": "Dùng event/action/watch đúng mục đích cho effects.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.4",
          "prompt": "Composable được dùng ở hai components có mặc định shared state không?",
          "answer": "Không nếu mỗi call tạo state mới bên trong.",
          "explanation": "State ngoài function có thể chia sẻ; ownership phải tường minh.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.5",
          "prompt": "reactive object bị thay reference ngoài tracking có vấn đề gì?",
          "answer": "Consumers giữ proxy cũ có thể không nhận liên kết mới mong muốn.",
          "explanation": "Dùng ref khi cần thay cả object hoặc cập nhật đúng proxy.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.6",
          "prompt": "watch async search cần xử lý kết quả cũ thế nào?",
          "answer": "Cleanup/cancel hoặc kiểm generation trước cập nhật.",
          "explanation": "Response đến ngược thứ tự không được ghi đè search mới.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.7",
          "prompt": "DOM có cập nhật ngay sau mỗi assignment reactive không?",
          "answer": "Vue batch updates; chờ nextTick khi cần DOM sau flush.",
          "explanation": "Không dùng sleep cố định làm thay thế synchronization.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.8",
          "prompt": "Composition API có bắt buộc bỏ Options API cũ không?",
          "answer": "Không; có thể cùng tồn tại theo component/project constraints.",
          "explanation": "Chọn cấu trúc theo tổ chức logic và compatibility, không chạy theo cú pháp.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.9",
          "prompt": "Sửa props object trong child có phù hợp one-way flow không?",
          "answer": "Không nên; emit event hoặc action qua owner state.",
          "explanation": "Nested mutation vẫn có thể xảy ra nhưng làm ownership khó kiểm soát.",
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.10",
          "prompt": "Watcher đăng ký ngoài lifecycle phù hợp cần lưu ý gì?",
          "answer": "Chủ động stop/cleanup khi không được scope tự quản.",
          "explanation": "Tránh leak effects khi component hoặc tác vụ kết thúc.",
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.11",
          "prompt": "Khác biệt chính giữa `computed` và method thông thường khi hiển thị dữ liệu dẫn xuất trong template là gì?",
          "answer": "`computed` lưu cache theo các reactive dependency và chỉ tính lại khi dependency thay đổi; còn method chạy lại mỗi lần component re-render.",
          "explanation": "Với phép tính lọc/sắp xếp mảng lớn, `computed` giúp tránh tính toán dư thừa khi các phần khác của component re-render.",
          "options": [
            "`computed` gửi API tự động còn method thì không",
            "`computed` cache kết quả theo reactive dependencies; method luôn chạy lại ở mỗi lần re-render",
            "Method chỉ dùng được trong Options API",
            "`computed` không đọc được giá trị từ `ref()`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.reactivity-proxy"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.12",
          "prompt": "Trong callback `watch` có gọi `fetch(url, { signal: controller.signal })` và `onCleanup(() => controller.abort())`, tại sao vẫn phải bọc `try/catch` và bỏ qua `AbortError`?",
          "answer": "Vì khi `controller.abort()` chạy, `fetch` reject promise bằng `AbortError`; nếu không bắt lỗi này sẽ tạo unhandled promise rejection hoặc hiển thị nhầm thông báo lỗi lên UI.",
          "explanation": "Hủy request cũ là hành vi bình thường khi input thay đổi nhanh, không phải lỗi nghiệp vụ để báo cho người dùng.",
          "options": [
            "Để ngăn `onCleanup` chạy ở lần cập nhật tiếp theo",
            "Vì `abort()` làm `fetch` reject với `AbortError`, cần bắt và bỏ qua để không thành unhandled rejection hoặc lỗi giả trên UI",
            "Vì Vue không cho dùng `async/await` bên trong `watch`",
            "Để ép request cũ vẫn ghi đè dữ liệu mới"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.13",
          "prompt": "So với `watch(source, cb)`, `watchEffect(cb)` khác ở điểm nào?",
          "answer": "`watchEffect` tự động theo dõi mọi reactive property được đọc trong lúc thực thi và mặc định chạy ngay lập tức; `watch` chỉ định nguồn theo dõi tường minh và mặc định lazy.",
          "explanation": "`watch` cung cấp cả giá trị mới và cũ `(newVal, oldVal)`, phù hợp khi cần kiểm soát chính xác nguồn kích hoạt.",
          "options": [
            "`watchEffect` không hỗ trợ `onCleanup`",
            "`watchEffect` tự thu thập dependency khi chạy và mặc định chạy ngay; `watch` chỉ định nguồn tường minh và mặc định lazy",
            "`watch` luôn chạy trước khi component được khởi tạo còn `watchEffect` thì không",
            "Hai hàm hoạt động giống hệt nhau"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.composition-api"
          ]
        },
        {
          "id": "vue-reactivity-composition.demo.review.14",
          "prompt": "Nếu một composable đang giữ `const state = reactive({ page: 1, loading: false })` và muốn component gọi có thể destructure `const { page, loading } = usePagination()` mà không mất reactivity, composable nên trả về gì?",
          "answer": "`return toRefs(state)` (hoặc khai báo `page` và `loading` bằng `ref()` ngay từ đầu).",
          "explanation": "`toRefs` chuyển mỗi property của `reactive` object thành một `ref` đồng bộ hai chiều với object gốc.",
          "options": [
            "`return { ...state }`",
            "`return toRefs(state)`",
            "`return JSON.parse(JSON.stringify(state))`",
            "`return computed(() => state.page)`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.reactivity-proxy",
            "vue.composition-api"
          ]
        }
      ],
      "examples": [
        {
          "title": "ref và giá trị suy ra",
          "explanation": "Trong script, đọc/ghi ref qua `.value`; computed được tính lại khi dependency thay đổi.",
          "code": "const count = ref(0)\nconst doubled = computed(() => count.value * 2)\ncount.value++",
          "language": "typescript"
        },
        {
          "title": "watch với cleanup và xử lý AbortError",
          "explanation": "Dùng `watch` cho side effect theo `userId`; hủy request cũ qua `onCleanup` và bắt `AbortError` trong `try/catch` để tránh unhandled rejection hoặc ghi nhầm lỗi lên UI.",
          "code": "import { ref, watch } from \"vue\";\n\nconst userId = ref(1);\nconst profile = ref<Profile | null>(null);\nconst error = ref<string | null>(null);\n\nwatch(userId, async (id, _old, onCleanup) => {\n  const controller = new AbortController();\n  onCleanup(() => controller.abort());\n  try {\n    error.value = null;\n    profile.value = await loadProfile(id, controller.signal);\n  } catch (err) {\n    if (err instanceof Error && err.name === \"AbortError\") return;\n    error.value = \"Không thể tải hồ sơ người dùng\";\n  }\n});",
          "language": "typescript"
        },
        {
          "title": "Derived total không cần watcher sao chép",
          "explanation": "Giỏ hàng Vue có `quantity` và `price`. Yêu cầu: tính `total` bằng `computed` và không dùng watcher để đồng bộ thêm biến `total`; snippet chạy trong Vue Composition API setup.",
          "language": "javascript",
          "code": "import { ref, computed } from \"vue\";\n\nconst quantity = ref(2);\nconst price = ref(150);\nconst total = computed(() => quantity.value * price.value);\nif (total.value !== 300) throw new Error(\"Expected 300\");\nquantity.value = 3;\nif (total.value !== 450) throw new Error(\"Expected 450\");",
          "expectedResult": "Total chuyển 300 → 450 khi quantity đổi, không có nguồn state total thứ hai. Nếu cập nhật DOM cần chờ flush/nextTick đúng lúc; computed getter không chứa request hoặc side effect."
        },
        {
          "title": "Composable tái sử dụng trong <script setup>",
          "explanation": "Đóng gói state phản ứng bằng `ref`, `computed` và dọn dẹp listener theo lifecycle vào composable `useWindowWidth`, rồi dùng trực tiếp trong `<script setup>`.",
          "language": "vue",
          "code": "<!-- useWindowWidth.ts -->\nimport { ref, computed, onMounted, onUnmounted } from \"vue\";\n\nexport function useWindowWidth() {\n  const width = ref(typeof window === \"undefined\" ? 1024 : window.innerWidth);\n  const isMobile = computed(() => width.value < 768);\n  const onResize = () => { width.value = window.innerWidth; };\n  onMounted(() => window.addEventListener(\"resize\", onResize));\n  onUnmounted(() => window.removeEventListener(\"resize\", onResize));\n  return { width, isMobile };\n}\n\n<!-- Component.vue -->\n<script setup lang=\"ts\">\nimport { useWindowWidth } from \"./useWindowWidth\";\nconst { width, isMobile } = useWindowWidth();\n</script>\n<template>\n  <p>{{ width }}px ({{ isMobile ? \"Mobile\" : \"Desktop\" }})</p>\n</template>",
          "expectedResult": "Mỗi component gọi `useWindowWidth()` nhận bộ `ref` và `computed` độc lập, tự động gỡ listener `resize` khi component unmount mà không bị rò rỉ bộ nhớ."
        }
      ],
      "practice": [
        {
          "id": "vue-reactivity-composition.demo.practice",
          "title": "Thực hành: Xây dựng composable useDebouncedSearch trong <script setup>",
          "instructions": "Tạo composable `useDebouncedSearch(query: Ref<string>, delayMs = 300)` dùng `ref`, `computed`, `watch` và `onCleanup`: 1) Khai báo `results = ref<Course[]>([])`, `loading = ref(false)`, `error = ref<string | null>(null)`, và `hasResults = computed(() => results.value.length > 0)`. 2) Trong `watch(query, (q, _old, onCleanup) => { ... })`, thiết lập `setTimeout` theo `delayMs` và `AbortController`; dùng `onCleanup` để `clearTimeout` lẫn `controller.abort()` khi `query` đổi hoặc component unmount. 3) Bọc `fetch` trong `try/catch` bỏ qua `AbortError`, cập nhật `loading` an toàn ở `finally`. 4) Tích hợp composable vào một component `<script setup lang=\"ts\">` có `<input v-model=\"query\" />` và kiểm chứng khi gõ nhanh liên tiếp không bị response cũ ghi đè response mới.",
          "sourceIds": [
            "src.official.vue",
            "enrich.p4.vue.reactivity",
            "enrich.p4.vue.watch",
            "demo.vue.computed",
            "demo.vue.composables"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống phản ứng Vue 3 và Composition API",
      "sourceIds": [
        "src.official.vue",
        "enrich.p4.vue.reactivity",
        "enrich.p4.vue.watch",
        "demo.vue.computed",
        "demo.vue.composables"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; practical enrichment independently authored 2026-12-04",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "vue-router-pinia",
    "title": "Quản lý trạng thái và Điều hướng trong Vue: Pinia và Vue Router",
    "summary": "Tổ chức store trạng thái toàn cục với Pinia và cấu hình định tuyến đơn trang (SPA) với Vue Router.",
    "content": {
      "scope": "Pinia stores (Option & Setup Store, state, getters, actions, `storeToRefs`, `$reset`), Vue Router (`createWebHistory` và server fallback, dynamic params reuse, nested routes, `beforeEach` navigation guards).",
      "inScope": [
        "Tạo Pinia store (`defineStore` dạng Option Store vs Setup Store, `storeToRefs`, `$reset`)",
        "Actions đồng bộ/bất đồng bộ, quản lý lỗi và xóa state user khi logout",
        "Cấu hình `createWebHistory()` (kèm server fallback `index.html`), nested routes và dynamic route params khi component bị reuse",
        "Bảo vệ điều hướng với `router.beforeEach` (gọi `useStore()` bên trong guard) và ranh giới với authorization backend"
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
          "explanation": "Pinia hỗ trợ hai cú pháp `defineStore`: Option Store (`state`, `getters`, `actions` — có sẵn hàm `$reset()` để khôi phục `state` gốc) và Setup Store (`ref`, `computed`, `function` — linh hoạt dùng composable nhưng không có `$reset()` sẵn nên cần tự viết hàm `reset()`). Khi destructure từ store trong component, phải bọc bằng `storeToRefs(store)` để giữ reactivity cho `state` và `getters`, còn `actions` destructure trực tiếp. Tách store theo miền dùng chung, giữ loading/error state tường minh khi gọi async action và reset dữ liệu người dùng khi logout.",
          "sourceIds": [
            "src.official.vue",
            "enrich.p4.pinia.store",
            "demo.pinia.state"
          ],
          "outcomeIds": [
            "vue-pinia.outcome.store"
          ]
        },
        {
          "id": "vue.router-guards",
          "title": "Navigation Guards chặn và kiểm tra quyền trước khi component được mount",
          "explanation": "`createWebHistory()` tạo URL sạch không có `#`, nhưng đòi hỏi web server (Nginx/Caddy/SPA host) fallback mọi đường dẫn không phải static asset về `index.html` để tránh lỗi 404 khi F5 hoặc mở link trực tiếp. Khi chuyển giữa hai dynamic params của cùng một route (như `/courses/1` sang `/courses/2`), Vue Router tái sử dụng component hiện có nên `onMounted` không chạy lại; hãy dùng `watch(() => route.params.id, ...)` hoặc `onBeforeRouteUpdate`. Trong `router.beforeEach`, luôn gọi `useAuthStore()` bên trong callback (sau khi `app.use(pinia)` đã cài đặt), chặn vòng lặp redirect tới trang `login` và validate internal redirect path; lưu ý guard phía client chỉ phục vụ UX, không thay xác thực và kiểm quyền 401/403 trên server.",
          "sourceIds": [
            "enrich.p4.router.guards",
            "enrich.p4.router.nested",
            "src.official.vue",
            "demo.vue-router.dynamic",
            "demo.vue-router.history"
          ],
          "outcomeIds": [
            "vue-router.outcome.guards"
          ]
        }
      ],
      "sourceIds": [
        "src.official.vue",
        "enrich.p4.pinia.store",
        "enrich.p4.router.guards",
        "enrich.p4.router.nested",
        "demo.vue-router.dynamic",
        "demo.vue-router.history",
        "demo.pinia.state"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.vue",
          "supports": "Ngữ cảnh ứng dụng Vue và tích hợp routing/Pinia; cơ chế chi tiết xem ở tài liệu Pinia và Vue Router",
          "coreIdeaIds": [
            "vue.pinia-stores",
            "vue.router-guards"
          ]
        },
        {
          "sourceId": "enrich.p4.pinia.store",
          "supports": "Cấu trúc Option Store vs Setup Store, getters, actions và vòng đời store Pinia",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "sourceId": "demo.pinia.state",
          "supports": "Quản lý state trong Pinia, giữ reactivity bằng storeToRefs() và reset state ($reset)",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "sourceId": "enrich.p4.router.guards",
          "supports": "Vòng đời navigation guard (beforeEach), tránh redirect loop và ranh giới với server authorization",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "sourceId": "enrich.p4.router.nested",
          "supports": "Route record lồng nhau và router-view render component con",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "sourceId": "demo.vue-router.dynamic",
          "supports": "Dynamic route params và phản ứng khi component bị reuse (watch route.params / beforeRouteUpdate)",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "sourceId": "demo.vue-router.history",
          "supports": "Chế độ createWebHistory() và yêu cầu fallback index.html trên web server",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "reviewQuestions": [
        {
          "id": "vue-router-pinia.review.01",
          "prompt": "Guard cho qua bằng boolean client nhưng API nhận request giả. Thiếu gì?",
          "answer": "Authentication/authorization server-side; guard chỉ điều khiển điều hướng client.",
          "explanation": "State client sửa được nên không bảo vệ API/resource.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.review.02",
          "prompt": "Pinia async save thất bại. Store cần giữ trạng thái nào?",
          "answer": "Error/retry rõ ràng; không báo dữ liệu optimistic chưa lưu như đã persist.",
          "explanation": "UI phải phân biệt dữ liệu tạm với dữ liệu server xác nhận.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.review.03",
          "prompt": "Logout nhưng profile còn trong Pinia. Rủi ro gì?",
          "answer": "Session sau có thể thấy data user cũ; clear state user khi logout.",
          "explanation": "Store singleton có thể sống lâu hơn session tạo dữ liệu đó.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.review.04",
          "prompt": "Router reuse component khi route param đổi. Cần xử lý gì?",
          "answer": "Theo dõi param, tải lại dữ liệu và biểu diễn pending/missing/error.",
          "explanation": "Không có mount mới nên logic chạy một lần có thể giữ nội dung cũ.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.review.05",
          "prompt": "Route guard xác lập ownership database record được không?",
          "answer": "Không; service phải authorize resource thực tế.",
          "explanation": "Guard không phải trust boundary và thường thiếu bằng chứng quyền dữ liệu.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.1",
          "prompt": "Khi deploy ứng dụng Vue Router dùng `createWebHistory()`, người dùng bấm F5 ở `/courses/42` thì web server trả lỗi 404. Nguyên nhân và cách sửa là gì?",
          "answer": "Server tìm file vật lý `/courses/42` không tồn tại; cần cấu hình web server fallback mọi route SPA không khớp file tĩnh về `index.html` (và xử lý trang 404 bằng catch-all route trong Vue Router).",
          "explanation": "Khác với `createWebHashHistory()` dùng phần sau dấu `#` vốn không gửi lên server, `createWebHistory()` đổi đường dẫn URL thật nên cần server hỗ trợ.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.2",
          "prompt": "Pinia store singleton phía server có thể gây gì?",
          "answer": "Lẫn state giữa SSR requests nếu scope không đúng.",
          "explanation": "Tạo/bind store theo request theo hướng dẫn SSR.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.3",
          "prompt": "Destructure state trực tiếp từ store có giữ reactive binding không?",
          "answer": "Có thể mất; dùng storeToRefs cho reactive state/getters khi phù hợp.",
          "explanation": "Actions có thể destructure theo semantics store, không xử lý mọi field giống nhau.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.4",
          "prompt": "Khi viết Pinia store theo cú pháp Setup Store (`defineStore('auth', () => { ... })`) và gọi `store.$reset()`, chuyện gì xảy ra?",
          "answer": "Pinia ném lỗi vì `$reset()` chỉ được tạo tự động cho Option Store; với Setup Store, bạn phải tự định nghĩa và export hàm `reset()` khôi phục từng `ref` về giá trị ban đầu.",
          "explanation": "Setup Store không có hàm `state()` tách riêng để Pinia tự gọi lại, nên reset state phải viết tường minh.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.5",
          "prompt": "Guard redirect login liên tục thường do đâu?",
          "answer": "Điều kiện chưa loại route login hoặc trạng thái auth chưa được xử lý rõ.",
          "explanation": "Thiết kế public/protected/loading và redirect target được validate.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.6",
          "prompt": "Lưu token vào store có làm token bí mật khỏi JavaScript không?",
          "answer": "Không; state client có thể truy cập từ cùng origin script.",
          "explanation": "Auth storage phải theo threat model và policy, không coi store là vault.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.7",
          "prompt": "Tại sao gọi `const auth = useAuthStore()` ở top-level file `router/index.ts` thường gây lỗi runtime, và phải đặt ở đâu mới đúng?",
          "answer": "Vì lúc module `router/index.ts` được import để tạo router, `app.use(createPinia())` có thể chưa chạy nên Pinia chưa active; phải gọi `useAuthStore()` bên trong callback `router.beforeEach(...)`.",
          "explanation": "Khi guard `beforeEach` thực thi lúc điều hướng, `main.ts` đã cài đặt Pinia instance lên `app` nên `useAuthStore()` luôn tìm thấy active Pinia.",
          "coreIdeaIds": [
            "vue.pinia-stores",
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.8",
          "prompt": "Nested route có tự biết quyền mọi child không?",
          "answer": "Không; metadata/guards và server permission phải được thiết kế đầy đủ.",
          "explanation": "Đường dẫn phân cấp không tạo authorization tự động.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.9",
          "prompt": "Persist toàn bộ store vào localStorage có rủi ro gì?",
          "answer": "Lưu dữ liệu nhạy cảm, stale actor state và schema lỗi phiên bản.",
          "explanation": "Chỉ persist trường cần, có reset khi logout và migration/validation.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.10",
          "prompt": "Redirect từ query next nên chấp nhận URL bất kỳ không?",
          "answer": "Không; validate target theo allowlist/internal route policy.",
          "explanation": "Tránh open redirect và navigation ngoài phạm vi tin cậy.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.11",
          "prompt": "Khi trích xuất state `user`, getter `isAdmin` và action `logout` từ `const auth = useAuthStore()`, cách viết nào giữ đúng reactivity mà không làm hỏng hàm action?",
          "answer": "`const { user, isAdmin } = storeToRefs(auth); const { logout } = auth;`.",
          "explanation": "`storeToRefs` chỉ bọc các reactive property/getter thành `ref`, bỏ qua action và thuộc tính không phải reactive.",
          "options": [
            "`const { user, isAdmin, logout } = auth;`",
            "`const { user, isAdmin } = storeToRefs(auth); const { logout } = auth;`",
            "`const { user, isAdmin, logout } = toRaw(auth);`",
            "`const { logout } = storeToRefs(auth);`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.12",
          "prompt": "Lỗi `getActivePinia() was called but there was no active Pinia` trong file cấu hình router thường bắt nguồn từ đâu?",
          "answer": "Gọi `useAuthStore()` ở phạm vi top-level của module trước khi `app.use(createPinia())` được thực thi.",
          "explanation": "Đặt lời gọi `useAuthStore()` bên trong `router.beforeEach(...)` đảm bảo Pinia đã được khởi tạo và gắn vào ứng dụng.",
          "options": [
            "Do Pinia không hỗ trợ `defineStore` dạng arrow function",
            "Do gọi `useXxxStore()` ở top-level trước khi `app.use(pinia)` chạy",
            "Do thiếu `createWebHistory()` trong router",
            "Do chưa cài Vue Router nested routes"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.pinia-stores",
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.13",
          "prompt": "Người dùng đang xem `/courses/1` rồi bấm link sang `/courses/2` (cùng dùng `CourseDetail.vue`). Vì sao dữ liệu vẫn hiển thị khóa học 1 nếu bạn chỉ gọi `fetchCourse()` trong `onMounted`, và cách khắc phục chuẩn trong Composition API là gì?",
          "answer": "Vì Vue Router tái sử dụng component instance hiện có; cần dùng `watch(() => route.params.courseId, loadCourse, { immediate: true })` hoặc `onBeforeRouteUpdate`.",
          "explanation": "Không tạo instance mới giúp hiệu năng tốt hơn, nhưng buộc component phải phản ứng khi param thay đổi.",
          "options": [
            "`onMounted` luôn tự chạy lại mỗi khi `route.params` đổi",
            "Component bị reuse nên cần `watch(() => route.params.courseId, ..., { immediate: true })` hoặc `onBeforeRouteUpdate`",
            "Phải chuyển sang `createWebHashHistory()` mới đổi được dữ liệu",
            "Gọi `store.$reset()` trong `onUnmounted`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "id": "vue-router-pinia.demo.review.14",
          "prompt": "Khi cấu hình Vue Router với `createWebHistory()` trên Nginx/production, điều gì xảy ra nếu server KHÔNG có rule fallback `try_files $uri $uri/ /index.html;`?",
          "answer": "Truy cập từ trang chủ rồi click `<router-link>` vẫn chạy, nhưng tải lại trang (F5) hoặc mở trực tiếp một deep-link như `/admin/users` sẽ trả về HTTP 404 từ server.",
          "explanation": "Browser gửi request GET trực tiếp tới `/admin/users` lên web server; server phải trả `index.html` để Vue Router phía client tiếp quản định tuyến.",
          "options": [
            "Trang chủ cũng không mở được",
            "Click `<router-link>` hoạt động, nhưng F5 hoặc mở trực tiếp deep-link sẽ gặp lỗi 404 từ web server",
            "Pinia tự động lưu state vào URL hash",
            "Vue Router tự chuyển sang chế độ memory history"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        }
      ],
      "examples": [
        {
          "title": "Pinia state/getter/action",
          "explanation": "State giữ nguồn dữ liệu, getter suy ra giá trị và action thực hiện mutation/async work; trích xuất state bằng `storeToRefs` ở component.",
          "code": "export const useCart = defineStore(\"cart\", {\n  state: () => ({ items: [] as Item[] }),\n  getters: { count: (s) => s.items.length },\n  actions: { clear() { this.items = [] } }\n})",
          "language": "typescript"
        },
        {
          "title": "Router guard gọi useAuthStore() bên trong beforeEach và tránh loop",
          "explanation": "Gọi `useAuthStore()` bên trong `beforeEach` (sau khi Pinia đã active) và loại trừ route `login` để tránh vòng lặp redirect vô hạn.",
          "code": "router.beforeEach((to) => {\n  const auth = useAuthStore();\n  if (to.meta.requiresAuth && !auth.isSignedIn && to.name !== \"login\") {\n    return { name: \"login\", query: { next: to.fullPath } };\n  }\n  if (to.name === \"login\" && auth.isSignedIn) {\n    return { name: \"dashboard\" };\n  }\n});",
          "language": "typescript"
        },
        {
          "title": "Guard route là UX, owner API vẫn giữ quyền truy cập",
          "explanation": "Màn quản lý cần đăng nhập và role `admin`; người dùng có thể sửa state Pinia trong DevTools. Mã dưới đây minh họa Setup Store (`useAuthStore` có `reset()`), `createWebHistory()`, kiểm tra redirect nội bộ an toàn trong `beforeEach` và xử lý phản hồi `403` từ backend.",
          "language": "typescript",
          "code": "import { ref, computed } from \"vue\";\nimport { defineStore } from \"pinia\";\nimport { createRouter, createWebHistory } from \"vue-router\";\n\nexport const useAuthStore = defineStore(\"auth\", () => {\n  const user = ref<{ id: string; role: \"student\" | \"admin\" } | null>(null);\n  const isSignedIn = computed(() => user.value !== null);\n  function reset() { user.value = null; }\n  return { user, isSignedIn, reset };\n});\n\nexport const router = createRouter({\n  history: createWebHistory(),\n  routes: [\n    { path: \"/login\", name: \"login\", component: () => import(\"./LoginView.vue\") },\n    { path: \"/admin\", name: \"admin\", meta: { requiresAuth: true, role: \"admin\" }, component: () => import(\"./AdminView.vue\") },\n  ],\n});\n\nrouter.beforeEach((to) => {\n  const auth = useAuthStore();\n  if (to.meta.requiresAuth && !auth.isSignedIn && to.name !== \"login\") {\n    const nextPath = to.fullPath.startsWith(\"/\") && !to.fullPath.startsWith(\"//\") ? to.fullPath : \"/\";\n    return { name: \"login\", query: { next: nextPath } };\n  }\n  if (to.meta.role && auth.user?.role !== to.meta.role) {\n    return { name: \"login\" };\n  }\n});",
          "expectedResult": "Sửa store/URL trên trình duyệt không mở được dữ liệu API vì server vẫn xác thực phiên và role. Guard chỉ ngăn navigation không phù hợp mà không tạo redirect loop hay open redirect; phản hồi backend 403 được xử lý an toàn với thông báo thân thiện, không đẩy payload nội bộ lên UI."
        }
      ],
      "practice": [
        {
          "id": "vue-router-pinia.demo.practice",
          "title": "Thực hành: Kết hợp useAuthStore, nested route /courses/:courseId, beforeEach và watch param",
          "instructions": "1) Tạo Setup Store `useAuthStore` (bằng `defineStore('auth', () => { ... })`) quản lý `user`, `isSignedIn`, hàm `logout()` tự reset state về `null`; ở component header dùng `storeToRefs(useAuthStore())` để đọc `user` mà giữ reactivity. 2) Cấu hình router với `createWebHistory()` (ghi chú cấu hình server fallback `index.html`) gồm nested route `/courses` chứa child `:courseId` (`meta: { requiresAuth: true }`) render qua `<router-view />`. 3) Viết `router.beforeEach` gọi `useAuthStore()` bên trong guard, chuyển hướng sang `login` nếu chưa đăng nhập (không tạo loop và chỉ nhận đường dẫn `next` nội bộ hợp lệ). 4) Trong component `CourseDetail.vue`, dùng `watch(() => route.params.courseId, ..., { immediate: true })` (kèm hủy request cũ) để tải lại đúng dữ liệu khi người dùng chuyển từ `/courses/1` sang `/courses/2` mà không mount lại component.",
          "sourceIds": [
            "src.official.vue",
            "enrich.p4.pinia.store",
            "enrich.p4.router.guards",
            "enrich.p4.router.nested",
            "demo.vue-router.dynamic",
            "demo.vue-router.history",
            "demo.pinia.state"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Quản lý trạng thái và Điều hướng trong Vue: Pinia và Vue Router",
      "sourceIds": [
        "src.official.vue",
        "enrich.p4.pinia.store",
        "enrich.p4.router.guards",
        "enrich.p4.router.nested",
        "demo.vue-router.dynamic",
        "demo.vue-router.history",
        "demo.pinia.state"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references; practical enrichment independently authored 2026-12-04",
      "editorId": "nexedu.knowledge-enrichment"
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
      "learningReferences": [
        {
          "sourceId": "src.html-standard",
          "supports": "Ngữ nghĩa HTML và tên điều khiển trong form",
          "coreIdeaIds": [
            "web-accessibility-responsive.semantics"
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
      ],
      "reviewQuestions": [
        {
          "id": "web-accessibility-responsive.review.01",
          "prompt": "Dialog mở nhưng focus còn phía sau. Cần hành vi nào?",
          "answer": "Đưa focus vào dialog, giới hạn tương tác nền rồi trả focus về trigger khi đóng.",
          "explanation": "Người dùng bàn phím cần biết vị trí và không thao tác nhầm nền.",
          "coreIdeaIds": [
            "web-accessibility-responsive.keyboard"
          ]
        },
        {
          "id": "web-accessibility-responsive.review.02",
          "prompt": "`div role=button` không keyboard handler. Điều gì thiếu?",
          "answer": "Role không thêm focus/activation; dùng button native hoặc cài đủ keyboard semantics.",
          "explanation": "ARIA mô tả vai trò nhưng không tự cung cấp hành vi native.",
          "coreIdeaIds": [
            "web-accessibility-responsive.semantics"
          ]
        },
        {
          "id": "web-accessibility-responsive.review.03",
          "prompt": "Zoom 200% làm nút submit bị cắt. Điều kiện responsive nào hỏng?",
          "answer": "Nội dung cần reflow mà vẫn giữ chức năng ở effective viewport hỗ trợ.",
          "explanation": "Phóng đại làm viewport hữu dụng hẹp và lộ layout khóa kích thước.",
          "coreIdeaIds": [
            "web-accessibility-responsive.reflow"
          ]
        },
        {
          "id": "web-accessibility-responsive.review.04",
          "prompt": "Input chỉ có placeholder. Công nghệ hỗ trợ có thể thiếu gì?",
          "answer": "Accessible name bền vững; gắn label hoặc cơ chế đặt tên tương đương.",
          "explanation": "Placeholder biến mất khi nhập và không thay nhãn mục đích trường.",
          "coreIdeaIds": [
            "web-accessibility-responsive.semantics"
          ]
        },
        {
          "id": "web-accessibility-responsive.review.05",
          "prompt": "Lỗi chỉ thể hiện bằng màu đỏ. Cần bổ sung gì?",
          "answer": "Text/icon hoặc status programmatic để ý nghĩa không phụ thuộc màu.",
          "explanation": "Người mù màu hoặc screen reader có thể không nhận biết bằng màu.",
          "coreIdeaIds": [
            "web-accessibility-responsive.semantics"
          ]
        }
      ],
      "examples": [
        {
          "title": "Dialog focus lifecycle",
          "explanation": "Khi mở dialog modal, chuyển focus vào dialog và giữ thao tác bàn phím trong dialog; khi đóng, trả focus về nút kích hoạt và khôi phục tương tác với trang.",
          "code": "openDialog()\ndialog.showModal()\nfirstControl.focus()\n// on close: trigger.focus()",
          "language": "javascript"
        },
        {
          "title": "Reflow at narrow viewport",
          "explanation": "Cho phép nhãn, control và nút trong form xuống dòng khi chữ được phóng to; kiểm tra người dùng vẫn hoàn thành tác vụ mà không phải cuộn ngang.",
          "code": ".form-row {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 1rem;\n}\n.form-row > * { min-width: min(100%, 16rem); }",
          "language": "css"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Giải thích event propagation và CSS cascade/layout rules khi tương tác với trạng thái giao diện."
        },
        {
          "id": "web-platform-fundamentals.outcome.3",
          "description": "Điều chỉnh bố cục theo giới hạn viewport và giải thích event-driven state updates."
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
          "explanation": "Quy tắc CSS tham gia cascade, kế thừa và specificity; flexbox hoặc grid diễn đạt quan hệ giữa các phần tử. Đây là cơ chế dùng để đáp ứng outcome bố cục theo viewport; responsive điều chỉnh theo không gian và nội dung hiện có thay vì giả định viewport cố định.",
          "sourceIds": [
            "src.learn.web-layout"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.2",
            "web-platform-fundamentals.outcome.3"
          ]
        },
        {
          "id": "web.events",
          "title": "DOM event và trạng thái trình duyệt",
          "explanation": "Tương tác tạo event đi qua DOM; bubbling cho phép phần tử cha xử lý thao tác từ phần tử con. Đây là cơ chế event propagation mà outcome yêu cầu; chỉ chặn propagation khi đó thật sự là hành vi mong muốn. Trạng thái giao diện nên theo nguồn dữ liệu chuẩn, tránh lưu thêm bản sao dễ lệch.",
          "sourceIds": [
            "src.mdn"
          ],
          "outcomeIds": [
            "web-platform-fundamentals.outcome.2",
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
      ],
      "reviewQuestions": [
        {
          "id": "web-platform-fundamentals.review.01",
          "prompt": "Clickable div dùng chuột được nhưng không bàn phím. Phần tử nào hợp hơn?",
          "answer": "Button/link native có semantics, focus và keyboard behavior sẵn.",
          "explanation": "Phần tử native tích hợp hành vi mà div phải tự xây đầy đủ.",
          "coreIdeaIds": [
            "web.semantic"
          ]
        },
        {
          "id": "web-platform-fundamentals.review.02",
          "prompt": "Click button con cũng kích hoạt navigation cha. Cơ chế nào giải thích?",
          "answer": "Event bubbling; chỉnh handler hoặc chỉ stop propagation nếu cần.",
          "explanation": "Event đi từ target lên ancestor nên cả handler con và cha có thể chạy.",
          "coreIdeaIds": [
            "web.events"
          ]
        },
        {
          "id": "web-platform-fundamentals.review.03",
          "prompt": "UI giữ bản sao selected data rồi bị cũ. Nguyên tắc nào giúp?",
          "answer": "Giữ một nguồn state có thẩm quyền và derive phần hiển thị khi phù hợp.",
          "explanation": "Nhiều bản sao lệch nếu một đường cập nhật không đồng bộ.",
          "coreIdeaIds": [
            "web.events"
          ]
        },
        {
          "id": "web-platform-fundamentals.review.04",
          "prompt": "Fetch có thể chậm, rỗng hoặc lỗi. UI nên phân biệt trạng thái nào?",
          "answer": "Loading, success, empty result và error/retry.",
          "explanation": "Trạng thái riêng báo đang chờ, không có kết quả hay cần thử lại.",
          "coreIdeaIds": [
            "web.lifecycle"
          ]
        },
        {
          "id": "web-platform-fundamentals.review.05",
          "prompt": "Fixed width vỡ khi label dịch dài. Layout nên dựa vào gì?",
          "answer": "Không gian và giới hạn nội dung; thử viewport hẹp và tăng cỡ chữ.",
          "explanation": "Ngôn ngữ/font/nội dung đổi nên kích thước cứng dễ cắt hoặc tràn.",
          "coreIdeaIds": [
            "web.css"
          ]
        }
      ],
      "examples": [
        {
          "title": "Control gốc và event bubbling",
          "explanation": "Button hỗ trợ kích hoạt bằng bàn phím. Nếu card bao quanh cũng điều hướng, chỉ chặn bubbling khi thao tác button không được kích hoạt hành động của card.",
          "code": "<article onclick=\"openDetails()\">\n  <button onclick=\"event.stopPropagation(); addToCart()\">Add</button>\n</article>",
          "language": "html"
        },
        {
          "title": "Bố cục thích ứng và trạng thái rõ ràng",
          "explanation": "Grid điều chỉnh số cột theo chiều rộng hiện có; đang tải, rỗng và lỗi là các trạng thái riêng giúp người dùng hiểu kết quả.",
          "code": ".cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 1rem; }\n\nif (loading) renderSpinner();\nelse if (error) renderRetry();\nelse if (items.length === 0) renderEmpty();",
          "language": "css + javascript"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  }
];
