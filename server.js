/* ============================================================
   server.js — API + phục vụ giao diện (Node.js thuần + SQLite)
   Chạy:  node server.js   ->  http://localhost:3000
   ============================================================ */
import { createServer } from 'node:http';
import { readFile, stat, mkdir, readdir, unlink, copyFile } from 'node:fs/promises';
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { seedDatabase } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* không có .env */ }
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const COOKIE = 'khdd_token';
const TOKEN_TTL = 1000 * 60 * 60 * 12; // 12 giờ
const MAX_BODY = 1024 * 1024;
const ADMIN_PASSWORD_FROM_ENV = process.env.ADMIN_PASSWORD || '';
const ADMIN_PASSWORD = ADMIN_PASSWORD_FROM_ENV || 'Blad@123';
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'Blad@123';

/* Mã loại điểm (+) / trừ (-) */
const CODES = {
  V: { label: 'Vắng (không phép)', points: -1 },
  P: { label: 'Vắng có phép', points: -0.5 },
  RD: { label: 'Ra chơi xin về', points: -0.5 },
  SDT: { label: 'Xem điện thoại', points: -0.5 },
  GAME: { label: 'Chơi game', points: -0.5 },
  LIVE: { label: 'Livestream', points: -0.5 },
  DEP: { label: 'Không đúng tác phong (dép...)', points: -0.5 },
  TRE: { label: 'Đi trễ', points: -0.5 },
  TAI: { label: 'Tai nghe / Ngủ / Nói chuyện', points: -0.5 },
  LOAI: { label: 'Buộc phải học lại', points: -2 },
  DON: { label: 'Dọn vệ sinh', points: 0.5 },
  PHATS: { label: 'Phát biểu (cộng điểm)', points: 0.5 },
  KHAC: { label: 'Vi phạm khác', points: -0.5 },
};

/* ----------------------------- CSDL ----------------------------- */
const dataDir = path.join(__dirname, 'data');
await mkdir(dataDir, { recursive: true });
const DB_PATH = path.join(dataDir, 'diemdanh.db');
const backupDir = path.join(dataDir, 'backups');

