import { useEffect, useMemo, useState } from 'react';
import {
  UserPlus, KeyRound, Lock, Unlock, Trash2, Loader2, ShieldCheck, GraduationCap, Users, Search, Copy, FileUp,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn, initials } from '@/lib/utils';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select, Label } from '@/components/ui/input';
import { Modal, useToast, ConfirmDialog, Tabs } from '@/components/ui/feedback';
import ImportAccountsModal from '@/components/ImportAccountsModal';
import { useAuth } from '@/context/AuthContext';

const ROLE_META = {
  admin: { label: 'Quản trị', badge: 'blue', icon: ShieldCheck },
  teacher: { label: 'Giáo viên', badge: 'ok', icon: Users },
  student: { label: 'Sinh viên', badge: 'gray', icon: GraduationCap },
};

export default function AccountsPageAdmin() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [data, setData] = useState({ rows: [], counts: {}, classes: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');
  const [classFilter, setClassFilter] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null); // 'add' | {acc}
  const [impOpen, setImpOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [pwModal, setPwModal] = useState(null);

  async function load() {
    try {
      const res = await api('/api/admin/accounts');
      setData(res);
      setSelected((prev) => new Set([...prev].filter((id) => res.rows.some((r) => r.id === id && r.id !== me.id))));
    }
    catch (e) { toast(e.message, 'error'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function create(body) {
    try {
      await api('/api/admin/teachers', { method: 'POST', body });
      toast('Đã tạo tài khoản');
      setOpen(null); await load();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function update(id, body) {
    try {
      await api(`/api/admin/accounts/${id}`, { method: 'PUT', body });
      toast('Đã cập nhật tài khoản');
      setOpen(null); await load();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function toggle(acc) {
    try {
      await api(`/api/admin/accounts/${acc.id}`, { method: 'PUT', body: { status: acc.status === 'active' ? 'locked' : 'active' } });
      toast(acc.status === 'active' ? 'Đã khoá tài khoản' : 'Đã mở khoá');
      await load();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function resetPw(acc, password) {
    try {
      await api(`/api/admin/accounts/${acc.id}`, { method: 'PUT', body: { new_password: password } });
      setPwModal({ acc, password });
      toast('Đã đặt lại mật khẩu');
    } catch (e) { toast(e.message, 'error'); }
  }
  async function del(acc) {
    try {
      await api(`/api/admin/accounts/${acc.id}`, { method: 'DELETE' });
      toast('Đã xoá tài khoản', 'warn'); await load();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function bulkDel() {
    const ids = [...selected].filter((id) => id !== me.id);
    if (ids.length === 0) return;
    try {
      const r = await api('/api/admin/accounts/bulk-delete', { method: 'POST', body: { ids } });
      toast(`Đã xoá ${r.deleted} tài khoản`, 'warn');
      setSelected(new Set());
      await load();
    } catch (e) { toast(e.message, 'error'); }
  }
  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast('Đã sao chép'), () => toast('Không sao chép được', 'error'));
  }

  const rows = useMemo(() => data.rows.filter((r) => {
    if (tab !== 'all' && r.role !== tab) return false;
    if (classFilter && !(r.class_ids || []).includes(classFilter)) return false;
    const s = `${r.username} ${r.full_name} ${r.student_id || ''} ${(r.class_ids || []).join(' ')}`.toLowerCase();
    return s.includes(q.toLowerCase().trim());
  }), [data.rows, tab, classFilter, q]);

  const selectableRows = rows.filter((r) => r.id !== me.id);
  const allChecked = selectableRows.length > 0 && selectableRows.every((r) => selected.has(r.id));
  const selectedIds = [...selected].filter((id) => id !== me.id);

  function toggleOne(id) {
    if (id === me.id) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll(val) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (val) selectableRows.forEach((r) => next.add(r.id));
      else selectableRows.forEach((r) => next.delete(r.id));
      return next;
    });
  }

  return (
    <>
      <PageHeader title="Quản lý tài khoản"
        subtitle="Cấp tài khoản lẻ hoặc tải lên danh sách; xoá theo ô tích chọn hoặc cả lớp"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setImpOpen(true)}><FileUp /> Cấp từ file</Button>
            <Button onClick={() => setOpen('add')}><UserPlus /> Cấp tài khoản mới</Button>
          </div>
        } />

      <Tabs value={tab} onChange={setTab} className="mb-3"
        items={[
          { value: 'all', label: 'Tất cả', badge: data.rows.length },
          { value: 'admin', label: 'Quản trị', badge: data.counts.admin || 0 },
          { value: 'teacher', label: 'Giáo viên', badge: data.counts.teacher || 0 },
          { value: 'student', label: 'Sinh viên', badge: data.counts.student || 0 },
        ]} />

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:min-w-[220px] sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Tìm tên, tài khoản, mã SV…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-9" />
        </div>
        {(data.classes || []).length > 0 && (
          <Select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="w-full sm:w-56">
            <option value="">Tất cả lớp</option>
            {data.classes.map((c) => (
              <option key={c.id} value={c.id}>{c.id} — {c.name}</option>
            ))}
          </Select>
        )}
        {classFilter && selectableRows.length > 0 && (
          <Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => toggleAll(true)}>
            Chọn cả lớp ({selectableRows.length})
          </Button>
        )}
      </div>

      {selectedIds.length > 0 && (
        <Card className="mb-3 flex flex-wrap items-center justify-between gap-3 border-red-200 bg-red-50/60 px-4 py-2.5">
          <p className="text-sm font-medium text-red-900">
            Đã chọn <b>{selectedIds.length}</b> tài khoản
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Bỏ chọn</Button>
            <Button size="sm" variant="danger" onClick={() => setConfirmBulk(true)}>
              <Trash2 /> Xoá đã chọn ({selectedIds.length})
            </Button>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        {loading ? <div className="grid place-items-center py-16 text-gray-400"><Loader2 className="animate-spin" /></div> : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead><tr className="bg-green-50 text-xs font-semibold text-green-800">
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    disabled={selectableRows.length === 0}
                    onChange={(e) => toggleAll(e.target.checked)}
                    aria-label="Chọn tất cả"
                    className="size-4 rounded border-gray-300 accent-green-600"
                  />
                </th>
                <th className="px-3 py-2.5 text-left">Tên đăng nhập</th>
                <th className="px-3 py-2.5 text-left">Họ tên</th>
                <th className="px-3 py-2.5 text-center">Vai trò</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const meta = ROLE_META[r.role];
                  const Icon = meta.icon;
                  const isMe = r.id === me.id;
                  const isChecked = selected.has(r.id);
                  return (
                    <tr key={r.id} className={cn('border-t border-gray-100', isChecked && 'bg-red-50/40')}>
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={isMe}
                          onChange={() => toggleOne(r.id)}
                          aria-label={`Chọn ${r.username}`}
                          className="size-4 rounded border-gray-300 accent-green-600 disabled:opacity-35"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <code className="rounded bg-gray-50 px-1.5 py-0.5 font-mono text-xs">{r.username}</code>
                        {isMe && <Badge variant="blue" className="ml-1.5">Bạn</Badge>}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="grid size-7 place-items-center rounded-full bg-green-100 text-[10px] font-bold text-green-800">{initials(r.full_name)}</span>
                          <div>
                            <div className="font-semibold text-gray-900">{r.full_name}</div>
                            {r.role === 'student' && (
                              <div className="text-[11px] text-gray-400">
                                {r.student_id} · {r.class_ids?.length ? r.class_ids.join(', ') : `${r.enroll_count} lớp`}
                              </div>
                            )}
                            {r.role === 'teacher' && <div className="text-[11px] text-gray-400">{r.class_count} lớp phụ trách</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center"><Badge variant={meta.badge}><Icon className="size-3" /> {meta.label}</Badge></td>
                      <td className="px-3 py-3 text-center">
                        {r.status === 'active' ? <Badge variant="ok">Hoạt động</Badge> : <Badge variant="bad">Đã khoá</Badge>}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setOpen({ acc: r })} disabled={r.role === 'student'}><KeyRound /> Sửa</Button>
                          <Button size="sm" variant="ghost" onClick={() => {
                            const v = window.prompt('Mật khẩu mới (≥ 6 ký tự)', '123456');
                            if (v && v.length >= 6) resetPw(r, v);
                            else if (v) toast('Mật khẩu phải từ 6 ký tự', 'warn');
                          }} disabled={isMe}><KeyRound /> Đặt MK</Button>
                          <Button size="sm" variant="ghost" className={r.status === 'active' ? 'text-amber-600' : 'text-green-600'} onClick={() => toggle(r)} disabled={isMe}>
                            {r.status === 'active' ? <><Lock /> Khoá</> : <><Unlock /> Mở</>}
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-400 hover:text-red-600" onClick={() => setConfirmDel(r)}
                            disabled={isMe} aria-label="Xoá tài khoản">
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-500">Không có tài khoản phù hợp.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <AccountModal key={open === 'add' ? 'add' : open?.acc?.id} mode={open} onClose={() => setOpen(null)} onCreate={create} onUpdate={update} onResetPw={resetPw} />

      <ImportAccountsModal open={impOpen} onClose={() => setImpOpen(false)} classes={data.classes || []} onDone={load} />

      <Modal open={Boolean(pwModal)} onClose={() => setPwModal(null)} title="Mật khẩu đã đặt" width="sm"
        footer={<Button onClick={() => setPwModal(null)}>Đóng</Button>}>
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2">
          <code className="flex-1 font-mono text-lg font-bold text-green-700">{pwModal?.password}</code>
          <Button size="sm" variant="secondary" onClick={() => copy(pwModal?.password)}><Copy /> Sao chép</Button>
        </div>
      </Modal>

      <ConfirmDialog open={Boolean(confirmDel)} danger confirmText="Xoá tài khoản" title="Xoá tài khoản?"
        message={confirmDel ? `Xoá tài khoản “${confirmDel.username}” (${confirmDel.full_name})?` : ''}
        onConfirm={() => del(confirmDel)} onClose={() => setConfirmDel(null)} />

      <ConfirmDialog open={confirmBulk} danger confirmText={`Xoá ${selectedIds.length} tài khoản`} title="Xoá các tài khoản đã chọn?"
        message={`Bạn sắp xoá vĩnh viễn ${selectedIds.length} tài khoản đã tích chọn. Hành động này không thể hoàn tác.`}
        onConfirm={bulkDel} onClose={() => setConfirmBulk(false)} />
    </>
  );
}

function AccountModal({ mode, onClose, onCreate, onUpdate, onResetPw }) {
  const editing = mode && mode !== 'add' ? mode.acc : null;
  const [role, setRole] = useState(editing?.role || 'teacher');
  const [fullName, setFullName] = useState(editing?.full_name || '');
  const [username, setUsername] = useState(editing?.username || '');
  const [studentId, setStudentId] = useState(editing?.student_id || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    if (editing) {
      const body = { full_name: fullName, username };
      if (password) body.new_password = password;
      await onUpdate(editing.id, body);
    } else {
      const body = { full_name: fullName, username, password, role };
      if (role === 'student') body.student_id = studentId;
      await onCreate(body);
    }
    setBusy(false);
  }

  return (
    <Modal open={Boolean(mode)} onClose={onClose} title={editing ? 'Sửa tài khoản' : 'Cấp tài khoản mới'}
      description={editing ? undefined : 'Chọn vai trò để cấp đúng quyền cho tài khoản.'} width="md"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={submit} disabled={busy || !fullName || !username || (!editing && password.length < 6) || (!editing && role === 'student' && !studentId)}>
          {busy ? <Loader2 className="animate-spin" /> : <UserPlus />} {editing ? 'Lưu thay đổi' : 'Cấp tài khoản'}
        </Button>
      </>}>

      {!editing && (
        <div className="mb-4">
          <Label required>Vai trò</Label>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(ROLE_META).map(([key, m]) => {
              const on = role === key;
              const Icon = m.icon;
              return (
                <button key={key} type="button" onClick={() => setRole(key)}
                  className={cn('flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs font-semibold',
                    on ? 'border-green-500 bg-green-50 text-green-800 ring-2 ring-green-200' : 'border-gray-200 text-gray-600 hover:bg-green-50')}>
                  <Icon className="size-5" />{m.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mb-3"><Label required>Họ tên</Label><Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="BÀNH LÊ ANH ĐÀO" /></div>
      <div className="mb-3">
        <Label required>Tên đăng nhập</Label>
        <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={role === 'student' ? 'CK24OT33xx' : 'gv.dao'} />
      </div>
      {!editing && role === 'student' && (
        <div className="mb-3"><Label required>Mã sinh viên</Label><Input value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="CK24OT33xx" /></div>
      )}
      <div>
        <Label required={!editing}>{editing ? 'Mật khẩu mới (để trống = giữ nguyên)' : 'Mật khẩu (≥ 6 ký tự)'}</Label>
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" autoComplete="new-password" />
      </div>
    </Modal>
  );
}
