import { useEffect, useState } from 'react';
import { Save, Loader2, Settings, Download, Plus, Trash2, ShieldCheck, RotateCcw, Clock, GraduationCap } from 'lucide-react';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { useToast, ConfirmDialog } from '@/components/ui/feedback';
import { useAuth, DEFAULT_BRANDING } from '@/context/AuthContext';

function fmtSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function fmtTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function SettingsPage() {
  const { refreshBranding } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [pct, setPct] = useState(20);
  const [types, setTypes] = useState([]);
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  const [busy, setBusy] = useState(false);
  const [bk, setBk] = useState({ rows: [], config: null });
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoring, setRestoring] = useState(false);

  async function loadBackups() {
    try { setBk(await api('/api/admin/backups')); }
    catch (e) { toast(e.message, 'error'); }
  }

  useEffect(() => {
    (async () => {
      try {
        const r = await api('/api/admin/settings');
        setPct(r.absence_warning_pct);
        setTypes(r.exam_types);
        if (r.branding) setBranding(r.branding);
        await loadBackups();
      } catch (e) { toast(e.message, 'error'); }
      finally { setLoading(false); }
    })();
  }, []);

  async function save() {
    setBusy(true);
    try {
      await api('/api/admin/settings', {
        method: 'PUT',
        body: { absence_warning_pct: Number(pct), exam_types: types, branding },
      });
      await refreshBranding();
      toast('Đã lưu cấu hình');
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function backup() {
    try {
      const r = await api('/api/admin/backup');
      toast(r.message || `Đã sao lưu: ${r.file}`);
      await loadBackups();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function doRestore() {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const r = await api('/api/admin/restore', { method: 'POST', body: { file: restoreTarget.file } });
      toast(r.message || 'Đã khôi phục dữ liệu');
      setRestoreTarget(null);
      setTimeout(() => window.location.reload(), 1500);
    } catch (e) { toast(e.message, 'error'); }
    finally { setRestoring(false); }
  }

  if (loading) return <div className="grid place-items-center py-24 text-gray-400"><Loader2 className="animate-spin" /></div>;
  const total = types.reduce((a, t) => a + Number(t.weight || 0), 0);

  return (
    <>
      <PageHeader title="Cấu hình hệ thống" subtitle="Quy định chuyên cần, trọng số điểm và sao lưu dữ liệu"
        actions={<Button onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Lưu cấu hình</Button>} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 lg:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900">
            <GraduationCap className="size-4 text-green-600" /> Tên phần mềm, tên khoa &amp; trang đăng nhập
          </h3>
          <p className="mt-1 text-xs text-gray-500">Thông tin này hiển thị đồng bộ trên màn hình đăng nhập, thanh bên và tiêu đề trình duyệt.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <Label required>Tên trường</Label>
              <Input
                value={branding.school_name}
                onChange={(e) => setBranding((b) => ({ ...b, school_name: e.target.value }))}
                placeholder="Trường Cao đẳng An Giang"
              />
            </div>
            <div>
              <Label required>Tên khoa / đơn vị</Label>
              <Input
                value={branding.department_name}
                onChange={(e) => setBranding((b) => ({ ...b, department_name: e.target.value }))}
                placeholder="Khoa Cơ khí - Xây dựng"
              />
            </div>
            <div className="sm:col-span-2">
              <Label required>Tên phần mềm</Label>
              <Input
                value={branding.app_name}
                onChange={(e) => setBranding((b) => ({ ...b, app_name: e.target.value }))}
                placeholder="Theo dõi điểm danh và chuyên cần của sinh viên"
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Nội dung giới thiệu trang đăng nhập</Label>
              <textarea
                rows={3}
                value={branding.login_intro}
                onChange={(e) => setBranding((b) => ({ ...b, login_intro: e.target.value }))}
                placeholder="Chào mừng quay trở lại! Hệ thống hỗ trợ quản lý buổi học, điểm danh..."
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500/20"
              />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900"><Settings className="size-4 text-green-600" /> Quy định chuyên cần</h3>
          <p className="mt-1 text-xs text-gray-500">Sinh viên vượt quá tỷ lệ vắng này sẽ bị đánh dấu cảnh báo đỏ (không đủ điều kiện dự thi).</p>
          <div className="mt-4 max-w-xs">
            <Label required>Tỷ lệ vắng tối đa (%)</Label>
            <Input type="number" min="1" max="50" value={pct} onChange={(e) => setPct(e.target.value)} />
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900"><ShieldCheck className="size-4 text-green-600" /> An toàn dữ liệu</h3>
              <p className="mt-1 text-xs text-gray-500">
                Tự động sao lưu <b>mỗi ngày lúc {bk.config?.hour ?? 23}:00</b> vào <code>data/backups</code>, giữ {bk.config?.keep ?? 14} bản gần nhất.
                {bk.config?.last_auto && <> Bản tự động gần nhất: <b>{bk.config.last_auto}</b>.</>}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={loadBackups}><RotateCcw /> Làm mới</Button>
              <Button onClick={backup}><Download /> Sao lưu ngay</Button>
            </div>
          </div>

          <div className="scrollbar-thin mt-4 overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="bg-green-50 text-xs font-semibold text-green-800">
                  <th className="px-3 py-2 text-left">Tệp sao lưu</th>
                  <th className="px-3 py-2 text-left">Thời điểm</th>
                  <th className="px-3 py-2 text-right">Dung lượng</th>
                  <th className="px-3 py-2 text-center">Loại</th>
                  <th className="px-3 py-2 text-right">Khôi phục</th>
                </tr>
              </thead>
              <tbody>
                {bk.rows.map((b) => (
                  <tr key={b.file} className="border-t border-gray-100">
                    <td className="px-3 py-2"><code className="text-xs text-gray-700">{b.file}</code></td>
                    <td className="px-3 py-2 text-xs text-gray-600">{fmtTime(b.created_at)}</td>
                    <td className="px-3 py-2 text-right text-xs tabular text-gray-600">{fmtSize(b.size)}</td>
                    <td className="px-3 py-2 text-center">
                      {b.auto ? <Badge variant="ok">Tự động</Badge> : <Badge variant="gray">Thủ công</Badge>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="ghost" className="text-amber-700" onClick={() => setRestoreTarget(b)}>
                        <RotateCcw /> Khôi phục
                      </Button>
                    </td>
                  </tr>
                ))}
                {bk.rows.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-8 text-center text-xs text-gray-500">
                    <Clock className="mx-auto mb-1 size-4 text-gray-300" />
                    Chưa có bản sao lưu nào. Bấm “Sao lưu ngay” để tạo bản đầu tiên.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-amber-700">
            ⚠️ Khôi phục sẽ ghi đè toàn bộ dữ liệu hiện tại (hệ thống tự tạo 1 bản an toàn trước khi ghi đè). Sau khi khôi phục, tất cả người dùng phải đăng nhập lại.
          </p>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Trọng số đầu điểm</h3>
              <p className="text-xs text-gray-500">Điểm học phần = tổng (điểm × trọng số) / tổng trọng số.</p>
            </div>
            <Badge variant={total === 100 ? 'ok' : 'warn'} className="tabular">Tổng {total}%</Badge>
          </div>
          <div className="mt-4 space-y-2">
            {types.map((t, i) => (
              <div key={t.key} className="flex flex-wrap items-center gap-2">
                <code className="w-12 rounded bg-gray-50 px-2 py-1 text-center text-xs font-bold text-green-700">{t.key}</code>
                <Input value={t.name} className="h-9 min-w-[140px] flex-1" onChange={(e) => setTypes((arr) => arr.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                <div className="flex items-center gap-1">
                  <Input type="number" min="0" max="100" value={t.weight} className="h-9 w-24 text-center"
                    onChange={(e) => setTypes((arr) => arr.map((x, j) => j === i ? { ...x, weight: Number(e.target.value) } : x))} />
                  <span className="text-xs text-gray-400">%</span>
                </div>
                <Button size="icon" variant="ghost" className="text-red-400" onClick={() => setTypes((arr) => arr.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => setTypes((arr) => [...arr, { key: 'TX' + (arr.length + 1), name: 'Đầu điểm mới', weight: 0 }])}>
            <Plus /> Thêm loại
          </Button>
        </Card>
      </div>

      <ConfirmDialog open={Boolean(restoreTarget)} danger confirmText="Khôi phục dữ liệu"
        title="Khôi phục từ bản sao lưu?"
        message={restoreTarget ? `Ghi đè toàn bộ dữ liệu hiện tại bằng bản sao lưu “${restoreTarget.file}” (${fmtTime(restoreTarget.created_at)})? Hệ thống sẽ tạo một bản an toàn trước khi khôi phục.` : ''}
        onConfirm={doRestore} onClose={() => setRestoreTarget(null)} />
    </>
  );
}