/* Mở CSDL. Tách riêng để có thể đóng/mở lại khi khôi phục bản sao lưu. */
let db;
function openDatabase() {
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  return db;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS config (
  key   TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin','teacher','student')),
  full_name     TEXT NOT NULL,
  student_id    TEXT UNIQUE,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS students (
  id         TEXT PRIMARY KEY,
  full_name  TEXT NOT NULL,
  dob        TEXT,
  class_code TEXT
);
CREATE TABLE IF NOT EXISTS classes (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  subject    TEXT,
  semester   TEXT,
  schedule   TEXT,
  credit     INTEGER DEFAULT 0,
  teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS enrollments (
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id   TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  PRIMARY KEY (student_id, class_id)
);
CREATE TABLE IF NOT EXISTS sessions (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  date     TEXT NOT NULL,
  start_h  TEXT NOT NULL DEFAULT '07:00',
  end_h    TEXT NOT NULL DEFAULT '11:30',
  periods  INTEGER NOT NULL DEFAULT 4,
  note     TEXT,
  UNIQUE (class_id, date, start_h)
);
CREATE TABLE IF NOT EXISTS records (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status     TEXT NOT NULL CHECK (status IN ('present','V','P','exempt','late')),
  note       TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE (session_id, student_id)
);
CREATE TABLE IF NOT EXISTS deductions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id    TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  session_id  INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  amount      REAL NOT NULL DEFAULT 0,
  note        TEXT,
  created_by  INTEGER,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS exams (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id   TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  code       TEXT NOT NULL,
  name       TEXT NOT NULL,
  exam_date  TEXT,
  max_score  REAL NOT NULL DEFAULT 10,
  exam_type  TEXT NOT NULL DEFAULT 'TX' CHECK (exam_type IN ('TX','GK','CK')),
  weight     REAL NOT NULL DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS exam_scores (
  exam_id    INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score      REAL,
  note       TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (exam_id, student_id)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER,
  action     TEXT NOT NULL,
  target     TEXT,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_class_date ON sessions(class_id, date);
CREATE INDEX IF NOT EXISTS idx_records_session ON records(session_id);
CREATE INDEX IF NOT EXISTS idx_ded_student ON deductions(student_id, class_id);
CREATE INDEX IF NOT EXISTS idx_scores_student ON exam_scores(student_id);
`;

openDatabase();
function q1(sql, ...a) { return db.prepare(sql).get(...a); }
function qa(sql, ...a) { return db.prepare(sql).all(...a); }
function run(sql, ...a) { return db.prepare(sql).run(...a); }
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* Nâng cấp CSDL cũ: bổ sung trạng thái điểm danh "late" (đi trễ) */
function migrateRecordsStatus() {
  const row = q1("SELECT sql FROM sqlite_master WHERE type='table' AND name='records'");
  if (!row || String(row.sql).includes("'late'")) return;
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`CREATE TABLE records_new (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      status     TEXT NOT NULL CHECK (status IN ('present','V','P','exempt','late')),
      note       TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      UNIQUE (session_id, student_id)
    )`);
    db.exec(`INSERT INTO records_new(id,session_id,student_id,status,note,updated_at)
             SELECT id,session_id,student_id,status,note,updated_at FROM records`);
    db.exec('DROP TABLE records');
    db.exec('ALTER TABLE records_new RENAME TO records');
    db.exec('CREATE INDEX IF NOT EXISTS idx_records_session ON records(session_id)');
    db.exec('COMMIT');
    console.log('  ⚙️  Đã nâng cấp bảng điểm danh (thêm trạng thái "Trễ")');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}
migrateRecordsStatus();

/* Nâng cấp CSDL cũ: bổ sung các cột tự điểm danh GPS cho sessions và records */
function ensureColumn(table, column, definition) {
  const cols = qa(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
function migrateCheckinGps() {
  ensureColumn('sessions', 'checkin_open', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('sessions', 'checkin_opened_at', 'TEXT');
  ensureColumn('sessions', 'checkin_closed_at', 'TEXT');
  ensureColumn('sessions', 'checkin_radius_m', 'INTEGER NOT NULL DEFAULT 1000');
  ensureColumn('sessions', 'teacher_lat', 'REAL');
  ensureColumn('sessions', 'teacher_lng', 'REAL');
  ensureColumn('sessions', 'teacher_accuracy', 'REAL');
  ensureColumn('sessions', 'teacher_loc_updated_at', 'TEXT');
  ensureColumn('sessions', 'teacher_id_opened', 'INTEGER');

  ensureColumn('records', 'source', "TEXT NOT NULL DEFAULT 'teacher'");
  ensureColumn('records', 'student_lat', 'REAL');
  ensureColumn('records', 'student_lng', 'REAL');
  ensureColumn('records', 'student_accuracy', 'REAL');
  ensureColumn('records', 'distance_m', 'REAL');
  ensureColumn('records', 'checkin_at', 'TEXT');
}
migrateCheckinGps();

/* ------------------------------ Auth ------------------------------ */
function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(pw, salt, 64).toString('hex')}`;
}
function verifyPassword(pw, stored) {
  try {
    const [, salt, hash] = stored.split('$');
    const calc = scryptSync(pw, salt, 64);
    const saved = Buffer.from(hash, 'hex');
    return calc.length === saved.length && timingSafeEqual(calc, saved);
  } catch { return false; }
}

const jwtSecretRow = () => q1('SELECT value FROM config WHERE key=?', 'jwt_secret');
function loadJwtSecret() {
  const row = jwtSecretRow();
  if (row) return row.value;
  const s = randomBytes(48).toString('hex');
  run('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)', 'jwt_secret', s);
  return s;
}
let jwtSecret = loadJwtSecret();

const STUDENT_HASH = hashPassword(process.env.STUDENT_PASSWORD || '123456');
const TEACHER_HASH = hashPassword(TEACHER_PASSWORD);
const ADMIN_HASH = hashPassword(ADMIN_PASSWORD);

function signToken(payload) {
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', jwtSecret).update(p).digest('base64url');
  return `${p}.${sig}`;
}
function verifyToken(token) {
  if (!token) return null;
  const [p, sig] = String(token).split('.');
  if (!p || !sig) return null;
  const expect = createHmac('sha256', jwtSecret).update(p).digest('base64url');
  if (expect.length !== sig.length || !timingSafeEqual(Buffer.from(expect), Buffer.from(sig))) return null;
  try {
    const data = JSON.parse(Buffer.from(p, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch { return null; }
}
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1));
  }
  return out;
}
function getAuth(req) {
  const data = verifyToken(parseCookies(req)[COOKIE]);
  if (!data) return null;
  const user = q1('SELECT id, username, role, full_name, student_id, status FROM users WHERE id=?', data.uid);
  if (!user || user.status !== 'active') return null;
  return user;
}
function audit(userId, action, target, detail) {
  try {
    run('INSERT INTO audit_log(user_id,action,target,detail) VALUES(?,?,?,?)',
      userId ?? null, action, target ?? null, detail ? String(detail).slice(0, 500) : null);
  } catch { /* bỏ qua */ }
}

/* ---------------------------- Helpers ---------------------------- */
class HttpError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const assert = (cond, msg, status = 400) => { if (!cond) throw new HttpError(msg, status); };

function canAccessClass(user, classId) {
  const cls = q1('SELECT * FROM classes WHERE id=?', classId);
  if (!cls) return null;
  if (user.role === 'admin') return cls;
  if (user.role === 'teacher') return cls.teacher_id === user.id ? cls : null;
  if (user.role === 'student') {
    const ok = q1('SELECT 1 AS x FROM enrollments WHERE class_id=? AND student_id=?', classId, user.student_id);
    return ok ? cls : null;
  }
  return null;
}

function getSetting(key, def) {
  const row = q1('SELECT value FROM config WHERE key=?', key);
  return row ? row.value : def;
}

function examTypesConfig() {
  const row = q1('SELECT value FROM config WHERE key=?', 'exam_types');
  if (row) { try { return JSON.parse(row.value); } catch { /* bỏ qua */ } }
  return [
    { key: 'TX', name: 'Thường xuyên', weight: 20 },
    { key: 'GK', name: 'Giữa kỳ', weight: 30 },
    { key: 'CK', name: 'Cuối kỳ', weight: 50 },
  ];
}

/* Tìm sinh viên theo mã SV (không phân biệt hoa/thường để luôn gộp về cùng 1 tài khoản) */
function findStudentById(rawId) {
  const sid = String(rawId || '').trim();
  if (!sid) return null;
  return q1('SELECT * FROM students WHERE id=? COLLATE NOCASE', sid);
}

/* Ngày hôm nay theo múi giờ Việt Nam (YYYY-MM-DD) */
function todayVN() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/* Thời gian hiện tại theo múi giờ Việt Nam */
function nowVN() {
  const d = new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t) => parts.find((p) => p.type === t)?.value || '00';
    const hh = get('hour') === '24' ? '00' : get('hour');
    const mm = get('minute');
    const ss = get('second');
    const date = `${get('year')}-${get('month')}-${get('day')}`;
    const time = `${hh}:${mm}`;
    return { date, time, minutes: Number(hh) * 60 + Number(mm), iso: `${date} ${hh}:${mm}:${ss}` };
  } catch {
    const iso = d.toISOString();
    const date = iso.slice(0, 10);
    const time = iso.slice(11, 16);
    const [hh, mm] = time.split(':').map(Number);
    return { date, time, minutes: hh * 60 + mm, iso: `${date} ${iso.slice(11, 19)}` };
  }
}

function parseHHMM(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const hh = Number(m[1]), mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

const CHECKIN_RADIUS_DEFAULT = 1000; // 1 KM
const REMINDER_LEAD_MIN = 10; // Nhắc GV trước giờ học 10 phút

function validCoords(lat, lng) {
  const la = Number(lat), ln = Number(lng);
  return Number.isFinite(la) && Number.isFinite(ln) && la >= -90 && la <= 90 && ln >= -180 && ln <= 180;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/* Tính điểm tác phong cho 1 SV trong 1 lớp */
function studentClassStats(classId, studentId, opts = {}) {
  const upToDate = opts.upToDate || null;
  const sessions = upToDate
    ? qa('SELECT id FROM sessions WHERE class_id=? AND date<=?', classId, upToDate)
    : qa('SELECT id FROM sessions WHERE class_id=?', classId);
  const recs = upToDate
    ? qa('SELECT r.session_id, r.status FROM records r JOIN sessions s ON s.id=r.session_id WHERE s.class_id=? AND r.student_id=? AND s.date<=?', classId, studentId, upToDate)
    : qa('SELECT r.session_id, r.status FROM records r JOIN sessions s ON s.id=r.session_id WHERE s.class_id=? AND r.student_id=?', classId, studentId);
  const recMap = new Map(recs.map((r) => [r.session_id, r.status]));
  const total = sessions.length;
  let absent = 0, absentNoPerm = 0, absentPerm = 0, exempt = 0, late = 0;
  for (const s of sessions) {
    const st = recMap.get(s.id) || 'present';
    if (st === 'V') { absent++; absentNoPerm++; }
    else if (st === 'P') { absent++; absentPerm++; }
    else if (st === 'exempt') exempt++;
    else if (st === 'late') late++;
  }
  const ded = upToDate
    ? qa(`SELECT d.type, SUM(d.amount) AS sum, COUNT(*) AS cnt
          FROM deductions d LEFT JOIN sessions s ON s.id=d.session_id
          WHERE d.class_id=? AND d.student_id=? AND (s.date IS NULL OR s.date<=?)
          GROUP BY d.type`, classId, studentId, upToDate)
    : qa('SELECT type, SUM(amount) AS sum, COUNT(*) AS cnt FROM deductions WHERE class_id=? AND student_id=? GROUP BY type', classId, studentId);
  const dedMap = {};
  for (const d of ded) dedMap[d.type] = { sum: round1(d.sum || 0), cnt: d.cnt };
  const penalty = round1(ded.reduce((a, d) => a + (d.sum || 0), 0));
  return {
    totalSessions: total,
    absences: absent,
    absent: absentNoPerm,
    absentPerm,
    exempt,
    late,
    absentPercent: total ? round1((absent / total) * 100) : 0,
    deductions: dedMap,
    penalty,
    conduct: round2(Math.max(0, 10 + penalty)),
  };
}

function attendancePolicyStatus(stats, maxPct) {
  if (!maxPct) return { level: 'ok', label: 'Theo dõi' };
  if (!stats.totalSessions) return { level: 'ok', label: 'Chưa có buổi học' };
  const ratio = stats.absences / stats.totalSessions;
  const limit = maxPct / 100;
  if (ratio >= limit) return { level: 'bad', label: 'Vượt quá - Không đủ điều kiện thi' };
  if (ratio >= limit * 0.7) return { level: 'warn', label: 'Sắp vượt quá - Chú ý' };
  return { level: 'ok', label: 'Trong giới hạn' };
}

/* ------------------------- Sao lưu CSDL ------------------------- */
const BACKUP_HOUR = Math.min(23, Math.max(0, Number(process.env.BACKUP_HOUR ?? 23)));
const BACKUP_KEEP = Math.max(3, Math.min(365, Number(process.env.BACKUP_KEEP ?? 14)));
const pad2 = (n) => String(n).padStart(2, '0');
function stamp(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`;
}
const today = () => stamp().slice(0, 10);

async function listBackups() {
  await mkdir(backupDir, { recursive: true });
  const files = await readdir(backupDir);
  const out = [];
  for (const f of files) {
    if (!f.endsWith('.db')) continue;
    const st = await stat(path.join(backupDir, f)).catch(() => null);
    if (st) out.push({ file: f, size: st.size, created_at: st.mtime.toISOString(), auto: f.includes('_auto') });
  }
  return out.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}

async function createBackup(tag = 'manual') {
  await mkdir(backupDir, { recursive: true });
  const file = `diemdanh_${stamp()}${tag === 'auto' ? '_auto' : ''}.db`;
  const target = path.join(backupDir, file);
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  const all = await listBackups();
  for (const old of all.slice(BACKUP_KEEP)) await unlink(path.join(backupDir, old.file)).catch(() => {});
  return { file, size: (await stat(target)).size };
}

/* Tự động sao lưu mỗi ngày 1 lần (kể cả khi vừa khởi động server) */
async function autoBackupIfNeeded() {
  const d = today();
  if (getSetting('last_auto_backup', '') === d) return false;
  const r = await createBackup('auto');
  run("INSERT OR REPLACE INTO config(key,value) VALUES('last_auto_backup',?)", d);
  audit(null, 'auto_backup', r.file);
  return r.file;
}

function nextBackupTime() {
  const next = new Date();
  next.setHours(BACKUP_HOUR, 0, 0, 0);
  if (next <= new Date()) next.setDate(next.getDate() + 1);
  return next;
}

function scheduleDailyBackup() {
  const next = nextBackupTime();
  const timer = setTimeout(async () => {
    try { await autoBackupIfNeeded(); } catch (e) { console.error('auto backup:', e.message); }
    scheduleDailyBackup();
  }, next - new Date());
  timer.unref?.();
}

/* Khôi phục CSDL từ 1 bản sao lưu (tạo bản an toàn trước khi ghi đè) */
async function restoreBackup(file) {
  const safeName = path.basename(String(file || ''));
  assert(/^[\w.-]+\.db$/.test(safeName), 'Tên tệp sao lưu không hợp lệ');
  const src = path.join(backupDir, safeName);
  const st = await stat(src).catch(() => null);
  assert(st, 'Không tìm thấy bản sao lưu', 404);
  const safety = await createBackup('manual');
  db.close();
  for (const ext of ['-wal', '-shm']) await unlink(DB_PATH + ext).catch(() => {});
  await copyFile(src, DB_PATH);
  openDatabase();
  migrateRecordsStatus();
  migrateCheckinGps();
  jwtSecret = randomBytes(48).toString('hex');
  run("INSERT OR REPLACE INTO config(key,value) VALUES('jwt_secret',?)", jwtSecret);
  audit(null, 'restore_backup', safeName, `Bản an toàn trước khôi phục: ${safety.file}`);
  return { file: safeName, safety: safety.file };
}

/* --------------------------- Init data --------------------------- */
const DEFAULT_ADMIN = 'Admin';
const DEFAULT_ADMIN_KNOWN = 'Admin@123'; // mật khẩu công khai cũ → phải khoá
let freshInstall = false;

{
  const has = q1('SELECT COUNT(*) AS n FROM users');
  if (!has || has.n === 0) {
    seedDatabase(db, { ADMIN_HASH, TEACHER_HASH });
    freshInstall = true;
  } else if (!q1("SELECT 1 AS x FROM users WHERE role='admin'")) {
    // đảm bảo luôn có tài khoản quản trị
    run("INSERT INTO users(username,password_hash,role,full_name) VALUES(?,?,'admin','Quản trị viên')", DEFAULT_ADMIN, ADMIN_HASH);
    freshInstall = true;
  }
}

/* Tự khoá tài khoản "admin" nếu nó vẫn dùng mật khẩu mặc định công khai
   và đã có một quản trị viên khác đang hoạt động. */
const lockedDefaultAdminBy = (() => {
  const def = q1('SELECT * FROM users WHERE username=? COLLATE NOCASE', DEFAULT_ADMIN);
  if (!def || def.role !== 'admin' || def.status !== 'active') return null;
  if (!verifyPassword(DEFAULT_ADMIN_KNOWN, def.password_hash)) return null;
  const other = q1("SELECT username FROM users WHERE role='admin' AND status='active' AND id<>?", def.id);
  if (!other) return null;
  run("UPDATE users SET status='locked' WHERE id=?", def.id);
  audit(null, 'lock_default_admin', DEFAULT_ADMIN, `Đã có quản trị khác: ${other.username}`);
  return other.username;
})();

/* Khôi phục khẩn cấp: node server.js --reset-admin */
if (process.argv.includes('--reset-admin')) {
  const pw = ADMIN_PASSWORD_FROM_ENV || randomBytes(9).toString('base64url');
  const def = q1('SELECT id FROM users WHERE username=? COLLATE NOCASE', DEFAULT_ADMIN);
  if (def) run("UPDATE users SET password_hash=?,status='active',role='admin' WHERE id=?", hashPassword(pw), def.id);
  else run("INSERT INTO users(username,password_hash,role,full_name,status) VALUES(?,?,'admin','Quản trị viên (khôi phục)','active')", DEFAULT_ADMIN, hashPassword(pw));
  audit(null, 'reset_admin', DEFAULT_ADMIN, 'Khôi phục qua dòng lệnh');
  console.log(`\n  🔑 Đã khôi phục tài khoản quản trị "${DEFAULT_ADMIN}"`);
  console.log(`     Tên đăng nhập : ${DEFAULT_ADMIN}`);
  console.log(`     Mật khẩu mới  : ${pw}`);
  console.log(`     → Đăng nhập rồi đổi mật khẩu ngay.\n`);
  process.exit(0);
}

/* --------------------------- Routes --------------------------- */
const routes = [];
const route = (method, pathname, handler, opts = {}) => routes.push({ method, pathname, handler, ...opts });

/* --- Auth --- */
function authPayload(user) {
  if (user.role === 'student') {
    const st = q1('SELECT * FROM students WHERE id=?', user.student_id);
    return { user, student: st, examTypes: examTypesConfig() };
  }
  return { user };
}

route('POST', '/api/auth/login', async ({ body }) => {
  const { username, password } = body || {};
  assert(username && password, 'Nhập tài khoản và mật khẩu');
  const user = q1('SELECT * FROM users WHERE username=? COLLATE NOCASE', String(username).trim());
  if (!user || !verifyPassword(String(password), user.password_hash)) throw new HttpError('Tài khoản hoặc mật khẩu không đúng', 401);
  if (user.status !== 'active') throw new HttpError('Tài khoản đã bị khoá. Liên hệ giáo viên.', 403);
  audit(user.id, 'login', user.username);
  const token = signToken({ uid: user.id, exp: Date.now() + TOKEN_TTL });
  return { ok: true, token, user: { id: user.id, username: user.username, role: user.role, full_name: user.full_name, student_id: user.student_id } };
}, { public: true, setCookie: true });

route('POST', '/api/auth/logout', async ({ user }) => {
  audit(user?.id, 'logout', user?.username);
  return { ok: true, clearCookie: true };
}, { public: true });

route('GET', '/api/me', async ({ user }) => authPayload(user));

route('POST', '/api/auth/change-password', async ({ user, body }) => {
  const { old_password, new_password } = body || {};
  const me = q1('SELECT * FROM users WHERE id=?', user.id);
  assert(verifyPassword(String(old_password || ''), me.password_hash), 'Mật khẩu hiện tại không đúng');
  assert(String(new_password || '').length >= 6, 'Mật khẩu mới phải có ít nhất 6 ký tự');
  run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(String(new_password)), user.id);
  audit(user.id, 'change_password', user.username);
  return { ok: true };
});

/* --- Sinh viên tự xem --- */
route('GET', '/api/student/overview', async ({ user }) => {
  assert(user.role === 'student', 'Không có quyền', 403);
  const student = q1('SELECT * FROM students WHERE id=?', user.student_id);
  const maxPct = Number(getSetting('absence_warning_pct', '20'));
  const cfg = Object.fromEntries(examTypesConfig().map((t) => [t.key, t]));
  const classes = qa(`SELECT c.*, u.full_name AS teacher FROM classes c
     LEFT JOIN users u ON u.id=c.teacher_id
     JOIN enrollments e ON e.class_id=c.id WHERE e.student_id=? ORDER BY c.id`, user.student_id);
  const today = todayVN();
  const rows = classes.map((c) => {
    const stats = studentClassStats(c.id, user.student_id, { upToDate: today });
    const policy = attendancePolicyStatus(stats, maxPct);
    const exams = qa('SELECT id,code,name,max_score,exam_type,weight,exam_date FROM exams WHERE class_id=? ORDER BY sort_order,id', c.id);
    const scores = qa('SELECT exam_id,score,note FROM exam_scores WHERE student_id=?', user.student_id);
    const scoreMap = new Map(scores.map((s) => [s.exam_id, s]));
    const examRows = exams.map((e) => ({ ...e, score: scoreMap.get(e.id)?.score ?? null, note: scoreMap.get(e.id)?.note ?? null }));
    let weightedSum = 0, weightTotal = 0;
    for (const e of examRows) {
      if (e.score == null) continue;
      const w = Number(e.weight) || cfg[e.exam_type]?.weight || 0;
      weightedSum += e.score * w;
      weightTotal += w;
    }
    const subjectScore = weightTotal ? round2(weightedSum / weightTotal) : null;
    const sessionRows = qa(`SELECT s.id,s.date,s.start_h,s.end_h,s.periods,
        s.checkin_open,s.checkin_opened_at,s.checkin_radius_m,
        s.teacher_lat,s.teacher_lng,s.teacher_accuracy,s.teacher_loc_updated_at,
        COALESCE(r.status,'present') AS status, r.note, r.updated_at,
        r.source, r.distance_m, r.checkin_at, r.student_lat, r.student_lng
        FROM sessions s LEFT JOIN records r ON r.session_id=s.id AND r.student_id=?
        WHERE s.class_id=? AND s.date<=? ORDER BY s.date, s.start_h`, user.student_id, c.id, today);
    const checkinSessions = qa(`SELECT s.id,s.class_id,s.date,s.start_h,s.end_h,s.periods,s.note,
        s.checkin_open,s.checkin_opened_at,s.checkin_closed_at,s.checkin_radius_m,
        s.teacher_lat,s.teacher_lng,s.teacher_accuracy,s.teacher_loc_updated_at,
        r.status AS record_status, r.source, r.distance_m, r.checkin_at, r.student_lat, r.student_lng, r.student_accuracy
        FROM sessions s LEFT JOIN records r ON r.session_id=s.id AND r.student_id=?
        WHERE s.class_id=? AND (s.checkin_open=1 OR s.date=?)
        ORDER BY s.checkin_open DESC, s.date DESC, s.start_h ASC`, user.student_id, c.id, today);
    const ded = qa(`SELECT d.id,d.type,d.amount,d.note,d.created_at,s.date AS session_date
        FROM deductions d LEFT JOIN sessions s ON s.id=d.session_id
        WHERE d.class_id=? AND d.student_id=? AND (s.date IS NULL OR s.date<=?) ORDER BY d.created_at DESC`, c.id, user.student_id, today);
    return { class: c, stats, policy, exams: examRows, subjectScore, sessions: sessionRows, checkinSessions, deductions: ded };
  });
  return { student, classes: rows, maxPct, codes: CODES, examTypes: examTypesConfig(), today };
});

/* --- Sinh viên tự điểm danh GPS --- */
route('POST', '/api/student/checkin', async ({ user, body }) => {
  assert(user.role === 'student', 'Chỉ sinh viên mới dùng mục tự điểm danh', 403);
  const sessionId = Number(body?.session_id);
  assert(Number.isInteger(sessionId) && sessionId > 0, 'Thiếu thông tin buổi học');
  const sess = q1('SELECT s.*, c.name AS class_name FROM sessions s JOIN classes c ON c.id=s.class_id WHERE s.id=?', sessionId);
  assert(sess, 'Không tìm thấy buổi học', 404);
  const enrolled = q1('SELECT 1 AS x FROM enrollments WHERE class_id=? AND student_id=?', sess.class_id, user.student_id);
  assert(enrolled, 'Bạn không thuộc lớp học phần này', 403);
  assert(Number(sess.checkin_open) === 1, 'Giáo viên chưa mở hoặc đã đóng tự điểm danh cho buổi học này', 400);
  assert(validCoords(sess.teacher_lat, sess.teacher_lng), 'Giáo viên chưa định vị GPS cho buổi học này. Vui lòng báo giáo viên cập nhật vị trí.', 400);
  assert(validCoords(body?.lat, body?.lng), 'Không lấy được toạ độ GPS hợp lệ từ thiết bị của bạn. Vui lòng bật định vị GPS và thử lại.', 400);

  const sLat = Number(body.lat);
  const sLng = Number(body.lng);
  const sAcc = Number.isFinite(Number(body.accuracy)) && Number(body.accuracy) >= 0 ? Math.round(Number(body.accuracy)) : null;
  const radiusM = Number(sess.checkin_radius_m) > 0 ? Number(sess.checkin_radius_m) : CHECKIN_RADIUS_DEFAULT;
  const distanceM = haversineMeters(Number(sess.teacher_lat), Number(sess.teacher_lng), sLat, sLng);

  if (distanceM > radiusM) {
    const distKm = (distanceM / 1000).toFixed(2).replace('.', ',');
    const limKm = (radiusM / 1000).toFixed(2).replace('.', ',');
    throw new HttpError(
      `Bạn đang ở cách vị trí giáo viên ${distanceM >= 1000 ? `${distKm} km` : `${distanceM} m`} (vượt quá bán kính cho phép ${limKm} km). Vui lòng di chuyển lại gần lớp học và thử lại.`,
      403,
    );
  }

  const existing = q1('SELECT * FROM records WHERE session_id=? AND student_id=?', sess.id, user.student_id);
  if (existing && existing.source === 'self') {
    return {
      ok: true,
      already: true,
      status: existing.status,
      distance_m: existing.distance_m ?? distanceM,
      radius_m: radiusM,
      checkin_at: existing.checkin_at || existing.updated_at,
      message: 'Bạn đã tự điểm danh buổi học này trước đó.',
    };
  }

  const now = nowVN();
  const note = `Tự điểm danh GPS (cách GV ${distanceM} m${sAcc != null ? `, ±${sAcc}m` : ''})`;
  run(`INSERT INTO records(session_id,student_id,status,note,updated_at,source,student_lat,student_lng,student_accuracy,distance_m,checkin_at)
       VALUES(?,?,'present',?,?, 'self',?,?,?,?,?)
       ON CONFLICT(session_id,student_id) DO UPDATE SET
         status='present',
         note=excluded.note,
         updated_at=excluded.updated_at,
         source='self',
         student_lat=excluded.student_lat,
         student_lng=excluded.student_lng,
         student_accuracy=excluded.student_accuracy,
         distance_m=excluded.distance_m,
         checkin_at=excluded.checkin_at`,
    sess.id, user.student_id, note, now.iso, sLat, sLng, sAcc, distanceM, now.iso);

  audit(user.id, 'student_self_checkin', `${sess.class_id} #${sess.id}`, `${user.student_id} cách GV ${distanceM}m/${radiusM}m`);
  return {
    ok: true,
    already: false,
    status: 'present',
    distance_m: distanceM,
    radius_m: radiusM,
    checkin_at: now.iso,
    student_lat: sLat,
    student_lng: sLng,
    teacher_lat: sess.teacher_lat,
    teacher_lng: sess.teacher_lng,
  };
});

/* --- Admin --- */
route('GET', '/api/admin/accounts', async ({ user, query }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const role = ['admin', 'teacher', 'student'].includes(query.role) ? query.role : null;
  const rows = qa(`SELECT u.id,u.username,u.full_name,u.role,u.student_id,u.status,u.created_at,
      (SELECT COUNT(*) FROM classes c WHERE c.teacher_id=u.id) AS class_count,
      (SELECT COUNT(*) FROM enrollments e WHERE e.student_id=u.student_id) AS enroll_count,
      (SELECT GROUP_CONCAT(e.class_id, ',') FROM enrollments e WHERE e.student_id=u.student_id) AS class_ids
      FROM users u ${role ? 'WHERE u.role=?' : ''} ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'teacher' THEN 1 ELSE 2 END, u.id`,
    ...(role ? [role] : [])).map((r) => ({
      ...r,
      class_ids: r.class_ids ? String(r.class_ids).split(',').filter(Boolean) : [],
    }));
  const counts = Object.fromEntries(qa(`SELECT role, COUNT(*) AS n FROM users GROUP BY role`).map((r) => [r.role, r.n]));
  const classes = qa('SELECT id, name FROM classes ORDER BY id');
  return { rows, counts, classes };
});

route('PUT', '/api/admin/accounts/:id', async ({ user, params, body }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const acc = q1('SELECT * FROM users WHERE id=?', Number(params.id));
  assert(acc, 'Không tìm thấy tài khoản');
  assert(acc.id !== user.id, 'Không thể tự khoá tài khoản đang đăng nhập');
  if (body.full_name) run('UPDATE users SET full_name=? WHERE id=?', String(body.full_name).trim(), acc.id);
  if (body.username && body.username !== acc.username) {
    assert(!q1('SELECT 1 AS x FROM users WHERE username=? AND id<>?', String(body.username).trim(), acc.id), 'Tên đăng nhập đã tồn tại', 409);
    run('UPDATE users SET username=? WHERE id=?', String(body.username).trim(), acc.id);
  }
  if (body.status === 'active' || body.status === 'locked') run('UPDATE users SET status=? WHERE id=?', body.status, acc.id);
  if (body.new_password) {
    assert(String(body.new_password).length >= 6, 'Mật khẩu phải có ít nhất 6 ký tự');
    run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(String(body.new_password)), acc.id);
  }
  audit(user.id, 'update_account', acc.username);
  return { ok: true };
});

route('DELETE', '/api/admin/accounts/:id', async ({ user, params }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const acc = q1('SELECT * FROM users WHERE id=?', Number(params.id));
  assert(acc, 'Không tìm thấy tài khoản');
  assert(acc.id !== user.id, 'Không thể xoá tài khoản đang đăng nhập');
  run('DELETE FROM users WHERE id=?', acc.id);
  audit(user.id, 'delete_account', acc.username);
  return { ok: true };
});

route('POST', '/api/admin/accounts/bulk-delete', async ({ user, body }) => {
  assert(user.role === 'admin', 'Chỉ quản trị viên mới có quyền xoá hàng loạt', 403);
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
  assert(ids.length > 0, 'Chưa chọn tài khoản cần xoá');
  let deleted = 0, skipped = 0;
  db.exec('BEGIN');
  try {
    for (const id of ids) {
      if (id === user.id) { skipped++; continue; }
      const r = run('DELETE FROM users WHERE id=?', id);
      if (r.changes) deleted++; else skipped++;
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'bulk_delete_accounts', `${deleted} tài khoản`, skipped ? `Bỏ qua ${skipped}` : null);
  return { ok: true, deleted, skipped };
});

route('POST', '/api/admin/accounts/bulk-create', async ({ user, body }) => {
  assert(user.role === 'admin', 'Chỉ quản trị viên mới có quyền cấp tài khoản hàng loạt', 403);
  const items = Array.isArray(body?.accounts) ? body.accounts : [];
  assert(items.length > 0, 'Danh sách tài khoản trống');
  assert(items.length <= 500, 'Tối đa 500 tài khoản mỗi lần tải lên');
  const defRole = ['admin', 'teacher', 'student'].includes(body?.defaultRole) ? body.defaultRole : 'teacher';
  const defPwRaw = String(body?.defaultPassword || process.env.STUDENT_PASSWORD || '123456');
  assert(defPwRaw.length >= 6, 'Mật khẩu mặc định phải có ít nhất 6 ký tự');
  const mapRole = (raw) => {
    const s = String(raw || '').toLowerCase().normalize('NFC').trim();
    if (!s) return defRole;
    if (/admin|quản trị|quan tri|qt/.test(s)) return 'admin';
    if (/teacher|giáo viên|giao vien|giảng viên|giang vien|\bgv\b/.test(s)) return 'teacher';
    if (/student|sinh viên|sinh vien|học viên|hoc vien|\bsv\b/.test(s)) return 'student';
    return defRole;
  };
  let created = 0, linked = 0, skipped = 0;
  const errors = [];
  db.exec('BEGIN');
  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i] || {};
      const username = String(it.username || '').trim();
      const fullName = String(it.full_name || '').trim();
      const role = mapRole(it.role);
      const pw = it.password && String(it.password).trim() ? String(it.password).trim() : defPwRaw;
      const rawStudentId = role === 'student' ? String(it.student_id || username).trim() : null;
      const classId = it.class_id ? String(it.class_id).trim().toUpperCase() : '';
      if (!username || !fullName) { skipped++; errors.push(`Dòng ${i + 1}: thiếu tên đăng nhập hoặc họ tên`); continue; }

      if (role === 'student') {
        const existingStudent = findStudentById(rawStudentId);
        const studentId = existingStudent ? existingStudent.id : rawStudentId;
        const existingAcc = q1('SELECT * FROM users WHERE student_id=? COLLATE NOCASE', studentId)
          || q1('SELECT * FROM users WHERE username=? COLLATE NOCASE', username);
        const clsExists = classId && q1('SELECT id FROM classes WHERE id=? COLLATE NOCASE', classId);
        const canonicalClassId = clsExists ? clsExists.id : '';

        // Nếu tài khoản SV đã tồn tại → giữ nguyên tài khoản, tự động thêm môn/lớp mới vào tài khoản đó
        if (existingAcc && existingAcc.role === 'student') {
          const targetSid = existingAcc.student_id || studentId;
          if (!findStudentById(targetSid)) {
            run('INSERT OR IGNORE INTO students(id,full_name,class_code) VALUES(?,?,?)', targetSid, fullName, canonicalClassId || 'CHUA_XEP_LOP');
          }
          if (canonicalClassId) {
            const enr = run('INSERT OR IGNORE INTO enrollments(student_id,class_id) VALUES(?,?)', targetSid, canonicalClassId);
            if (enr.changes) { linked++; continue; }
            skipped++; errors.push(`${targetSid}: đã có tài khoản và đã thuộc lớp ${canonicalClassId}`);
            continue;
          }
          skipped++; errors.push(`${targetSid}: đã có tài khoản (chưa chọn lớp mới để thêm)`);
          continue;
        }
        if (existingAcc) { skipped++; errors.push(`${username}: tên đăng nhập đã tồn tại`); continue; }
        if (pw.length < 6) { skipped++; errors.push(`${username}: mật khẩu dưới 6 ký tự`); continue; }
        if (!existingStudent) {
          run('INSERT OR IGNORE INTO students(id,full_name,class_code) VALUES(?,?,?)', studentId, fullName, canonicalClassId || 'CHUA_XEP_LOP');
        }
        if (canonicalClassId) run('INSERT OR IGNORE INTO enrollments(student_id,class_id) VALUES(?,?)', studentId, canonicalClassId);
        run('INSERT INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,?,?,?)',
          existingStudent ? existingStudent.id : username, hashPassword(pw), 'student', fullName, studentId);
        created++;
        continue;
      }

      if (pw.length < 6) { skipped++; errors.push(`${username}: mật khẩu dưới 6 ký tự`); continue; }
      if (q1('SELECT 1 AS x FROM users WHERE username=? COLLATE NOCASE', username)) { skipped++; errors.push(`${username}: tên đăng nhập đã tồn tại`); continue; }
      run('INSERT INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,?,?,?)',
        username, hashPassword(pw), role, fullName, null);
      created++;
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'bulk_create_accounts', `${created} tạo mới, ${linked} gán thêm lớp`, skipped ? `Bỏ qua ${skipped}` : null);
  return { ok: true, created, linked, skipped, errors, defaultPassword: defPwRaw };
});

