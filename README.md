# VNOI Wiki Printer

CLI in bài viết từ [VNOI Wiki](https://wiki.vnoi.info) ra PDF A4 tiết kiệm giấy:
- Giữ nguyên công thức KaTeX, màu code, hình ảnh, markdown.
- Font **Times New Roman 12pt** (chuẩn Word), nén khoảng trắng, lề hẹp `7mm × 8mm`.
- Tự động bung toàn bộ spoiler (`<details>`, chứng minh, khối ẩn).
- Tự động xóa breadcrumb, metadata, khung Tác giả/Reviewer, mục Luyện tập, Tài liệu tham khảo và nút Bài trước/Bài tiếp (giữ lại Bài tập áp dụng).
- Tên file PDF mặc định lấy theo từ cuối của link (VD: `.../euclid` → `pdfs/euclid.pdf`).

## Yêu cầu
- Node.js (v18+)
- Google Chrome hoặc Microsoft Edge cài sẵn trên máy

## Cài đặt
```powershell
npm install
```

## Cách dùng

### Nhanh bằng `print.bat` (Windows)
- Nhấp đúp `print.bat`, dán link VNOI Wiki (hoặc kéo thả file `.txt` chứa nhiều link) rồi nhấn Enter.

### Bằng dòng lệnh
```powershell
# In 1 link
node vnoi-print.mjs https://wiki.vnoi.info/vi/algo/algebra/euclid

# In nhiều link cùng lúc
node vnoi-print.mjs <url1> <url2>

# In hàng loạt từ file .txt (mỗi dòng 1 link)
node vnoi-print.mjs urls.txt -o ./tai-lieu
```
