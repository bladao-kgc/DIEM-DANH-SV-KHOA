import { useEffect, useState } from 'react';
import {
  GraduationCap, LayoutDashboard, BookOpen, UserCog, Settings, History,
  LogOut, Menu, X, ChevronDown, KeyRound, Users,
} from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/feedback';
import { Input, Field } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/feedback';

const NAV = {
  teacher: [
    { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'classes', label: 'Quản lý lớp học', icon: BookOpen },
  ],
  admin: [
    { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'classes', label: 'Quản lý lớp học', icon: BookOpen },
    { key: 'accounts', label: 'Quản lý tài khoản', icon: Users },
    { key: 'teachers', label: 'Giáo viên & Phân quyền', icon: UserCog },
    { key: 'settings', label: 'Cấu hình hệ thống', icon: Settings },
    { key: 'audit', label: 'Nhật ký hoạt động', icon: History },
  ],
  student: [
    { key: 'student', label: 'Quá trình học tập', icon: GraduationCap },
  ],
};

export default function AppShell({ page, onNavigate, children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const items = NAV[user.role] || [];
  const roleLabel = { teacher: 'Giáo viên', admin: 'Quản trị', student: 'Sinh viên' }[user.role];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[250px_1fr]">
      {open && <div className="fixed inset-0 z-30 bg-gray-900/35 lg:hidden" onClick={() => setOpen(false)} />}

      <aside className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-gray-200 bg-white p-3 transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      )}>
        <div className="flex items-center gap-2.5 px-2 pb-4 pt-1">
          <span className="grid size-10 place-items-center rounded-xl bg-green-600 text-white shadow-sm"><GraduationCap className="size-5" /></span>
          <div className="leading-tight">
            <b className="text-sm text-gray-900">Khoa Cơ khí</b>
            <span className="block text-[11px] text-gray-500">Điểm danh & Chấm điểm</span>
          </div>
          <button className="ml-auto rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 lg:hidden" onClick={() => setOpen(false)} aria-label="Đóng menu">
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {items.map((it) => {
            const on = page.split('/')[0] === it.key || (it.key === 'classes' && page.startsWith('class/'));
            const Icon = it.icon;
            return (
              <button key={it.key} onClick={() => { onNavigate(it.key); setOpen(false); }}
                aria-current={on ? 'page' : undefined}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                  on ? 'bg-green-600 text-white shadow-sm' : 'text-gray-700 hover:bg-green-50 hover:text-green-800')}>
                <Icon className="size-[18px] shrink-0" />{it.label}
              </button>
            );
          })}
        </nav>

        <div className="relative mt-auto border-t border-gray-100 pt-2">
          <button onClick={() => setMenu((v) => !v)} aria-expanded={menu}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-green-50">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-800">{initials(user.full_name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-gray-900">{user.full_name}</span>
              <span className="block text-[11px] text-gray-500">{roleLabel}</span>
            </span>
            <ChevronDown className={cn('size-4 text-gray-400 transition-transform', menu && 'rotate-180')} />
          </button>
          {menu && (
            <div className="absolute bottom-full left-0 mb-1 w-full animate-fade overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
              <button onClick={() => { setPwOpen(true); setMenu(false); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-green-50">
                <KeyRound className="size-4" /> Đổi mật khẩu
              </button>
              <button onClick={() => { setMenu(false); logout(); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50">
                <LogOut className="size-4" /> Đăng xuất
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-gray-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-gray-600 hover:bg-green-50" aria-label="Mở menu">
            <Menu className="size-5" />
          </button>
          <span className="font-bold text-gray-900">Khoa Cơ khí</span>
          <span className="ml-auto grid size-8 place-items-center rounded-full bg-green-100 text-[11px] font-bold text-green-800">{initials(user.full_name)}</span>
        </header>

        <main className="mx-auto w-full max-w-[1500px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">{children}</main>
      </div>

      <ChangePassword open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-gray-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

function ChangePassword({ open, onClose }) {
  const toast = useToast();
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { old_password: oldPw, new_password: newPw } });
      toast('Đã đổi mật khẩu thành công');
      setOldPw(''); setNewPw(''); onClose();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Đổi mật khẩu" width="sm"
      footer={<>
        <Button variant="outline" onClick={onClose}>Huỷ</Button>
        <Button onClick={save} disabled={busy || !oldPw || newPw.length < 6}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu'}</Button>
      </>}>
      <Field label="Mật khẩu hiện tại" required>
        <Input type="password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} autoComplete="current-password" />
      </Field>
      <Field label="Mật khẩu mới (≥ 6 ký tự)" required>
        <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
      </Field>
    </Modal>
  );
}