route('GET', '/api/admin/teachers', async ({ user }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const list = qa(`SELECT u.id,u.username,u.full_name,u.status,u.created_at,
      (SELECT COUNT(*) FROM classes c WHERE c.teacher_id=u.id) AS class_count
      FROM users u WHERE u.role='teacher' ORDER BY u.id`);
  return { teachers: list };
});

route('POST', '/api/admin/teachers', async ({ user, body }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const { username, full_name, password, role, student_id } = body || {};
  assert(username && full_name, 'Nhập đầy đủ thông tin');
  assert(String(password || '').length >= 6, 'Mật khẩu phải có ít nhất 6 ký tự');
  const r = role === 'student' || role === 'admin' ? role : 'teacher';  if (r === 'student') {
    assert(student_id, 'Tài khoản sinh viên cần có mã sinh viên');
    assert(!q1('SELECT 1 AS x FROM users WHERE student_id=?', String(student_id).trim()), 'Mã sinh viên này đã có tài khoản', 409);
    run('INSERT OR IGNORE INTO students(id,full_name,class_code) VALUES(?,?,?)', String(student_id).trim(), String(full_name).trim(), 'CHUA_XEP_LOP');
  }
  const dup = q1('SELECT 1 AS x FROM users WHERE username=?', String(username).trim());
  assert(!dup, 'Tên đăng nhập đã tồn tại', 409);
  const id = run(`INSERT INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,?,?,?)`,
    String(username).trim(), hashPassword(String(password)), r, String(full_name).trim(),
    r === 'student' ? String(student_id).trim() : null).lastInsertRowid;
  audit(user.id, 'create_teacher', username, r);
  return { ok: true, id, role: r };
});

