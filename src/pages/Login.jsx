import { useEffect, useState } from 'react';
import { Eye, EyeOff, GraduationCap, Loader2, Lock, User, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const REMEMBER_KEY = 'khdd_remember_username';

const ROLE_PRESETS = {
  teacher: {
    label: 'Giáo viên / Admin',
    icon: Users,
    placeholder: 'Tên đăng nhập',
    hint: 'Tài khoản giảng viên và quản trị viên do Quản trị viên cấp.',
    forgot: 'Giảng viên quên mật khẩu vui lòng liên hệ Quản trị viên để được cấp lại.',
  },
  student: {
    label: 'Sinh viên',
    icon: GraduationCap,
    placeholder: 'Mã sinh viên',
    hint: 'Tài khoản sinh viên đăng nhập bằng mã số sinh viên do giảng viên cấp.',
    forgot: 'Sinh viên quên mật khẩu vui lòng liên hệ giảng viên phụ trách lớp để đặt lại.',
  },
};

/* Họa tiết hình học trừu tượng nền xanh cyan → xanh ngọc → xanh lá giống mẫu */
function LeftPanelArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 560"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        <linearGradient id="loginBgGrad" x1="0%" y1="35%" x2="100%" y2="70%">
          <stop offset="0%" stopColor="#00a5e3" />
          <stop offset="48%" stopColor="#12b4a8" />
          <stop offset="100%" stopColor="#5cc989" />
        </linearGradient>
        <linearGradient id="blobLime" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e7ea4e" />
          <stop offset="100%" stopColor="#8bd45c" />
        </linearGradient>
        <linearGradient id="blobBlue" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00b4ec" />
          <stop offset="100%" stopColor="#0d97d5" />
        </linearGradient>
        <linearGradient id="circleLime" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#eaee4c" />
          <stop offset="100%" stopColor="#6ac458" />
        </linearGradient>
        <pattern id="hatchBlue" width="9" height="9" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="9" stroke="#0284c7" strokeWidth="2.2" strokeOpacity="0.45" />
        </pattern>
        <pattern id="hatchDark" width="8" height="8" patternTransform="rotate(38)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#0f766e" strokeWidth="1.8" strokeOpacity="0.28" />
        </pattern>
      </defs>

      {/* Nền gradient chính */}
      <rect width="600" height="560" fill="url(#loginBgGrad)" />

      {/* Họa tiết sọc chéo trên trái */}
      <path
        d="M15,92 C60,60 110,120 148,108 C178,98 186,142 152,162 C110,188 45,198 18,162 C0,138 -8,110 15,92 Z"
        fill="url(#hatchBlue)"
      />

      {/* Hình tròn sọc chéo giữa trên */}
      <circle cx="486" cy="118" r="48" fill="url(#hatchDark)" />

      {/* Khối xanh dương phía trên phải */}
      <path
        d="M315,-12 C310,60 358,125 426,120 C482,116 520,66 530,-12 Z"
        fill="url(#blobBlue)"
        opacity="0.88"
      />

      {/* Khối vàng chanh phía trên trái */}
      <path
        d="M-12,-10 C25,58 128,88 225,84 C308,81 360,34 374,-12 Z"
        fill="url(#blobLime)"
        opacity="0.92"
      />

      {/* Khối sọc chéo dưới trái */}
      <path
        d="M42,468 C90,440 165,456 204,505 C235,544 195,575 130,575 C60,575 12,520 42,468 Z"
        fill="url(#hatchBlue)"
      />

      {/* Khối vàng chanh lớn dưới phải */}
      <path
        d="M275,572 C292,495 362,468 446,474 C522,480 568,518 598,572 Z"
        fill="url(#blobLime)"
        opacity="0.94"
      />

      {/* Hình tròn vàng chanh ở hai mép */}
      <circle cx="-2" cy="378" r="30" fill="url(#circleLime)" />
      <circle cx="586" cy="206" r="24" fill="url(#circleLime)" opacity="0.95" />

      {/* Cụm 3 tam giác xanh dương phía trên */}
      <g fill="#029cd7" opacity="0.95">
        <polygon points="184,48 197,24 210,48" />
        <polygon points="212,48 225,24 238,48" />
        <polygon points="240,48 253,24 266,48" />
      </g>

      {/* Cụm 3 tam giác vàng chanh dưới trái */}
      <g fill="#e4ee4f" opacity="0.96">
        <polygon points="78,448 91,426 104,448" />
        <polygon points="106,448 119,426 132,448" />
        <polygon points="134,448 147,426 160,448" />
      </g>

      {/* Cụm 3 tam giác dọc vàng chanh bên phải */}
      <g fill="#f0ec4a" opacity="0.95">
        <polygon points="560,415 580,425 560,435" />
        <polygon points="560,439 580,449 560,459" />
        <polygon points="560,463 580,473 560,483" />
      </g>

      {/* Lớp phủ mờ nhẹ giúp chữ trắng luôn rõ nét */}
      <rect width="600" height="560" fill="#034d57" fillOpacity="0.16" />
    </svg>
  );
}

