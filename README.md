# GooPay Landing Page

Trang chủ GooPay dựng từ thiết kế Figma **Goopay Website**, gồm luồng đăng ký / đăng nhập và đăng xuất. Dự án là HTML/CSS/JS thuần, không cần bước build.

## Chạy thử

```bash
python3 -m http.server 5173
```

Mở http://localhost:5173.

## Cấu trúc

| File | Nội dung |
| --- | --- |
| `index.html` | Nội dung trang và khung popup |
| `styles.css` | Giao diện (desktop, và mobile dưới 768px) |
| `main.js` | Thẻ khuyến mãi, carousel banner |
| `auth.js` | Luồng đăng ký, đăng nhập, đăng xuất |
| `assets/` | Ảnh và icon xuất từ Figma |

## Luồng tài khoản

- **Chưa có tài khoản:** Nhập SĐT → Đăng ký (đồng ý điều khoản) → Xác nhận OTP → Tạo mã PIN → đã đăng nhập.
- **Đã có tài khoản:** Nhập SĐT → Nhập mã PIN → đã đăng nhập.
- **Đăng xuất:** bấm SĐT trên header → Đăng xuất → Xác nhận.

### Backend giả lập

Chưa có API thật. `mockApi` ở đầu `auth.js` giả lập backend và lưu dữ liệu trong `localStorage`. Khi có API, thay các hàm trong `mockApi`, giữ nguyên chữ ký (trả về Promise).

Dữ liệu để thử:

- Tài khoản có sẵn: SĐT `0378388868`, PIN `123456`
- OTP hợp lệ: `123456`

## Chưa làm

- Quên mã PIN (chưa có thiết kế)
- Trang Điều khoản, Chính sách quyền riêng tư
- Liên kết thật cho các tiện ích, banner, App Store / Play Store
- Ảnh trong `assets/` chưa được nén (khoảng 30MB)