route('PUT', '/api/admin/teachers/:id', async ({ user, params, body }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const t = q1(`SELECT * FROM users WHERE id=? AND role='teacher'`, Number(params.id));
  assert(t, 'Không tìm thấy giáo viên');
  if (body.full_name) run('UPDATE users SET full_name=? WHERE id=?', String(body.full_name).trim(), t.id);
  if (body.username) {
    const dup = q1('SELECT 1 as x FROM users WHERE username=? AND id<>?', String(body.username).trim(), t.id);
    assert(!dup, 'Tên đăng nhập đã tồn tại');
    run('UPDATE users SET username=? WHERE id=?', String(body.username).trim(), t.id);
  }
  if (body.status === 'active' || body.status === 'locked') run('UPDATE users SET status=? WHERE id=?', body.status, t.id);
  if (body.new_password) run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(String(body.new_password)), t.id);
  audit(user.id, 'update_teacher', t.username, JSON.stringify(Object.keys(body)));
  return { ok: true };
});

route('DELETE', '/api/admin/teachers/:id', async ({ user, params }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const t = q1(`SELECT * FROM users WHERE id=? AND role='teacher'`, Number(params.id));
  assert(t, 'Không tìm thấy giáo viên');
  run(`DELETE FROM users WHERE id=?`, t.id);
  audit(user.id, 'delete_teacher', t.username);
  return { ok: true };
});

const DEFAULT_BRANDING = {
  school_name: 'Trường Cao đẳng An Giang',
  department_name: 'Khoa Cơ khí - Xây dựng',
  app_name: 'Theo dõi điểm danh và chuyên cần của sinh viên',
  login_intro: 'Chào mừng quay trở lại! Hệ thống hỗ trợ quản lý buổi học, điểm danh, điểm tác phong và kết quả kiểm tra trực tuyến.',
};

function getBranding() {
  const row = q1('SELECT value FROM config WHERE key=?', 'branding');
  if (row) {
    try {
      const parsed = JSON.parse(row.value);
      return {
        school_name: String(parsed?.school_name || '').trim() || DEFAULT_BRANDING.school_name,
        department_name: String(parsed?.department_name || '').trim() || DEFAULT_BRANDING.department_name,
        app_name: String(parsed?.app_name || '').trim() || DEFAULT_BRANDING.app_name,
        login_intro: String(parsed?.login_intro || '').trim() || DEFAULT_BRANDING.login_intro,
      };
    } catch { /* bỏ qua */ }
  }
  return { ...DEFAULT_BRANDING };
}

