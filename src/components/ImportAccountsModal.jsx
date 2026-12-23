import { useRef, useState } from 'react';
import { FileUp, Download, Loader2, CheckCircle2, AlertCircle, UserPlus } from 'lucide-react';
import { api, downloadCSV } from '@/lib/api';
import { readFileRows } from '@/lib/importStudents';
import { Modal, useToast } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/card';

const ALIAS = {
  username: ['tên đăng nhập', 'ten dang nhap', 'tài khoản', 'tai khoan', 'username', 'user', 'mã sv', 'ma sv', 'mssv', 'mã sinh viên', 'mã', 'id'],
  full_name: ['họ tên', 'ho ten', 'họ và tên', 'ho va ten', 'tên', 'ten', 'full name', 'fullname', 'name'],
  password: ['mật khẩu', 'mat khau', 'password', 'pass', 'mk'],
  role: ['vai trò', 'vai tro', 'quyền', 'quyen', 'role', 'loại tài khoản'],
  student_id: ['mã sv', 'ma sv', 'mssv', 'mã sinh viên', 'ma sinh vien', 'student_id', 'student id'],
  class_id: ['mã lớp', 'ma lop', 'lớp', 'lop', 'class', 'class_id'],
};

function normHeader(h) {
  return String(h || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
}

function mapRoleValue(raw, fallback) {
  const s = String(raw || '').toLowerCase().normalize('NFC').trim();
  if (!s) return fallback;
  if (/admin|quản trị|quan tri|qt/.test(s)) return 'admin';
  if (/teacher|giáo viên|giao vien|giảng viên|giang vien|\bgv\b/.test(s)) return 'teacher';
  if (/student|sinh viên|sinh vien|học viên|hoc vien|\bsv\b/.test(s)) return 'student';
  return fallback;
}

function parseAccountRows(rawRows, defaultRole) {
  if (!rawRows || rawRows.length === 0) return [];
  let headerIdx = -1;
  let cols = { username: -1, full_name: -1, password: -1, role: -1, student_id: -1, class_id: -1 };

  for (let i = 0; i < Math.min(rawRows.length, 8); i++) {
    const row = rawRows[i] || [];
    const c = { username: -1, full_name: -1, password: -1, role: -1, student_id: -1, class_id: -1 };
    row.forEach((cell, idx) => {
      const h = normHeader(cell);
      for (const [key, list] of Object.entries(ALIAS)) {
        if (c[key] === -1 && list.some((a) => h === a || h.startsWith(a))) c[key] = idx;
      }
    });
    if (c.username !== -1 || c.full_name !== -1) {
      headerIdx = i;
      cols = c;
      break;
    }
  }

  if (headerIdx === -1) {
    headerIdx = -1;
    cols = { username: 0, full_name: 1, password: 2, role: 3, student_id: -1, class_id: 4 };
  } else if (cols.username === -1) {
    cols.username = cols.full_name === 0 ? 1 : 0;
  }

  const out = [];
  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    const r = rawRows[i] || [];
    const username = String(r[cols.username] ?? '').trim();
    const full_name = cols.full_name >= 0 ? String(r[cols.full_name] ?? '').trim() : '';
    const password = cols.password >= 0 ? String(r[cols.password] ?? '').trim() : '';
    const roleRaw = cols.role >= 0 ? r[cols.role] : '';
    const student_id = cols.student_id >= 0 ? String(r[cols.student_id] ?? '').trim() : '';
    const class_id = cols.class_id >= 0 ? String(r[cols.class_id] ?? '').trim().toUpperCase() : '';
    if (!username && !full_name) continue;
    out.push({
      key: `${i}-${username}`,
      checked: Boolean(username && full_name),
      username,
      full_name,
      password,
      role: mapRoleValue(roleRaw, defaultRole),
      student_id: student_id || username,
      class_id,
    });
  }
  return out;
}

