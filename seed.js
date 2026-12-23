/* ============================================================
   seed.js — Nạp dữ liệu mẫu từ bảng điểm danh thực tế
   ============================================================ */

/* Dữ liệu gốc (trích từ file điểm danh của giảng viên) */
export const RAW_STUDENTS = [
  ['CK24OT3301', 'Lê Hùng Anh', '2009-04-10', 5.5, 8, 'V', '', 'T', '', 'dép', '', '', 'T', 'V', 'T', '', '', 'T', ''],
  ['CK24OT3302', 'Nguyễn Hoàng Phương Bảo', '2009-02-04', -1, 46, 'V', 'V', 'V', 'Ra chơi xin về', 'HỌC LẠI', 'V', 'V', 'V', 'V', 'V', 'V', 'V', 'V'],
  ['CK24OT3304', 'Phan Thành Công', '2009-06-18', 7, 6, 'P', 'P', 'Chơi game', '', 'P', 'dép', 'T', '', '', 'T', '', '', '', ''],
  ['CK24OT3306', 'Danh Thái Đạt', '2009-01-25', 9.5, 2, 'P', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['CK24OT3311', 'Nguyễn Chí Hào', '2008-08-23', 7.5, 0, '', 'T', 'Chơi game, bật livestream', '', 'dép', 'T', 'T', '', '', 'T', '', '', '', ''],
  ['CK24OT3312', 'Nguyễn Quốc Hậu', '2009-03-05', 9, 4, '', '', 'dép, Xem đth', '', '', 'V', '', '', '', '', '', '', '', ''],
  ['CK24OT3313', 'Nguyễn Quốc Hùng', '2009-01-04', 10, 0, '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['CK24OT3315', 'Phạm Tấn Kha', '2009-07-01', 0.5, 32, 'V', 'T', 'T, xem đth, trừ thêm 5 điểm, coi đth', '', 'V', 'T', 'V', 'V', 'V', 'V', 'V', 'V', 'T'],
  ['CK24OT3316', 'Nguyễn Bảo Khang', '2009-08-14', 10, 0, '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['CK24OT3317', 'Tân An Khang', '2009-11-12', 7, 8, 'V', 'T', '', '', 'V', '', '', '', '', '', '', '', '', 'T'],
  ['CK24OT3318', 'Đỗ Quốc Khánh', '2009-09-02', 8, 8, 'V', 'V', 'ngậm xí muội trong lớp', '', '', '', '', '', '', '', '', '', '', ''],
  ['CK24OT3319', 'Bùi Vĩ Khiêm', '2009-05-14', 10, 0, '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['CK24OT3320', 'Bùi Trọng Khởi', '2009-03-10', 10, 0, '', '', 'T, Chơi game', '', '', '', '', '', '', '', '', '', '', ''],
  ['CK24OT3321', 'Lê Gia Kiệt', '2009-02-12', 7.5, 10, '', 'V', 'Xem đth, trừ 4.5 điểm nhắc bạn cất đth', '', '', 'P', '', '', '', '', 'V', '', '', ''],
  ['CK24OT3323', 'Nguyễn Tấn Lộc', '2009-04-26', 6, 12, 'T', 'V', 'Xem đth', '', '', '', 'T', 'V', '', 'V', '', '', '', ''],
  ['CK24OT3324', 'Võ Công Minh', '2009-09-01', 9, 0, '', 'T', 'Chơi game', '', '', '', '', '', '', '', '', '', 'T', ''],
  ['CK24OT3325', 'Trần Phương Nam', '2009-12-26', 8.5, 6, '', '', '', '', 'P', '', '', '', 'V', '', '', '', '', ''],
];

export const SESSION_DATES = [
  '2026-11-03', '2026-11-04', '2026-11-10', '2026-11-11', '2026-11-17', '2026-11-18',
  '2026-11-24', '2026-11-25', '2026-12-01', '2026-12-02', '2026-12-08', '2026-12-09',
  '2026-12-15', '2026-12-16',
];

/* Chuyển 1 ô ghi chú thành các mã vi phạm (type, amount, note) */
export function parseCell(raw) {
  const text = String(raw || '').trim();
  if (!text) return { status: 'present', items: [] };
  const low = text.toLowerCase();
  const items = [];
  let status = 'present';

  if (/học lại|hoc lai/.test(low)) {
    status = 'V';
    items.push({ type: 'LOAI', amount: -2, note: text });
  } else if (/(^|\s)v(\s|$)/.test(low) || low === 'v') {
    status = 'V';
  } else if (/(^|\s)p(\s|$)/.test(low) || low === 'p') {
    status = 'P';
  }
  if (/ra chơi|ra choi|xin về/.test(low)) items.push({ type: 'RD', amount: -0.5, note: 'Ra chơi xin về' });
  if (/xem đth|xem dt|đth|điện thoại|coi đth/.test(low)) items.push({ type: 'SDT', amount: 0, note: 'Xem điện thoại' });
  if (/game/.test(low)) items.push({ type: 'GAME', amount: 0, note: 'Chơi game' });
  if (/livestream|live/.test(low)) items.push({ type: 'LIVE', amount: 0, note: 'Livestream' });
  if (/dép|dep/.test(low)) items.push({ type: 'DEP', amount: 0, note: 'Không đúng tác phong' });
  if (/(^|\s)t(\s|$)|trễ|tre/.test(low)) items.push({ type: 'TRE', amount: -0.5, note: 'Đi trễ' });
  if (/xí muội|xi muoi|nói chuyện/.test(low)) items.push({ type: 'TAI', amount: 0, note: 'Vi phạm trong lớp' });
  if (/trừ thêm 5 điểm|tru them 5 diem/.test(low)) items.push({ type: 'KHAC', amount: -5, note: 'Xem điện thoại (phạt thêm)' });
  if (/trừ 4\.5|tru 4\.5/.test(low)) items.push({ type: 'KHAC', amount: -4.5, note: 'Nhắc bạn cất điện thoại' });
  return { status, items };
}

export function seedDatabase(db, { ADMIN_HASH, TEACHER_HASH }) {
  const insUser = db.prepare(`INSERT INTO users(username,password_hash,role,full_name,student_id) VALUES(?,?,?,?,?)`);
  const insStudent = db.prepare(`INSERT INTO students(id,full_name,dob,class_code) VALUES(?,?,?,?)`);
  const insEnroll = db.prepare(`INSERT INTO enrollments(student_id,class_id) VALUES(?,?)`);
  const insClass = db.prepare(`INSERT INTO classes(id,name,subject,semester,schedule,credit,teacher_id) VALUES(?,?,?,?,?,?,?)`);
  const insSession = db.prepare(`INSERT INTO sessions(class_id,date,start_h,end_h,periods) VALUES(?,?,?,?,?)`);
  const insRecord = db.prepare(`INSERT INTO records(session_id,student_id,status,note) VALUES(?,?,?,?)`);
  const insDed = db.prepare(`INSERT INTO deductions(student_id,class_id,session_id,type,amount,note,created_by) VALUES(?,?,?,?,?,?,?)`);
  const insExam = db.prepare(`INSERT INTO exams(class_id,code,name,max_score,exam_type,weight,sort_order) VALUES(?,?,?,?,?,?,?)`);
  const insScore = db.prepare(`INSERT INTO exam_scores(exam_id,student_id,score) VALUES(?,?,?)`);
  const insCfg = db.prepare(`INSERT OR REPLACE INTO config(key,value) VALUES(?,?)`);

  db.exec('BEGIN');
  try {
    // Tài khoản mặc định theo yêu cầu
    insUser.run('Admin', ADMIN_HASH, 'admin', 'Quản trị viên', null);
    const teacherId = insUser.run('Blad', TEACHER_HASH || ADMIN_HASH, 'teacher', 'Bành Lê Anh Đào', null).lastInsertRowid;

    // Lớp
    insClass.run('OT3301', 'CK24 OT 3301', 'Kỹ thuật Cơ khí (Thực hành)', 'Học kỳ I - 2026/2027',
      'Thứ Ba & Thứ Tư', 4, teacherId);
    insClass.run('OT3302', 'CK24 OT 3302', 'Công nghệ Chế tạo máy', 'Học kỳ I - 2026/2027',
      'Thứ Năm', 3, teacherId);

    // Sinh viên + ghi danh (không tạo tài khoản mẫu)
    const studentIds = [];
    for (const row of RAW_STUDENTS) {
      const [id, name, dob] = row;
      insStudent.run(id, name, dob, 'OT3301');
      insEnroll.run(id, 'OT3301');
      studentIds.push(id);
    }

    // Buổi học + điểm danh
    for (const [idx, date] of SESSION_DATES.entries()) {
      const sessId = insSession.run('OT3301', date, '07:00', '11:30', 4).lastInsertRowid;
      for (const row of RAW_STUDENTS) {
        const sid = row[0];
        const cell = row[5 + idx];
        const parsed = parseCell(cell);
        insRecord.run(sessId, sid, parsed.status, String(cell || '').trim() || null);
        for (const it of parsed.items) {
          // các vi phạm không có số điểm riêng được giáo viên ghi kèm ghi chú
          if (it.amount && it.type !== 'KHAC') continue;
          insDed.run(sid, 'OT3301', sessId, it.type, it.amount, it.note, teacherId);
        }
      }
    }

    // Đầu điểm kiểm tra
    const examDefs = [
      ['KT1', 'Kiểm tra 1', 10, 'TX', 20, 1],
      ['KT2', 'Kiểm tra 2', 10, 'TX', 20, 2],
      ['GK', 'Thi Giữa kỳ', 10, 'GK', 30, 3],
      ['CK', 'Thi Cuối kỳ', 10, 'CK', 50, 4],
    ];
    const examIds = examDefs.map(([code, name, max, type, w, order]) =>
      insExam.run('OT3301', code, name, max, type, w, order).lastInsertRowid);

    // Điểm mẫu (0-10)
    const baseScores = [8.0, 6.5, 7.2, 8.8, 7.5, 7.0, 9.0, 4.5, 8.5, 6.8, 7.4, 8.2, 7.6, 6.0, 6.2, 7.8, 7.0];
    baseScores.forEach((b, i) => {
      examIds.forEach((exId, j) => {
        const v = Math.max(0, Math.min(10, b + (j - 1.5) * 0.3));
        insScore.run(exId, studentIds[i], Math.round(v * 10) / 10);
      });
    });

    // Cấu hình
    insCfg.run('absence_warning_pct', '20');
    insCfg.run('exam_types', JSON.stringify([
      { key: 'TX', name: 'Thường xuyên', weight: 20 },
      { key: 'GK', name: 'Giữa kỳ', weight: 30 },
      { key: 'CK', name: 'Cuối kỳ', weight: 50 },
    ]));
    db.prepare(`INSERT INTO audit_log(user_id,action,target,detail) VALUES(?,?,?,?)`)
      .run(null, 'seed', 'database', 'Nạp dữ liệu mẫu');

    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/* Tạo chuỗi hash giống scrypt để seed (import động scrypt) */
import { randomBytes, scryptSync } from 'node:crypto';
function hashLike(pw) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(pw, salt, 64).toString('hex')}`;
}

// Cho phép chạy độc lập: node seed.js
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('seed.js')) {
  const { DatabaseSync } = await import('node:sqlite');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const dir = '.';
  const dbFile = path.join(dir, 'data', 'diemdanh.db');
  await (await import('node:fs/promises')).mkdir(path.join(dir, 'data'), { recursive: true });
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA foreign_keys = ON;');
  const ADMIN_HASH = hashLike(process.env.ADMIN_PASSWORD || 'Blad@123');
  const TEACHER_HASH = hashLike(process.env.TEACHER_PASSWORD || 'Blad@123');
  seedDatabase(db, { ADMIN_HASH, TEACHER_HASH });
  console.log('Đã khởi tạo tài khoản Admin & Giáo viên Blad.');
}
