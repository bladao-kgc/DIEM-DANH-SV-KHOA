import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, CheckCheck, Trash2, Loader2, CalendarPlus, Download, Check } from 'lucide-react';
import { api, downloadCSV } from '@/lib/api';
import { cn, formatDate, todayISO, weekday } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select, Label } from '@/components/ui/input';
import { Modal, useToast, ConfirmDialog, Tabs, EmptyState } from '@/components/ui/feedback';
import { AbsenceMeter } from '@/components/ui/score';

/* =============== Tab điểm danh =============== */
export default function AttendanceTab({ data, reload }) {
  const toast = useToast();
  const [openNew, setOpenNew] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const [view, setView] = useState('matrix');
  const [filter, setFilter] = useState('all');

  const { sessions, students, maxPct, stats } = data;
  const recMap = useMemo(() => {
    const m = new Map();
    for (const r of data.records) m.set(`${r.session_id}:${r.student_id}`, r);
    return m;
  }, [data.records]);

  const riskyCount = students.filter((s) => (stats[s.id]?.absentPercent ?? 0) >= maxPct * 0.7).length;
  const visible = filter === 'risky' ? students.filter((s) => (stats[s.id]?.absentPercent ?? 0) >= maxPct * 0.7) : students;

  async function setStatus(session, student, status) {
    try {
      await api(`/api/sessions/${session.id}/status`, {
        method: 'PUT', body: { student_id: student.id, status },
      });
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function markAllPresent(session) {
    try {
      const items = students.map((s) => ({ student_id: s.id, status: 'present' }));
      await api(`/api/sessions/${session.id}/bulk`, { method: 'PUT', body: { items } });
      toast(`Đã đánh dấu ${students.length} sinh viên có mặt`);
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function createSession(body) {
    try {
      await api('/api/sessions', { method: 'POST', body: { class_id: data.class.id, ...body } });
      toast('Đã thêm buổi học');
      setOpenNew(false);
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function createSessionsBulk(body) {
    try {
      const r = await api('/api/sessions/bulk-create', { method: 'POST', body: { class_id: data.class.id, ...body } });
      toast(`Đã thêm ${r.created} buổi học${r.skipped ? `, bỏ qua ${r.skipped} buổi đã có` : ''}`);
      setOpenNew(false);
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function deleteSession(sess) {
    try {
      await api(`/api/sessions/${sess.id}`, { method: 'DELETE' });
      toast('Đã xoá buổi học');
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function exportCsv() {
    try {
      const r = await api(`/api/classes/${data.class.id}/export`);
      downloadCSV(r.filename, r.csv);
    } catch (e) { toast(e.message, 'error'); }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Tabs value={view} onChange={setView} className="border-0"
          items={[{ value: 'matrix', label: 'Ma trận điểm danh' }, { value: 'bySession', label: 'Điểm danh theo buổi' }]} />
        <div className="flex flex-wrap items-center gap-2">
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 w-auto text-xs" aria-label="Lọc sinh viên">
            <option value="all">Tất cả ({students.length})</option>
            <option value="risky">Nguy cơ vắng ({riskyCount})</option>
          </Select>
          <Button size="sm" variant="outline" onClick={exportCsv}><Download /> Xuất CSV</Button>
          <Button size="sm" onClick={() => setOpenNew(true)}><Plus /> Thêm buổi</Button>
        </div>
      </Card>

      {sessions.length === 0 ? (
        <Card><EmptyState icon={CalendarPlus} title="Chưa có buổi học nào">Bấm “Thêm buổi” để tạo buổi đầu tiên và bắt đầu điểm danh.</EmptyState></Card>
      ) : view === 'matrix' ? (
        <MatrixView sessions={sessions} students={visible} recMap={recMap} stats={stats} maxPct={maxPct}
          onDelete={setConfirmDel} onSet={setStatus} />
      ) : (
        <BySessionView sessions={sessions} students={students} recMap={recMap} stats={stats} maxPct={maxPct}
          onSet={setStatus} onMarkAll={markAllPresent} onDelete={setConfirmDel} />
      )}

      <AddSessionModal open={openNew} onClose={() => setOpenNew(false)}
        onSubmit={createSession} onBulkSubmit={createSessionsBulk} existingSessions={sessions} />
      <ConfirmDialog open={Boolean(confirmDel)} title="Xoá buổi học?" danger confirmText="Xoá buổi học"
        message={confirmDel ? `Xoá buổi ngày ${formatDate(confirmDel.date)} (${confirmDel.start_h}–${confirmDel.end_h}) cùng toàn bộ điểm danh của buổi này?` : ''}
        onConfirm={() => deleteSession(confirmDel)} onClose={() => setConfirmDel(null)} />
    </div>
  );
}

/* --------- Ma trận: hàng = sinh viên, cột = buổi --------- */
const STATUS_OPTIONS = [
  { key: 'present', label: 'Có mặt', dot: 'bg-green-500' },
  { key: 'V', label: 'Vắng (không phép)', dot: 'bg-red-500' },
  { key: 'P', label: 'Có phép', dot: 'bg-amber-400' },
  { key: 'late', label: 'Trễ', dot: 'bg-orange-500' },
  { key: 'exempt', label: 'Miễn', dot: 'bg-slate-500' },
];

function MatrixView({ sessions, students, recMap, stats, maxPct, onDelete, onSet }) {
  const [hoverId, setHoverId] = useState(null);
  const [menu, setMenu] = useState(null); // { sess, st, left, top }
  const openTimer = useRef(null);
  const closeTimer = useRef(null);

  const cancelTimers = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  };

  const placeMenu = (el) => {
    const r = el.getBoundingClientRect();
    const W = 176, H = 236;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - W / 2), window.innerWidth - W - 8);
    const top = r.bottom + H > window.innerHeight ? Math.max(8, r.top - H - 4) : r.bottom + 4;
    return { left, top };
  };

  const openFor = (sess, st, el) => {
    cancelTimers();
    setMenu({ sess, st, ...placeMenu(el) });
  };
  const scheduleOpen = (sess, st, el) => {
    cancelTimers();
    openTimer.current = setTimeout(() => setMenu((cur) => (
      cur && cur.sess.id === sess.id && cur.st.id === st.id ? cur : { sess, st, ...placeMenu(el) }
    )), 160);
  };
  const scheduleClose = () => {
    cancelTimers();
    closeTimer.current = setTimeout(() => setMenu(null), 200);
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  useEffect(() => () => cancelTimers(), []);

  return (
    <Card className="overflow-hidden">
      <div className="scrollbar-thin max-h-[65vh] overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 min-w-[140px] max-w-[175px] border-b border-green-200 bg-green-50 px-2.5 py-2.5 text-left font-bold text-green-800 sm:min-w-[200px] sm:max-w-none sm:px-3">Sinh viên</th>
              {sessions.map((s) => (
                <th key={s.id}
                  className="sticky top-0 z-20 border-b border-l border-green-200 bg-green-50 px-1 py-1.5 text-center font-semibold text-green-800"
                  onMouseEnter={() => setHoverId(s.id)} onMouseLeave={() => setHoverId(null)}>
                  <div className="tabular leading-tight">{s.date.slice(8)}/{s.date.slice(5, 7)}</div>
                  <div className="text-[10px] font-medium text-green-600">{weekday(s.date)}</div>
                  <div className="mt-0.5 h-4">
                    {hoverId === s.id && (
                      <button onClick={() => onDelete(s)} title="Xoá buổi" className="text-red-400 hover:text-red-600">
                        <Trash2 className="mx-auto size-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="sticky top-0 z-20 border-b border-l border-green-200 bg-green-50 px-2 py-1.5 text-center font-semibold text-green-800">Vắng</th>
              <th className="sticky top-0 z-20 border-b border-l border-green-200 bg-green-50 px-2 py-1.5 text-center font-semibold text-green-800">Tác phong</th>
            </tr>
          </thead>
          <tbody>
            {students.map((st) => {
              const s = stats[st.id] || { absences: 0, totalSessions: 0, absentPercent: 0, conduct: 10 };
              const tone = s.absentPercent >= maxPct ? 'bad' : s.absentPercent >= maxPct * 0.7 ? 'warn' : 'ok';
              return (
                <tr key={st.id} className="group">
                  <td className={cn('sticky left-0 z-10 max-w-[175px] border-b border-gray-100 bg-white px-2.5 py-2 group-hover:bg-green-50 sm:max-w-none sm:px-3',
                    tone === 'bad' && 'bg-red-50', tone === 'warn' && 'bg-amber-50')}>
                    <div className="truncate font-semibold text-gray-900">{st.full_name}</div>
                    <div className="tabular text-[11px] text-gray-400">{st.id}</div>
                  </td>
                  {sessions.map((sess) => {
                    const r = recMap.get(`${sess.id}:${st.id}`);
                    const status = r?.status || 'present';
                    const isOpen = menu?.sess.id === sess.id && menu?.st.id === st.id;
                    return (
                      <td key={sess.id} className="border-b border-l border-gray-100 p-0 text-center" title={r?.note || ''}
                        onMouseEnter={(e) => scheduleOpen(sess, st, e.currentTarget)}
                        onMouseLeave={scheduleClose}>
                        <button type="button"
                          onClick={(e) => openFor(sess, st, e.currentTarget)}
                          className={cn('block w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-500',
                            isOpen && 'ring-2 ring-inset ring-green-500')}
                          aria-label={`${st.full_name} · ${formatDate(sess.date)} · ${STATUS_TEXT[status] || status}`}>
                          <CellMark status={status} />
                        </button>
                      </td>
                    );
                  })}
                  <td className="border-b border-l border-gray-100 px-2 py-2 text-center">
                    <div className="tabular font-semibold text-gray-800">
                      {s.absences}<span className="text-[10px] font-normal text-gray-400">/{s.totalSessions}</span>
                    </div>
                    <div className={cn('text-[10px] font-semibold',
                      tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-700' : 'text-green-600')}>
                      {s.absentPercent}%
                    </div>
                  </td>
                  <td className="border-b border-l border-gray-100 px-2 py-2 text-center">
                    <span className={cn('tabular text-sm font-extrabold',
                      s.conduct < 5 ? 'text-red-600' : s.conduct < 6.5 ? 'text-amber-600' : 'text-green-700')}>
                      {Number(s.conduct).toFixed(1)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {menu && createPortal(
        <div
          className="fixed z-[100] w-[176px] overflow-hidden rounded-xl border border-gray-200 bg-white p-1 shadow-xl shadow-black/10"
          style={{ left: menu.left, top: menu.top }}
          onMouseEnter={cancelTimers}
          onMouseLeave={scheduleClose}>
          <p className="truncate px-2 pb-1 pt-1 text-[10px] font-bold text-gray-400">
            {formatDate(menu.sess.date)} · {menu.st.full_name}
          </p>
          {STATUS_OPTIONS.map((o) => {
            const cur = (recMap.get(`${menu.sess.id}:${menu.st.id}`)?.status) || 'present';
            const on = cur === o.key;
            return (
              <button key={o.key} type="button"
                onClick={() => { onSet?.(menu.sess, menu.st, o.key); setMenu(null); }}
                className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold transition-colors',
                  on ? 'bg-green-50 text-green-800' : 'text-gray-600 hover:bg-green-50')}>
                <span className={cn('size-2.5 rounded-sm', o.dot)} />
                <span className="flex-1">{o.label}</span>
                {on && <Check className="size-3.5" />}
              </button>
            );
          })}
        </div>, document.body)}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-gray-100 px-3 py-2.5 text-[11px] text-gray-500 sm:px-4">
        <Legend cls="bg-green-500" label="Có mặt (·)" />
        <Legend cls="bg-red-500" label="Vắng (V)" />
        <Legend cls="bg-amber-400" label="Có phép (P)" />
        <Legend cls="bg-orange-500" label="Trễ (T)" />
        <Legend cls="bg-slate-500" label="Miễn (M)" />
        <span className="w-full sm:ml-auto sm:w-auto">Chạm/rê ô để chọn trạng thái · Đỏ: vượt {maxPct}% vắng</span>
      </div>
    </Card>
  );
}

const STATUS_TEXT = { present: 'Có mặt', V: 'Vắng', P: 'Có phép', late: 'Trễ', exempt: 'Miễn' };

const CellMark = ({ status }) => {
  const base = 'grid h-8 w-full place-items-center text-[11px] font-bold';
  if (status === 'V') return <div className={cn(base, 'bg-red-500 text-white')}>V</div>;
  if (status === 'P') return <div className={cn(base, 'bg-amber-400 text-black')}>P</div>;
  if (status === 'late') return <div className={cn(base, 'bg-orange-500 text-white')}>T</div>;
  if (status === 'exempt') return <div className={cn(base, 'bg-slate-500 text-white')}>M</div>;
  return <div className={cn(base, 'text-green-500')}>·</div>;
};

const Legend = ({ cls, label }) => (
  <span className="inline-flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm', cls)} />{label}</span>
);

/* --------- Điểm danh theo buổi --------- */
function BySessionView({ sessions, students, recMap, stats, maxPct, onSet, onMarkAll, onDelete }) {
  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  const [activeId, setActiveId] = useState(sorted[0]?.id);
  const active = sorted.find((s) => s.id === activeId) || sorted[0];
  if (!active) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <Card className="p-2 lg:max-h-[65vh] lg:overflow-y-auto">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
          {sorted.map((s) => {
            const on = s.id === active.id;
            const unmarked = students.filter((st) => !recMap.has(`${s.id}:${st.id}`)).length;
            return (
              <button key={s.id} onClick={() => setActiveId(s.id)}
                className={cn('flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs sm:text-sm lg:w-full',
                  on ? 'bg-green-600 text-white' : 'bg-gray-50 text-gray-700 hover:bg-green-50 lg:bg-transparent')}>
                <span>
                  <span className="font-semibold tabular">{formatDate(s.date)}</span>
                  <span className={cn('ml-1 text-[11px]', on ? 'text-green-50' : 'text-gray-400')}>{weekday(s.date)}</span>
                </span>
                {unmarked > 0
                  ? <span className={cn('rounded-full px-1.5 text-[10px] font-bold', on ? 'bg-white/20' : 'bg-amber-100 text-amber-700')}>{unmarked}</span>
                  : <CheckCheck className={cn('size-4', on ? 'text-white' : 'text-green-500')} />}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3.5 py-3 sm:px-4">
          <div>
            <p className="text-sm font-bold text-gray-900">Buổi {formatDate(active.date)} · {weekday(active.date)}</p>
            <p className="text-xs text-gray-500">{active.start_h} – {active.end_h} · {active.periods} tiết</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => onMarkAll(active)}><CheckCheck /> Cả lớp có mặt</Button>
            <Button size="sm" variant="destructive" onClick={() => onDelete(active)}><Trash2 /> Xoá</Button>
          </div>
        </div>
        <div className="scrollbar-thin max-h-[58vh] overflow-auto">
          <table className="w-full min-w-[620px] text-xs">
            <thead className="sticky top-0">
              <tr className="bg-green-50 text-green-800">
                <th className="px-4 py-2 text-left font-semibold">Sinh viên</th>
                <th className="px-3 py-2 text-center font-semibold">Trạng thái</th>
                <th className="px-3 py-2 text-left font-semibold">Ghi chú</th>
                <th className="px-3 py-2 text-center font-semibold">Tổng vắng</th>
              </tr>
            </thead>
            <tbody>
              {students.map((st) => {
                const r = recMap.get(`${active.id}:${st.id}`);
                const s = stats[st.id] || {};
                return (
                  <tr key={st.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-2">
                      <div className="font-semibold text-gray-900">{st.full_name}</div>
                      <div className="tabular text-[11px] text-gray-400">{st.id}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-center">
                        <StatusButtons value={r?.status || 'present'} onChange={(v) => onSet(active, st, v)} />
                      </div>
                    </td>
                    <td className="px-3 py-2 max-w-[220px] text-[11px] text-gray-500">{r?.note || '—'}</td>
                    <td className="px-3 py-2 text-center">
                      <AbsenceMeter percent={s.absentPercent ?? 0} limit={maxPct} size="sm" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function StatusButtons({ value, onChange }) {
  const opts = [
    { k: 'present', t: 'Có mặt', on: 'bg-green-600 text-white' },
    { k: 'V', t: 'Vắng', on: 'bg-red-600 text-white' },
    { k: 'P', t: 'Có phép', on: 'bg-amber-400 text-black' },
    { k: 'late', t: 'Trễ', on: 'bg-orange-500 text-white' },
    { k: 'exempt', t: 'Miễn', on: 'bg-slate-600 text-white' },
  ];
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-gray-200 bg-white" role="group" aria-label="Trạng thái điểm danh">
      {opts.map((o) => (
        <button key={o.k} type="button" onClick={() => onChange(o.k)} aria-pressed={value === o.k}
          className={cn('h-8 whitespace-nowrap border-r border-gray-200 px-2.5 text-[11px] font-bold last:border-r-0 sm:h-7 sm:px-2', value === o.k ? o.on : 'text-gray-500 hover:bg-green-50')}>
          {o.t}
        </button>
      ))}
    </div>
  );
}

/* --------- Modal thêm buổi: một buổi hoặc định kỳ --------- */
const WEEKDAY_OPTS = [
  { value: 1, label: 'T2' }, { value: 2, label: 'T3' }, { value: 3, label: 'T4' },
  { value: 4, label: 'T5' }, { value: 5, label: 'T6' }, { value: 6, label: 'T7' },
  { value: 7, label: 'CN' },
];

function isoOf(d) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

function datesBetween(from, to, weekdays) {
  if (!from || !to) return [];
  const d1 = new Date(`${from}T00:00:00`);
  const d2 = new Date(`${to}T00:00:00`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d1 > d2) return [];
  const out = [];
  const cur = new Date(d1);
  while (cur <= d2 && out.length <= 200) {
    const day = cur.getDay() === 0 ? 7 : cur.getDay();
    if (weekdays.includes(day)) out.push(isoOf(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function AddSessionModal({ open, onClose, onSubmit, onBulkSubmit, existingSessions = [] }) {
  const [mode, setMode] = useState('single');
  const [date, setDate] = useState(todayISO());
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 28); return isoOf(d); });
  const [weekdays, setWeekdays] = useState([2, 3]);
  const [startH, setStartH] = useState('07:00');
  const [endH, setEndH] = useState('11:30');
  const [periods, setPeriods] = useState(4);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const existingDates = useMemo(
    () => new Set(existingSessions.filter((s) => s.start_h === startH).map((s) => s.date)),
    [existingSessions, startH],
  );
  const preview = useMemo(
    () => (mode === 'recurring' ? datesBetween(from, to, weekdays) : []),
    [mode, from, to, weekdays],
  );
  const freshDates = preview.filter((d) => !existingDates.has(d));

  function toggleDay(v) {
    setWeekdays((arr) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v].sort((a, b) => a - b)));
  }

  async function submit() {
    setBusy(true);
    try {
      if (mode === 'single') {
        await onSubmit({ date, start_h: startH, end_h: endH, periods: Number(periods), note: note || undefined });
      } else {
        await onBulkSubmit({ from, to, weekdays, start_h: startH, end_h: endH, periods: Number(periods), note: note || undefined });
      }
    } finally { setBusy(false); }
  }

  const canSubmit = mode === 'single' ? Boolean(date) : freshDates.length > 0;

  return (
    <Modal open={open} onClose={onClose} title="Thêm buổi học"
      description="Thêm một buổi lẻ, hoặc tạo hàng loạt theo định kỳ (chọn thứ trong tuần + khoảng ngày)." width="md"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={submit} disabled={busy || !canSubmit}>
          {busy ? <Loader2 className="animate-spin" /> : <CalendarPlus />}
          {mode === 'single' ? 'Thêm buổi' : `Tạo ${freshDates.length} buổi`}
        </Button>
      </>}>

      <Tabs value={mode} onChange={setMode} className="mb-4"
        items={[{ value: 'single', label: 'Một buổi' }, { value: 'recurring', label: 'Định kỳ' }]} />

      {mode === 'recurring' && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label required>Từ ngày</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <Label required>Đến ngày</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <div className="mt-3">
            <Label required>Các thứ trong tuần</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_OPTS.map((o) => {
                const on = weekdays.includes(o.value);
                return (
                  <button key={o.value} type="button" onClick={() => toggleDay(o.value)}
                    className={cn('h-9 w-11 rounded-lg border text-xs font-bold transition',
                      on ? 'border-green-600 bg-green-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-green-300 hover:bg-green-50')}>
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {mode === 'single' && (
        <div>
          <Label required>Ngày học</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <Label>Giờ bắt đầu</Label>
          <Input type="time" value={startH} onChange={(e) => setStartH(e.target.value)} />
        </div>
        <div>
          <Label>Giờ kết thúc</Label>
          <Input type="time" value={endH} onChange={(e) => setEndH(e.target.value)} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Label>Số tiết</Label>
          <Input type="number" min="1" max="10" value={periods} onChange={(e) => setPeriods(e.target.value)} />
        </div>
      </div>

      <div className="mt-3">
        <Label>Ghi chú</Label>
        <Input placeholder="VD: Thực hành tại xưởng" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      {mode === 'recurring' && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50/60 p-3">
          <p className="text-xs font-bold text-green-800">
            Xem trước: {preview.length} ngày khớp lịch
            {preview.length !== freshDates.length && ` • ${preview.length - freshDates.length} buổi đã có (sẽ bỏ qua)`}
            {` • sẽ tạo ${freshDates.length} buổi`}
          </p>
          {freshDates.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {freshDates.slice(0, 16).map((d) => (
                <span key={d} className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-green-700 ring-1 ring-green-200 tabular">
                  {formatDate(d)} <span className="text-green-500">{weekday(d)}</span>
                </span>
              ))}
              {freshDates.length > 16 && <span className="px-1 py-0.5 text-[11px] text-green-700">+{freshDates.length - 16} ngày…</span>}
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-amber-700">Chưa có ngày mới nào — hãy chọn thêm thứ hoặc mở rộng khoảng ngày.</p>
          )}
        </div>
      )}
    </Modal>
  );
}
