# 📚 Điểm danh & Chấm điểm — Khoa Cơ khí

Hệ thống web **điểm danh và chấm điểm kiểm tra** dành cho **giáo viên**, **sinh viên** và **quản trị**, giao diện màu chủ đạo **xanh lá + trắng**, chữ đổi màu **đen / đỏ / vàng** theo mức cảnh báo.

> **Công nghệ:** Node.js (API + SQLite) · React 19 · Vite · Tailwind CSS 4 · shadcn/ui style (CVA + Radix pattern) · SheetJS (đọc Excel)

---

## ✨ Tính năng chính

| Vai trò | Quyền hạn |
|---|---|
| **Quản trị** | Toàn quyền; cấp tài khoản **admin / giáo viên / sinh viên**; cấu hình tỷ lệ vắng, trọng số điểm; sao lưu & khôi phục CSDL; xem nhật ký. |
| **Giáo viên** | Tạo lớp (tay hoặc **từ file**), nhập danh sách SV từ **Excel / CSV / TXT**, thêm buổi lẻ hoặc **tạo hàng loạt theo định kỳ** (chọn thứ + khoảng ngày), điểm danh, ghi vi phạm, chấm điểm, cấp tài khoản SV. |
| **Sinh viên** | Đăng nhập bằng mã SV (do giáo viên cấp), xem lịch sử điểm danh, điểm kiểm tra, vi phạm và điểm tác phong của bản thân. |

### Điểm tác phong (tự động)
- Điểm khởi điểm **10**, trừ dần theo quy định:

| Loại | Điểm |
|---|---|
| Vắng không phép (**V**) | −1.0 |
| Vắng có phép (**P**) | −0.5 |
| Vi phạm khác (dép, trễ, xem điện thoại, chơi game…) | −0.5 |
| Buộc học lại | −2.0 |
| Phát biểu / dọn vệ sinh | +0.5 |

- Màu hiển thị: **xanh** ≥ 6.5 · **vàng** 5–6.5 · **đỏ** < 5 · **đỏ đậm** khi vượt tỷ lệ vắng cho phép (mặc định 20%).

### Điểm học phần
`Điểm = tổng(điểm × trọng số) / tổng trọng số` — trọng số mặc định: Thường xuyên 20% · Giữa kỳ 30% · Cuối kỳ 50%.

---

## 🚀 Cài đặt & chạy

**Yêu cầu:** Node.js ≥ 22.5 (dùng `node:sqlite` có sẵn, không cần cài database).

```bash
npm install
npm run build      # build giao diện vào thư mục dist/
npm start          # build + chạy server
# hoặc chỉ chạy server khi đã build:
node server.js
```

Mở trình duyệt: **http://localhost:3100**

### Chế độ phát triển (hot-reload giao diện)
```bash
# Cửa sổ 1 — API + DB
node server.js
# Cửa sổ 2 — Vite dev server (proxy /api sang :3100)
npm run dev
```

---

## 🔑 Tài khoản mặc định

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Quản trị (mẫu) | `admin` | *tự sinh, in ra một lần khi khởi tạo CSDL lần đầu* |
| Giáo viên (mẫu) | `gv.anh` | `Gv@123456` |
| Sinh viên (mẫu) | `CK24OT3301` | `123456` |

> Mật khẩu SV mặc định khi giáo viên cấp tài khoản: **123456** (cấu hình qua `STUDENT_PASSWORD` trong `.env`).

### Quên mật khẩu quản trị?

Tài khoản `admin` mặc định sẽ **tự khoá** ngay khi có một quản trị viên khác đang hoạt động (tránh dùng mật khẩu công khai cũ).
Nếu khoá hết quản trị, chạy lệnh sau để cấp lại một tài khoản khôi phục (mật khẩu ngẫu nhiên, in ra một lần):

```bash
node server.js --reset-admin
```

Sau khi đăng nhập, hãy đổi mật khẩu ngay trong menu tài khoản.

---

## ⚙️ Cấu hình (`.env`)

```ini
PORT=3100
HOST=0.0.0.0
STUDENT_PASSWORD=123456

# Sao lưu tự động hằng ngày
BACKUP_HOUR=23
BACKUP_KEEP=14

# (Tuỳ chọn) mật khẩu quản trị khi khởi tạo / --reset-admin
# ADMIN_PASSWORD=
```

---

## 📥 Nhập danh sách sinh viên từ file

Hỗ trợ **Excel (.xlsx/.xls)** và **CSV/TXT** (phẩy, chấm phẩy hoặc tab). Cột tối thiểu:

| Mã SV | Họ tên | Ngày sinh |
|---|---|---|
| CK24OT3301 | Lê Hùng Anh | 10/04/2009 |

- Ngày sinh **dd/mm/yyyy** (tự nhận diện cả `yyyy-mm-dd` và số serial Excel).
- Giáo viên có thể **tạo lớp mới + nhập danh sách trong một bước** (nút **“Tạo lớp bằng file”**).
- Hệ thống tự cấp tài khoản đăng nhập cho từng sinh viên sau khi nhập.
- Có thể sửa trực tiếp ô trong bảng xem trước trước khi lưu.

---

## 🌐 Truy cập trong mạng WLAN

Server lắng nghe `0.0.0.0`, nên điện thoại cùng Wi-Fi có thể vào bằng `http://<IP-máy-tính>:3100`.
Nếu Windows Firewall chặn, mở cổng bằng PowerShell **quyền Administrator**:

