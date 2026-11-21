import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_ITEMS_PART4:RoadmapItem[]=
[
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
          "explanation": "Test double là đối tượng thay thế collaborator để cô lập hành vi; stub cung cấp câu trả lời, spy ghi nhận tương tác, mock có expectation, fake có triển khai đơn giản. Dùng double tại ranh giới khó/không ổn định và giữ một số integration test cho wiring/contract thật. Mock từng method nội bộ dễ khóa test vào cấu trúc hiện tại thay vì behavior.",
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
          "prompt": "Synthetic learner journey đã pass. Điều đó chưa chứng minh điều gì?",
          "answer": "Chưa chứng minh usefulness, learning effectiveness hay năng lực reviewer ngoài thực tế.",
          "explanation": "Test kỹ thuật xác minh contract/state, không thay thế đánh giá với người thật.",
          "coreIdeaIds": [
            "test.limits"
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
          "explanation": "Mỗi test tạo resource riêng và dọn nó, không phụ thuộc thứ tự chạy.",
          "code": "beforeEach(async () => { fixture = await seedCourse() })\nafterEach(async () => { await removeFixture(fixture) })",
          "language": "typescript"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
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
          "explanation": "Driver điều phối ứng dụng và xây plan/stage; executors thực hiện task trên partition và giữ dữ liệu đã persist. RDD là abstraction phân tán linh hoạt, còn DataFrame có schema để Spark SQL/Catalyst tối ưu. Transformation thường lazy; action như count/write kích hoạt thực thi, nhưng collect kéo kết quả về driver và có thể gây OOM. Catalyst tối ưu plan quan hệ của SQL/DataFrame, không mọi hàm RDD tùy ý. Narrow dependency dùng partition cục bộ; wide dependency như group/join có thể shuffle dữ liệu qua mạng. Persist hữu ích khi reuse đủ nhiều, cần chọn storage level và unpersist sau dùng.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.overview"
          ],
          "outcomeIds": [
            "spark.outcome.dataframe"
          ]
        },
        {
          "id": "spark.broadcast-join",
          "title": "Broadcast join đổi shuffle phía lớn lấy truyền và giữ bảng nhỏ",
          "explanation": "Broadcast join gửi phía build nhỏ tới executors để mỗi nơi nối với partition phía lớn, thường tránh shuffle phía lớn cho join phù hợp. Vẫn có truyền bảng nhỏ qua mạng và sử dụng memory trên nhiều executors; không có ngưỡng vài chục MB đúng cho mọi workload. Strategy phụ thuộc join type, estimate, threshold/config và version; hint không sửa dữ liệu quá lớn. So plan và Spark UI về shuffle bytes, task duration, skew và memory; giảm cột/dòng trước join có thể tốt hơn ép hint. Dữ liệu lệch khiến một partition chiếm phần lớn thời gian dù average thấp.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p4.spark.tuning"
          ],
          "outcomeIds": [
            "spark.outcome.shuffle-tuning"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark",
        "enrich.p4.spark.overview",
        "enrich.p4.spark.tuning"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Spark RDD guide: RDD operations, transformations, actions, and execution behavior.",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "sourceId": "enrich.p4.spark.overview",
          "supports": "Spark không thực thi ngay mà xây dựng đồ thị có hướng DAG các phép toán",
          "coreIdeaIds": [
            "spark.lazy-transformations"
          ]
        },
        {
          "sourceId": "enrich.p4.spark.tuning",
          "supports": "Broadcast join strategy, resource trade-offs and runtime tuning.",
          "coreIdeaIds": [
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
        }
      ],
      "examples": [
        {
          "title": "Transformation lazy tới action",
          "explanation": "Các bước tạo plan; write là action thực thi và không cần collect dữ liệu lớn về driver.",
          "code": "result = events.filter(\"valid = true\").groupBy(\"type\").count()\nresult.write.parquet(output_path)",
          "language": "python"
        },
        {
          "title": "Persist khi cùng lineage được dùng lại",
          "explanation": "Persist chỉ có lợi khi các action tái sử dụng kết quả đủ nhiều; giải phóng sau khi hoàn tất.",
          "code": "cached = expensive.persist()\nuse_for_report(cached)\nuse_for_alerts(cached)\ncached.unpersist()",
          "language": "python"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
      "sourceIds": [
        "src.official.spark",
        "enrich.p4.spark.overview",
        "enrich.p4.spark.tuning"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "`NULL` biểu thị giá trị chưa biết/thiếu, nên phép so sánh thông thường cho `UNKNOWN`; `WHERE` chỉ giữ biểu thức `TRUE`. Dùng `IS NULL`, và kiểm tra kỹ `NOT IN` vì một phần tử NULL có thể làm kết quả thành UNKNOWN. Quyết định rõ missing nghĩa là gì thay vì thay NULL bằng sentinel không phân biệt được.",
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
          "explanation": "Xác định grain và key trước join. Nếu một đơn hàng có nhiều dòng, join orders sang lines tạo một hàng mỗi line; tổng amount của order bị lặp nếu cộng sau join. Aggregate child về grain phù hợp hoặc tính từ đúng bảng, rồi kiểm tra count/key và cardinality. `LEFT JOIN` giữ hàng trái khi không có match, nhưng lọc cột phải trong WHERE có thể loại chúng.",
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
          "explanation": "`WHERE` lọc hàng đầu vào trước nhóm; `GROUP BY` tạo một hàng mỗi nhóm; `HAVING` lọc kết quả nhóm. Cột non-aggregate phải phù hợp quy tắc dialect. Nếu join trước đó nhân bản hàng, sum/count sẽ sai dù syntax đúng; kiểm tra grain và dùng `COUNT(DISTINCT ...)` chỉ khi nó đúng nghĩa nghiệp vụ.",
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
        }
      ],
      "examples": [
        {
          "title": "Window giữ lại từng hàng",
          "explanation": "Partition theo phòng ban và xếp thứ tự mà không gộp employee rows.",
          "code": "SELECT employee_id, department_id,\n  ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rank\nFROM employees;",
          "language": "sql"
        },
        {
          "title": "Lấy giá trị hàng trước",
          "explanation": "LAG giúp so sánh kỳ hiện tại với kỳ liền trước trong cùng nhóm.",
          "code": "SELECT month, revenue,\n  revenue - LAG(revenue) OVER (ORDER BY month) AS change\nFROM monthly_sales;",
          "language": "sql"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
        }
      ],
      "examples": [
        {
          "title": "[PostgreSQL] Cost là estimate, không phải milliseconds",
          "explanation": "Cú pháp EXPLAIN (ANALYZE, BUFFERS) thuộc PostgreSQL; đọc node, rows, buffers và thời gian thực trên data đại diện.",
          "code": "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM events WHERE account_id = 7;",
          "language": "sql"
        },
        {
          "title": "Index có write/storage cost",
          "explanation": "Đo read benefit so với tăng dung lượng và chi phí duy trì khi ghi.",
          "code": "CREATE INDEX events_account_created_idx ON events (account_id, created_at);",
          "language": "sql"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
            "ssq.bind-values"
          ]
        },
        {
          "id": "sql-safe-queries.review.03",
          "prompt": "Query đã parameterized nhưng thiếu tenant filter. Binding có bảo vệ quyền không?",
          "answer": "Không; binding ngăn injection, authorization/tenant scope phải enforce riêng.",
          "explanation": "An toàn cú pháp không đồng nghĩa dữ liệu nằm trong phạm vi được phép.",
          "coreIdeaIds": [
            "ssq.bind-values"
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
        }
      ],
      "examples": [
        {
          "title": "[PostgreSQL] Bind dữ liệu người dùng",
          "explanation": "Driver truyền value riêng với query structure (PostgreSQL dùng $1; MySQL/SQLite thường dùng ?).",
          "code": "SELECT * FROM users WHERE email = $1;",
          "language": "sql"
        },
        {
          "title": "Allow-list cho sort key",
          "explanation": "Identifier động cần chọn từ danh sách do ứng dụng định nghĩa, không nối input tùy ý.",
          "code": "const columns = { newest: \"created_at\", name: \"display_name\" } as const",
          "language": "typescript"
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "SQL parameterization and injection prevention",
      "sourceIds": [
        "sql.owasp.injection-prevention"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
            "stx.constraints"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Tailwind ghép utility như flex, gap-4, text-sm để thể hiện CSS ngay tại markup. Build phát hiện class token trong nguồn đã cấu hình để sinh style phù hợp; không đảm bảo CSS chỉ vài chục KB hoặc tự hiểu mọi string được tạo động. Dùng tên class đầy đủ trong mapping thay vì bg-${color}-500, vì scanner thường không phân tích logic runtime. Utility giảm việc đặt tên class nhưng markup có thể dài; tách component/pattern khi lặp, không tạo wrapper abstraction chỉ để che vài class. Responsive/state variants diễn đạt điều kiện của CSS, không thay test layout.",
          "sourceIds": [
            "src.official.tailwindcss",
            "enrich.p4.tailwind.detection"
          ],
          "outcomeIds": [
            "tailwind.outcome.utilities"
          ]
        },
        {
          "id": "tw.constraints-system",
          "title": "Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
          "explanation": "Utility theo breakpoint như `md:grid-cols-2` áp dụng khi viewport đạt ngưỡng đã cấu hình; variant dark phụ thuộc dark-mode strategy của dự án. Semantic token như `bg-surface`/`text-foreground` giúp theme đổi tập trung hơn mã màu lặp, còn contrast phải đo ở từng theme/state. Scanner chỉ sinh class có thể phát hiện trong nguồn đã cấu hình; class ghép động cần mapping đầy đủ hoặc safelist. Hệ token và component nên phản ánh quyết định lặp lại thật, không biến mọi chuỗi utility thành abstraction.",
          "sourceIds": [
            "src.official.tailwindcss",
            "enrich.p4.tailwind.detection"
          ],
          "outcomeIds": [
            "tailwind.outcome.variants"
          ]
        }
      ],
      "sourceIds": [
        "src.official.tailwindcss",
        "enrich.p4.tailwind.detection"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.tailwindcss",
          "supports": "Utility-first xây dựng giao diện từ các khối nguyên tử thay vì các class trừu tượng; Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
          "coreIdeaIds": [
            "tw.utility-first",
            "tw.constraints-system"
          ]
        },
        {
          "sourceId": "enrich.p4.tailwind.detection",
          "supports": "Utility-first xây dựng giao diện từ các khối nguyên tử thay vì các class trừu tượng; Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
          "coreIdeaIds": [
            "tw.utility-first",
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
        }
      ],
      "examples": [
        {
          "title": "Responsive layout và theme",
          "explanation": "Grid đổi số cột theo breakpoint; semantic token giữ màu nền/chữ nhất quán giữa theme.",
          "code": "<main class=\"grid grid-cols-1 gap-4 md:grid-cols-2 bg-surface text-foreground dark:bg-surface-dark\">...</main>",
          "language": "html"
        },
        {
          "title": "Mapping class động tĩnh",
          "explanation": "Scanner thấy từng class hoàn chỉnh; tránh ghép tên class từ chuỗi runtime không nằm trong source.",
          "code": "const tone = { success: 'bg-green-600', danger: 'bg-red-600' } as const\nconst className = tone[result]",
          "language": "typescript"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
      "sourceIds": [
        "src.official.tailwindcss",
        "enrich.p4.tailwind.detection"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Terraform so desired configuration với state/refresh để tạo plan; kết quả là đề xuất tại thời điểm đó, không phải bảo đảm provider state sẽ đứng yên đến lúc apply. Saved plan giảm chênh lệch giữa review và apply nhưng cần bảo vệ vì có thể chứa dữ liệu nhạy cảm. Với thay đổi phá hủy, kiểm tra resource address, dữ liệu, backup/recovery và dependency trước khi áp dụng. Automation cần policy/approval phù hợp môi trường thay vì tin rằng plan luôn chính xác tuyệt đối.",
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
          "explanation": "State liên kết resource address với object provider và có thể chứa giá trị nhạy cảm; backend remote cần access control, encryption, version/recovery và locking nếu backend hỗ trợ. Lock tuần tự hóa state operation, không cô lập IAM account hay xác nhận plan an toàn. Dùng backend-specific locking được tài liệu hóa cho Terraform/provider version đang chạy; không giả định mọi backend có cùng cơ chế hoặc bật khóa mặc định.",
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
          "title": "Tách môi trường và quyền truy cập",
          "explanation": "Backend key/workspace giúp tách state context; account, credentials và IAM boundary vẫn phải cấu hình riêng.",
          "code": "terraform workspace select staging\nterraform plan",
          "language": "shell"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hạ tầng dưới dạng mã với Terraform: Ngôn ngữ HCL và State Management",
      "sourceIds": [
        "src.official.terraform"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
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
            "src.typescript",
            "enrich.ts.narrowing",
            "enrich.ts.generics"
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
            "src.typescript",
            "enrich.ts.narrowing",
            "enrich.ts.generics"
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
            "src.typescript-generics",
            "enrich.ts.narrowing",
            "enrich.ts.generics"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.3"
          ]
        },
        {
          "id": "ts.runtime",
          "title": "Kiểu lúc biên dịch và dữ liệu runtime",
          "explanation": "TypeScript type bị xóa khi emit và không kiểm tra JSON nhận từ mạng. Parse dữ liệu thành `unknown`, validate shape/tag và giá trị ở runtime rồi mới dùng; type assertion chỉ ép compiler tin, không sửa hay xác minh dữ liệu. Test malformed input ở boundary để lỗi cấu trúc thành lỗi có kiểm soát.",
          "sourceIds": [
            "src.typescript",
            "enrich.ts.narrowing",
            "enrich.ts.generics"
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
            "src.typescript",
            "enrich.ts.narrowing",
            "enrich.ts.generics"
          ],
          "outcomeIds": [
            "typescript-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.typescript",
        "src.typescript-generics",
        "enrich.ts.narrowing",
        "enrich.ts.generics"
      ],
      "granularityRationale": "Mô hình kiểu và module chung của TypeScript phục vụ cả ứng dụng trình duyệt lẫn máy chủ. Hook của framework, build pipeline và API runtime có phạm vi riêng, không phải các Unit nhỏ của ngôn ngữ.",
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
        },
        {
          "sourceId": "enrich.ts.narrowing",
          "supports": "Kiểu structural và suy luận kiểu; Union và narrowing; Generic và hợp đồng dùng lại; Kiểu lúc biên dịch và dữ liệu runtime; Module và ranh giới API",
          "coreIdeaIds": [
            "ts.structural",
            "ts.unions",
            "ts.generics",
            "ts.runtime",
            "ts.modules"
          ]
        },
        {
          "sourceId": "enrich.ts.generics",
          "supports": "Kiểu structural và suy luận kiểu; Union và narrowing; Generic và hợp đồng dùng lại; Kiểu lúc biên dịch và dữ liệu runtime; Module và ranh giới API",
          "coreIdeaIds": [
            "ts.structural",
            "ts.unions",
            "ts.generics",
            "ts.runtime",
            "ts.modules"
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
          "title": "Generic giữ quan hệ kiểu",
          "explanation": "Generic bảo toàn kiểu đầu vào/đầu ra lúc biên dịch; nó không validate JSON hay tạo runtime schema.",
          "code": "function first<T>(items: T[]): T | undefined {\n  return items[0];\n}\nconst id = first([1, 2, 3]); // number | undefined",
          "language": "typescript"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng TypeScript",
      "sourceIds": [
        "src.typescript",
        "src.typescript-generics",
        "enrich.ts.narrowing",
        "enrich.ts.generics"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "`ref()` bọc giá trị qua `.value` trong script (template tự unwrap ở nhiều ngữ cảnh); `reactive()` tạo proxy cho object và destructuring property primitive có thể mất tracking. `computed()` cache giá trị suy ra theo dependency; `watch()` dành cho side effect theo nguồn được chọn và hỗ trợ cleanup. Trong `setup`/`<script setup>`, đăng ký listener hoặc request cần cleanup theo lifecycle/scope. Chọn API theo dạng state và dùng `toRefs`/`storeToRefs` khi cần tách property mà vẫn giữ liên kết.",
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
          "explanation": "Composition API gom state và side effect theo capability trong `setup`/composable thay vì bắt buộc theo option; composable nên làm rõ input, output và lifecycle. Dùng `computed` cho giá trị dẫn xuất, `watch`/`watchEffect` cho side effect cần phản ứng; không mirror derived value vào state rồi đồng bộ thủ công. Cleanup timer/listener/subscription khi scope kết thúc để tránh rò rỉ và handler lặp.",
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
          "title": "watch với cleanup",
          "explanation": "Dùng watch cho side effect theo nguồn cụ thể; hủy request cũ khi id đổi hoặc scope kết thúc.",
          "code": "watch(userId, async (id, _old, onCleanup) => {\n  const controller = new AbortController()\n  onCleanup(() => controller.abort())\n  profile.value = await loadProfile(id, controller.signal)\n})",
          "language": "typescript"
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hệ thống phản ứng Vue 3 và Composition API",
      "sourceIds": [
        "src.official.vue"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Pinia store khai báo state làm nguồn dữ liệu, getters cho giá trị dẫn xuất và actions cho thao tác đồng bộ/bất đồng bộ. Tách store theo miền dùng chung nhưng tránh biến mọi trạng thái cục bộ thành singleton toàn ứng dụng. Action có thể thất bại nên giữ error/loading state và đồng bộ dữ liệu server một cách tường minh; clear dữ liệu gắn user khi logout.",
          "sourceIds": [
            "src.official.vue",
            "enrich.p4.pinia.store"
          ],
          "outcomeIds": [
            "vue-pinia.outcome.store"
          ]
        },
        {
          "id": "vue.router-guards",
          "title": "Navigation Guards chặn và kiểm tra quyền trước khi component được mount",
          "explanation": "`router.beforeEach` chạy trước khi điều hướng được xác nhận; guard có thể cho qua, redirect hoặc chờ quyết định bất đồng bộ. Dùng guard cho luồng đăng nhập và điều hướng, tránh redirect loop khi trang đích cũng bị chặn. Route record lồng nhau kết hợp layout cha/con; `router-view` trong layout cha render component con khớp URL. Route meta có thể khai báo chính sách để guard sử dụng. Guard phía client có thể bị bỏ qua và không thay xác thực hay kiểm quyền tài nguyên trên server.",
          "sourceIds": [
            "enrich.p4.router.guards",
            "enrich.p4.router.nested",
            "src.official.vue"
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
        "enrich.p4.router.nested"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.vue",
          "supports": "Ngữ cảnh ứng dụng Vue và tích hợp routing/Pinia; cơ chế nested route và guard tra các chương Vue Router riêng bên dưới.",
          "coreIdeaIds": [
            "vue.pinia-stores",
            "vue.router-guards"
          ]
        },
        {
          "sourceId": "enrich.p4.pinia.store",
          "supports": "State, getter, action và cách tổ chức store Pinia.",
          "coreIdeaIds": [
            "vue.pinia-stores"
          ]
        },
        {
          "sourceId": "enrich.p4.router.guards",
          "supports": "Vòng đời navigation guard và quyết định điều hướng phía client.",
          "coreIdeaIds": [
            "vue.router-guards"
          ]
        },
        {
          "sourceId": "enrich.p4.router.nested",
          "supports": "Route record lồng nhau và router-view render component con.",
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
        }
      ],
      "examples": [
        {
          "title": "Pinia state/getter/action",
          "explanation": "State giữ nguồn dữ liệu, getter suy ra giá trị và action thực hiện mutation/async work.",
          "code": "export const useCart = defineStore(\"cart\", {\n  state: () => ({ items: [] as Item[] }),\n  getters: { count: (s) => s.items.length },\n  actions: { clear() { this.items = [] } }\n})",
          "language": "typescript"
        },
        {
          "title": "Router guard cho điều hướng",
          "explanation": "Guard điều hướng UX; backend vẫn kiểm quyền trên resource.",
          "code": "router.beforeEach((to) => {\n  if (to.meta.requiresAuth && !auth.isSignedIn) return { name: \"login\" }\n})",
          "language": "typescript"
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
        "enrich.p4.router.nested"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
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
      "reviewQuestionRationale": "Câu hỏi tự ôn tập kiểm tra cơ chế, tình huống áp dụng và đánh đổi; đáp án giải thích ngắn và gắn với khái niệm tương ứng.",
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
