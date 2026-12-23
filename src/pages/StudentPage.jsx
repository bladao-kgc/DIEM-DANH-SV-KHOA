import { useCallback, useEffect, useState } from 'react';
import {
  Loader2, GraduationCap, CalendarDays, AlertTriangle, Award,
  CheckCircle2, Phone, Info, MapPin, Navigation, Radio, RefreshCw, ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCoords, formatDistance, getCurrentPosition, haversineMeters, mapLink } from '@/lib/geo';
import { cn, formatDate, weekday, gradeTone } from '@/lib/utils';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ProgressBar, Tabs, EmptyState, useToast } from '@/components/ui/feedback';
import { StatusChip } from '@/components/ui/attendance';
import GpsPermissionCard from '@/components/GpsPermissionCard';

export default function StudentPage() {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [d, setD] = useState(null);
  const [active, setActive] = useState(null); // class id
  const [tab, setTab] = useState('overview');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const r = await api('/api/student/overview');
      setD(r);
      setActive((prev) => prev && r.classes.some((c) => c.class.id === prev) ? prev : (r.classes[0]?.class.id ?? null));
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => load(true), 25000);
    return () => clearInterval(timer);
  }, [load]);

  if (loading) return <div className="grid place-items-center py-24 text-gray-400"><Loader2 className="animate-spin" /></div>;
  if (err) return <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{err}</div>;
  if (!d || d.classes.length === 0) {
    return <Card><EmptyState icon={GraduationCap} title="Chưa có lớp nào">Tài khoản của bạn chưa được xếp vào lớp học phần.</EmptyState></Card>;
  }

  const cur = d.classes.find((c) => c.class.id === active) || d.classes[0];
  const { student } = d;

  // Tìm các buổi đang mở tự điểm danh mà SV chưa điểm danh xong
  const pendingOpen = d.classes.flatMap((item) =>
    (item.checkinSessions || [])
      .filter((s) => Number(s.checkin_open) === 1 && s.source !== 'self')
      .map((s) => ({ ...s, class_name: item.class.name, class_id: item.class.id })),
  );

  return (
    <div>
      <PageHeader title={`Xin chào, ${student.full_name.split(' ').slice(-2).join(' ')}`}
        subtitle={`${student.id} · Ngày sinh ${formatDate(student.dob)} · Theo dõi quá trình học tập của bạn`} />

      {/* Thông báo nhanh khi giáo viên đang mở tự điểm danh GPS */}
      {pendingOpen.length > 0 && (
        <div className="mb-5 animate-fade rounded-2xl border border-teal-300 bg-gradient-to-r from-teal-50 via-emerald-50 to-green-50 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-600 text-white shadow-sm">
                <Radio className="size-5 animate-pulse" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-teal-950">
                  Có {pendingOpen.length} buổi học đang mở tự điểm danh GPS
                </p>
                <p className="mt-0.5 text-xs text-teal-900/80">
                  {pendingOpen.map((s) => `${s.class_id} (${formatDate(s.date)} · ${s.start_h}–${s.end_h})`).join(', ')}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setActive(pendingOpen[0].class_id);
                setTab('checkin');
              }}
            >
              <Navigation /> Đến mục tự điểm danh
            </Button>
          </div>
        </div>
      )}

      {/* Thẻ tổng hợp các lớp */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {d.classes.map(({ class: c, stats, policy, subjectScore, checkinSessions = [] }) => {
          const on = c.id === cur.class.id;
          const openCnt = checkinSessions.filter((s) => Number(s.checkin_open) === 1).length;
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
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={policy.level === 'bad' ? 'bad' : policy.level === 'warn' ? 'warn' : 'ok'}>{policy.label.split(' - ')[0]}</Badge>
                  {openCnt > 0 && (
                    <Badge variant="ok" className="gap-1 bg-teal-600 text-white">
                      <Radio className="size-2.5 animate-pulse" /> Mở điểm danh
                    </Badge>
                  )}
                </div>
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

      <ClassDetail cur={cur} maxPct={d.maxPct} codes={d.codes} tab={tab} setTab={setTab} onReload={() => load(true)} />
    </div>
  );
}

function ClassDetail({ cur, maxPct, codes, tab, setTab, onReload }) {
  const { class: c, stats, policy, exams, subjectScore, sessions, checkinSessions = [], deductions } = cur;

  const tone = policy.level;
  const absentPenalty = Math.round(((stats.absent || 0) + (stats.absentPerm || 0) * 0.5) * 10) / 10;
  const openCount = checkinSessions.filter((s) => Number(s.checkin_open) === 1).length;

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
            <div className="grid w-full grid-cols-4 gap-2 text-center sm:w-auto sm:gap-4">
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
          { value: 'checkin', label: 'Tự điểm danh GPS', icon: MapPin, badge: openCount || undefined },
          { value: 'attendance', label: 'Lịch sử điểm danh', badge: sessions.length },
          { value: 'exams', label: 'Điểm kiểm tra', badge: exams.length },
          { value: 'violations', label: 'Vi phạm & trừ điểm', badge: deductions.length },
        ]} />

      {tab === 'overview' && <OverviewTab exams={exams} stats={stats} absentPenalty={absentPenalty} codes={codes} deductions={deductions} />}
      {tab === 'checkin' && <SelfCheckinPanel classInfo={c} checkinSessions={checkinSessions} onReload={onReload} />}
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

function SelfCheckinPanel({ classInfo, checkinSessions, onReload }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({}); // { [sessionId]: { ok, message, distance_m, radius_m, lat, lng } }

  async function doCheckin(sess) {
    setBusyId(sess.id);
    setFeedback((prev) => ({ ...prev, [sess.id]: null }));
    try {
      const pos = await getCurrentPosition();
      const previewDist = sess.teacher_lat != null
        ? haversineMeters(sess.teacher_lat, sess.teacher_lng, pos.lat, pos.lng)
        : null;
      const r = await api('/api/student/checkin', {
        method: 'POST',
        body: { session_id: sess.id, lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy },
      });
      setFeedback((prev) => ({
        ...prev,
        [sess.id]: {
          ok: true,
          message: r.already
            ? 'Bạn đã tự điểm danh buổi học này trước đó.'
            : `Tự điểm danh thành công! Cách vị trí giáo viên ${formatDistance(r.distance_m)} (trong bán kính ${formatDistance(r.radius_m)}).`,
          distance_m: r.distance_m ?? previewDist,
          radius_m: r.radius_m,
          lat: pos.lat,
          lng: pos.lng,
          accuracy: pos.accuracy,
        },
      }));
      toast(r.already ? 'Đã điểm danh trước đó' : `Điểm danh thành công (${formatDistance(r.distance_m)})`);
      await onReload();
    } catch (e) {
      setFeedback((prev) => ({
        ...prev,
        [sess.id]: { ok: false, message: e.message },
      }));
      toast(e.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <GpsPermissionCard role="student" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-500">
          Hệ thống chỉ cho phép tự điểm danh khi giáo viên mở buổi học và thiết bị của bạn nằm trong bán kính cho phép so với vị trí GPS giáo viên.
        </p>
        <Button size="sm" variant="outline" onClick={onReload}>
          <RefreshCw className="size-3.5" /> Làm mới
        </Button>
      </div>

      {checkinSessions.length === 0 ? (
        <Card>
          <EmptyState icon={MapPin} title="Chưa có buổi học nào đang mở tự điểm danh">
            Khi giáo viên mở buổi học môn <b>{classInfo.name}</b> và định vị GPS, buổi học sẽ tự động xuất hiện tại đây để bạn điểm danh.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-3">
          {checkinSessions.map((s) => {
            const isOpen = Number(s.checkin_open) === 1;
            const isDone = s.source === 'self';
            const radiusM = Number(s.checkin_radius_m) > 0 ? Number(s.checkin_radius_m) : 1000;
            const fb = feedback[s.id];
            const tLink = s.teacher_lat != null ? mapLink(s.teacher_lat, s.teacher_lng) : null;
            const sLink = s.student_lat != null ? mapLink(s.student_lat, s.student_lng) : null;

            return (
              <Card key={s.id} className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-gray-900">
                        Buổi {formatDate(s.date)} · {weekday(s.date)} ({s.start_h}–{s.end_h})
                      </h3>
                      {isDone ? (
                        <Badge variant="ok" className="gap-1">
                          <CheckCircle2 className="size-3" /> Đã tự điểm danh
                        </Badge>
                      ) : isOpen ? (
                        <Badge variant="ok" className="gap-1 bg-teal-600 text-white">
                          <Radio className="size-3 animate-pulse" /> Đang mở điểm danh
                        </Badge>
                      ) : (
                        <Badge variant="warn">Chờ giáo viên mở</Badge>
                      )}
                    </div>
                    <p className="text-xs text-gray-600">
                      Môn học: <b>{classInfo.name}</b> ({classInfo.id}) · Bán kính đối chiếu: <b>{formatDistance(radiusM)}</b>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500">
                      {s.teacher_lat != null ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5 text-green-600" />
                          GV đã định vị GPS ({formatCoords(s.teacher_lat, s.teacher_lng)})
                          {tLink && (
                            <a href={tLink} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-0.5 font-semibold text-green-700 hover:underline">
                              Bản đồ <ExternalLink className="size-2.5" />
                            </a>
                          )}
                        </span>
                      ) : (
                        <span className="text-amber-700">Giáo viên chưa định vị GPS cho buổi học này</span>
                      )}
                      {isDone && s.distance_m != null && (
                        <span className="inline-flex items-center gap-1 font-semibold text-green-700">
                          Đã ghi nhận cách GV {formatDistance(s.distance_m)} lúc {s.checkin_at || ''}
                          {sLink && (
                            <a href={sLink} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-0.5 underline">
                              Vị trí của bạn <ExternalLink className="size-2.5" />
                            </a>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="w-full sm:w-auto">
                    {isDone ? (
                      <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-green-50 px-3.5 py-2 text-xs font-bold text-green-700 ring-1 ring-green-200 sm:w-auto">
                        <CheckCircle2 className="size-4" /> Có mặt (GPS hợp lệ)
                      </div>
                    ) : isOpen ? (
                      <Button className="w-full sm:w-auto" onClick={() => doCheckin(s)} disabled={busyId === s.id}>
                        {busyId === s.id ? <Loader2 className="animate-spin" /> : <Navigation />}
                        {busyId === s.id ? 'Đang định vị GPS…' : 'Định vị GPS & Điểm danh'}
                      </Button>
                    ) : (
                      <Button className="w-full sm:w-auto" variant="outline" disabled>Chưa mở</Button>
                    )}
                  </div>
                </div>

                {fb && (
                  <div className={cn(
                    'border-t px-5 py-3 text-xs font-medium',
                    fb.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700',
                  )}>
                    {fb.message}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AttendanceHistory({ sessions, maxPct }) {
  if (sessions.length === 0) return <Card><EmptyState icon={CalendarDays} title="Chưa có buổi học nào diễn ra">Các buổi học chưa đến ngày sẽ tự động hiển thị khi đến ngày học.</EmptyState></Card>;
  const list = [...sessions].sort((a, b) => (b.date + b.start_h).localeCompare(a.date + a.start_h));
  return (
    <Card className="overflow-hidden">
      <div className="scrollbar-thin max-h-[60vh] overflow-auto">
        <table className="w-full min-w-[480px] text-sm">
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
                <td className="px-3 py-2.5 text-xs text-gray-500">
                  {s.source === 'self' ? (
                    <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                      <MapPin className="size-3.5" /> Tự điểm danh GPS{s.distance_m != null ? ` (${formatDistance(s.distance_m)})` : ''}
                    </span>
                  ) : (
                    s.note || '—'
                  )}
                </td>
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
        <table className="w-full min-w-[460px] text-sm">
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
