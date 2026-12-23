import { useState } from 'react';
import { KeyRound, UserPlus, Lock, Unlock, Copy, ShieldCheck, Trash2, CheckCircle2, FileUp, UserX } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Modal, useToast, ConfirmDialog } from '@/components/ui/feedback';
import ImportStudentsModal from '@/components/ImportStudentsModal';
import { useAuth } from '@/context/AuthContext';

export default function AccountsTab({ data, reload }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const toast = useToast();
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pwModal, setPwModal] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [confirmDelAccs, setConfirmDelAccs] = useState(null); // 'selected' | 'all'
  const [selected, setSelected] = useState(() => new Set());
  const [impOpen, setImpOpen] = useState(false);

  const students = data.students;
  const noAccount = students.filter((s) => !s.username);
  const withAccount = students.filter((s) => Boolean(s.username));
  const selectedIds = withAccount.filter((s) => selected.has(s.id)).map((s) => s.id);
  const allChecked = withAccount.length > 0 && selectedIds.length === withAccount.length;

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll(val) {
    setSelected(val ? new Set(withAccount.map((s) => s.id)) : new Set());
  }

  async function deleteAccounts(mode) {
    setBusy(true);
    try {
      const student_ids = mode === 'selected' ? selectedIds : undefined;
      const r = await api(`/api/classes/${data.class.id}/accounts/delete`, {
        method: 'POST',
        body: { student_ids },
      });
      toast(`Đã xoá ${r.deleted} tài khoản sinh viên`, 'warn');
      setSelected(new Set());
      await reload();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function createAll() {
    setBusy(true);
    try {
      const r = await api(`/api/classes/${data.class.id}/accounts`, { method: 'POST', body: {} });
      setCreated({ count: r.created, exists: r.exists, password: r.defaultPassword });
      toast(`Đã cấp ${r.created} tài khoản sinh viên`);
      await reload();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function resetPw(st) {
    try {
      const r = await api(`/api/students/${st.id}/reset-password`, { method: 'POST', body: {} });
      setPwModal({ student: st, password: r.password });
      toast('Đã tạo mật khẩu mới');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function toggleLock(st) {
    const next = st.account_status === 'active' ? 'locked' : 'active';
    try {
      await api(`/api/students/${st.id}/status`, { method: 'POST', body: { status: next } });
      toast(next === 'locked' ? 'Đã khoá tài khoản' : 'Đã mở khoá tài khoản');
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function removeStudent(st) {
    try {
      await api(`/api/classes/${data.class.id}/students/${st.id}`, { method: 'DELETE' });
      toast('Đã xoá sinh viên khỏi lớp', 'warn');
      await reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast('Đã sao chép'), () => toast('Không sao chép được', 'error'));
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 border-green-200 bg-green-50/60 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 size-5 text-green-600" />
          <div>
            <p className="text-sm font-semibold text-green-900">Cấp tài khoản cho sinh viên</p>
            <p className="text-xs text-green-800/80">
              Tài khoản đăng nhập bằng <b>mã sinh viên</b>. Còn <b>{noAccount.length}</b> sinh viên chưa có tài khoản.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setImpOpen(true)}><FileUp /> Nhập từ file</Button>
          <Button size="sm" onClick={createAll} disabled={busy || noAccount.length === 0}>
            <UserPlus /> Cấp tài khoản ({noAccount.length})
          </Button>
          {isAdmin && withAccount.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="border-red-300 text-red-600 hover:bg-red-50"
              disabled={busy}
              onClick={() => setConfirmDelAccs('all')}
            >
              <UserX /> Xoá TK cả lớp ({withAccount.length})
            </Button>
          )}
        </div>
      </Card>

      {isAdmin && selectedIds.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-red-200 bg-red-50/60 px-4 py-2.5">
          <p className="text-sm font-medium text-red-900">
            Đã chọn <b>{selectedIds.length}</b> tài khoản sinh viên
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Bỏ chọn</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirmDelAccs('selected')}>
              <Trash2 /> Xoá tài khoản đã chọn ({selectedIds.length})
            </Button>
          </div>
        </Card>
      )}

      <ImportStudentsModal open={impOpen} onClose={() => setImpOpen(false)} classId={data.class.id} onDone={reload} />

      {created && (
        <Card className="border-green-300 bg-white px-4 py-3 text-sm">
          <p className="font-semibold text-green-800"><CheckCircle2 className="mr-1 inline size-4" /> Đã tạo {created.count} tài khoản mới · {created.exists} đã có sẵn.</p>
          <p className="mt-1 text-gray-600">Mật khẩu mặc định: <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-green-700">{created.password}</code></p>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="bg-green-50 text-xs font-semibold text-green-800">
                {isAdmin && (
                  <th className="w-10 px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      disabled={withAccount.length === 0}
                      onChange={(e) => toggleAll(e.target.checked)}
                      aria-label="Chọn tất cả tài khoản SV"
                      className="size-4 rounded border-gray-300 accent-green-600"
                    />
                  </th>
                )}
                <th className="px-4 py-2.5 text-left">Sinh viên</th>
                <th className="px-3 py-2.5 text-left">Ngày sinh</th>
                <th className="px-3 py-2.5 text-left">Tài khoản</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {students.map((st) => {
                const hasAcc = Boolean(st.username);
                const locked = st.account_status === 'locked';
                const checked = selected.has(st.id);
                return (
                  <tr key={st.id} className={cn('border-t border-gray-100', checked && 'bg-red-50/40')}>
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!hasAcc}
                          onChange={() => toggleOne(st.id)}
                          aria-label={`Chọn ${st.full_name}`}
                          className="size-4 rounded border-gray-300 accent-green-600 disabled:opacity-30"
                        />
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-gray-900">{st.full_name}</div>
                      <div className="tabular text-[11px] text-gray-400">{st.id}</div>
                    </td>
                    <td className="px-3 py-2.5 tabular text-xs text-gray-500">{st.dob ? formatDate(st.dob) : '—'}</td>
                    <td className="px-3 py-2.5">
                      {hasAcc ? <code className="rounded bg-gray-50 px-1.5 py-0.5 font-mono text-xs">{st.username}</code>
                        : <Badge variant="gray">Chưa cấp</Badge>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {hasAcc
                        ? locked ? <Badge variant="bad"><Lock className="size-3" /> Đã khoá</Badge>
                          : <Badge variant="ok"><CheckCircle2 className="size-3" /> Hoạt động</Badge>
                        : <span className="text-xs text-gray-400">—</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        {hasAcc && <>
                          <Button size="sm" variant="ghost" onClick={() => resetPw(st)}><KeyRound /> Đặt lại MK</Button>
                          <Button size="sm" variant="ghost" onClick={() => toggleLock(st)} className={locked ? 'text-green-600' : 'text-amber-600'}>
                            {locked ? <><Unlock /> Mở</> : <><Lock /> Khoá</>}
                          </Button>
                        </>}
                        <Button size="sm" variant="ghost" onClick={() => setConfirmDel(st)} className="text-red-400 hover:text-red-600" aria-label="Xoá khỏi lớp">
                          <Trash2 />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={Boolean(pwModal)} onClose={() => setPwModal(null)} title="Mật khẩu mới" width="sm"
        footer={<Button onClick={() => setPwModal(null)}>Đóng</Button>}>
        <p className="text-sm text-gray-600">Mật khẩu mới cho <b>{pwModal?.student?.full_name}</b>:</p>
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2">
          <code className="flex-1 font-mono text-lg font-bold text-green-700">{pwModal?.password}</code>
          <Button size="sm" variant="secondary" onClick={() => copy(pwModal?.password)}><Copy /> Sao chép</Button>
        </div>
        <p className="mt-2 text-xs text-gray-500">Hãy gửi mật khẩu này cho sinh viên và yêu cầu đổi lại khi đăng nhập.</p>
      </Modal>

      <ConfirmDialog open={Boolean(confirmDel)} danger confirmText="Xoá khỏi lớp" title="Xoá sinh viên khỏi lớp?"
        message={confirmDel ? `Xoá ${confirmDel.full_name} khỏi lớp này? Điểm danh và điểm vẫn được lưu.` : ''}
        onConfirm={() => removeStudent(confirmDel)} onClose={() => setConfirmDel(null)} />

      <ConfirmDialog
        open={Boolean(confirmDelAccs)}
        danger
        confirmText={confirmDelAccs === 'all' ? 'Xoá TK cả lớp' : `Xoá ${selectedIds.length} TK`}
        title={confirmDelAccs === 'all' ? 'Xoá tài khoản sinh viên cả lớp?' : 'Xoá các tài khoản sinh viên đã chọn?'}
        message={confirmDelAccs === 'all'
          ? `Xoá toàn bộ ${withAccount.length} tài khoản đăng nhập sinh viên trong lớp ${data.class.name}. Dữ liệu điểm danh và điểm vẫn được giữ nguyên.`
          : `Xoá ${selectedIds.length} tài khoản sinh viên đã tích chọn. Dữ liệu điểm danh và điểm vẫn được giữ nguyên.`}
        onConfirm={() => deleteAccounts(confirmDelAccs)}
        onClose={() => setConfirmDelAccs(null)}
      />
    </div>
  );
}