route('GET', '/api/public/branding', async () => {
  return { branding: getBranding() };
}, { public: true });

route('GET', '/api/admin/settings', async ({ user }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  return {
    absence_warning_pct: Number(getSetting('absence_warning_pct', '20')),
    exam_types: examTypesConfig(),
    branding: getBranding(),
  };
});

route('PUT', '/api/admin/settings', async ({ user, body }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  if (body.absence_warning_pct != null) {
    const v = Number(body.absence_warning_pct);
    assert(v >= 1 && v <= 50, 'Giới hạn % vắng phải từ 1 đến 50');
    run('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)', 'absence_warning_pct', String(v));
  }
  if (Array.isArray(body.exam_types)) {
    const clean = body.exam_types.filter((t) => t && t.key).map((t) => ({ key: t.key, name: String(t.name), weight: Number(t.weight) || 0 }));
    run('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)', 'exam_types', JSON.stringify(clean));
  }
  if (body.branding && typeof body.branding === 'object') {
    const next = {
      school_name: String(body.branding.school_name || '').trim().slice(0, 120) || DEFAULT_BRANDING.school_name,
      department_name: String(body.branding.department_name || '').trim().slice(0, 120) || DEFAULT_BRANDING.department_name,
      app_name: String(body.branding.app_name || '').trim().slice(0, 160) || DEFAULT_BRANDING.app_name,
      login_intro: String(body.branding.login_intro || '').trim().slice(0, 400) || DEFAULT_BRANDING.login_intro,
    };
    run('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)', 'branding', JSON.stringify(next));
  }
  audit(user.id, 'update_settings');
  return { ok: true, branding: getBranding() };
});

route('GET', '/api/admin/audit', async ({ user }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  return { rows: qa('SELECT a.*, u.full_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 300') };
});

route('GET', '/api/admin/backup', async ({ user }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const r = await createBackup('manual');
  audit(user.id, 'backup', r.file, `${Math.round(r.size / 1024)} KB`);
  return { ok: true, file: r.file, message: `Sao lưu thành công: data/backups/${r.file}` };
});

route('GET', '/api/admin/backups', async ({ user }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const rows = await listBackups();
  return {
    rows,
    config: {
      hour: BACKUP_HOUR,
      keep: BACKUP_KEEP,
      last_auto: getSetting('last_auto_backup', ''),
      next: nextBackupTime().toISOString(),
    },
  };
});

route('POST', '/api/admin/restore', async ({ user, body }) => {
  assert(user.role === 'admin', 'Không có quyền', 403);
  const r = await restoreBackup(body?.file);
  return { ok: true, ...r, message: `Đã khôi phục từ ${r.file}. Vui lòng đăng nhập lại.` };
});

