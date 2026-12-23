import { useMemo, useState } from 'react';
import { Plus, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Input, Select, Label, Textarea } from '@/components/ui/input';
import { Modal, useToast, ConfirmDialog, EmptyState } from '@/components/ui/feedback';
import { AbsenceMeter } from '@/components/ui/score';

export default function ConductTab({ data, reload }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);

  const byStudent = useMemo(() => {
    const m = new Map();
    for (const d of data.deductions) {
      if (!m.has(d.student_id)) m.set(d.student_id, []);
      m.get(d.student_id).push(d);
    }
    return m;
  }, [data.deductions]);

  async function addDeduction(body) {
    try {
      await api('/api/deductions', { method: 'POST', body: { class_id: data.class.id, ...body } });
      toast('Đã ghi nhận vi phạm');
      setOpen(false);
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function removeDeduction(d) {
    try {
      await api(`/api/deductions/${d.id}`, { method: 'DELETE' });
      toast('Đã xoá mục', 'warn');
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p className="text-sm text-gray-600">
          Điểm tác phong khởi điểm <Badge variant="ok">10</Badge> · Tự trừ theo trạng thái vắng · Ghi nhận thêm vi phạm khác ở dưới.
        </p>
        <Button size="sm" onClick={() => { setTarget(null); setOpen(true); }}><Plus /> Ghi nhận vi phạm</Button>
      </Card>

      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="bg-green-50 text-xs font-semibold text-green-800">
                <th className="px-4 py-2.5 text-left">Sinh viên</th>
                <th className="px-3 py-2.5 text-center">Tỷ lệ vắng</th>
                <th className="px-3 py-2.5 text-center">Trừ do vắng</th>
                <th className="px-3 py-2.5 text-center">Trừ vi phạm khác</th>
                <th className="px-3 py-2.5 text-center">Điểm tác phong</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((st) => {
                const s = data.stats[st.id] || {};
                const items = byStudent.get(st.id) || [];
                const absentPenalty = Math.round(((s.absent || 0) * 1.0 + (s.absentPerm || 0) * 0.5) * 10) / 10;
                const otherPenalty = items.reduce((a, d) => a + (d.amount || 0), 0);
                const tone = s.conduct < 5 ? 'bad' : s.conduct < 6.5 ? 'warn' : 'ok';
                return (
                  <tr key={st.id} className="border-t border-gray-100 align-top">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{st.full_name}</div>
                      <div className="tabular text-[11px] text-gray-400">{st.id}</div>
                      {items.length > 0 && (
                        <ul className="mt-1.5 flex flex-wrap gap-1">
                          {items.map((d) => (
                            <li key={d.id} className="group inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-700 ring-1 ring-inset ring-red-200">
                              {d.note || d.type}
                              <span className="tabular font-bold">{d.amount > 0 ? '+' : ''}{Number(d.amount).toFixed(1)}</span>
                              <button onClick={() => setConfirmDel(d)} className="text-red-300 hover:text-red-600" aria-label="Xoá">
                                <Trash2 className="size-3" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center"><AbsenceMeter percent={s.absentPercent ?? 0} limit={data.maxPct} size="sm" /></td>
                    <td className="px-3 py-3 text-center tabular text-red-600">{absentPenalty ? `-${absentPenalty.toFixed(1)}` : '0'}</td>
                    <td className="px-3 py-3 text-center tabular text-red-600">{otherPenalty < 0 ? otherPenalty.toFixed(1) : '0'}</td>
                    <td className="px-3 py-3 text-center">
                      <Badge variant={tone} className="tabular text-sm">{Number(s.conduct ?? 10).toFixed(1)}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => { setTarget(st); setOpen(true); }}><Plus /> Vi phạm</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <AddDeductionModal key={open ? `${target?.id || 'new'}-${open}` : 'closed'} open={open} onClose={() => setOpen(false)} onSubmit={addDeduction}
        students={data.students} sessions={data.sessions} codes={data.codes} initial={target} />

      <ConfirmDialog open={Boolean(confirmDel)} title="Xoá mục vi phạm?" danger confirmText="Xoá"
        message={confirmDel ? `${confirmDel.note || confirmDel.type} — ${Number(confirmDel.amount).toFixed(1)} điểm` : ''}
        onConfirm={() => removeDeduction(confirmDel)} onClose={() => setConfirmDel(null)} />
    </div>
  );
}

export function AddDeductionModal({ open, onClose, onSubmit, students, sessions, codes, initial }) {
  const [studentId, setStudentId] = useState(initial?.id || students[0]?.id || '');
  const [sessionId, setSessionId] = useState('');
  const [type, setType] = useState('SDT');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const def = codes?.[type];
  const auto = def?.points ?? 0;

  async function submit() {
    setBusy(true);
    await onSubmit({
      student_id: studentId,
      session_id: sessionId || null,
      type,
      amount: amount === '' ? auto : Number(amount),
      note: note || def?.label,
    });
    setBusy(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Ghi nhận vi phạm / cộng điểm" width="md"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={submit} disabled={busy || !studentId}><Loader2 className={cn(busy && 'animate-spin', !busy && 'hidden')} /> Ghi nhận</Button>
      </>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label required>Sinh viên</Label>
          <Select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} — {s.id}</option>)}
          </Select>
        </div>
        <div>
          <Label>Loại vi phạm</Label>
          <Select value={type} onChange={(e) => { setType(e.target.value); setAmount(''); }}>
            {Object.entries(codes).map(([k, v]) => (
              <option key={k} value={k}>{v.label} {v.points ? `(${v.points > 0 ? '+' : ''}${v.points})` : ''}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Buổi học (tuỳ chọn)</Label>
          <Select value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
            <option value="">Không gắn buổi</option>
            {[...sessions].sort((a, b) => a.date.localeCompare(b.date)).map((s) => (
              <option key={s.id} value={s.id}>{formatDate(s.date)} · {s.start_h}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Số điểm (để trống = mặc định {auto})</Label>
          <Input type="number" step="0.5" placeholder={String(auto)} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <Label>Ghi chú</Label>
          <Input placeholder={def?.label || ''} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
