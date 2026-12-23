import { useMemo, useRef, useState } from 'react';
import { Upload, FileSpreadsheet, Download, CheckCircle2, AlertTriangle, Loader2, Trash2, FileUp, BookPlus } from 'lucide-react';
import { api, downloadCSV } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Input, Field } from '@/components/ui/input';
import { Modal, useToast } from '@/components/ui/feedback';
import { readFileRows, parseStudents, sampleCSV } from '@/lib/importStudents';

/**
 * @param createClass=true → chế độ tạo lớp mới từ file (giáo viên)
 *        createClass=false → chỉ nhập thêm SV vào lớp có sẵn (classId)
 */
export default function ImportStudentsModal({ open, onClose, classId, createClass = false, onDone }) {
  const toast = useToast();
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState(null);
  const [cls, setCls] = useState({ id: '', name: '', subject: '', semester: 'Học kỳ I - 2026/2027', schedule: 'Thứ Ba & Thứ Tư', credit: 4 });
  const inputRef = useRef(null);

  const validRows = useMemo(() => rows.filter((r) => !r.error), [rows]);
  const badRows = useMemo(() => rows.filter((r) => r.error), [rows]);
  const classReady = !createClass || (cls.id.trim() && cls.name.trim());
  const canSubmit = validRows.length > 0 && classReady;

  function reset() {
    setFileName(''); setRows([]); setResult(null); setBusy(false);
  }

  async function handleFile(file) {
    if (!file) return;
    try {
      const raw = await readFileRows(file);
      const { rows: parsed } = parseStudents(raw);
      setRows(parsed);
      setFileName(file.name);
      setResult(null);
      if (parsed.length === 0) toast('Không tìm thấy dòng sinh viên nào trong file', 'warn');
    } catch (e) {
      toast('Không đọc được file: ' + e.message, 'error');
    }
  }

  function onDrop(e) {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files?.[0];
    handleFile(f);
  }

  function updateCell(i, key, value) {
    setRows((arr) => arr.map((r, idx) => {
      if (idx !== i) return r;
      const next = { ...r, [key]: value };
      next.error = !next.id ? 'Thiếu mã SV' : !next.full_name ? 'Thiếu họ tên' : '';
      return next;
    }));
  }

  function removeRow(i) {
    setRows((arr) => arr.filter((_, idx) => idx !== i));
  }

  async function doImport() {
    setBusy(true);
    try {
      const list = validRows.map((r) => ({ id: r.id, full_name: r.full_name, dob: r.dob }));
      if (createClass) {
        const r = await api('/api/classes/import', {
          method: 'POST',
          body: { id: cls.id, name: cls.name, subject: cls.subject, semester: cls.semester, schedule: cls.schedule, credit: Number(cls.credit), students: list },
        });
        setResult({ ...r, created: true });
        toast(`Đã tạo lớp ${r.id} với ${r.inserted + r.updated} sinh viên`);
        onDone?.(r.id);
      } else {
        const r = await api(`/api/classes/${classId}/students/bulk`, { method: 'POST', body: { students: list } });
        setResult(r);
        toast(`Đã nhập ${r.inserted + r.updated} sinh viên (${r.inserted} mới)`);
        onDone?.();
      }
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={() => { reset(); onClose(); }} width="xl"
      title={createClass ? 'Tạo lớp học bằng cách nhập file danh sách' : 'Nhập danh sách sinh viên từ file'}
      description="Hỗ trợ Excel (.xlsx/.xls) và CSV/TXT. Cột: Mã SV, Họ tên, Ngày sinh (dd/mm/yyyy)."
      footer={<>
        <Button variant="ghost" onClick={() => downloadCSV('Mau_DanhSachSinhVien.csv', sampleCSV())}><Download /> Tải file mẫu</Button>
        <span className="flex-1" />
        <Button variant="outline" onClick={() => { reset(); onClose(); }}>Đóng</Button>
        <Button onClick={doImport} disabled={busy || !canSubmit}>
          {busy ? <Loader2 className="animate-spin" /> : createClass ? <BookPlus /> : <Upload />}
          {createClass ? `Tạo lớp + ${validRows.length} SV` : `Nhập ${validRows.length} sinh viên`}
        </Button>
      </>}>

      {createClass && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50/60 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-green-800"><BookPlus className="size-4" /> Thông tin lớp mới</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Mã lớp" required className="mb-0">
              <Input placeholder="VD: OT3303" value={cls.id} onChange={(e) => setCls({ ...cls, id: e.target.value.toUpperCase().replace(/\s+/g, '') })} />
            </Field>
            <Field label="Tên lớp" required className="col-span-2 mb-0 sm:col-span-1">
              <Input placeholder="VD: CK24 OT 3303" value={cls.name} onChange={(e) => setCls({ ...cls, name: e.target.value })} />
            </Field>
            <Field label="Môn học" className="mb-0">
              <Input placeholder="VD: Công nghệ Chế tạo máy" value={cls.subject} onChange={(e) => setCls({ ...cls, subject: e.target.value })} />
            </Field>
            <Field label="Học kỳ" className="mb-0">
              <Input value={cls.semester} onChange={(e) => setCls({ ...cls, semester: e.target.value })} />
            </Field>
            <Field label="Lịch học" className="mb-0">
              <Input value={cls.schedule} onChange={(e) => setCls({ ...cls, schedule: e.target.value })} />
            </Field>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <label
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={cn('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors',
            drag ? 'border-green-500 bg-green-50' : 'border-green-200 bg-green-50/40 hover:border-green-400')}>
          <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])} />
          <span className="grid size-14 place-items-center rounded-2xl bg-white text-green-600 shadow-sm"><FileUp className="size-7" /></span>
          <span className="text-sm font-bold text-gray-800">Kéo thả file vào đây hoặc bấm để chọn</span>
          <span className="text-xs text-gray-500">Excel (.xlsx, .xls) · CSV · TXT — tối đa vài trăm dòng</span>
        </label>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-2.5 py-1 font-semibold text-green-800">
              <FileSpreadsheet className="size-4" /> {fileName}
            </span>
            <Badge variant="ok">{validRows.length} hợp lệ</Badge>
            {badRows.length > 0 && <Badge variant="bad"><AlertTriangle className="size-3" /> {badRows.length} lỗi</Badge>}
            <span className="flex-1" />
            <Button size="sm" variant="ghost" onClick={() => { reset(); inputRef.current?.click(); }}>Chọn file khác</Button>
            <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
          </div>

          {result && (
            <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
              <CheckCircle2 className="size-4" />
              {result.created ? `Đã tạo lớp ${result.id}. ` : ''}
              Đã nhập {result.inserted + result.updated} sinh viên — {result.inserted} mới, {result.updated} cập nhật.
              Hệ thống cũng đã cấp tài khoản đăng nhập (mật khẩu mặc định {result.defaultPassword || '123456'}).
            </div>
          )}

          <div className="scrollbar-thin max-h-[45vh] overflow-auto rounded-xl border border-gray-200">
            <table className="w-full min-w-[540px] text-sm">
              <thead className="sticky top-0"><tr className="bg-green-50 text-xs font-semibold text-green-800">
                <th className="w-10 px-2 py-2">#</th>
                <th className="px-2 py-2 text-left">Mã SV *</th>
                <th className="px-2 py-2 text-left">Họ tên *</th>
                <th className="px-2 py-2 text-left">Ngày sinh</th>
                <th className="px-2 py-2 text-center">Trạng thái</th>
                <th className="w-10 px-2 py-2" />
              </tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={cn('border-t border-gray-100', r.error && 'bg-red-50/60')}>
                    <td className="px-2 py-1.5 text-center text-xs text-gray-400">{i + 1}</td>
                    <td className="px-2 py-1">
                      <input value={r.id} onChange={(e) => updateCell(i, 'id', e.target.value)}
                        className="w-28 rounded border border-transparent bg-transparent px-1.5 py-1 font-mono text-xs hover:border-gray-200 focus:border-green-400 focus:bg-white focus:outline-none" />
                    </td>
                    <td className="px-2 py-1">
                      <input value={r.full_name} onChange={(e) => updateCell(i, 'full_name', e.target.value)}
                        className="w-full min-w-[160px] rounded border border-transparent bg-transparent px-1.5 py-1 hover:border-gray-200 focus:border-green-400 focus:bg-white focus:outline-none" />
                    </td>
                    <td className="px-2 py-1">
                      <input value={r.dob} onChange={(e) => updateCell(i, 'dob', e.target.value)} placeholder="dd/mm/yyyy"
                        className="w-28 rounded border border-transparent bg-transparent px-1.5 py-1 text-xs tabular hover:border-gray-200 focus:border-green-400 focus:bg-white focus:outline-none" />
                    </td>
                    <td className="px-2 py-1 text-center">
                      {r.error ? <span className="text-[11px] font-semibold text-red-600">{r.error}</span> : <CheckCircle2 className="mx-auto size-4 text-green-500" />}
                    </td>
                    <td className="px-2 py-1 text-center">
                      <button onClick={() => removeRow(i)} className="text-gray-300 hover:text-red-500" aria-label="Bỏ dòng"><Trash2 className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500">Bạn có thể sửa trực tiếp từng ô trong bảng trước khi nhập. Dòng lỗi sẽ bị bỏ qua.</p>
        </div>
      )}
    </Modal>
  );
}
