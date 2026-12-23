import { useEffect, useMemo, useState } from 'react';
import {
  MapPin, Navigation, Radio, CheckCircle2, Clock, Loader2,
  ExternalLink, RefreshCw, ShieldCheck, Square, CalendarDays,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCoords, formatDistance, getCurrentPosition, mapLink } from '@/lib/geo';
import { cn, formatDate, weekday } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { EmptyState, ProgressBar, useToast } from '@/components/ui/feedback';
import { emitCheckinChanged } from '@/components/CheckinReminderBar';
import GpsPermissionCard from '@/components/GpsPermissionCard';

export default function SelfCheckinTab({ data, reload }) {
  const toast = useToast();
  const { sessions, students, records, today } = data;

  const sorted = useMemo(() => {
    return [...sessions].sort((a, b) => {
      if (Number(b.checkin_open) !== Number(a.checkin_open)) return Number(b.checkin_open) - Number(a.checkin_open);
      const aToday = a.date === today ? 1 : 0;
      const bToday = b.date === today ? 1 : 0;
      if (bToday !== aToday) return bToday - aToday;
      return `${b.date} ${b.start_h}`.localeCompare(`${a.date} ${a.start_h}`);
    });
  }, [sessions, today]);

  const [activeId, setActiveId] = useState(sorted[0]?.id);
  const active = sorted.find((s) => s.id === activeId) || sorted[0];

  const [radiusM, setRadiusM] = useState(1000);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (active) {
      setRadiusM(Number(active.checkin_radius_m) > 0 ? Number(active.checkin_radius_m) : 1000);
    }
  }, [active?.id, active?.checkin_radius_m]);

  // Tự làm mới mỗi 15 giây khi buổi học đang mở tự điểm danh để GV theo dõi SV điểm danh trực tiếp
  useEffect(() => {
    if (!active || Number(active.checkin_open) !== 1) return;
    const t = setInterval(() => { reload(); }, 15000);
    return () => clearInterval(t);
  }, [active?.id, active?.checkin_open, reload]);

  const recMap = useMemo(() => {
    const m = new Map();
    for (const r of records) {
      if (r.session_id === active?.id) m.set(r.student_id, r);
    }
    return m;
  }, [records, active?.id]);

  const selfList = useMemo(
    () => students.filter((st) => recMap.get(st.id)?.source === 'self'),
    [students, recMap],
  );

  async function handleOpen() {
    if (!active) return;
    const rVal = Math.min(5000, Math.max(50, Math.round(Number(radiusM) || 1000)));
    setBusy('open');
    try {
      const pos = await getCurrentPosition();
      await api(`/api/sessions/${active.id}/checkin/open`, {
        method: 'POST',
        body: { lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy, radius_m: rVal },
      });
      toast(`Đã mở tự điểm danh · Vị trí GV: ${formatCoords(pos.lat, pos.lng)} · Bán kính ${formatDistance(rVal)}`);
      emitCheckinChanged();
      await reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function handleUpdateLocation() {
    if (!active) return;
    const rVal = Math.min(5000, Math.max(50, Math.round(Number(radiusM) || 1000)));
    setBusy('loc');
    try {
      const pos = await getCurrentPosition();
      await api(`/api/sessions/${active.id}/checkin/location`, {
        method: 'PUT',
        body: { lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy, radius_m: rVal },
      });
      toast(`Đã cập nhật vị trí GPS giáo viên: ${formatCoords(pos.lat, pos.lng)}`);
      emitCheckinChanged();
      await reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function handleClose() {
    if (!active) return;
    setBusy('close');
    try {
      await api(`/api/sessions/${active.id}/checkin/close`, { method: 'POST' });
      toast('Đã đóng tự điểm danh buổi học');
      emitCheckinChanged();
      await reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function markManual(student, status) {
    try {
      await api(`/api/sessions/${active.id}/status`, {
        method: 'PUT',
        body: { student_id: student.id, status },
      });
      toast(`Đã cập nhật ${student.full_name}`);
      await reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  if (sessions.length === 0) {
    return (
      <Card>
        <EmptyState icon={CalendarDays} title="Chưa có buổi học nào">
          Hãy tạo buổi học trong mục Điểm danh trước khi mở tự điểm danh GPS cho sinh viên.
        </EmptyState>
      </Card>
    );
  }

  const isOpen = Number(active?.checkin_open) === 1;
  const effRadius = Number(active?.checkin_radius_m) > 0 ? Number(active.checkin_radius_m) : 1000;
  const teacherMap = active?.teacher_lat != null ? mapLink(active.teacher_lat, active.teacher_lng) : null;
  const pctDone = students.length ? Math.round((selfList.length / students.length) * 100) : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[270px_1fr]">
      {/* Cột chọn buổi học (vuốt ngang trên điện thoại / máy tính bảng) */}
      <Card className="p-2 lg:max-h-[70vh] lg:overflow-y-auto">
        <p className="px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">
          Chọn buổi mở điểm danh
        </p>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
          {sorted.map((s) => {
            const on = s.id === active?.id;
            const sOpen = Number(s.checkin_open) === 1;
            const isToday = s.date === today;
            const cnt = records.filter((r) => r.session_id === s.id && r.source === 'self').length;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveId(s.id)}
                className={cn(
                  'flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs transition-colors lg:w-full lg:py-2.5',
                  on ? 'bg-green-600 text-white shadow-sm' : 'bg-gray-50 text-gray-700 hover:bg-green-50 lg:bg-transparent',
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold tabular">
                    <span>{formatDate(s.date)}</span>
                    <span className={cn('text-[10px] font-semibold', on ? 'text-green-100' : 'text-gray-400')}>
                      {weekday(s.date)}
                    </span>
                    {isToday && (
                      <span className={cn('rounded px-1 py-0.5 text-[9px] font-bold', on ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-800')}>
                        Hôm nay
                      </span>
                    )}
                  </div>
                  <div className={cn('mt-0.5 tabular text-[11px]', on ? 'text-green-100' : 'text-gray-500')}>
                    {s.start_h}–{s.end_h}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {sOpen ? (
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      on ? 'bg-white/25 text-white' : 'bg-green-100 text-green-700')}>
                      <Radio className="size-2.5 animate-pulse" /> Mở
                    </span>
                  ) : cnt > 0 ? (
                    <span className={cn('text-[10px] font-semibold tabular', on ? 'text-green-100' : 'text-gray-400')}>
                      {cnt} GPS
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Bảng điều khiển GPS & danh sách sinh viên tự điểm danh */}
      <div className="space-y-4">
        <GpsPermissionCard role="teacher" />
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-gray-900">
                  Buổi {formatDate(active.date)} · {weekday(active.date)} ({active.start_h}–{active.end_h})
                </h3>
                {isOpen ? (
                  <Badge variant="ok" className="gap-1">
                    <Radio className="size-3 animate-pulse" /> Đang mở tự điểm danh
                  </Badge>
                ) : active.checkin_closed_at ? (
                  <Badge variant="gray">Đã đóng lúc {active.checkin_closed_at.slice(11, 16)}</Badge>
                ) : (
                  <Badge variant="warn">Chưa mở tự điểm danh</Badge>
                )}
              </div>
              {active.date !== today && (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  Lưu ý: Ngày buổi học này khác ngày hôm nay ({formatDate(today)}). Khi mở điểm danh, sinh viên trong lớp vẫn thấy mục tự điểm danh của buổi này.
                </p>
              )}
              <p className="mt-1 text-xs text-gray-500">
                Hệ thống tự nhắc giáo viên mở điểm danh trước giờ học <b>10 phút</b> và lưu vị trí GPS thiết bị giáo viên để đối chiếu bán kính cho phép.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => reload()} title="Làm mới danh sách">
                <RefreshCw className="size-4" /> Làm mới
              </Button>
              {isOpen ? (
                <>
                  <Button size="sm" variant="secondary" onClick={handleUpdateLocation} disabled={Boolean(busy)}>
                    {busy === 'loc' ? <Loader2 className="animate-spin" /> : <Navigation />}
                    Cập nhật GPS GV
                  </Button>
                  <Button size="sm" variant="destructive" onClick={handleClose} disabled={Boolean(busy)}>
                    {busy === 'close' ? <Loader2 className="animate-spin" /> : <Square className="size-3.5" />}
                    Đóng điểm danh
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={handleOpen} disabled={Boolean(busy)}>
                  {busy === 'open' ? <Loader2 className="animate-spin" /> : <Navigation />}
                  Định vị GPS &amp; Mở điểm danh
                </Button>
              )}
            </div>
          </div>

          {/* Thiết lập bán kính & vị trí GPS của Giáo viên */}
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3">
              <Label className="text-[11px] uppercase tracking-wide text-gray-500">Bán kính cho phép (mét)</Label>
              <div className="mt-1 flex items-center gap-2">
                <Input
                  type="number"
                  min={50}
                  max={5000}
                  step={50}
                  value={radiusM}
                  onChange={(e) => setRadiusM(e.target.value)}
                  className="h-9 bg-white tabular font-bold"
                />
                <span className="shrink-0 text-xs font-semibold text-gray-500">
                  = {formatDistance(radiusM)}
                </span>
              </div>
              <p className="mt-1 text-[10px] text-gray-400">Mặc định 1.000 m (1 km)</p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                <MapPin className="size-3.5 text-green-600" /> Vị trí GPS Giáo viên
              </div>
              {active.teacher_lat != null ? (
                <div className="mt-1.5 space-y-1">
                  <div className="tabular text-xs font-bold text-gray-900">
                    {formatCoords(active.teacher_lat, active.teacher_lng)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                    {active.teacher_accuracy != null && <span>Sai số ±{active.teacher_accuracy} m</span>}
                    {teacherMap && (
                      <a
                        href={teacherMap}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-green-700 hover:underline"
                      >
                        Xem bản đồ <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                  {active.teacher_loc_updated_at && (
                    <p className="text-[10px] text-gray-400">Cập nhật: {active.teacher_loc_updated_at}</p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-gray-400">Chưa định vị. Bấm “Định vị GPS &amp; Mở điểm danh” để lưu toạ độ.</p>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                <ShieldCheck className="size-3.5 text-teal-600" /> Tiến độ tự điểm danh
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold tabular text-gray-900">{selfList.length}</span>
                <span className="text-xs font-semibold text-gray-500">/ {students.length} sinh viên ({pctDone}%)</span>
              </div>
              <ProgressBar value={pctDone} tone="ok" className="mt-2" />
            </div>
          </div>
        </Card>

        {/* Bảng đối chiếu GPS từng sinh viên */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3.5 py-3 sm:px-4">
            <h4 className="text-sm font-bold text-gray-900">Đối chiếu GPS sinh viên (bán kính {formatDistance(effRadius)})</h4>
            {isOpen && <span className="text-[11px] font-medium text-green-700">Tự động cập nhật mỗi 15 giây</span>}
          </div>
          <div className="scrollbar-thin max-h-[55vh] overflow-auto">
            <table className="w-full min-w-[600px] text-xs">
              <thead className="sticky top-0">
                <tr className="bg-green-50 text-green-800">
                  <th className="px-4 py-2.5 text-left font-semibold">Sinh viên</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Trạng thái</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Khoảng cách với GV</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Thời gian &amp; GPS</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {students.map((st) => {
                  const r = recMap.get(st.id);
                  const isSelf = r?.source === 'self';
                  const within = r?.distance_m != null && Number(r.distance_m) <= effRadius;
                  const sMap = r?.student_lat != null ? mapLink(r.student_lat, r.student_lng) : null;
                  return (
                    <tr key={st.id} className="border-t border-gray-100">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-gray-900">{st.full_name}</div>
                        <div className="tabular text-[11px] text-gray-400">{st.id}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {isSelf ? (
                          <Badge variant="ok" className="gap-1">
                            <CheckCircle2 className="size-3" /> Tự điểm danh
                          </Badge>
                        ) : r?.status === 'V' ? (
                          <Badge variant="bad">Vắng</Badge>
                        ) : r?.status === 'P' ? (
                          <Badge variant="warn">Có phép</Badge>
                        ) : r?.status === 'late' ? (
                          <Badge variant="warn">Trễ</Badge>
                        ) : r?.status === 'present' ? (
                          <Badge variant="gray">GV đánh dấu</Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-gray-400">
                            <Clock className="size-3" /> Chưa tự điểm danh
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {isSelf && r.distance_m != null ? (
                          <div className="inline-flex flex-col items-center">
                            <span className={cn('font-bold tabular', within ? 'text-green-700' : 'text-red-600')}>
                              {formatDistance(r.distance_m)}
                            </span>
                            <span className="text-[10px] text-gray-400">
                              {within ? 'Trong bán kính' : 'Ngoài bán kính'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-gray-500">
                        {isSelf ? (
                          <div className="space-y-0.5">
                            <div className="tabular font-medium text-gray-700">{r.checkin_at || r.updated_at}</div>
                            {r.student_lat != null && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-gray-400">
                                <span className="tabular">{formatCoords(r.student_lat, r.student_lng)}</span>
                                {r.student_accuracy != null && <span>(±{r.student_accuracy}m)</span>}
                                {sMap && (
                                  <a
                                    href={sMap}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 font-semibold text-green-700 hover:underline"
                                  >
                                    Bản đồ <ExternalLink className="size-2.5" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => markManual(st, 'present')}
                            className="rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-600 hover:border-green-300 hover:bg-green-50 hover:text-green-800"
                          >
                            Đánh dấu có mặt
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
