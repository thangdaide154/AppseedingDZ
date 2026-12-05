# SeedingChat Studio

Webapp tiếng Việt hỗ trợ đội nội dung nhập thông tin sản phẩm, đề xuất ý tưởng seeding qua OpenAI, tạo kịch bản hội thoại Khách – Shop, chỉnh sửa trực quan từng dòng và xuất ảnh PNG chuẩn kích thước (1080×1080 hai khung cạnh nhau hoặc 1080×1920 một khung dọc).

## 1. Yêu cầu môi trường

- Node.js 20+ (đã kiểm thử với Node v22)
- Khóa API OpenAI (`OPENAI_API_KEY`) nếu muốn dùng các tính năng gợi ý AI (không bắt buộc để nhập tay, chỉnh sửa và xuất ảnh PNG)

## 2. Cấu hình OpenAI

Sao chép tệp mẫu `.env.example` thành `.env.local` ở thư mục gốc dự án:

```bash
cp .env.example .env.local
```

Điền khóa API vào `.env.local`:

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```

- `OPENAI_API_KEY` chỉ được đọc ở máy chủ trong `src/lib/openai-server.ts` và các API route `/api/ai/*`, không bao giờ gửi xuống trình duyệt hoặc ghi ra log.
- Có thể đổi model OpenAI bằng biến `OPENAI_MODEL` trong `.env.local`.

## 3. Cài đặt và chạy ứng dụng

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Build chạy production

```bash
npm run build
npm run start
```

## 4. Tính năng chính

1. **Thông tin sản phẩm & Thư viện ảnh**: Nhập tên sản phẩm, dữ kiện hoặc dán mô tả tự do, bổ sung tùy chọn (giá, bảo hành, xưng hô, mục tiêu, điều cần tránh) và tải ảnh sản phẩm (lưu cục bộ trên IndexedDB).
2. **Đề xuất 3 ý tưởng seeding & Tạo hội thoại**: Gọi OpenAI tách biệt 2 bước (ý tưởng -> hội thoại) với JSON Schema nghiêm ngặt, cho phép sửa trực tiếp từng trường ý tưởng hoặc tự nhập ý tưởng trước khi sinh hội thoại.
3. **Biên tập thời gian thực**: Chỉnh mọi trường (vai gửi, nội dung nhiều dòng, emoji, giờ, avatar, album nhiều ảnh, cảm xúc, màu sắc, cỡ chữ, kéo thả/đổi thứ tự, ngắt khung chủ động, viết lại từng tin nhắn). Mọi thay đổi hiện ngay trên bản xem trước.
4. **Xuất PNG chuẩn pixel**:
   - **Hai khung cạnh nhau**: `1080 × 1080 px` (đọc hết cột trái rồi sang cột phải, tự đánh số `-01.png`, `-02.png`...).
   - **Một khung dọc**: `1080 × 1920 px`.
   - Gắn nhãn `"Hội thoại minh họa"` trên từng khung, kiểm tra ảnh hỏng/ô chờ chưa điền trước khi xuất và chỉ xuất khung hội thoại (không có nút quản trị).
