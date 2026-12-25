# VNOI Printer

Bộ công cụ CLI in tài liệu từ **VNOI Wiki** và **Contest VNOJ** ra PDF A4:

- **VNOI Wiki:** giữ nguyên công thức KaTeX, màu code, hình ảnh; font **Times New Roman 12pt**, nén khoảng trắng, bung toàn bộ spoiler, tự xóa phần thừa (`Trang chủ`, metadata, Tác giả, `Luyện tập`, `Tài liệu tham khảo`, `Bài trước/Bài tiếp`; giữ `Bài tập áp dụng`); tự gộp nhiều bài theo đúng thứ tự với tên file cộng từ tên các bài.
- **Contest VNOJ:** hỗ trợ import `cookies.json` cho contest riêng tư; tự động crawl toàn bộ bài theo đúng thứ tự:
  - Bài dạng HTML → dùng tính năng **Xem dạng in** (`/raw`) của VNOJ để xuất PDF.
  - Bài đề PDF nhúng → tải trực tiếp file PDF gốc.
  - Gộp toàn bộ thành **1 file PDF duy nhất** đặt tên theo mã contest (`pdfs/<contest-slug>.pdf`).

## Yêu cầu
- Node.js (v18+)
- Google Chrome hoặc Microsoft Edge cài sẵn trên máy

## Cài đặt
```powershell
npm install
```

## Cách dùng

### Menu CLI chung (khuyên dùng)
Bấm đúp `vnoi.bat` (hoặc chạy `node vnoi.mjs`):
- `1.` In VNOI Wiki từ `links.txt` → tự gộp PDF.
- `2.` Crawl & xuất PDF Contest VNOJ → ra 1 file `pdfs/<contest-slug>.pdf`.
- `3.` Nhập / cập nhật `cookies.json` (dán JSON export từ Cookie-Editor hoặc đường dẫn file `.json`).

### Chạy nhanh bằng dòng lệnh
```powershell
# In VNOI Wiki từ links.txt và gộp
print.bat

# Crawl 1 contest VNOJ trực tiếp
node vnoi-contest.mjs https://oj.vnoi.info/contest/ceoacmin_lqdoj_29
```

> **Lưu ý bảo mật:** `cookies.json` đã được thêm vào `.gitignore` để không bị push lên GitHub.
