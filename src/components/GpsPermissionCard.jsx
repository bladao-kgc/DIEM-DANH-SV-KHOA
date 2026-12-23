import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Navigation, ShieldAlert } from 'lucide-react';
import { formatCoords, getCurrentPosition, getGpsPermissionState, watchGpsPermission } from '@/lib/geo';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/feedback';

export default function GpsPermissionCard({ role = 'student', className }) {
  const toast = useToast();
  const [perm, setPerm] = useState('checking'); // 'checking' | 'granted' | 'prompt' | 'denied' | 'unsupported'
  const [busy, setBusy] = useState(false);
  const [lastPos, setLastPos] = useState(null);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    getGpsPermissionState().then((s) => {
      if (mounted) setPerm(s);
    });
    const stop = watchGpsPermission((s) => {
      if (mounted) {
        setPerm(s);
        if (s === 'granted') setErrMsg('');
      }
    });
    return () => {
      mounted = false;
      stop();
    };
  }, []);

  async function requestPermission() {
    setBusy(true);
    setErrMsg('');
    try {
      const pos = await getCurrentPosition();
      setLastPos(pos);
      setPerm('granted');
      toast(`Đã cấp quyền GPS! Toạ độ: ${formatCoords(pos.lat, pos.lng)}${pos.accuracy != null ? ` (±${pos.accuracy} m)` : ''}`);
    } catch (e) {
      const next = await getGpsPermissionState();
      setPerm(next === 'granted' ? 'granted' : (e.message.includes('chưa cấp quyền') ? 'denied' : next));
      setErrMsg(e.message);
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (perm === 'checking') return null;

  const isTeacher = role === 'teacher';
  const tone = perm === 'granted'
    ? 'border-green-200 bg-green-50/70'
    : perm === 'denied' || perm === 'unsupported'
      ? 'border-red-200 bg-red-50/70'
      : 'border-teal-200 bg-teal-50/70';

  return (
    <div className={cn('rounded-xl border px-3.5 py-3 text-xs sm:px-4', tone, className)}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {perm === 'granted' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" />
          ) : perm === 'denied' || perm === 'unsupported' ? (
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
          ) : (
            <MapPin className="mt-0.5 size-4 shrink-0 text-teal-600" />
          )}
          <div className="min-w-0">
            <p className={cn(
              'font-bold',
              perm === 'granted' ? 'text-green-900' : perm === 'denied' || perm === 'unsupported' ? 'text-red-900' : 'text-teal-950',
            )}>
              {perm === 'granted'
                ? 'Thiết bị đã cấp quyền định vị GPS cho trang web'
                : perm === 'denied'
                  ? 'Quyền GPS đang bị chặn trên trình duyệt'
                  : perm === 'unsupported'
                    ? 'Thiết bị / trình duyệt chưa hỗ trợ định vị GPS'
                    : 'Cần cấp quyền định vị GPS của thiết bị cho trang web'}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">
              {perm === 'granted'
                ? lastPos
                  ? `Toạ độ hiện tại: ${formatCoords(lastPos.lat, lastPos.lng)}${lastPos.accuracy != null ? ` (sai số ±${lastPos.accuracy} m)` : ''}`
                  : isTeacher
                    ? 'Sẵn sàng lấy vị trí giáo viên khi mở điểm danh để đối chiếu bán kính 1 km.'
                    : 'Sẵn sàng xác thực vị trí thiết bị trong bán kính 1 km khi bạn bấm tự điểm danh.'
                : perm === 'denied'
                  ? 'Mở biểu tượng ổ khoá / Cài đặt trang web trên thanh địa chỉ → chọn “Vị trí: Cho phép”, sau đó bấm “Thử lại”.'
                  : perm === 'unsupported'
                    ? 'Hãy mở trang web bằng Chrome, Safari hoặc Edge trên điện thoại/máy tính có bật GPS.'
                    : 'Bấm “Cấp quyền GPS” để trình duyệt hiện hộp thoại xin phép truy cập vị trí thiết bị.'}
            </p>
            {errMsg && perm !== 'granted' && (
              <p className="mt-1 text-[11px] font-medium text-red-700">{errMsg}</p>
            )}
          </div>
        </div>

        {perm !== 'unsupported' && (
          <Button
            size="sm"
            variant={perm === 'granted' ? 'outline' : 'default'}
            className="w-full shrink-0 sm:w-auto"
            onClick={requestPermission}
            disabled={busy}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Navigation />}
            {perm === 'granted' ? 'Kiểm tra GPS' : perm === 'denied' ? 'Thử lại' : 'Cấp quyền GPS'}
          </Button>
        )}
      </div>
    </div>
  );
}
