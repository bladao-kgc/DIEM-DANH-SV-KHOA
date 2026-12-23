import { useState } from 'react';
import { KeyRound, UserPlus, Lock, Unlock, Copy, ShieldCheck, Trash2, CheckCircle2, FileUp } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Modal, useToast, ConfirmDialog } from '@/components/ui/feedback';
import ImportStudentsModal from '@/components/ImportStudentsModal';

export default function AccountsTab({ data, reload }) {
  const toast = useToast();
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pwModal, setPwModal] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [impOpen, setImpOpen] = useState(false);

  const students = data.students;
  const noAccount = students.filter((s) => !s.username);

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
        </div>
      </Card>

      <ImportStudentsModal open={impOpen} onClose={() => setImpOpen(false)} classId={data.class.id} onDone={reload} />

      {created && (
        <Card className="border-green-300 bg-white px-4 py-3 text-sm">
          <p className="font-semibold text-green-800"><CheckCircle2 className="mr-1 inline size-4" /> Đã tạo {created.count} tài khoản mới · {created.exists} đã có sẵn.</p>
          <p className="mt-1 text-gray-600">Mật khẩu mặc định: <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-green-700">{created.password}</code></p>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-green-50 text-xs font-semibold text-green-800">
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
                return (
                  <tr key={st.id} className="border-t border-gray-100">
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
    </div>
  );
}