export default function Login() {
  const { login, branding } = useAuth();
  const [role, setRole] = useState('teacher');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setUsername(saved);
        setRemember(true);
      }
    } catch {
      /* bỏ qua nếu trình duyệt chặn localStorage */
    }
  }, []);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setInfo('');
    const u = username.trim();
    if (!u || !password) {
      setErr('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }
    setBusy(true);
    try {
      await login(u, password);
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, u);
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* bỏ qua */
      }
    } catch (e) {
      setErr(e.message || 'Đăng nhập thất bại');
    } finally {
      setBusy(false);
    }
  }

  const preset = ROLE_PRESETS[role];

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#f4f8fc] px-4 pt-6 pb-4 sm:px-8 sm:pt-10 sm:pb-6 lg:px-12">
      {/* Họa tiết nền ngoài khung thẻ giống mẫu */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none fixed inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="outerTeal" x1="0%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#0f766e" />
            <stop offset="55%" stopColor="#0a6c74" />
            <stop offset="100%" stopColor="#0b4f58" />
          </linearGradient>
        </defs>
        <rect width="1440" height="900" fill="#f7fafd" />
        <path
          d="M0,0 L430,0 C395,180 480,310 380,460 C275,620 140,740 165,900 L0,900 Z"
          fill="url(#outerTeal)"
        />
        <path
          d="M1110,0 C1180,145 1270,210 1440,220 L1440,0 Z"
          fill="#e7f0fa"
        />
        <ellipse cx="1180" cy="830" rx="340" ry="180" fill="#eef4fb" />
      </svg>

      {/* Thẻ đăng nhập trung tâm chia 2 cột */}
      <div className="relative z-10 grid w-full max-w-[960px] overflow-hidden rounded-2xl bg-white shadow-[0_24px_70px_-15px_rgba(10,60,72,0.28)] ring-1 ring-black/5 lg:grid-cols-[1.22fr_1fr]">
        {/* Cột trái — Giới thiệu Khoa Cơ khí - Xây dựng, Trường Cao đẳng An Giang */}
        <aside className="relative flex min-h-[340px] flex-col items-center justify-center overflow-hidden px-7 py-12 text-center text-white sm:px-10 sm:py-14 lg:min-h-[540px] lg:px-12 lg:py-14">
          <LeftPanelArt />

          <div className="relative z-10 flex w-full max-w-[420px] flex-col items-center gap-6">
            <div className="inline-flex items-center justify-center gap-2.5 rounded-full bg-white/22 px-6 py-2.5 text-sm font-extrabold uppercase tracking-[0.07em] text-white shadow-[0_6px_18px_rgba(0,0,0,0.12)] ring-1 ring-white/40 backdrop-blur-[3px] sm:text-base">
              <GraduationCap className="size-5 shrink-0 sm:size-[22px]" />
              <span>{branding?.school_name || 'Trường Cao đẳng An Giang'}</span>
            </div>

            <div className="flex flex-col items-center">
              <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.18)] sm:text-[1.9rem]">
                {branding?.department_name || 'Khoa Cơ khí - Xây dựng'}
              </h1>

              <span aria-hidden="true" className="my-4 h-1 w-14 rounded-full bg-[#f7fcca]/85 shadow-sm" />

              <p className="text-balance text-lg font-extrabold uppercase leading-snug tracking-[0.03em] text-[#f7fcca] drop-shadow-[0_2px_8px_rgba(0,0,0,0.2)] sm:text-[1.32rem]">
                {branding?.app_name || 'Theo dõi điểm danh và chuyên cần của sinh viên'}
              </p>

              <p className="mt-4 max-w-[360px] text-balance text-sm leading-relaxed text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.16)] sm:text-[15px]">
                {branding?.login_intro || 'Chào mừng quay trở lại! Hệ thống hỗ trợ quản lý buổi học, điểm danh, điểm tác phong và kết quả kiểm tra trực tuyến.'}
              </p>
            </div>
          </div>
        </aside>

        {/* Cột phải — Biểu mẫu đăng nhập */}
        <main className="flex flex-col justify-center bg-white px-7 py-10 sm:px-10 sm:py-12 lg:px-11">
          <div className="mx-auto w-full max-w-[330px]">
            <h2 className="text-[2rem] font-extrabold tracking-tight text-gray-800">
              Đăng nhập
            </h2>

            {/* Chọn vai trò gọn nhẹ */}
            <div
              role="tablist"
              aria-label="Vai trò"
              className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1"
            >
              {Object.entries(ROLE_PRESETS).map(([key, p]) => {
                const on = role === key;
                const Icon = p.icon;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => {
                      setRole(key);
                      setErr('');
                      setInfo('');
                    }}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-all ${
                      on
                        ? 'bg-white text-teal-700 shadow-sm'
                        : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span className="truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
              {/* Ô nhập tên đăng nhập kiểu capsule */}
              <div className="relative">
                <label htmlFor="username" className="sr-only">
                  {preset.placeholder}
                </label>
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-gray-400"
                />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  placeholder={preset.placeholder}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  aria-invalid={Boolean(err)}
                  className="h-12 w-full rounded-full border border-gray-300 bg-white pr-4 pl-11 text-sm text-gray-800 placeholder:text-gray-400 transition-colors focus:border-teal-500 focus:outline-none focus:ring-3 focus:ring-teal-500/15"
                />
              </div>

              {/* Ô nhập mật khẩu kiểu capsule */}
              <div className="relative">
                <label htmlFor="password" className="sr-only">
                  Mật khẩu
                </label>
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-gray-400"
                />
                <input
                  id="password"
                  name="password"
                  required
                  autoComplete="current-password"
                  type={showPw ? 'text' : 'password'}
                  placeholder="Mật khẩu"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(err)}
                  aria-describedby={err ? 'login-err' : undefined}
                  className="h-12 w-full rounded-full border border-gray-300 bg-white pr-11 pl-11 text-sm text-gray-800 placeholder:text-gray-400 transition-colors focus:border-teal-500 focus:outline-none focus:ring-3 focus:ring-teal-500/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-full text-gray-400 hover:text-gray-700"
                >
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>

              {/* Hàng Ghi nhớ & Quên mật khẩu */}
              <div className="flex items-center justify-between gap-2 px-1 text-xs">
                <label className="inline-flex cursor-pointer select-none items-center gap-2 text-gray-600">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="size-4 rounded border-gray-300 accent-teal-600"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setErr('');
                    setInfo(preset.forgot);
                  }}
                  className="font-semibold text-gray-600 transition-colors hover:text-teal-700"
                >
                  Quên mật khẩu?
                </button>
              </div>

              {err && (
                <p
                  id="login-err"
                  role="alert"
                  className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600 ring-1 ring-red-100"
                >
                  {err}
                </p>
              )}

              {info && (
                <p
                  role="status"
                  className="rounded-xl bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-800 ring-1 ring-teal-100"
                >
                  {info}
                </p>
              )}

              {/* Nút đăng nhập capsule gradient */}
              <button
                type="submit"
                disabled={busy}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00a9e8] via-[#12b7b1] to-[#3cc58b] text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(18,183,177,0.65)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </button>
            </form>

            <p className="mt-5 text-center text-xs leading-relaxed text-gray-500">
              {preset.hint}
            </p>
          </div>
        </main>
      </div>

      <footer className="relative z-10 mt-6 rounded-full bg-white/75 px-5 py-2 text-center text-xs font-semibold tracking-wide text-slate-600 shadow-xs backdrop-blur-[2px] sm:text-sm">
        KHOA CƠ KHÍ - XÂY DỰNG THUỘC TRƯỜNG CAO ĐẲNG AN GIANG 2026
      </footer>
    </div>
  );
}
