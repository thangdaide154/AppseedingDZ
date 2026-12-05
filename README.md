# DZ AI AUTO TẠO SEEDING (Design by Thắng Đại Đế)

Webapp tiếng Việt giúp nhập hoặc dán thông tin/link sản phẩm, chọn dạng seeding và mức độ chân thật, dùng OpenAI tạo kịch bản hội thoại Khách – Shop, chỉnh sửa 2 cột trực quan và tải bộ ảnh feedback PNG chuẩn kích thước (`2160 × 1920` ghép 2 khung dọc hoặc `1080 × 1920` một khung dọc).

## 1. Deploy lên Render.com (Khuyên dùng — chạy 24/7 kể cả khi tắt máy)

> Không cần đăng nhập bằng GitHub (có thể tạo tài khoản Render bằng Email/Google rồi dán link repo công khai).

1. Truy cập https://dashboard.render.com/register và đăng ký bằng **Email** hoặc **Google**.
2. Bấm **New +** -> **Web Service**.
3. Chọn **Public Git Repository** và dán:
   ```text
   https://github.com/thangdaide154/AppseedingDZ
   ```
4. Điền các thông số sau:
   - **Name**: `appseeding-dz`
   - **Region**: `Singapore (Southeast Asia)`
   - **Branch**: `main`
   - **Runtime**: `Node`
   - **Build Command**: `npm install --include=dev && NODE_OPTIONS="--max-old-space-size=420" npm run build`
   - **Start Command**: `NODE_OPTIONS="--max-old-space-size=420" npm run start`
   - **Instance Type**: `Free`
5. Kéo xuống mục **Environment Variables**, thêm:
   - `OPENAI_API_KEY`: Khóa API OpenAI dùng chung cho mọi người truy cập web.
   - `OPENAI_MODEL`: `gpt-4o-mini`
6. Bấm **Deploy Web Service**. Sau vài phút Render sẽ cấp link công khai dạng `https://appseeding-dz.onrender.com` để mọi người dùng bất kể khi bạn tắt máy.

> **Lưu ý**:
> - Mỗi người dùng tự lưu bản nháp và ảnh tải lên trong IndexedDB của trình duyệt cá nhân, không bị ghi đè lẫn nhau.
> - Gói Free của Render sẽ tạm ngủ nếu 15 phút không có ai truy cập (lần mở lại đầu tiên mất ~30–50 giây để đánh thức server).

## 2. Chạy cục bộ (Local)

```bash
cp .env.example .env.local
# Điền OPENAI_API_KEY vào .env.local
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000` (hoặc build production với `npm run build && npm run start`).
