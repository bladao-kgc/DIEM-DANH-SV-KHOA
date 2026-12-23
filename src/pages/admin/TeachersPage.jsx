import { useEffect, useState } from 'react';
import { UserPlus, KeyRound, Lock, Unlock, Trash2, Loader2, UserCog } from 'lucide-react';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Modal, useToast, ConfirmDialog } from '@/components/ui/feedback';

export default function TeachersPage({ onNavigate }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null); // 'add' | {teacher}
  const [confirmDel, setConfirmDel] = useState(null);

  async function load() {
    try { const r = await api('/api/admin/teachers'); setRows(r.teachers); }
    catch (e) { toast(e.message, 'error'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function save(body, id) {
    try {
      if (id) await api(`/api/admin/teachers/${id}`, { method: 'PUT', body });
      else await api('/api/admin/teachers', { method: 'POST', body });
      toast(id ? 'Đã cập nhật giáo viên' : 'Đã tạo tài khoản giáo viên');
      setOpen(null); await load();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function toggle(t) {
    try { await api(`/api/admin/teachers/${t.id}`, { method: 'PUT', body: { status: t.status === 'active' ? 'locked' : 'active' } }); load(); }
    catch (e) { toast(e.message, 'error'); }
  }
  async function del(t) {
    try { await api(`/api/admin/teachers/${t.id}`, { method: 'DELETE' }); toast('Đã xoá giáo viên', 'warn'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }

  return (
    <>
      <PageHeader title="Giáo viên & Phân quyền"
        subtitle="Tạo tài khoản giáo viên, khoá/mở và phân công lớp"
        actions={<Button onClick={() => setOpen('add')}><UserPlus /> Thêm giáo viên</Button>} />

      <Card className="overflow-hidden">
        {loading ? <div className="grid place-items-center py-16 text-gray-400"><Loader2 className="animate-spin" /></div> : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-green-50 text-xs font-semibold text-green-800">
                <th className="px-4 py-2.5 text-left">Họ tên</th>
                <th className="px-3 py-2.5 text-left">Tên đăng nhập</th>
                <th className="px-3 py-2.5 text-center">Lớp</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-gray-100">
                    <td className="px-4 py-3 font-semibold text-gray-900">{t.full_name}</td>
                    <td className="px-3 py-3"><code className="rounded bg-gray-50 px-1.5 py-0.5 font-mono text-xs">{t.username}</code></td>
                    <td className="px-3 py-3 text-center tabular">{t.class_count}</td>
                    <td className="px-3 py-3 text-center">
                      {t.status === 'active' ? <Badge variant="ok">Hoạt động</Badge> : <Badge variant="bad">Đã khoá</Badge>}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setOpen({ teacher: t })}><KeyRound /> Sửa</Button>
                        <Button size="sm" variant="ghost" className={t.status === 'active' ? 'text-amber-600' : 'text-green-600'} onClick={() => toggle(t)}>
                          {t.status === 'active' ? <><Lock /> Khoá</> : <><Unlock /> Mở</>}
                        </Button>
                        <Button size="sm" variant="ghost" className="text-red-400 hover:text-red-600" onClick={() => setConfirmDel(t)}><Trash2 /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <TeacherModal key={open === 'add' ? 'add' : open?.teacher?.id} mode={open} onClose={() => setOpen(null)} onSave={save} />
      <ConfirmDialog open={Boolean(confirmDel)} danger confirmText="Xoá giáo viên" title="Xoá giáo viên?"
        message={confirmDel ? `Xoá tài khoản ${confirmDel.full_name}? Các lớp sẽ bị bỏ phân công.` : ''}
        onConfirm={() => del(confirmDel)} onClose={() => setConfirmDel(null)} />
    </>
  );
}

function TeacherModal({ mode, onClose, onSave }) {
  const editing = mode && mode !== 'add' ? mode.teacher : null;
  const [fullName, setFullName] = useState(editing?.full_name || '');
  const [username, setUsername] = useState(editing?.username || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const body = { full_name: fullName, username };
    if (password) body[editing ? 'new_password' : 'password'] = password;
    await onSave(body, editing?.id);
    setBusy(false);
  }

  return (
    <Modal open={Boolean(mode)} onClose={onClose} title={editing ? 'Sửa giáo viên' : 'Thêm giáo viên'} width="sm"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={submit} disabled={busy || !fullName || !username || (!editing && !password)}>
          {busy ? <Loader2 className="animate-spin" /> : <UserCog />} {editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
        </Button>
      </>}>
      <div className="mb-3"><Label required>Họ tên</Label><Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Văn A" /></div>
      <div className="mb-3"><Label required>Tên đăng nhập</Label><Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="gv.an" /></div>
      <div>
        <Label required={!editing}>{editing ? 'Mật khẩu mới (để trống = giữ nguyên)' : 'Mật khẩu (≥ 6 ký tự)'}</Label>
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" />
      </div>
    </Modal>
  );
}
