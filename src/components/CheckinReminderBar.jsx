import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Loader2, MapPin, Navigation, Radio, X, CheckCircle2, Clock } from 'lucide-react';
import { api } from '@/lib/api';
import { formatCoords, formatDistance, getCurrentPosition } from '@/lib/geo';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { useToast } from '@/components/ui/feedback';

export const CHECKIN_CHANGED_EVENT = 'khdd:checkin-changed';

export function emitCheckinChanged() {
  window.dispatchEvent(new CustomEvent(CHECKIN_CHANGED_EVENT));
}

function countdownLabel(s) {
  if (s.reminder_state === 'open') return 'Đang mở điểm danh GPS';
  if (s.reminder_state === 'ended') return 'Đã kết thúc';
  if (s.minutes_until_start == null) return 'Hôm nay';
  if (s.minutes_until_start > 10) return `Còn ${s.minutes_until_start} phút nữa vào học`;
  if (s.minutes_until_start > 0) return `Sắp vào học — còn ${s.minutes_until_start} phút`;
  if (s.minutes_until_start === 0) return 'Đã đến giờ học';
  return `Đang trong giờ học (trễ ${Math.abs(s.minutes_until_start)} phút)`;
}

export default function CheckinReminderBar({ onOpenClass }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [dismissed, setDismissed] = useState(() => new Set());
  const [showList, setShowList] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => (
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  ));
  const notifiedIds = useRef(new Set());

  const load = useCallback(async () => {
    try {
      const r = await api('/api/teacher/checkin-reminders');
      setData(r);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        for (const s of r.reminders || []) {
          if (notifiedIds.current.has(s.id)) continue;
          notifiedIds.current.add(s.id);
          try {
            new Notification(`Nhắc mở điểm danh: ${s.class_id}`, {
              body: `${s.class_name} (${s.start_h}–${s.end_h}) · ${countdownLabel(s)}. Hãy định vị GPS để đối chiếu sinh viên trong bán kính 1 km.`,
              tag: `checkin-reminder-${s.id}`,
            });
          } catch { /* bỏ qua nếu trình duyệt chặn */ }
        }
      }
    } catch {
      /* bỏ qua lỗi mạng tạm thời */
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    const onFocus = () => load();
    const onChanged = () => load();
    window.addEventListener('focus', onFocus);
    window.addEventListener(CHECKIN_CHANGED_EVENT, onChanged);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(CHECKIN_CHANGED_EVENT, onChanged);
    };
  }, [load]);

  async function enableNotifications() {
    if (typeof Notification === 'undefined') {
      toast('Trình duyệt này không hỗ trợ thông báo đẩy.', 'error');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        toast('Đã bật thông báo nhắc mở điểm danh trước 10 phút.');
        notifiedIds.current.clear();
        load();
      } else {
        toast('Bạn đã từ chối quyền thông báo trên trình duyệt.', 'error');
      }
    } catch {
      toast('Không thể kích hoạt thông báo trình duyệt.', 'error');
    }
  }

  async function openWithGps(sess) {
    setBusyId(sess.id);
    try {
      const pos = await getCurrentPosition();
      await api(`/api/sessions/${sess.id}/checkin/open`, {
        method: 'POST',
        body: { lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy, radius_m: sess.checkin_radius_m || 1000 },
      });
      toast(`Đã mở tự điểm danh ${sess.class_id} · GPS: ${formatCoords(pos.lat, pos.lng)}${pos.accuracy != null ? ` (±${pos.accuracy} m)` : ''}`);
      emitCheckinChanged();
      await load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function closeCheckin(sess) {
    setBusyId(sess.id);
    try {
      await api(`/api/sessions/${sess.id}/checkin/close`, { method: 'POST' });
      toast(`Đã đóng tự điểm danh lớp ${sess.class_id}`);
      emitCheckinChanged();
      await load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  const reminders = (data?.reminders || []).filter((s) => !dismissed.has(s.id));
  const todaySessions = data?.todaySessions || [];
  const openCount = todaySessions.filter((s) => s.reminder_state === 'open').length;
  const dueCount = (data?.reminders || []).length;

  if (!data) return null;
  if (reminders.length === 0 && todaySessions.length === 0) return null;

  return (
    <div className="mb-4 space-y-2.5">
      {/* Banner nhắc nhở trước giờ học 10 phút */}
      {reminders.map((s) => (
        <div
          key={s.id}
          className="animate-fade rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 px-4 py-3.5 shadow-sm"
          role="alert"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm">
              <BellRing className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-amber-950">
                  Nhắc mở điểm danh: {s.class_id} · {s.class_name}
                </p>
                <Badge variant="warn">{countdownLabel(s)}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-amber-900/80">
                Buổi học {formatDate(s.date)} ({s.start_h} – {s.end_h}) · Hãy định vị GPS thiết bị giáo viên để đối chiếu sinh viên trong bán kính 1 km.
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {notifPerm === 'default' && (
                <Button size="sm" variant="outline" onClick={enableNotifications} className="border-amber-300 bg-white text-amber-900 hover:bg-amber-50">
                  <Bell className="size-4" /> Bật thông báo
                </Button>
              )}
              <Button size="sm" className="flex-1 sm:flex-none" onClick={() => openWithGps(s)} disabled={busyId === s.id}>
                {busyId === s.id ? <Loader2 className="animate-spin" /> : <Navigation />}
                Định vị GPS &amp; Mở điểm danh
              </Button>
              <button
                type="button"
                onClick={() => setDismissed((prev) => new Set(prev).add(s.id))}
                className="rounded-lg p-1.5 text-amber-700/70 hover:bg-amber-200/50 hover:text-amber-950"
                title="Ẩn tạm nhắc nhở này"
                aria-label="Ẩn tạm nhắc nhở"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Thanh tóm tắt lịch dạy hôm nay & trạng thái mở điểm danh GPS */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-gray-700">
          <Clock className="size-4 text-green-600" />
          <span className="font-semibold">Hôm nay ({formatDate(data.now.date)}):</span>
          <span>{todaySessions.length} buổi học</span>
          {openCount > 0 && (
            <Badge variant="ok" className="gap-1">
              <Radio className="size-3 animate-pulse" /> {openCount} buổi đang mở GPS
            </Badge>
          )}
          {dueCount > 0 && reminders.length === 0 && (
            <Badge variant="warn">{dueCount} buổi cần mở điểm danh</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={enableNotifications}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-amber-700 hover:bg-amber-50"
            >
              <Bell className="size-3.5" /> Bật nhắc trước 10p
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            className="rounded-lg px-2.5 py-1 font-semibold text-green-700 hover:bg-green-50"
          >
            {showList ? 'Thu gọn lịch hôm nay' : 'Xem buổi học hôm nay'}
          </button>
        </div>
      </div>

      {showList && (
        <div className="animate-fade space-y-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          {todaySessions.map((s) => {
            const isOpen = s.reminder_state === 'open';
            const isDue = s.reminder_state === 'due_now';
            return (
              <div
                key={s.id}
                className={cn(
                  'flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5 text-xs',
                  isOpen ? 'border-green-200 bg-green-50/60' : isDue ? 'border-amber-200 bg-amber-50/60' : 'border-gray-100 bg-gray-50/60',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenClass?.(s.class_id)}
                      className="font-bold text-gray-900 hover:text-green-700 hover:underline"
                    >
                      {s.class_id} · {s.class_name}
                    </button>
                    <Badge variant={isOpen ? 'ok' : isDue ? 'warn' : 'gray'}>{countdownLabel(s)}</Badge>
                  </div>
                  <p className="mt-0.5 text-gray-500">
                    {s.start_h}–{s.end_h} · {s.self_checkin_count}/{s.student_count} SV tự điểm danh
                    {s.teacher_lat != null && ` · GPS GV: ${formatCoords(s.teacher_lat, s.teacher_lng)} (BK ${formatDistance(s.checkin_radius_m || 1000)})`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isOpen ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => openWithGps(s)} disabled={busyId === s.id}>
                        {busyId === s.id ? <Loader2 className="animate-spin" /> : <MapPin />} Cập nhật GPS
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => closeCheckin(s)} disabled={busyId === s.id}>
                        Đóng
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => openWithGps(s)} disabled={busyId === s.id}>
                      {busyId === s.id ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                      Mở điểm danh GPS
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
