import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Users, CalendarDays, ChevronRight, Search, Loader2, Plus, FileUp,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn, todayISO } from '@/lib/utils';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { EmptyState, Modal, useToast } from '@/components/ui/feedback';
import ImportStudentsModal from '@/components/ImportStudentsModal';
import { useAuth } from '@/context/AuthContext';

export default function ClassesPage({ onOpenClass }) {
  const { user } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [emptyOpen, setEmptyOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const { classes } = await api('/api/classes');
      setRows(classes);
      setErr('');
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((c) => `${c.id} ${c.name} ${c.subject}`.toLowerCase().includes(q.toLowerCase().trim())),
    [rows, q],
  );

  return (
    <>
      <PageHeader
        title="Quản lý lớp học"
        subtitle={user.role === 'admin'
          ? `Toàn bộ ${rows.length} lớp trong khoa và giáo viên phụ trách`
          : 'Các lớp bạn đang giảng dạy'}
        actions={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
              <Input placeholder="Tìm lớp, môn học…" value={q} onChange={(e) => setQ(e.target.value)} className="w-60 pl-9" />
            </div>
            <Button variant="outline" onClick={() => setEmptyOpen(true)}><Plus /> Lớp trống</Button>
            <Button onClick={() => setImportOpen(true)}><FileUp /> Tạo lớp bằng file</Button>
          </>
        }
      />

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
          {filtered.map((c) => <ClassCard key={c.id} c={c} onOpen={() => onOpenClass(c.id)} />)}
        </div>
      )}

      <ImportStudentsModal open={importOpen} createClass onClose={() => setImportOpen(false)}
        onDone={async (cid) => { setImportOpen(false); await load(); onOpenClass(cid); }} />

      <CreateClassModal open={emptyOpen} onClose={() => setEmptyOpen(false)}
        onCreated={async (cid) => { setEmptyOpen(false); await load(); toast('Đã tạo lớp học'); onOpenClass(cid); }} />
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
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mã lớp" required className="mb-0">
          <Input placeholder="VD: OT3302" value={id} onChange={(e) => setId(e.target.value.toUpperCase())} />
        </Field>
        <Field label="Tên lớp" required className="mb-0">
          <Input placeholder="VD: CK24 OT 3302" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Môn học" className="col-span-2 mb-0">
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

function ClassCard({ c, onOpen }) {
  return (
    <button onClick={onOpen}
      className="group flex animate-fade flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-green-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-green-600">{c.id}</p>
          <h3 className="mt-0.5 text-base font-bold text-gray-900">{c.name}</h3>
          <p className="mt-0.5 text-xs text-gray-500">{c.subject}</p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-green-600" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Badge variant="gray"><Users className="size-3" /> {c.student_count} SV</Badge>
        <Badge variant="gray"><CalendarDays className="size-3" /> {c.session_count} buổi</Badge>
        {c.teacher && <Badge variant="outline">GV: {c.teacher}</Badge>}
      </div>

      <div className="flex items-center justify-between border-t border-gray-100 pt-2.5 text-xs text-gray-500">
        <span>{c.semester || '—'}</span>
        <span className="tabular">{c.schedule}</span>
      </div>
    </button>
  );
}