/* Tạo lớp học từ file: vừa tạo lớp, vừa nhập danh sách sinh viên + cấp tài khoản trong một bước */
route('POST', '/api/classes/import', async ({ user, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  const { id, name, subject, semester, schedule, credit, students } = body || {};
  assert(id && name, 'Nhập mã lớp và tên lớp');
  const cid = String(id).trim().toUpperCase().replace(/\s+/g, '');
  assert(/^[A-Z0-9_-]{2,20}$/.test(cid), 'Mã lớp chỉ gồm chữ, số, gạch ngang (2-20 ký tự)');
  assert(!q1('SELECT 1 AS x FROM classes WHERE id=?', cid), 'Mã lớp đã tồn tại', 409);
  const list = Array.isArray(students) ? students : [];
  assert(list.length > 0, 'Cần có ít nhất 1 sinh viên trong danh sách');
  assert(list.length <= 500, 'Tối đa 500 sinh viên mỗi lần nhập');

  const tid = user.role === 'teacher' ? user.id : null;
  let inserted = 0, updated = 0, linked = 0, skipped = 0;
  const errors = [];
  db.exec('BEGIN');
  try {
    run('INSERT INTO classes(id,name,subject,semester,schedule,credit,teacher_id) VALUES(?,?,?,?,?,?,?)',
      cid, String(name).trim(), subject || null, semester || null, schedule || null, Number(credit) || 0, tid);
    for (const it of list) {
      const rawSid = String(it?.id ?? '').trim();
      const fullName = String(it?.full_name ?? '').trim();
      const dob = /^\d{4}-\d{2}-\d{2}$/.test(it?.dob || '') ? it.dob : null;
      if (!rawSid || !fullName) { skipped++; errors.push({ id: rawSid, reason: 'Thiếu mã SV hoặc họ tên' }); continue; }
      const exists = findStudentById(rawSid);
      const sid = exists ? exists.id : rawSid;
      if (exists) {
        run('UPDATE students SET full_name=?, dob=COALESCE(?, dob) WHERE id=?', fullName, dob, sid);
        updated++;
      } else {
        run('INSERT INTO students(id,full_name,dob,class_code) VALUES(?,?,?,?)', sid, fullName, dob, cid);
        inserted++;
      }
      run('INSERT OR IGNORE INTO enrollments(student_id,class_id) VALUES(?,?)', sid, cid);
      const existingAcc = q1('SELECT id FROM users WHERE student_id=? COLLATE NOCASE', sid);
      if (existingAcc) {
        linked++;
      } else {
        run(`INSERT OR IGNORE INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,'student',?,?)`,
          sid, STUDENT_HASH, fullName, sid);
      }
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }

  audit(user.id, 'create_class', cid, `${name} • ${inserted + updated} SV từ file (${linked} gán thêm vào TK có sẵn)`);
  return { ok: true, id: cid, inserted, updated, linked, skipped, errors, defaultPassword: process.env.STUDENT_PASSWORD || '123456' };
});

/* Tạo lớp học mới (giáo viên tự tạo lớp của mình; admin tạo và gán giáo viên) */
route('POST', '/api/classes', async ({ user, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  const { id, name, subject, semester, schedule, credit, teacher_id } = body || {};
  assert(id && name, 'Nhập mã lớp và tên lớp');
  const cid = String(id).trim().toUpperCase().replace(/\s+/g, '');
  assert(/^[A-Z0-9_-]{2,20}$/.test(cid), 'Mã lớp chỉ gồm chữ, số, gạch ngang (2-20 ký tự)');
  assert(!q1('SELECT 1 AS x FROM classes WHERE id=?', cid), 'Mã lớp đã tồn tại', 409);
  let tid = user.role === 'teacher' ? user.id : (teacher_id ? Number(teacher_id) : null);
  if (tid && user.role === 'admin') assert(q1(`SELECT 1 AS x FROM users WHERE id=? AND role='teacher'`, tid), 'Giáo viên không tồn tại');
  run('INSERT INTO classes(id,name,subject,semester,schedule,credit,teacher_id) VALUES(?,?,?,?,?,?,?)',
    cid, String(name).trim(), subject || null, semester || null, schedule || null, Number(credit) || 0, tid);
  audit(user.id, 'create_class', cid, name);
  return { ok: true, id: cid };
});

route('PUT', '/api/classes/:id', async ({ user, params, body }) => {
  const cls = canAccessClass(user, params.id);
  assert(cls, 'Không có quyền', 403);
  const fields = ['name', 'subject', 'semester', 'schedule', 'credit'];
  const sets = [], vals = [];
  for (const f of fields) if (body[f] !== undefined) { sets.push(`${f}=?`); vals.push(body[f] === '' ? null : body[f]); }
  if (sets.length) run(`UPDATE classes SET ${sets.join(',')} WHERE id=?`, ...vals, cls.id);
  if (user.role === 'admin' && body.teacher_id !== undefined) {
    const tid = body.teacher_id ? Number(body.teacher_id) : null;
    if (tid) assert(q1(`SELECT 1 AS x FROM users WHERE id=? AND role='teacher'`, tid), 'Giáo viên không tồn tại');
    run('UPDATE classes SET teacher_id=? WHERE id=?', tid, cls.id);
  }
  audit(user.id, 'update_class', cls.id);
  return { ok: true };
});

route('DELETE', '/api/classes/:id', async ({ user, params }) => {
  assert(user.role === 'admin', 'Chỉ quản trị viên mới xoá được lớp', 403);
  const cls = q1('SELECT * FROM classes WHERE id=?', params.id);
  assert(cls, 'Không tìm thấy lớp');
  run('DELETE FROM classes WHERE id=?', cls.id);
  audit(user.id, 'delete_class', cls.id, cls.name);
  return { ok: true };
});

route('POST', '/api/classes/bulk-delete', async ({ user, body }) => {
  assert(user.role === 'admin', 'Chỉ quản trị viên mới có quyền xoá lớp hoặc tài khoản lớp', 403);
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.map((x) => String(x || '').trim()).filter(Boolean))] : [];
  assert(ids.length > 0, 'Chưa chọn lớp nào');
  const mode = body?.mode === 'accounts' ? 'accounts' : 'classes';
  let deletedClasses = 0, deletedAccounts = 0;
  db.exec('BEGIN');
  try {
    if (mode === 'accounts') {
      for (const cid of ids) {
        const r = run(`DELETE FROM users WHERE role='student' AND student_id IN (SELECT student_id FROM enrollments WHERE class_id=?)`, cid);
        deletedAccounts += r.changes || 0;
      }
    } else {
      for (const cid of ids) {
        const r = run('DELETE FROM classes WHERE id=?', cid);
        deletedClasses += r.changes || 0;
      }
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  if (mode === 'accounts') {
    audit(user.id, 'bulk_delete_class_accounts', ids.join(', '), `${deletedAccounts} tài khoản SV`);
  } else {
    audit(user.id, 'bulk_delete_classes', ids.join(', '), `${deletedClasses} lớp`);
  }
  return { ok: true, mode, deletedClasses, deletedAccounts };
});

/* --- Danh mục --- */
route('GET', '/api/classes', async ({ user }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  const base = `SELECT c.*, u.full_name AS teacher,
       (SELECT COUNT(*) FROM enrollments e WHERE e.class_id=c.id) AS student_count,
       (SELECT COUNT(*) FROM sessions s WHERE s.class_id=c.id) AS session_count,
       (SELECT COUNT(*) FROM users us JOIN enrollments e ON e.student_id=us.student_id WHERE e.class_id=c.id AND us.role='student') AS account_count
       FROM classes c LEFT JOIN users u ON u.id=c.teacher_id`;
  const rows = user.role === 'admin'
    ? qa(`${base} ORDER BY c.id`)
    : qa(`${base} WHERE c.teacher_id=? ORDER BY c.id`, user.id);
  return { classes: rows };
});

route('GET', '/api/classes/:id', async ({ user, params }) => {
  const cls = canAccessClass(user, params.id);
  assert(cls, 'Không tìm thấy lớp hoặc không có quyền', 404);
  const maxPct = Number(getSetting('absence_warning_pct', '20'));
  const students = qa(`SELECT s.*, u.username, u.status AS account_status FROM students s
      LEFT JOIN users u ON u.student_id=s.id
      JOIN enrollments e ON e.student_id=s.id WHERE e.class_id=? ORDER BY s.id`, params.id);
  const sessions = qa('SELECT * FROM sessions WHERE class_id=? ORDER BY date, start_h', params.id);
  const exams = qa('SELECT * FROM exams WHERE class_id=? ORDER BY sort_order,id', params.id);
  const records = qa(`SELECT r.session_id, r.student_id, r.status, r.note, r.updated_at,
      r.source, r.student_lat, r.student_lng, r.student_accuracy, r.distance_m, r.checkin_at
      FROM records r JOIN sessions s ON s.id=r.session_id WHERE s.class_id=?`, params.id);
  const deductions = qa(`SELECT d.*, se.date AS session_date FROM deductions d
      LEFT JOIN sessions se ON se.id=d.session_id WHERE d.class_id=?`, params.id);
  const scores = qa(`SELECT es.exam_id, es.student_id, es.score, es.note
      FROM exam_scores es JOIN exams e ON e.id=es.exam_id WHERE e.class_id=?`, params.id);
  const stats = {};
  for (const s of students) stats[s.id] = studentClassStats(params.id, s.id);
  return { class: cls, students, sessions, exams, records, deductions, scores, stats, maxPct, codes: CODES, examTypes: examTypesConfig(), today: todayVN() };
});

/* --- Buổi học --- */
route('POST', '/api/sessions', async ({ user, body }) => {
  const { class_id, date, start_h = '07:00', end_h = '11:30', periods = 4, note } = body || {};
  assert(canAccessClass(user, class_id), 'Không có quyền với lớp này', 403);
  assert(DATE_RE.test(String(date)), 'Ngày không hợp lệ (yyyy-mm-dd)');
  const st = q1('SELECT 1 AS x FROM sessions WHERE class_id=? AND date=? AND start_h=?', class_id, date, start_h);
  assert(!st, 'Buổi học này đã tồn tại (trùng ngày & giờ bắt đầu)', 409);
  const id = run('INSERT INTO sessions(class_id,date,start_h,end_h,periods,note) VALUES(?,?,?,?,?,?)',
    class_id, date, start_h, end_h, Number(periods) || 4, note || null).lastInsertRowid;
  audit(user.id, 'create_session', class_id, `${date} ${start_h}`);
  return { ok: true, id };
});

/* Tạo nhiều buổi học theo định kỳ (chọn thứ trong tuần + khoảng ngày) */
route('POST', '/api/sessions/bulk-create', async ({ user, body }) => {
  const { class_id, from, to, weekdays, start_h = '07:00', end_h = '11:30', periods = 4, note, skip_existing = true, exclude = [] } = body || {};
  assert(canAccessClass(user, class_id), 'Không có quyền với lớp này', 403);
  assert(DATE_RE.test(String(from)) && DATE_RE.test(String(to)), 'Ngày không hợp lệ (yyyy-mm-dd)');
  const d1 = new Date(`${from}T00:00:00`), d2 = new Date(`${to}T00:00:00`);
  assert(d1 <= d2, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
  const days = Math.round((d2 - d1) / 86400000) + 1;
  assert(days <= 400, 'Khoảng thời gian tối đa 400 ngày');
  const wd = Array.isArray(weekdays) ? [...new Set(weekdays.map(Number).filter((n) => n >= 1 && n <= 7))] : [];
  assert(wd.length > 0, 'Chọn ít nhất một thứ trong tuần');
  assert(/^\d{2}:\d{2}$/.test(start_h) && /^\d{2}:\d{2}$/.test(end_h), 'Giờ học không hợp lệ');
  assert(start_h < end_h, 'Giờ kết thúc phải sau giờ bắt đầu');
  const skip = new Set((Array.isArray(exclude) ? exclude : []).filter((d) => DATE_RE.test(String(d))));

  const targets = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(d1.getTime() + i * 86400000);
    const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const jsDay = d.getDay(); // 0 = CN
    const day = jsDay === 0 ? 7 : jsDay; // 1 = T2 … 7 = CN
    if (!wd.includes(day)) continue;
    if (skip.has(iso)) continue;
    targets.push(iso);
  }
  assert(targets.length > 0, 'Không có ngày nào khớp lịch đã chọn');
  assert(targets.length <= 200, 'Tối đa 200 buổi mỗi lần tạo');

  const created = [], skipped = [];
  db.exec('BEGIN');
  try {
    for (const date of targets) {
      const dup = q1('SELECT 1 AS x FROM sessions WHERE class_id=? AND date=? AND start_h=?', class_id, date, start_h);
      if (dup) {
        if (skip_existing) { skipped.push(date); continue; }
        throw new HttpError(`Buổi ngày ${date} ${start_h} đã tồn tại`, 409);
      }
      run('INSERT INTO sessions(class_id,date,start_h,end_h,periods,note) VALUES(?,?,?,?,?,?)',
        class_id, date, start_h, end_h, Number(periods) || 4, note || null);
      created.push(date);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }

  audit(user.id, 'bulk_create_sessions', class_id,
    `${created.length} buổi (${from} → ${to}, thứ ${wd.join(',')}), bỏ qua ${skipped.length}`);
  return { ok: true, created: created.length, skipped: skipped.length, createdDates: created, skippedDates: skipped };
});

route('DELETE', '/api/sessions/:id', async ({ user, params }) => {
  const sess = q1('SELECT * FROM sessions WHERE id=?', Number(params.id));
  assert(sess, 'Không tìm thấy buổi học');
  assert(canAccessClass(user, sess.class_id), 'Không có quyền', 403);
  run('DELETE FROM sessions WHERE id=?', sess.id);
  audit(user.id, 'delete_session', sess.class_id, sess.date);
  return { ok: true };
});

route('PUT', '/api/sessions/:id/status', async ({ user, params, body }) => {
  const sess = q1('SELECT * FROM sessions WHERE id=?', Number(params.id));
  assert(sess, 'Không tìm thấy buổi học');
  assert(canAccessClass(user, sess.class_id), 'Không có quyền', 403);
  const { student_id, status, note } = body || {};
  assert(q1('SELECT 1 AS x FROM enrollments WHERE class_id=? AND student_id=?', sess.class_id, student_id), 'Sinh viên không thuộc lớp');
  assert(['present', 'V', 'P', 'exempt', 'late'].includes(status), 'Trạng thái không hợp lệ');
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  run(`INSERT INTO records(session_id,student_id,status,note,updated_at,source) VALUES(?,?,?,?,?,'teacher')
       ON CONFLICT(session_id,student_id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at,source='teacher'`,
    sess.id, student_id, status, note || null, now);
  return { ok: true, updated_at: now };
});

/* --- Giáo viên mở / đóng tự điểm danh & định vị GPS --- */
route('GET', '/api/teacher/checkin-reminders', async ({ user }) => {
  assert(user.role === 'teacher' || user.role === 'admin', 'Không có quyền', 403);
  const now = nowVN();
  const baseSql = `SELECT s.*, c.name AS class_name, c.subject, u.full_name AS teacher_name,
      (SELECT COUNT(*) FROM enrollments e WHERE e.class_id=c.id) AS student_count,
      (SELECT COUNT(*) FROM records r WHERE r.session_id=s.id AND r.source='self') AS self_checkin_count
      FROM sessions s
      JOIN classes c ON c.id=s.class_id
      LEFT JOIN users u ON u.id=c.teacher_id
      WHERE s.date=?`;
  const rows = user.role === 'admin'
    ? qa(`${baseSql} ORDER BY s.start_h, s.class_id`, now.date)
    : qa(`${baseSql} AND c.teacher_id=? ORDER BY s.start_h, s.class_id`, now.date, user.id);

  const enriched = rows.map((s) => {
    const startMin = parseHHMM(s.start_h);
    const endMin = parseHHMM(s.end_h);
    const minutesUntilStart = startMin != null ? startMin - now.minutes : null;
    const minutesUntilEnd = endMin != null ? endMin - now.minutes : null;
    let state = 'upcoming';
    if (Number(s.checkin_open) === 1) state = 'open';
    else if (minutesUntilEnd != null && minutesUntilEnd <= 0) state = 'ended';
    else if (minutesUntilStart != null && minutesUntilStart <= REMINDER_LEAD_MIN) state = 'due_now';
    return {
      ...s,
      minutes_until_start: minutesUntilStart,
      minutes_until_end: minutesUntilEnd,
      reminder_state: state,
    };
  });

  const reminders = enriched.filter((s) => s.reminder_state === 'due_now');
  return {
    now,
    lead_minutes: REMINDER_LEAD_MIN,
    radius_default: CHECKIN_RADIUS_DEFAULT,
    reminders,
    todaySessions: enriched,
  };
});

route('POST', '/api/sessions/:id/checkin/open', async ({ user, params, body }) => {
  const sess = q1('SELECT * FROM sessions WHERE id=?', Number(params.id));
  assert(sess, 'Không tìm thấy buổi học', 404);
  assert(canAccessClass(user, sess.class_id), 'Không có quyền với lớp này', 403);
  assert(validCoords(body?.lat, body?.lng), 'Cần định vị GPS thiết bị của giáo viên để mở tự điểm danh', 400);

  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const accuracy = Number.isFinite(Number(body.accuracy)) && Number(body.accuracy) >= 0 ? Math.round(Number(body.accuracy)) : null;
  const rawRadius = Number(body.radius_m);
  const radiusM = Number.isFinite(rawRadius) && rawRadius >= 50 && rawRadius <= 5000 ? Math.round(rawRadius) : CHECKIN_RADIUS_DEFAULT;
  const now = nowVN();

  run(`UPDATE sessions SET
       checkin_open=1,
       checkin_opened_at=?,
       checkin_closed_at=NULL,
       checkin_radius_m=?,
       teacher_lat=?,
       teacher_lng=?,
       teacher_accuracy=?,
       teacher_loc_updated_at=?,
       teacher_id_opened=?
       WHERE id=?`,
    now.iso, radiusM, lat, lng, accuracy, now.iso, user.id, sess.id);

  audit(user.id, 'open_checkin', `${sess.class_id} #${sess.id}`, `${sess.date} ${sess.start_h} · GPS ${lat.toFixed(5)},${lng.toFixed(5)} · BK ${radiusM}m`);
  const updated = q1('SELECT * FROM sessions WHERE id=?', sess.id);
  return { ok: true, session: updated };
});

route('PUT', '/api/sessions/:id/checkin/location', async ({ user, params, body }) => {
  const sess = q1('SELECT * FROM sessions WHERE id=?', Number(params.id));
  assert(sess, 'Không tìm thấy buổi học', 404);
  assert(canAccessClass(user, sess.class_id), 'Không có quyền với lớp này', 403);
  assert(validCoords(body?.lat, body?.lng), 'Toạ độ GPS không hợp lệ', 400);

  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const accuracy = Number.isFinite(Number(body.accuracy)) && Number(body.accuracy) >= 0 ? Math.round(Number(body.accuracy)) : null;
  const rawRadius = body.radius_m != null ? Number(body.radius_m) : null;
  const radiusM = rawRadius != null && Number.isFinite(rawRadius) && rawRadius >= 50 && rawRadius <= 5000
    ? Math.round(rawRadius)
    : (Number(sess.checkin_radius_m) || CHECKIN_RADIUS_DEFAULT);
  const now = nowVN();

  run(`UPDATE sessions SET
       checkin_radius_m=?,
       teacher_lat=?,
       teacher_lng=?,
       teacher_accuracy=?,
       teacher_loc_updated_at=?,
       teacher_id_opened=?
       WHERE id=?`,
    radiusM, lat, lng, accuracy, now.iso, user.id, sess.id);

  audit(user.id, 'update_checkin_location', `${sess.class_id} #${sess.id}`, `GPS ${lat.toFixed(5)},${lng.toFixed(5)} · BK ${radiusM}m`);
  const updated = q1('SELECT * FROM sessions WHERE id=?', sess.id);
  return { ok: true, session: updated };
});

route('POST', '/api/sessions/:id/checkin/close', async ({ user, params }) => {
  const sess = q1('SELECT * FROM sessions WHERE id=?', Number(params.id));
  assert(sess, 'Không tìm thấy buổi học', 404);
  assert(canAccessClass(user, sess.class_id), 'Không có quyền với lớp này', 403);
  const now = nowVN();
  run('UPDATE sessions SET checkin_open=0, checkin_closed_at=? WHERE id=?', now.iso, sess.id);
  audit(user.id, 'close_checkin', `${sess.class_id} #${sess.id}`, `${sess.date} ${sess.start_h}`);
  const updated = q1('SELECT * FROM sessions WHERE id=?', sess.id);
  return { ok: true, session: updated };
});

route('PUT', '/api/sessions/:id/bulk', async ({ user, params, body }) => {
  const sess = q1('SELECT * FROM sessions WHERE id=?', Number(params.id));
  assert(sess, 'Không tìm thấy buổi học');
  assert(canAccessClass(user, sess.class_id), 'Không có quyền', 403);
  const items = body.items || [];
  const valid = ['present', 'V', 'P', 'exempt', 'late'];
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const upd = db.prepare(`INSERT INTO records(session_id,student_id,status,note,updated_at) VALUES(?,?,?,?,?)
       ON CONFLICT(session_id,student_id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at`);
  db.exec('BEGIN');
  try {
    for (const it of items) {
      if (!it?.student_id || !valid.includes(it.status)) continue;
      upd.run(sess.id, it.student_id, it.status, it.note || null, now);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'bulk_attendance', sess.class_id, sess.date);
  return { ok: true, count: items.length };
});

/* --- Điểm trừ vi phạm --- */
route('POST', '/api/deductions', async ({ user, body }) => {
  const { class_id, student_id, session_id, type, amount, note } = body || {};
  assert(canAccessClass(user, class_id), 'Không có quyền với lớp này', 403);
  assert(q1('SELECT 1 AS x FROM enrollments WHERE class_id=? AND student_id=?', class_id, student_id), 'Sinh viên không thuộc lớp');
  assert(CODES[type], 'Loại vi phạm không hợp lệ');
  const amt = amount != null && amount !== '' ? Number(amount) : (CODES[type].points || 0);
  assert(Number.isFinite(amt) && amt >= -10 && amt <= 10, 'Số điểm không hợp lệ');
  const id = run('INSERT INTO deductions(student_id,class_id,session_id,type,amount,note,created_by) VALUES(?,?,?,?,?,?,?)',
    student_id, class_id, session_id || null, type, amt, note || null, user.id).lastInsertRowid;
  audit(user.id, 'add_deduction', class_id, `${student_id} ${type} ${amt}`);
  return { ok: true, id };
});

route('POST', '/api/deductions/bulk', async ({ user, body }) => {
  const { class_id, session_id, items } = body || {};
  assert(canAccessClass(user, class_id), 'Không có quyền với lớp này', 403);
  assert(Array.isArray(items) && items.length, 'Không có dữ liệu');
  const ins = db.prepare('INSERT INTO deductions(student_id,class_id,session_id,type,amount,note,created_by) VALUES(?,?,?,?,?,?,?)');
  db.exec('BEGIN');
  try {
    for (const it of items) {
      if (!it?.student_id || !CODES[it.type]) continue;
      const amt = it.amount != null ? Number(it.amount) : (CODES[it.type].points || 0);
      ins.run(it.student_id, class_id, it.session_id || session_id || null, it.type, amt, it.note || null, user.id);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'bulk_deduction', class_id, String(items.length));
  return { ok: true };
});

route('DELETE', '/api/deductions/:id', async ({ user, params }) => {
  const d = q1('SELECT * FROM deductions WHERE id=?', Number(params.id));
  assert(d, 'Không tìm thấy');
  assert(canAccessClass(user, d.class_id), 'Không có quyền', 403);
  run('DELETE FROM deductions WHERE id=?', d.id);
  audit(user.id, 'delete_deduction', d.class_id, `${d.student_id} ${d.type} ${d.amount}`);
  return { ok: true };
});

/* --- Đầu điểm kiểm tra --- */
route('GET', '/api/classes/:id/exam-export', async ({ user, params }) => {
  const cls = canAccessClass(user, params.id);
  assert(cls, 'Không có quyền', 403);
  const students = qa(`SELECT s.id,s.full_name FROM students s JOIN enrollments e ON e.student_id=s.id WHERE e.class_id=? ORDER BY s.id`, params.id);
  const exams = qa('SELECT * FROM exams WHERE class_id=? ORDER BY sort_order,id', params.id);
  const scores = qa(`SELECT es.exam_id,es.student_id,es.score FROM exam_scores es JOIN exams e ON e.id=es.exam_id WHERE e.class_id=?`, params.id);
  const scoreMap = new Map(scores.map((s) => [`${s.exam_id}:${s.student_id}`, s.score]));
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Mã SV', 'Họ tên', ...exams.map((e) => `${e.name} (${e.max_score})`), 'Điểm tác phong'].map(esc).join(',')];
  for (const st of students) {
    const stats = studentClassStats(params.id, st.id);
    lines.push([st.id, st.full_name, ...exams.map((e) => scoreMap.get(`${e.id}:${st.id}`) ?? ''), stats.conduct].map(esc).join(','));
  }
  return { csv: '\uFEFF' + lines.join('\r\n'), filename: `DiemKiemTra_${cls.id}.csv` };
});

route('POST', '/api/classes/:id/exams', async ({ user, params, body }) => {
  assert(canAccessClass(user, params.id), 'Không có quyền', 403);
  const { code, name, max_score = 10, exam_type = 'TX', weight = 0 } = body || {};
  assert(code && name, 'Nhập mã và tên đầu điểm');
  const order = q1('SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM exams WHERE class_id=?', params.id).n;
  const id = run('INSERT INTO exams(class_id,code,name,max_score,exam_type,weight,sort_order) VALUES(?,?,?,?,?,?,?)',
    params.id, String(code).trim(), String(name).trim(), Number(max_score) || 10, exam_type, Number(weight) || 0, order).lastInsertRowid;
  audit(user.id, 'create_exam', params.id, code);
  return { ok: true, id };
});

route('PUT', '/api/exams/:id', async ({ user, params, body }) => {
  const ex = q1('SELECT * FROM exams WHERE id=?', Number(params.id));
  assert(ex, 'Không tìm thấy');
  assert(canAccessClass(user, ex.class_id), 'Không có quyền', 403);
  const fields = ['code', 'name', 'max_score', 'exam_type', 'weight', 'exam_date', 'sort_order'];
  const sets = [], vals = [];
  for (const f of fields) if (body[f] !== undefined) { sets.push(`${f}=?`); vals.push(body[f] === '' ? null : body[f]); }
  if (sets.length) run(`UPDATE exams SET ${sets.join(',')} WHERE id=?`, ...vals, ex.id);
  return { ok: true };
});

route('DELETE', '/api/exams/:id', async ({ user, params }) => {
  const ex = q1('SELECT * FROM exams WHERE id=?', Number(params.id));
  assert(ex, 'Không tìm thấy');
  assert(canAccessClass(user, ex.class_id), 'Không có quyền', 403);
  run('DELETE FROM exams WHERE id=?', ex.id);
  audit(user.id, 'delete_exam', ex.class_id, ex.code);
  return { ok: true };
});

route('PUT', '/api/exams/:id/scores', async ({ user, params, body }) => {
  const ex = q1('SELECT * FROM exams WHERE id=?', Number(params.id));
  assert(ex, 'Không tìm thấy');
  assert(canAccessClass(user, ex.class_id), 'Không có quyền', 403);
  const scores = body.scores || {};
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const up = db.prepare(`INSERT INTO exam_scores(exam_id,student_id,score,updated_at) VALUES(?,?,?,?)
        ON CONFLICT(exam_id,student_id) DO UPDATE SET score=excluded.score,updated_at=excluded.updated_at`);
  const del = db.prepare('DELETE FROM exam_scores WHERE exam_id=? AND student_id=?');
  db.exec('BEGIN');
  try {
    for (const [sid, val] of Object.entries(scores)) {
      if (!q1('SELECT 1 AS x FROM enrollments WHERE class_id=? AND student_id=?', ex.class_id, sid)) continue;
      if (val === '' || val === null || val === undefined) { del.run(ex.id, sid); continue; }
      const n = Number(val);
      assert(Number.isFinite(n) && n >= 0 && n <= ex.max_score, `Điểm không hợp lệ (0 - ${ex.max_score})`);
      up.run(ex.id, sid, n, now);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'save_scores', ex.class_id, `${ex.code}: ${Object.keys(scores).length} SV`);
  return { ok: true };
});

/* --- Tài khoản sinh viên (giáo viên cấp) --- */
route('POST', '/api/classes/:id/accounts', async ({ user, params, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  assert(canAccessClass(user, params.id), 'Không có quyền', 403);
  const students = qa(`SELECT s.id, s.full_name FROM students s JOIN enrollments e ON e.student_id=s.id WHERE e.class_id=?`, params.id);
  const defPw = process.env.STUDENT_PASSWORD || '123456';
  const items = Array.isArray(body.students) && body.students.length ? body.students : students;
  let created = 0, exists = 0;
  for (const st of items) {
    const s = q1('SELECT id,full_name FROM students WHERE id=?', typeof st === 'string' ? st : st.id);
    if (!s) continue;
    if (q1('SELECT 1 AS x FROM users WHERE student_id=?', s.id)) { exists++; continue; }
    const pw = typeof st === 'object' && st.password ? String(st.password) : defPw;
    run(`INSERT INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,'student',?,?)`, s.id, hashPassword(pw), s.full_name, s.id);
    created++;
  }
  audit(user.id, 'create_student_accounts', params.id, `${created} tạo mới`);
  return { ok: true, created, exists, defaultPassword: defPw };
});

route('POST', '/api/classes/:id/accounts/delete', async ({ user, params, body }) => {
  assert(user.role === 'admin', 'Chỉ quản trị viên mới có quyền xoá tài khoản sinh viên', 403);
  assert(q1('SELECT id FROM classes WHERE id=?', params.id), 'Không tìm thấy lớp', 404);
  const studentIds = Array.isArray(body?.student_ids)
    ? [...new Set(body.student_ids.map((x) => String(x || '').trim()).filter(Boolean))]
    : [];
  let deleted = 0;
  db.exec('BEGIN');
  try {
    if (studentIds.length > 0) {
      for (const sid of studentIds) {
        const r = run(`DELETE FROM users WHERE role='student' AND student_id=? AND student_id IN (SELECT student_id FROM enrollments WHERE class_id=?)`, sid, params.id);
        deleted += r.changes || 0;
      }
    } else {
      const r = run(`DELETE FROM users WHERE role='student' AND student_id IN (SELECT student_id FROM enrollments WHERE class_id=?)`, params.id);
      deleted = r.changes || 0;
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'delete_class_accounts', params.id, `${deleted} tài khoản SV`);
  return { ok: true, deleted };
});

route('POST', '/api/students/:id/reset-password', async ({ user, params, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  const u = q1('SELECT * FROM users WHERE student_id=?', params.id);
  assert(u, 'Sinh viên chưa có tài khoản');
  const pw = body?.password || randomBytes(4).toString('hex');
  run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(String(pw)), u.id);
  audit(user.id, 'reset_student_password', params.id);
  return { ok: true, password: pw };
});

route('POST', '/api/students/:id/status', async ({ user, params, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  const u = q1('SELECT * FROM users WHERE student_id=?', params.id);
  assert(u, 'Sinh viên chưa có tài khoản');
  const status = body?.status === 'locked' ? 'locked' : 'active';
  run('UPDATE users SET status=? WHERE id=?', status, u.id);
  audit(user.id, 'student_status', params.id, status);
  return { ok: true };
});

route('POST', '/api/classes/:id/students', async ({ user, params, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  assert(canAccessClass(user, params.id), 'Không có quyền', 403);
  const { id, full_name, dob } = body || {};
  assert(id && full_name, 'Nhập mã SV và họ tên');
  const rawId = String(id).trim();
  const fullName = String(full_name).trim();
  const exists = findStudentById(rawId);
  const sid = exists ? exists.id : rawId;
  if (!exists) {
    run('INSERT INTO students(id,full_name,dob,class_code) VALUES(?,?,?,?)', sid, fullName, dob || null, params.id);
  } else {
    run('UPDATE students SET full_name=?, dob=COALESCE(?, dob) WHERE id=?', fullName, dob || null, sid);
  }
  run('INSERT OR IGNORE INTO enrollments(student_id,class_id) VALUES(?,?)', sid, params.id);
  const existingAcc = q1('SELECT id FROM users WHERE student_id=? COLLATE NOCASE', sid);
  if (!existingAcc) {
    run(`INSERT OR IGNORE INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,'student',?,?)`,
      sid, STUDENT_HASH, fullName, sid);
  }
  audit(user.id, 'add_student', params.id, sid + (existingAcc ? ' (gán thêm vào TK có sẵn)' : ''));
  return { ok: true, student_id: sid, linked: Boolean(existingAcc) };
});

/* Nhập danh sách sinh viên hàng loạt từ file (Excel/CSV/TXT đã phân tích ở client) */
route('POST', '/api/classes/:id/students/bulk', async ({ user, params, body }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  assert(canAccessClass(user, params.id), 'Không có quyền', 403);
  const list = Array.isArray(body.students) ? body.students : [];
  assert(list.length > 0, 'Danh sách trống');
  assert(list.length <= 500, 'Tối đa 500 sinh viên mỗi lần nhập');
  const defPw = process.env.STUDENT_PASSWORD || '123456';
  let inserted = 0, updated = 0, linked = 0, skipped = 0;
  const errors = [];
  db.exec('BEGIN');
  try {
    for (const it of list) {
      const rawId = String(it?.id ?? '').trim();
      const name = String(it?.full_name ?? '').trim();
      const dob = /^\d{4}-\d{2}-\d{2}$/.test(it?.dob || '') ? it.dob : null;
      if (!rawId || !name) { skipped++; errors.push({ id: rawId, reason: 'Thiếu mã SV hoặc họ tên' }); continue; }
      const exists = findStudentById(rawId);
      const id = exists ? exists.id : rawId;
      if (exists) {
        if (exists.full_name !== name || (dob && exists.dob !== dob)) {
          run('UPDATE students SET full_name=?, dob=COALESCE(?, dob), class_code=COALESCE(class_code, ?) WHERE id=?', name, dob, params.id, id);
        }
        updated++;
      } else {
        run('INSERT INTO students(id,full_name,dob,class_code) VALUES(?,?,?,?)', id, name, dob, params.id);
        inserted++;
      }
      // ghi danh vào lớp nếu chưa có
      run('INSERT OR IGNORE INTO enrollments(student_id,class_id) VALUES(?,?)', id, params.id);
      // nếu SV đã có tài khoản thì giữ nguyên và gán môn học mới vào tài khoản đó
      if (q1('SELECT 1 AS x FROM users WHERE student_id=? COLLATE NOCASE', id)) {
        run(`UPDATE users SET full_name=? WHERE student_id=? COLLATE NOCASE`, name, id);
        linked++;
      } else {
        run(`INSERT OR IGNORE INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,'student',?,?)`,
          id, STUDENT_HASH, name, id);
      }
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(user.id, 'import_students', params.id, `${inserted} mới, ${updated} cập nhật, ${linked} gán thêm vào TK có sẵn, ${skipped} bỏ qua`);
  return { ok: true, inserted, updated, linked, skipped, errors, defaultPassword: defPw };
});

route('DELETE', '/api/classes/:classId/students/:studentId', async ({ user, params }) => {
  assert(user.role !== 'student', 'Không có quyền', 403);
  assert(canAccessClass(user, params.classId), 'Không có quyền', 403);
  run('DELETE FROM enrollments WHERE class_id=? AND student_id=?', params.classId, params.studentId);
  audit(user.id, 'remove_student', params.classId, params.studentId);
  return { ok: true };
});

route('GET', '/api/classes/:id/export', async ({ user, params }) => {
  const cls = canAccessClass(user, params.id);
  assert(cls, 'Không có quyền', 403);
  const students = qa(`SELECT s.id,s.full_name FROM students s JOIN enrollments e ON e.student_id=s.id WHERE e.class_id=? ORDER BY s.id`, params.id);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Mã SV', 'Họ tên', 'Số buổi vắng', 'Số buổi trễ', '% vắng', 'Điểm tác phong'].map(esc).join(',')];
  for (const st of students) {
    const s = studentClassStats(params.id, st.id);
    lines.push([st.id, st.full_name, s.absences, s.late, s.absentPercent + '%', s.conduct].map(esc).join(','));
  }
  return { csv: '\uFEFF' + lines.join('\r\n'), filename: `DiemDanh_${cls.id}.csv` };
});

/* --------------------------- Router --------------------------- */
const staticDir = path.join(__dirname, 'dist');

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new HttpError('Dữ liệu quá lớn', 413)); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new HttpError('JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });
}

function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(data));
}

const routeCache = new Map();
function matchRoute(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const key = `${r.method} ${r.pathname}`;
    let re = routeCache.get(key);
    if (!re) {
      re = new RegExp(`^${r.pathname.replace(/:[a-zA-Z_]+/g, '([^/]+)')}$`);
      routeCache.set(key, re);
    }
    const m = pathname.match(re);
    if (!m) continue;
    const names = [...r.pathname.matchAll(/:([a-zA-Z_]+)/g)].map((x) => x[1]);
    const params = {};
    names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
    return { ...r, params };
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const cors = {
    'Access-Control-Allow-Origin': req.headers.origin || '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    Vary: 'Origin',
  };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }

  if (pathname.startsWith('/api/')) {
    try {
      const found = matchRoute(req.method, pathname);
      if (!found) throw new HttpError('Không tìm thấy API', 404);
      const user = getAuth(req);
      if (!found.public && !user) throw new HttpError('Chưa đăng nhập', 401);
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req) : {};
      const result = await found.handler({ user, params: found.params, query: Object.fromEntries(url.searchParams), body, req });
      const headers = { ...cors };
      const isHttps = req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted;
      const cookieAttrs = isHttps
        ? 'Path=/; HttpOnly; SameSite=None; Secure; Partitioned'
        : 'Path=/; HttpOnly; SameSite=Lax';
      if (found.setCookie) headers['Set-Cookie'] = `${COOKIE}=${encodeURIComponent(result.token)}; ${cookieAttrs}; Max-Age=${TOKEN_TTL / 1000}`;
      if (result?.clearCookie) headers['Set-Cookie'] = `${COOKIE}=; ${cookieAttrs}; Max-Age=0`;
      return send(res, 200, result, headers);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      return send(res, status, { error: e.message || 'Lỗi máy chủ' }, cors);
    }
  }

  // Tệp tĩnh + SPA fallback
  let file = path.normalize(path.join(staticDir, pathname));
  if (!file.startsWith(staticDir)) return send(res, 403, { error: 'Forbidden' });
  let s = await stat(file).catch(() => null);
  if (!s || s.isDirectory()) { file = path.join(staticDir, 'index.html'); s = await stat(file).catch(() => null); }
  if (!s) return send(res, 503, { error: 'Chưa build giao diện. Chạy: npm run build' });
  const content = await readFile(file);
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  });
  res.end(content);
});

process.on('uncaughtException', (e) => console.error('uncaught', e));
process.on('unhandledRejection', (e) => console.error('unhandled', e));

server.listen(PORT, HOST, async () => {
  console.log(`\n  ✅ Theo dõi điểm danh và chuyên cần của sinh viên — Khoa Cơ khí - Xây dựng`);
  console.log(`  ➜  http://localhost:${PORT}`);
  if (lockedDefaultAdminBy) {
    console.log(`  🔒 Tài khoản "admin" mặc định đã tự khoá (đã có quản trị: ${lockedDefaultAdminBy})`);
  }
  console.log(`  ↺  Quên mật khẩu quản trị? Chạy: node server.js --reset-admin`);
  console.log(`  💾 Tự động sao lưu CSDL lúc ${BACKUP_HOUR}:00 hằng ngày, giữ ${BACKUP_KEEP} bản\n`);

  try {
    const f = await autoBackupIfNeeded();
    if (f) console.log(`  💾 Đã sao lưu CSDL hôm nay: data/backups/${f}`);
  } catch (e) { console.error('auto backup:', e.message); }
  scheduleDailyBackup();
});
