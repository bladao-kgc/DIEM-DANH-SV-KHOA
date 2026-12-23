import * as XLSX from 'xlsx';

/* ------------------------------------------------------------------
   Đọc danh sách sinh viên từ file .xlsx / .xls / .csv / .txt
   Hỗ trợ cột: Mã SV, Họ tên, Ngày sinh (và tuỳ chọn Lớp)
   Ngày sinh: dd/mm/yyyy (mặc định) hoặc yyyy-mm-dd (tự nhận diện)
   ------------------------------------------------------------------ */

const ALIAS = {
  id: ['mã sv', 'ma sv', 'mssv', 'mã sinh viên', 'ma sinh vien', 'masv', 'mssv', 'id', 'code', 'mã'],
  name: ['họ tên', 'ho ten', 'họ và tên', 'ho va ten', 'họ tên sinh viên', 'tên', 'ten', 'name', 'fullname', 'full name'],
  dob: ['ngày sinh', 'ngay sinh', 'ns', 'dob', 'birth', 'birthday'],
  class: ['lớp', 'lop', 'class', 'mã lớp', 'ma lop', 'lớp học'],
};

function normalizeHeader(h) {
  return String(h || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Tìm chỉ số cột theo tiêu đề */
function detectColumns(headerRow) {
  const cols = { id: -1, name: -1, dob: -1, class: -1 };
  headerRow.forEach((cell, i) => {
    const h = normalizeHeader(cell);
    for (const [key, aliases] of Object.entries(ALIAS)) {
      if (cols[key] === -1 && aliases.some((a) => h === a || h.startsWith(a))) cols[key] = i;
    }
  });
  return cols;
}

/** Chuẩn hoá ngày sinh về yyyy-mm-dd */
export function normalizeDate(raw) {
  if (raw == null || raw === '') return '';
  // Excel serial number
  if (typeof raw === 'number' && raw > 20000 && raw < 60000) {
    const d = XLSX.SSF.parse_date_code(raw);
    if (d) return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  }
  const s = String(raw).trim();
  // dd/mm/yyyy | dd-mm-yyyy | dd.mm.yyyy
  let m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  // yyyy-mm-dd
  m = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return '';
}

/** Chia một dòng CSV tôn trọng dấu ngoặc kép */
function splitCSVLine(line, delimiter) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === delimiter && !quoted) {
      out.push(cur); cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Chuyển nội dung file thành mảng dòng 2 chiều */
export async function readFileRows(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false });
    const ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  }
  // CSV / TXT
  let text = await file.text();
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return [];
  // tự đoán dấu phân cách
  const first = lines[0];
  const delimiter = first.includes('\t') ? '\t' : first.split(',').length >= first.split(';').length ? ',' : ';';
  return lines.map((l) => splitCSVLine(l, delimiter));
}

/**
 * Phân tích dữ liệu thành danh sách sinh viên
 * @returns {{ rows: Array<{id,full_name,dob,error}>, columns, headerRowIndex }}
 */
export function parseStudents(rows) {
  if (!rows || rows.length === 0) return { rows: [], columns: null, headerRowIndex: 0 };

  // tìm dòng tiêu đề: dòng đầu tiên có chứa từ khoá mã sv / họ tên
  let headerRowIndex = -1;
  let columns = null;
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const c = detectColumns(rows[i] || []);
    if (c.name !== -1 || c.id !== -1) { headerRowIndex = i; columns = c; break; }
  }
  // nếu không có tiêu đề: mặc định cột 0 = mã, 1 = tên, 2 = ngày sinh
  if (headerRowIndex === -1) {
    headerRowIndex = 0;
    columns = { id: 0, name: 1, dob: 2, class: -1 };
  } else if (columns.id === -1) {
    columns.id = columns.name === 0 ? 1 : 0;
  }

  const out = [];
  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const id = String(r[columns.id] ?? '').trim();
    const name = String(r[columns.name] ?? '').trim();
    if (!id && !name) continue;
    const dobRaw = columns.dob >= 0 ? r[columns.dob] : '';
    const dob = normalizeDate(dobRaw);
    const cls = columns.class >= 0 ? String(r[columns.class] ?? '').trim() : '';
    let error = '';
    if (!id) error = 'Thiếu mã SV';
    else if (!name) error = 'Thiếu họ tên';
    out.push({ id, full_name: name, dob, class: cls, error });
  }
  return { rows: out, columns, headerRowIndex };
}

/** Bảng mẫu để tải xuống */
export function sampleCSV() {
  return '\uFEFF' + [
    'Mã SV,Họ tên,Ngày sinh',
    'CK24OT3301,Lê Hùng Anh,10/04/2009',
    'CK24OT3306,Danh Thái Đạt,25/01/2009',
    'CK24OT3313,Nguyễn Quốc Hùng,04/01/2009',
  ].join('\r\n');
}