```powershell
New-NetFirewallRule -DisplayName "Web Diem Danh (3100)" -Direction Inbound -Protocol TCP -LocalPort 3100 -Action Allow -Profile Private
```

Lấy IP máy: `Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' }`

---

## 🔁 Tạo buổi học định kỳ

Trong tab **Điểm danh** → nút **Thêm buổi** có 2 chế độ:

| Chế độ | Dùng khi |
|---|---|
| **Một buổi** | Thêm lẻ một ngày cụ thể |
| **Định kỳ** | Chọn **Từ ngày → Đến ngày**, tích **các thứ trong tuần** (T2…CN), giờ bắt đầu/kết thúc, số tiết → hệ thống xem trước danh sách ngày và tạo hàng loạt |

- Ngày đã có buổi cùng giờ sẽ **tự bỏ qua** (không báo lỗi), hiển thị rõ “tạo X buổi / bỏ qua Y buổi”.
- Tối đa 200 buổi mỗi lần tạo, khoảng thời gian tối đa 400 ngày.

---

## 💾 Sao lưu & khôi phục

- **Tự động** sao lưu mỗi ngày lúc `BACKUP_HOUR` (mặc định 23:00) và ngay khi khởi động server nếu hôm đó chưa có bản nào.
- Bản sao lưu nằm trong `data/backups/`, tên dạng `diemdanh_YYYY-MM-DD_HH-mm-ss_auto.db`, **giữ `BACKUP_KEEP` bản gần nhất** (mặc định 14).
- Vào **Cấu hình hệ thống → An toàn dữ liệu** để:
  - xem danh sách bản sao lưu (thời điểm, dung lượng, tự động/thủ công),
  - bấm **Sao lưu ngay**,
  - bấm **Khôi phục** (hệ thống tự tạo một bản an toàn trước khi ghi đè; sau khi khôi phục mọi người phải đăng nhập lại).

---

## ⚡ Chạy tự động khi khởi động Windows

| Tệp | Tác dụng |
|---|---|
| `start.bat` | Cài thư viện/build nếu cần rồi chạy server (hiện cửa sổ) |
| `stop.bat` | Dừng **đúng tiến trình** đang nghe cổng của ứng dụng |
| `restart.bat` | Dừng rồi chạy lại |
| `install-autostart.ps1` | Cài Task Scheduler: tự chạy server ẩn khi đăng nhập Windows |
| `uninstall-autostart.ps1` | Gỡ tự khởi động |

```powershell
powershell -ExecutionPolicy Bypass -File .\install-autostart.ps1
```

> Không cần quyền Administrator. Nếu muốn chạy 24/7 kể cả khi đăng xuất, có thể cài thành Windows Service (nssm/node-windows) — cần quyền Administrator.

---

## 🗂️ Cấu trúc dự án

```
web-diem-danh/
├─ server.js                 # HTTP server + API (Node thuần + SQLite)
├─ seed.js                   # Dữ liệu mẫu (17 SV, 14 buổi, 4 đầu điểm)
├─ start.bat · stop.bat · restart.bat   # Chạy / dừng / chạy lại nhanh
├─ install-autostart.ps1 · uninstall-autostart.ps1
├─ run-hidden.vbs · start-server.bat    # Chạy ẩn khi đăng nhập Windows
├─ index.html                # HTML gốc của Vite
├─ vite.config.js            # Alias @ → /src, proxy /api
├─ data/
│  ├─ diemdanh.db            # CSDL SQLite (không đưa lên git)
│  └─ backups/               # Bản sao lưu tự động/thủ công (không đưa lên git)
└─ src/
   ├─ main.jsx  ·  App.jsx   # Khởi động + định tuyến hash
   ├─ index.css              # Tailwind + design tokens
   ├─ lib/                   # api client, utils, đọc file Excel/CSV
   ├─ context/AuthContext.jsx
   ├─ components/
   │  ├─ AppShell.jsx        # Sidebar + thanh di động
   │  ├─ ImportStudentsModal.jsx
   │  └─ ui/                 # Button, Card, Input, Modal, Toast, Tabs…
   └─ pages/
      ├─ Login.jsx
      ├─ ClassesPage.jsx
      ├─ StudentPage.jsx
      ├─ class/              # Điểm danh · Tác phong · Điểm thi · Tài khoản SV
      └─ admin/              # Tổng quan · Tài khoản · Giáo viên · Cấu hình · Nhật ký
```

---

## 🔒 Ghi chú bảo mật

- Mật khẩu băm bằng **scrypt**; phiên đăng nhập dùng **HMAC-signed token** trong cookie `HttpOnly` (hết hạn sau 12 giờ).
- **Dữ liệu thật** (thư mục `data/`, `.env`) đã được đưa vào `.gitignore` — **không** tự đẩy lên GitHub.
- Tài khoản `admin` dùng mật khẩu công khai cũ sẽ **tự khoá** khi đã có quản trị viên khác; khôi phục bằng `node server.js --reset-admin`.
- Khi **khôi phục CSDL**, khoá ký phiên được đổi mới → mọi phiên cũ bị huỷ, buộc đăng nhập lại.
- Nên bật **HTTPS** nếu mở ra Internet (đặt sau Nginx/IIS hoặc Cloudflare Tunnel).

---

## 📸 Giao diện

Chủ đề xanh lá chủ đạo, thẻ trắng, bo góc mềm; cột mốc điểm 10 tác phong, ma trận điểm danh cuộn được, cảnh báo đỏ/vàng theo tỷ lệ vắng.
