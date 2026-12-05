# DZ AI AUTO TẠO SEEDING (Design by Thắng Đại Đế)

Webapp tiếng Việt giúp nhập hoặc dán thông tin/link sản phẩm, chọn dạng seeding và mức độ chân thật, dùng OpenAI tạo kịch bản hội thoại Khách – Shop, chỉnh sửa 2 cột trực quan và tải bộ ảnh feedback PNG chuẩn kích thước (`2160 × 1920` ghép 2 khung dọc hoặc `1080 × 1920` một khung dọc).

## 1. Deploy lên Vercel để mọi người cùng sử dụng

1. Truy cập https://vercel.com/new (đăng nhập bằng GitHub).
2. Chọn **Import** repository `thangdaide154/AppseedingDZ`.
3. Ở mục **Environment Variables**, thêm:
   - `OPENAI_API_KEY`: Khóa API OpenAI dùng chung cho mọi người truy cập web.
   - `OPENAI_MODEL`: `gpt-4o-mini` *(tùy chọn)*.
4. Bấm **Deploy**. Sau ~1 phút Vercel sẽ cấp link `.vercel.app` để chia sẻ cho mọi người sử dụng ngay.

> **Lưu ý**: Mỗi người dùng tự lưu bản nháp và ảnh tải lên trong IndexedDB của trình duyệt cá nhân, không bị ghi đè lẫn nhau khi nhiều người truy cập cùng lúc.

## 2. Chạy cục bộ (Local)

```bash
cp .env.example .env.local
# Điền OPENAI_API_KEY vào .env.local
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000` (hoặc build production với `npm run build && npm run start`).
