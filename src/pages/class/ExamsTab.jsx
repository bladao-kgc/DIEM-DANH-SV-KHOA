import { useEffect, useMemo, useState } from 'react';
import { Save, Plus, Trash2, Download, Loader2, CheckCircle2 } from 'lucide-react';
import { api, downloadCSV } from '@/lib/api';
import { cn, gradeTone } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Input, Select, Label } from '@/components/ui/input';
import { Modal, useToast, ConfirmDialog } from '@/components/ui/feedback';
import { ScoreCell } from '@/components/ui/score';

export default function ExamsTab({ data, reload }) {
  const toast = useToast();
  const [openAdd, setOpenAdd] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const [draft, setDraft] = useState({}); // `${examId}:${studentId}` -> value
  const [dirtyExams, setDirtyExams] = useState(new Set());
  const [saving, setSaving] = useState(false);

  const scoreMap = useMemo(() => {
    const m = new Map();
    for (const s of data.scores) m.set(`${s.exam_id}:${s.student_id}`, s.score);
    return m;
  }, [data.scores]);

  useEffect(() => { setDraft({}); setDirtyExams(new Set()); }, [data.class.id]);

  const exams = data.exams;
  const students = data.students;

  function valueOf(examId, sid) {
    const k = `${examId}:${sid}`;
    return k in draft ? draft[k] : (scoreMap.get(k) ?? '');
  }

  function edit(examId, sid, v) {
    setDraft((d) => ({ ...d, [`${examId}:${sid}`]: v }));
    setDirtyExams((s) => new Set(s).add(examId));
  }

  async function saveExam(examId) {
    setSaving(true);
    const scores = {};
    for (const st of students) {
      const k = `${examId}:${st.id}`;
      if (k in draft) scores[st.id] = draft[k];
    }
    try {
      await api(`/api/exams/${examId}/scores`, { method: 'PUT', body: { scores } });
      toast('Đã lưu điểm');
      setDirtyExams((s) => { const n = new Set(s); n.delete(examId); return n; });
      await reload();
    } catch (e) { toast(e.message, 'error'); }
    finally { setSaving(false); }
  }

  async function addExam(body) {
    try {
      await api(`/api/classes/${data.class.id}/exams`, { method: 'POST', body });
      toast('Đã thêm đầu điểm');
      setOpenAdd(false);
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function delExam(ex) {
    try {
      await api(`/api/exams/${ex.id}`, { method: 'DELETE' });
      toast('Đã xoá đầu điểm', 'warn');
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function exportCsv() {
    try {
      const r = await api(`/api/classes/${data.class.id}/exam-export`);
      downloadCSV(r.filename, r.csv);
    } catch (e) { toast(e.message, 'error'); }
  }

  /** Điểm học phần = tổng(điểm × trọng số)/tổng trọng số các đầu điểm đã có điểm */
  function subjectScore(studentId) {
    let sum = 0, w = 0;
    for (const ex of exams) {
      const v = valueOf(ex.id, studentId);
      if (v === '' || v == null) continue;
      const weight = Number(ex.weight) || 0;
      sum += Number(v) * weight;
      w += weight;
    }
    return w ? Math.round((sum / w) * 100) / 100 : null;
  }

  const totalWeight = exams.reduce((a, e) => a + (Number(e.weight) || 0), 0);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="text-sm text-gray-600">
          Tổng trọng số: <b className={cn(totalWeight === 100 ? 'text-green-700' : 'text-amber-700')}>{totalWeight}%</b>
          {totalWeight !== 100 && <span className="ml-1 text-xs text-amber-600">(nên bằng 100%)</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={exportCsv}><Download /> Xuất CSV</Button>
          <Button size="sm" onClick={() => setOpenAdd(true)}><Plus /> Thêm đầu điểm</Button>
        </div>
      </Card>

      {exams.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-semibold text-gray-700">Chưa có đầu điểm kiểm tra</p>
          <p className="mt-1 text-xs text-gray-500">Thêm đầu điểm như “Kiểm tra 1”, “Giữa kỳ”, “Cuối kỳ” để chấm điểm.</p>
          <Button size="sm" className="mt-3" onClick={() => setOpenAdd(true)}><Plus /> Thêm đầu điểm</Button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-green-50">
                  <th className="sticky left-0 z-20 min-w-[140px] max-w-[175px] bg-green-50 px-3 py-3 text-left text-xs font-bold text-green-800 sm:min-w-[210px] sm:max-w-none sm:px-4">Sinh viên</th>
                  {exams.map((ex) => (
                    <th key={ex.id} className="min-w-[110px] border-l border-green-200 px-2 py-2 text-center align-top">
                      <div className="text-xs font-bold text-green-800">{ex.name}</div>
                      <div className="text-[10px] font-medium text-green-600">Trọng số {ex.weight}%</div>
                      {dirtyExams.has(ex.id) && <div className="mt-0.5 text-[10px] font-bold text-amber-600">chưa lưu</div>}
                    </th>
                  ))}
                  <th className="border-l border-green-200 px-3 py-2 text-center text-xs font-bold text-green-800">Học phần</th>
                  <th className="border-l border-green-200 px-3 py-2 text-center text-xs font-bold text-green-800">Tác phong</th>
                </tr>
              </thead>
              <tbody>
                {students.map((st) => {
                  const ss = subjectScore(st.id);
                  const stats = data.stats[st.id] || {};
                  return (
                    <tr key={st.id} className="border-t border-gray-100 hover:bg-green-50/30">
                      <td className="sticky left-0 z-10 max-w-[175px] bg-white px-3 py-2 sm:max-w-none sm:px-4">
                        <div className="truncate font-semibold text-gray-900">{st.full_name}</div>
                        <div className="tabular text-[11px] text-gray-400">{st.id}</div>
                      </td>
                      {exams.map((ex) => (
                        <td key={ex.id} className="border-l border-gray-100 px-2 py-2 text-center">
                          <div className="flex justify-center">
                            <ScoreCell score={valueOf(ex.id, st.id)} max={ex.max_score}
                              editable onChange={(v) => edit(ex.id, st.id, v)} size="sm" />
                          </div>
                        </td>
                      ))}
                      <td className="border-l border-gray-100 px-3 py-2 text-center">
                        <Badge variant={ss == null ? 'gray' : ss < 4 ? 'bad' : ss < 5 ? 'bad' : ss < 6.5 ? 'warn' : 'ok'} className="tabular text-sm">
                          {ss == null ? '—' : ss.toFixed(2)}
                        </Badge>
                      </td>
                      <td className="border-l border-gray-100 px-3 py-2 text-center">
                        <span className={cn('tabular text-sm font-extrabold',
                          stats.conduct < 5 ? 'text-red-600' : stats.conduct < 6.5 ? 'text-amber-600' : 'text-green-700')}>
                          {Number(stats.conduct ?? 10).toFixed(1)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5">
            <p className="text-[11px] text-gray-500">Sửa điểm trực tiếp vào ô, sau đó bấm <b>Lưu</b> theo từng đầu điểm. Màu: đỏ &lt; 5 · vàng &lt; 6.5 · xanh.</p>
            <div className="flex flex-wrap gap-2">
              {exams.map((ex) => (
                <div key={ex.id} className="flex gap-1">
                  <Button size="sm" disabled={!dirtyExams.has(ex.id) || saving} onClick={() => saveExam(ex.id)}>
                    {saving && dirtyExams.has(ex.id) ? <Loader2 className="animate-spin" /> : <Save />} Lưu {ex.name}
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-500" onClick={() => setConfirmDel(ex)} aria-label={`Xoá ${ex.name}`}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      <AddExamModal open={openAdd} onClose={() => setOpenAdd(false)} onSubmit={addExam} />
      <ConfirmDialog open={Boolean(confirmDel)} danger confirmText="Xoá đầu điểm"
        title="Xoá đầu điểm?" message={confirmDel ? `Xoá “${confirmDel.name}” và toàn bộ điểm của đầu điểm này?` : ''}
        onConfirm={() => delExam(confirmDel)} onClose={() => setConfirmDel(null)} />
    </div>
  );
}

function AddExamModal({ open, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('TX');
  const [weight, setWeight] = useState(20);
  const [maxScore, setMaxScore] = useState(10);
  const [busy, setBusy] = useState(false);
  const code = useMemo(() => (name || 'DAU_DIEM').toUpperCase().normalize('NFD').replace(/[^A-Z0-9]+/g, '_').slice(0, 20), [name]);
  async function submit() {
    setBusy(true);
    await onSubmit({ code, name, exam_type: type, weight: Number(weight), max_score: Number(maxScore) });
    setBusy(false);
  }
  return (
    <Modal open={open} onClose={onClose} title="Thêm đầu điểm" width="sm"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={submit} disabled={busy || !name}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Thêm</Button>
      </>}>
      <div className="mb-3"><Label required>Tên đầu điểm</Label><Input placeholder="VD: Kiểm tra 1" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="mb-3">
        <Label>Loại</Label>
        <Select value={type} onChange={(e) => { setType(e.target.value); setWeight(e.target.value === 'TX' ? 20 : e.target.value === 'GK' ? 30 : 50); }}>
          <option value="TX">Thường xuyên</option>
          <option value="GK">Giữa kỳ</option>
          <option value="CK">Cuối kỳ</option>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>Trọng số (%)</Label><Input type="number" min="0" max="100" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
        <div><Label>Điểm tối đa</Label><Input type="number" min="1" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} /></div>
      </div>
    </Modal>
  );
}
