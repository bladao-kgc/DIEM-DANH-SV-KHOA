import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Users, CalendarDays, ChevronRight, Search, Loader2, Plus, FileUp, Trash2, UserX, ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn, todayISO } from '@/lib/utils';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { EmptyState, Modal, useToast, ConfirmDialog } from '@/components/ui/feedback';
import ImportStudentsModal from '@/components/ImportStudentsModal';
import { useAuth } from '@/context/AuthContext';

export default function ClassesPage({ onOpenClass }) {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState(null); // 'classes' | 'accounts'
  const [busyBulk, setBusyBulk] = useState(false);

  const load = useCallback(async () => {
    try {
      const { classes } = await api('/api/classes');
      setRows(classes);
      setSelected((prev) => new Set([...prev].filter((id) => classes.some((c) => c.id === id))));
      setErr('');
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((c) => `${c.id} ${c.name} ${c.subject}`.toLowerCase().includes(q.toLowerCase().trim())),
    [rows, q],
  );

  const selectedIds = useMemo(() => [...selected], [selected]);
  const allFilteredSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));
  const selectedAccountCount = useMemo(
    () => rows.filter((c) => selected.has(c.id)).reduce((sum, c) => sum + (c.account_count || 0), 0),
    [rows, selected],
  );

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllFiltered() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach((c) => next.delete(c.id));
      else filtered.forEach((c) => next.add(c.id));
      return next;
    });
  }

  async function runBulkDelete(mode) {
    if (selectedIds.length === 0) return;
    setBusyBulk(true);
    try {
      const r = await api('/api/classes/bulk-delete', {
        method: 'POST',
        body: { ids: selectedIds, mode },
      });
      if (mode === 'accounts') {
        toast(`Đã xoá ${r.deletedAccounts} tài khoản sinh viên thuộc ${selectedIds.length} lớp`, 'warn');
      } else {
        toast(`Đã xoá ${r.deletedClasses} lớp học`, 'warn');
        setSelected(new Set());
      }
      await load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusyBulk(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Quản lý lớp học"
        subtitle={isAdmin
          ? `Toàn bộ ${rows.length} lớp trong khoa và giáo viên phụ trách`
          : 'Các lớp bạn đang giảng dạy'}
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
              <Input placeholder="Tìm lớp, môn học…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-9" />
            </div>
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => setEmptyOpen(true)}><Plus /> Lớp trống</Button>
            <Button className="flex-1 sm:flex-none" onClick={() => setImportOpen(true)}><FileUp /> Tạo lớp bằng file</Button>
          </div>
        }
      />

      {isAdmin && filtered.length > 0 && (
        <Card className={cn(
          'mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors',
          selectedIds.length > 0 ? 'border-red-200 bg-red-50/50' : 'border-gray-200 bg-white',
        )}>
          <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-sm font-medium text-gray-700">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleAllFiltered}
              className="size-4 rounded border-gray-300 accent-green-600"
            />
            <span>
              Chọn tất cả ({filtered.length} lớp)
              {selectedIds.length > 0 && (
                <b className="ml-2 text-red-700">· Đã chọn {selectedIds.length} lớp ({selectedAccountCount} tài khoản SV)</b>
              )}
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Bỏ chọn</Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-amber-300 text-amber-700 hover:bg-amber-50"
                  disabled={busyBulk || selectedAccountCount === 0}
                  onClick={() => setConfirmBulk('accounts')}
                >
                  <UserX /> Xoá TK sinh viên ({selectedAccountCount})
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busyBulk}
                  onClick={() => setConfirmBulk('classes')}
                >
                  <Trash2 /> Xoá lớp ({selectedIds.length})
                </Button>
              </>
            )}
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid place-items-center py-24 text-gray-400"><Loader2 className="animate-spin" /></div>
      ) : err ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</p>
      ) : filtered.length === 0 ? (
        <Card><EmptyState icon={BookOpen} title="Không có lớp nào">
          Bấm “Tạo lớp bằng file” để tạo lớp và nhập danh sách sinh viên từ Excel/CSV chỉ trong một bước.
        </EmptyState></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <ClassCard
              key={c.id}
              c={c}
              isAdmin={isAdmin}
              checked={selected.has(c.id)}
              onToggle={() => toggleOne(c.id)}
              onOpen={() => onOpenClass(c.id)}
            />
          ))}
        </div>
      )}

      <ImportStudentsModal open={importOpen} createClass onClose={() => setImportOpen(false)}
        onDone={async (cid) => { setImportOpen(false); await load(); onOpenClass(cid); }} />

      <CreateClassModal open={emptyOpen} onClose={() => setEmptyOpen(false)}
        onCreated={async (cid) => { setEmptyOpen(false); await load(); toast('Đã tạo lớp học'); onOpenClass(cid); }} />

      <ConfirmDialog
        open={confirmBulk === 'classes'}
        danger
        confirmText={`Xoá ${selectedIds.length} lớp`}
        title="Xoá các lớp đã chọn?"
        message={`Bạn sắp xoá vĩnh viễn ${selectedIds.length} lớp (${selectedIds.join(', ')}) cùng toàn bộ buổi học, điểm danh và điểm kiểm tra liên quan. Hành động này không thể hoàn tác.`}
        onConfirm={() => runBulkDelete('classes')}
        onClose={() => setConfirmBulk(null)}
      />

      <ConfirmDialog
        open={confirmBulk === 'accounts'}
        danger
        confirmText="Xoá tài khoản SV"
        title="Xoá toàn bộ tài khoản sinh viên của lớp đã chọn?"
        message={`Xoá ${selectedAccountCount} tài khoản đăng nhập sinh viên thuộc ${selectedIds.length} lớp (${selectedIds.join(', ')}). Danh sách lớp, điểm danh và điểm thi vẫn được giữ nguyên.`}
        onConfirm={() => runBulkDelete('accounts')}
        onClose={() => setConfirmBulk(null)}
      />
    </>
  );
}

