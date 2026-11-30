---
type: srs-flows
feature: authentication-sample
updated: 2026-11-30
---

# Đăng nhập NexEdu — Flows

## Flow: Đăng nhập bằng email và mật khẩu

**Trigger**: Người dùng nhập email, mật khẩu và chọn Đăng nhập.
**Related UC**: Chưa gán mã UC; bản thử nghiệm từ source.
**Scope**: Góc nhìn nghiệp vụ; Web gộp giao diện và Server Action. Đầu vào hợp lệ, dịch vụ khả dụng và chưa bị giới hạn lượt thử. Nhánh thất bại minh họa tài khoản không tồn tại, trùng email, sai mật khẩu hoặc tài khoản không ACTIVE. Không mô tả đầy đủ lỗi vận hành, giới hạn lượt thử, Admin allowlist, tranh chấp cập nhật và OAuth.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"Times New Roman, serif","fontSize":"18px","primaryColor":"#ffffff","primaryTextColor":"#111111","primaryBorderColor":"#222222","lineColor":"#222222","actorBkg":"#ffffff","actorBorder":"#222222","actorTextColor":"#111111","actorLineColor":"#777777","signalColor":"#222222","signalTextColor":"#111111","labelBoxBkgColor":"#ffffff","labelBoxBorderColor":"#222222","labelTextColor":"#111111","loopTextColor":"#111111","noteBkgColor":"#ffffff","noteBorderColor":"#777777","noteTextColor":"#111111"},"sequence":{"mirrorActors":false,"useMaxWidth":false,"actorMargin":65,"messageMargin":35,"boxMargin":12,"diagramMarginX":22,"diagramMarginY":22,"wrap":true,"width":165,"height":50},"themeCSS":".actor-line { stroke-dasharray: 6 5 !important; } rect.actor { rx: 0; ry: 0; }"}}%%
sequenceDiagram
    actor User as Người dùng
    participant Web as NexEdu Web
    participant Kong as Kong Gateway
    participant Auth as Auth Service
    User->>Web: Nhập email, mật khẩu<br/>và chọn Đăng nhập
    Web->>Web: Kiểm tra nguồn yêu cầu<br/>và dữ liệu đầu vào
    Web->>Kong: Gửi yêu cầu đăng nhập
    Kong->>Auth: Chuyển tiếp yêu cầu
    Auth->>Auth: Kiểm soát lượt thử<br/>tìm tài khoản, kiểm tra mật khẩu
    alt Thông tin hợp lệ và tài khoản ACTIVE
        Auth->>Auth: Kiểm tra lại tài khoản<br/>tạo phiên, token và lưu nhật ký
        Note right of Auth: Auth DB: phiên và hash refresh token<br/>Redis: cập nhật phiên sau commit
        Auth-->>Kong: Trả thông tin người dùng<br/>và dữ liệu phiên đăng nhập
        Kong-->>Web: Chuyển tiếp kết quả thành công
        Web->>Web: Lưu token bằng cookie HttpOnly
        Web-->>User: Thông báo thành công<br/>chuyển đến trang phù hợp
    else Thông tin xác thực không hợp lệ
        Auth->>Auth: Ghi nhận lần đăng nhập thất bại
        Auth-->>Kong: Từ chối đăng nhập
        Kong-->>Web: Chuyển tiếp kết quả thất bại
        Web-->>User: Hiển thị thông báo an toàn<br/>cho phép kiểm tra và thử lại
    end
```

## Nguồn đối chiếu

- `apps/web-client/src/components/auth/LoginForm.tsx:88–123`: gửi yêu cầu, xử lý kết quả và điều hướng.
- `apps/web-client/src/app/actions/auth.ts:137–146,191–221`: gọi Gateway, xác thực kết quả và lưu cookie.
- `apps/web-client/src/lib/auth/server-session.ts:68–85` và `google-auth-cookie.ts`: ghi cookie HttpOnly.
- `kong.yml:45–110`: tuyến Auth và ngoại lệ đăng nhập công khai.
- `services/auth-service/src/auth/auth.controller.ts:20–23`: chuyển yêu cầu login cho service.
- `services/auth-service/src/auth/auth.service.ts:81`: delegation sang AuthSessionService.
- `services/auth-service/src/auth/session.service.ts:92–187`: kiểm tra dữ liệu, lượt thử, tài khoản; tạo phiên, token, audit và Redis.

**Coverage**: 4/4 actors, 5/5 nhóm bước chính (nhập liệu; kiểm tra/chuyển tiếp; xác thực; tạo/lưu phiên; lưu cookie/điều hướng), 1/1 nhánh thất bại đã chọn. Không phải coverage toàn bộ login.
**Notation**: Actor hình người; participant cho hệ thống; lifeline nét đứt; nét liền là yêu cầu, nét đứt là phản hồi; `alt` biểu diễn hai kết quả loại trừ nhau. Không gán nghĩa bất đồng bộ cho nét đứt. Đây là Mermaid business sequence, không tuyên bố tuân thủ đầy đủ UML 2.x.
**Evidence**: Đối chiếu source tại HEAD `dfe53c3197f621b9fe83abe879cfbaf99e8a0bd6` và working tree ngày 2026-11-30; các file nguồn nêu trên không có thay đổi trước task. Chưa kiểm thử đăng nhập runtime trong task docs này.
