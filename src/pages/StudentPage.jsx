import { useEffect, useState } from 'react';
import { Loader2, GraduationCap, CalendarDays, AlertTriangle, Award, CheckCircle2, Phone, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, formatDate, weekday, gradeTone } from '@/lib/utils';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { ProgressBar, Tabs, EmptyState } from '@/components/ui/feedback';
import { StatusChip } from '@/components/ui/attendance';
import { AbsenceMeter } from '@/components/ui/score';

export default function StudentPage() {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [d, setD] = useState(null);
  const [active, setActive] = useState(null); // class id

  useEffect(() => {
    (async () => {
      try {
        const r = await api('/api/student/overview');
        setD(r);
        setActive(r.classes[0]?.class.id ?? null);
      } catch (e) { setErr(e.message); }
      finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <div className="grid place-items-center py-24 text-gray-400"><Loader2 className="animate-spin" /></div>;
  if (err) return <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{err}</div>;
  if (!d || d.classes.length === 0) {
    return <Card><EmptyState icon={GraduationCap} title="Chưa có lớp nào">Tài khoản của bạn chưa được xếp vào lớp học phần.</EmptyState></Card>;
  }

  const cur = d.classes.find((c) => c.class.id === active) || d.classes[0];
  const { student } = d;

  return (
    <div>
      <PageHeader title={`Xin chào, ${student.full_name.split(' ').slice(-2).join(' ')}`}
        subtitle={`${student.id} · Ngày sinh ${formatDate(student.dob)} · Theo dõi quá trình học tập của bạn`} />

      {/* Thẻ tổng hợp các lớp */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {d.classes.map(({ class: c, stats, policy, subjectScore }) => {
          const on = c.id === (cur.class.id);
          return (
            <button key={c.id} onClick={() => setActive(c.id)}
              className={cn('rounded-2xl border bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md',
                on ? 'border-green-400 ring-2 ring-green-200' : 'border-gray-200')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-green-600">{c.id}</p>
                  <h3 className="text-sm font-bold text-gray-900">{c.name}</h3>
                  <p className="text-xs text-gray-500">{c.teacher}</p>
                </div>
                <Badge variant={policy.level === 'bad' ? 'bad' : policy.level === 'warn' ? 'warn' : 'ok'}>{policy.label.split(' - ')[0]}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div><div className={cn('text-lg font-extrabold tabular', stats.absentPercent >= d.maxPct ? 'text-red-600' : 'text-green-700')}>{stats.absentPercent}%</div><div className="text-[10px] text-gray-500">Vắng</div></div>
                <div><div className={cn('text-lg font-extrabold tabular', gradeTone(subjectScore))}>{subjectScore == null ? '—' : subjectScore.toFixed(1)}</div><div className="text-[10px] text-gray-500">Học phần</div></div>
                <div><div className={cn('text-lg font-extrabold tabular', stats.conduct < 5 ? 'text-red-600' : stats.conduct < 6.5 ? 'text-amber-600' : 'text-green-700')}>{stats.conduct.toFixed(1)}</div><div className="text-[10px] text-gray-500">Tác phong</div></div>
              </div>
            </button>
          );
        })}
      </div>

      <ClassDetail cur={cur} maxPct={d.maxPct} codes={d.codes} />
    </div>
  );
}

function ClassDetail({ cur, maxPct, codes }) {
  const { class: c, stats, policy, exams, subjectScore, sessions, deductions } = cur;
  const [tab, setTab] = useState('overview');

  const tone = policy.level;
  const absentPenalty = Math.round(((stats.absent || 0) + (stats.absentPerm || 0) * 0.5) * 10) / 10;

  return (
    <div className="space-y-4">
      {/* Tóm tắt chuyên cần */}
      <Card className="overflow-hidden">
        <div className={cn('px-5 py-4',
          tone === 'bad' ? 'bg-red-50' : tone === 'warn' ? 'bg-amber-50' : 'bg-green-50')}>
          <div className="flex flex-wrap items-center gap-4">
            <div className={cn('grid size-12 place-items-center rounded-full',
              tone === 'bad' ? 'bg-red-100 text-red-600' : tone === 'warn' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700')}>
              {tone === 'bad' ? <AlertTriangle className="size-6" /> : <CheckCircle2 className="size-6" />}
            </div>
            <div className="flex-1">
              <p className={cn('text-sm font-bold',
                tone === 'bad' ? 'text-red-700' : tone === 'warn' ? 'text-amber-800' : 'text-green-800')}>{policy.label}</p>
              <p className="text-xs text-gray-600">Đã vắng <b>{stats.absences}</b> / {stats.totalSessions} buổi ({stats.absentPercent}%) — giới hạn tối đa {maxPct}%</p>
              <ProgressBar value={(stats.absentPercent / maxPct) * 100} tone={tone} className="mt-2 max-w-md" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4 sm:gap-4">
              <Metric label="Vắng" value={stats.absent} tone="bad" />
              <Metric label="Có phép" value={stats.absentPerm} tone="warn" />
              <Metric label="Trễ" value={stats.late ?? 0} tone="warn" />
              <Metric label="Miễn" value={stats.exempt} tone="gray" />
            </div>
          </div>
        </div>

        <div className="grid divide-y divide-gray-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <BigStat icon={CalendarDays} label="Số buổi đã học" value={stats.totalSessions} />
          <BigStat icon={Award} label="Điểm học phần" value={subjectScore == null ? '—' : subjectScore.toFixed(2)} tone={gradeTone(subjectScore)} />
          <BigStat icon={GraduationCap} label="Điểm tác phong" value={stats.conduct.toFixed(1)}
            tone={stats.conduct < 5 ? 'text-red-600' : stats.conduct < 6.5 ? 'text-amber-600' : 'text-green-700'} />
        </div>
      </Card>

      <Tabs value={tab} onChange={setTab}
        items={[
          { value: 'overview', label: 'Tổng quan' },
          { value: 'attendance', label: 'Lịch sử điểm danh', badge: sessions.length },
          { value: 'exams', label: 'Điểm kiểm tra', badge: exams.length },
          { value: 'violations', label: 'Vi phạm & trừ điểm', badge: deductions.length },
        ]} />

      {tab === 'overview' && <OverviewTab exams={exams} stats={stats} absentPenalty={absentPenalty} codes={codes} deductions={deductions} />}
      {tab === 'attendance' && <AttendanceHistory sessions={sessions} maxPct={maxPct} />}
      {tab === 'exams' && <ExamScores exams={exams} />}
      {tab === 'violations' && <Violations deductions={deductions} stats={stats} absentPenalty={absentPenalty} codes={codes} />}
    </div>
  );
}

const Metric = ({ label, value, tone }) => (
  <div>
    <div className={cn('text-xl font-extrabold tabular',
      tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : 'text-gray-500')}>{value}</div>
    <div className="text-[10px] font-semibold text-gray-500">{label}</div>
  </div>
);

const BigStat = ({ icon: Icon, label, value, tone }) => (
  <div className="flex items-center gap-3 px-5 py-4">
    <span className="grid size-10 place-items-center rounded-xl bg-gray-50 text-gray-400"><Icon className="size-5" /></span>
    <div>
      <div className={cn('text-2xl font-extrabold tabular', tone || 'text-gray-900')}>{value}</div>
      <div className="text-[11px] font-semibold text-gray-500">{label}</div>
    </div>
  </div>
);

function OverviewTab({ exams, stats, absentPenalty, codes, deductions }) {
  const breakdown = Object.entries(stats.deductions || {});
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <div className="border-b border-gray-100 px-5 py-3"><h3 className="text-sm font-bold text-gray-900">Điểm kiểm tra</h3></div>
        <div className="divide-y divide-gray-100">
          {exams.map((e) => (
            <div key={e.id} className="flex items-center justify-between px-5 py-2.5">
              <div><span className="text-sm font-semibold text-gray-800">{e.name}</span><span className="ml-2 text-[11px] text-gray-400">Trọng số {e.weight}%</span></div>
              <Badge variant={e.score == null ? 'gray' : 'outline'} className={cn('tabular text-sm font-bold', gradeTone(e.score))}>
                {e.score == null ? 'Chưa có' : `${Number(e.score).toFixed(1)} / ${e.max_score}`}
              </Badge>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="border-b border-gray-100 px-5 py-3"><h3 className="text-sm font-bold text-gray-900">Chi tiết điểm tác phong</h3></div>
        <div className="space-y-2.5 px-5 py-4 text-sm">
          <Row label="Điểm khởi điểm" value="10.0" tone="text-green-700" />
          <Row label={`Trừ do vắng (${stats.absent} không phép, ${stats.absentPerm} có phép)`} value={absentPenalty ? `-${absentPenalty.toFixed(1)}` : '0'} tone="text-red-600" />
          {breakdown.filter(([t]) => t !== 'V' && t !== 'P').map(([t, v]) => (
            <Row key={t} label={codes[t]?.label || t} value={`${v.sum < 0 ? '' : '+'}${Number(v.sum).toFixed(1)}`} tone={v.sum < 0 ? 'text-red-600' : 'text-green-600'} />
          ))}
          <div className="border-t border-gray-100 pt-2.5">
            <Row label="Điểm tác phong hiện tại" value={stats.conduct.toFixed(1)} bold
              tone={stats.conduct < 5 ? 'text-red-600' : stats.conduct < 6.5 ? 'text-amber-600' : 'text-green-700'} />
          </div>
        </div>
      </Card>
    </div>
  );
}

const Row = ({ label, value, tone, bold }) => (
  <div className="flex items-center justify-between gap-2">
    <span className={cn('text-gray-600', bold && 'font-bold text-gray-900')}>{label}</span>
    <span className={cn('tabular', bold ? 'text-lg font-extrabold' : 'font-semibold', tone)}>{value}</span>
  </div>
);

function AttendanceHistory({ sessions, maxPct }) {
  if (sessions.length === 0) return <Card><EmptyState icon={CalendarDays} title="Chưa có buổi học nào diễn ra">Các buổi học chưa đến ngày sẽ tự động hiển thị khi đến ngày học.</EmptyState></Card>;
  const list = [...sessions].sort((a, b) => (b.date + b.start_h).localeCompare(a.date + a.start_h));
  return (
    <Card className="overflow-hidden">
      <div className="scrollbar-thin max-h-[60vh] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0">
            <tr className="bg-green-50 text-xs font-semibold text-green-800">
              <th className="px-4 py-2.5 text-left">Ngày</th>
              <th className="px-3 py-2.5 text-left">Giờ</th>
              <th className="px-3 py-2.5 text-center">Trạng thái</th>
              <th className="px-3 py-2.5 text-left">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} className="border-t border-gray-100">
                <td className="px-4 py-2.5"><b className="tabular">{formatDate(s.date)}</b> <span className="text-xs text-gray-400">{weekday(s.date)}</span></td>
                <td className="px-3 py-2.5 tabular text-xs text-gray-500">{s.start_h}–{s.end_h}</td>
                <td className="px-3 py-2.5 text-center"><StatusChip status={s.status} /></td>
                <td className="px-3 py-2.5 text-xs text-gray-500">{s.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ExamScores({ exams }) {
  return (
    <Card>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="bg-green-50 text-xs font-semibold text-green-800">
            <th className="px-4 py-2.5 text-left">Đầu điểm</th>
            <th className="px-3 py-2.5 text-center">Trọng số</th>
            <th className="px-3 py-2.5 text-center">Điểm</th>
            <th className="px-3 py-2.5 text-left">Nhận xét</th>
          </tr></thead>
          <tbody>
            {exams.map((e) => (
              <tr key={e.id} className="border-t border-gray-100">
                <td className="px-4 py-3 font-semibold text-gray-900">{e.name}</td>
                <td className="px-3 py-3 text-center text-xs text-gray-500">{e.weight}%</td>
                <td className="px-3 py-3 text-center">
                  <span className={cn('text-base font-extrabold tabular', gradeTone(e.score))}>{e.score == null ? '—' : Number(e.score).toFixed(1)}</span>
                  <span className="text-xs text-gray-400"> / {e.max_score}</span>
                </td>
                <td className="px-3 py-3 text-xs text-gray-500">{e.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Violations({ deductions, stats, absentPenalty, codes }) {
  return (
    <div className="space-y-4">
      {deductions.length === 0 && absentPenalty === 0 ? (
        <Card><EmptyState icon={CheckCircle2} title="Không có vi phạm">Bạn giữ tác phong tốt. Hãy tiếp tục phát huy!</EmptyState></Card>
      ) : (
        <Card>
          <div className="divide-y divide-gray-100">
            {deductions.map((v, i) => (
              <div key={i} className="flex items-center gap-3 px-5 py-3">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg',
                  v.amount < 0 ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-600')}>
                  <Phone className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800">{codes[v.type]?.label || v.type}</p>
                  <p className="truncate text-xs text-gray-500">{v.note || '—'} {v.session_date && `· ${formatDate(v.session_date)}`}</p>
                </div>
                <span className={cn('tabular font-bold', v.amount < 0 ? 'text-red-600' : 'text-green-600')}>
                  {Number(v.amount) > 0 ? '+' : ''}{Number(v.amount).toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
      <p className="flex items-center gap-1.5 text-xs text-gray-400"><Info className="size-3.5" /> Nếu có sai sót, vui lòng liên hệ giáo viên phụ trách lớp.</p>
    </div>
  );
}