function CreateClassModal({ open, onClose, onCreated }) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState('Học kỳ I - 2026/2027');
  const [schedule, setSchedule] = useState('Thứ Ba & Thứ Tư');
  const [credit, setCredit] = useState(4);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit() {
    setBusy(true); setErr('');
    try {
      const r = await api('/api/classes', { method: 'POST', body: { id, name, subject, semester, schedule, credit: Number(credit) } });
      await onCreated(r.id);
      setId(''); setName(''); setSubject('');
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Tạo lớp trống" description="Tạo lớp học mới, sau đó nhập danh sách sinh viên từ file." width="md"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={submit} disabled={busy || !id || !name}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Tạo lớp</Button>
      </>}>
      {err && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Mã lớp" required className="mb-0">
          <Input placeholder="VD: OT3302" value={id} onChange={(e) => setId(e.target.value.toUpperCase())} />
        </Field>
        <Field label="Tên lớp" required className="mb-0">
          <Input placeholder="VD: CK24 OT 3302" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Môn học" className="mb-0 sm:col-span-2">
          <Input placeholder="VD: Công nghệ Chế tạo máy" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Học kỳ" className="mb-0">
          <Input value={semester} onChange={(e) => setSemester(e.target.value)} />
        </Field>
        <Field label="Lịch học" className="mb-0">
          <Input value={schedule} onChange={(e) => setSchedule(e.target.value)} />
        </Field>
        <Field label="Số tín chỉ" className="mb-0">
          <Input type="number" min="1" max="10" value={credit} onChange={(e) => setCredit(e.target.value)} />
        </Field>
      </div>
      <p className="mt-3 text-xs text-gray-500">Lớp trống chưa có sinh viên — bạn có thể vào lớp và bấm “Nhập từ file” sau.</p>
    </Modal>
  );
}

function ClassCard({ c, isAdmin, checked, onToggle, onOpen }) {
  return (
    <div
      className={cn(
        'group relative flex animate-fade flex-col rounded-2xl border bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md',
        checked ? 'border-red-400 bg-red-50/20 ring-2 ring-red-100' : 'border-gray-200 hover:border-green-300',
      )}
    >
      {isAdmin && (
        <label
          onClick={(e) => e.stopPropagation()}
          title={`Chọn lớp ${c.name}`}
          className="absolute top-3.5 right-3.5 z-10 grid size-7 cursor-pointer place-items-center rounded-lg border border-gray-200 bg-white/95 shadow-xs transition-colors hover:border-green-400"
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            aria-label={`Chọn lớp ${c.name}`}
            className="size-4 rounded border-gray-300 accent-green-600"
          />
        </label>
      )}
      <button
        type="button"
        onClick={onOpen}
        className="flex flex-1 flex-col gap-3 rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2"
      >
        <div className={cn('flex items-start justify-between gap-2', isAdmin && 'pr-9')}>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-green-600">{c.id}</p>
            <h3 className="mt-0.5 text-base font-bold text-gray-900">{c.name}</h3>
            <p className="mt-0.5 text-xs text-gray-500">{c.subject}</p>
          </div>
          {!isAdmin && (
            <ChevronRight className="size-5 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-green-600" />
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Badge variant="gray"><Users className="size-3" /> {c.student_count} SV</Badge>
          <Badge variant="gray"><CalendarDays className="size-3" /> {c.session_count} buổi</Badge>
          {isAdmin && <Badge variant={c.account_count > 0 ? 'ok' : 'gray'}><ShieldCheck className="size-3" /> {c.account_count || 0} TK SV</Badge>}
          {c.teacher && <Badge variant="outline">GV: {c.teacher}</Badge>}
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-gray-100 pt-2.5 text-xs text-gray-500">
          <span>{c.semester || '—'}</span>
          <span className="tabular">{c.schedule}</span>
        </div>
      </button>
    </div>
  );
}