function sampleAccountsCSV() {
  return '\uFEFF' + [
    'Tên đăng nhập,Họ tên,Mật khẩu,Vai trò,Mã lớp',
    'gv.minh,Nguyễn Văn Minh,123456,Giáo viên,',
    'CK24OT3399,Trần Quốc Bảo,123456,Sinh viên,OT3301',
    'admin.khoa,Lê Quản Trị,Abc@123,Quản trị,',
  ].join('\r\n');
}

export default function ImportAccountsModal({ open, onClose, onDone, classes = [] }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [defaultRole, setDefaultRole] = useState('student');
  const [defaultPassword, setDefaultPassword] = useState('123456');
  const [defaultClass, setDefaultClass] = useState('');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  function resetAll() {
    setFileName('');
    setRows([]);
    setResult(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  function closeModal() {
    resetAll();
    onClose?.();
  }

  async function onPickFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    try {
      const raw = await readFileRows(file);
      const parsed = parseAccountRows(raw, defaultRole);
      if (parsed.length === 0) {
        toast('Không đọc được dòng dữ liệu hợp lệ nào từ file', 'warn');
        return;
      }
      setFileName(file.name);
      setRows(parsed);
    } catch (err) {
      toast(err.message || 'Không đọc được file', 'error');
    }
  }

  function updateRow(idx, patch) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  const selectedRows = rows.filter((r) => r.checked);
  const allChecked = rows.length > 0 && selectedRows.length === rows.length;

  function toggleAll(val) {
    setRows((prev) => prev.map((r) => ({ ...r, checked: val })));
  }

  async function submit() {
    if (defaultPassword.length < 6) {
      toast('Mật khẩu mặc định phải có ít nhất 6 ký tự', 'warn');
      return;
    }
    if (selectedRows.length === 0) {
      toast('Hãy tích chọn ít nhất 1 tài khoản để cấp', 'warn');
      return;
    }
    setBusy(true);
    try {
      const accounts = selectedRows.map((r) => ({
        username: r.username,
        full_name: r.full_name,
        password: r.password || defaultPassword,
        role: r.role || defaultRole,
        student_id: r.role === 'student' ? (r.student_id || r.username) : undefined,
        class_id: r.class_id || defaultClass || undefined,
      }));
      const res = await api('/api/admin/accounts/bulk-create', {
        method: 'POST',
        body: { accounts, defaultRole, defaultPassword },
      });
      setResult(res);
      toast(`Đã cấp ${res.created} mới${res.linked ? `, gán thêm lớp cho ${res.linked} TK có sẵn` : ''}${res.skipped ? ` (bỏ qua ${res.skipped})` : ''}`);
      await onDone?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="Cấp tài khoản từ danh sách tải lên"
      description="Hỗ trợ file Excel (.xlsx, .xls) hoặc CSV/TXT. Cột gợi ý: Tên đăng nhập, Họ tên, Mật khẩu, Vai trò, Mã lớp."
      width="xl"
      footer={
        <>
          <Button variant="outline" onClick={closeModal}>Đóng</Button>
          {rows.length > 0 && (
            <Button onClick={submit} disabled={busy || selectedRows.length === 0}>
              {busy ? <Loader2 className="animate-spin" /> : <UserPlus />}
              Cấp {selectedRows.length} tài khoản
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Cấu hình mặc định */}
        <div className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 sm:grid-cols-3">
          <div>
            <Label>Vai trò mặc định</Label>
            <Select
              value={defaultRole}
              onChange={(e) => {
                const v = e.target.value;
                setDefaultRole(v);
              }}
            >
              <option value="student">Sinh viên</option>
              <option value="teacher">Giáo viên</option>
              <option value="admin">Quản trị</option>
            </Select>
          </div>
          <div>
            <Label>Mật khẩu mặc định (≥ 6 ký tự)</Label>
            <Input
              value={defaultPassword}
              onChange={(e) => setDefaultPassword(e.target.value)}
              placeholder="123456"
            />
          </div>
          <div>
            <Label>Gán vào lớp (tuỳ chọn cho SV)</Label>
            <Select value={defaultClass} onChange={(e) => setDefaultClass(e.target.value)}>
              <option value="">— Không gán —</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.id} — {c.name}</option>
              ))}
            </Select>
          </div>
        </div>

        {/* Khu vực chọn file */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-green-300 bg-green-50/50 p-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-green-100 text-green-700">
              <FileUp className="size-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-green-900">
                {fileName || 'Chọn tệp Excel / CSV danh sách tài khoản'}
              </p>
              <p className="text-xs text-green-800/75">
                {rows.length > 0 ? `Đã đọc ${rows.length} dòng · đang chọn ${selectedRows.length} tài khoản` : 'Nếu file không có cột Mật khẩu / Vai trò sẽ dùng giá trị mặc định ở trên.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadCSV('mau-cap-tai-khoan.csv', sampleAccountsCSV())}
            >
              <Download /> File mẫu
            </Button>
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              <FileUp /> {rows.length > 0 ? 'Đổi file khác' : 'Tải file lên'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv,.txt"
              onChange={onPickFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Kết quả */}
        {result && (
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-green-900">
              <CheckCircle2 className="size-4 text-green-600" />
              Đã cấp thành công {result.created} tài khoản mới
              {result.linked > 0 ? ` · đã thêm lớp vào ${result.linked} tài khoản SV có sẵn` : ''}
              {result.skipped > 0 ? ` · bỏ qua ${result.skipped} dòng` : ''}.
            </p>
            {result.errors?.length > 0 && (
              <ul className="mt-2 max-h-24 space-y-0.5 overflow-y-auto text-xs text-amber-800">
                {result.errors.map((err, i) => (
                  <li key={i} className="flex items-center gap-1">
                    <AlertCircle className="size-3 shrink-0" /> {err}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Bảng xem trước có ô tích chọn */}
        {rows.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-gray-200">
            <div className="scrollbar-thin max-h-[340px] overflow-auto">
              <table className="w-full min-w-[600px] text-xs">
                <thead className="sticky top-0 z-10 bg-green-50 text-green-900">
                  <tr>
                    <th className="w-9 px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={allChecked}
                        onChange={(e) => toggleAll(e.target.checked)}
                        aria-label="Chọn tất cả"
                        className="size-4 rounded border-gray-300 accent-green-600"
                      />
                    </th>
                    <th className="px-2 py-2 text-left">Tên đăng nhập</th>
                    <th className="px-2 py-2 text-left">Họ tên</th>
                    <th className="px-2 py-2 text-left">Mật khẩu</th>
                    <th className="px-2 py-2 text-left">Vai trò</th>
                    <th className="px-2 py-2 text-left">Mã lớp</th>
                    <th className="px-2 py-2 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const invalid = !r.username || !r.full_name || ((r.password || defaultPassword).length < 6);
                    return (
                      <tr key={r.key} className="border-t border-gray-100 hover:bg-gray-50/70">
                        <td className="px-3 py-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={r.checked}
                            onChange={(e) => updateRow(i, { checked: e.target.checked })}
                            className="size-4 rounded border-gray-300 accent-green-600"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            className="h-8 text-xs font-mono"
                            value={r.username}
                            onChange={(e) => updateRow(i, { username: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.full_name}
                            onChange={(e) => updateRow(i, { full_name: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            className="h-8 w-28 text-xs font-mono"
                            value={r.password}
                            placeholder={defaultPassword}
                            onChange={(e) => updateRow(i, { password: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Select
                            className="h-8 text-xs"
                            value={r.role}
                            onChange={(e) => updateRow(i, { role: e.target.value })}
                          >
                            <option value="student">Sinh viên</option>
                            <option value="teacher">Giáo viên</option>
                            <option value="admin">Quản trị</option>
                          </Select>
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            className="h-8 w-24 text-xs uppercase"
                            value={r.class_id}
                            placeholder={defaultClass || '—'}
                            onChange={(e) => updateRow(i, { class_id: e.target.value.toUpperCase() })}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {invalid ? <Badge variant="bad">Thiếu TT</Badge> : <Badge variant="ok">Hợp lệ</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
