# VNOI Wiki Printer

CLI in bài viết từ [VNOI Wiki](https://wiki.vnoi.info) ra PDF A4 tiết kiệm giấy:
- Giữ nguyên công thức KaTeX, màu code, hình ảnh, markdown.
- Font **Times New Roman 12pt** (chuẩn Word), nén khoảng trắng, lề hẹp `7mm × 8mm`.
- Tự động bung toàn bộ spoiler (`<details>`, chứng minh, khối ẩn).
- Tự động xóa breadcrumb, metadata, khung Tác giả/Reviewer, mục Luyện tập, Tài liệu tham khảo và nút Bài trước/Bài tiếp (giữ lại Bài tập áp dụng).
- Tên file PDF mặc định lấy theo từ cuối của link (VD: `.../euclid` → `pdfs/euclid.pdf`), và file gộp tự đặt tên bằng tổng các tên bài cộng lại theo đúng thứ tự (VD: `pdfs/modular-inverse+euclid.pdf`).

## Yêu cầu
- Node.js (v18+)
- Google Chrome hoặc Microsoft Edge cài sẵn trên máy

## Cài đặt
```powershell
npm install
```

## Cách dùng

### Nhanh bằng `links.txt` + `print.bat` (Windows)
1. Mở `links.txt`, dán danh sách link VNOI Wiki (mỗi dòng 1 link, dòng bắt đầu bằng `#` là ghi chú) rồi lưu lại.
2. Bấm đúp `print.bat` → tự động in từng file vào `pdfs/` và gộp toàn bộ theo đúng thứ tự thành `pdfs/merged.pdf`.

### Bằng dòng lệnh
```powershell
# In 1 link
node vnoi-print.mjs https://wiki.vnoi.info/vi/algo/algebra/euclid

# In danh sách link từ file .txt và gộp lại theo đúng thứ tự
node vnoi-print.mjs links.txt -m merged.pdf -o ./pdfs
```
