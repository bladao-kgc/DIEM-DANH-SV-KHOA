import { useEffect, useState } from 'react';
import {
  GraduationCap, LayoutDashboard, BookOpen, Settings, History,
  LogOut, Menu, X, ChevronDown, KeyRound, Users, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/feedback';
import { Input, Field } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/feedback';
import CheckinReminderBar from '@/components/CheckinReminderBar';

const NAV = {
  teacher: [
    { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'classes', label: 'Quản lý lớp học', icon: BookOpen },
  ],
  admin: [
    { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'classes', label: 'Quản lý lớp học', icon: BookOpen },
    { key: 'accounts', label: 'Quản lý tài khoản', icon: Users },
    { key: 'settings', label: 'Cấu hình hệ thống', icon: Settings },
    { key: 'audit', label: 'Nhật ký hoạt động', icon: History },
  ],
  student: [
    { key: 'student', label: 'Quá trình học tập', icon: GraduationCap },
  ],
};

const SIDEBAR_KEY = 'khdd_sidebar_collapsed';

export default function AppShell({ page, onNavigate, children }) {
  const { user, logout, branding } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
  });
  const items = NAV[user.role] || [];
  const roleLabel = { teacher: 'Giáo viên', admin: 'Quản trị', student: 'Sinh viên' }[user.role];

  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      try { localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0'); } catch { /* bỏ qua */ }
      return next;
    });
    setMenu(false);
  }

  return (
    <div className={cn(
      'min-h-dvh transition-[grid-template-columns] duration-200',
      collapsed ? 'lg:grid lg:grid-cols-[76px_1fr]' : 'lg:grid lg:grid-cols-[260px_1fr]',
    )}>
      {open && <div className="fixed inset-0 z-30 bg-gray-900/35 lg:hidden" onClick={() => setOpen(false)} />}

      <aside className={cn(
        'fixed inset-y-0 left-0 z-40 flex max-w-[85vw] flex-col border-r border-gray-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-all duration-200 lg:sticky lg:top-0 lg:h-dvh lg:max-w-none lg:translate-x-0',
        collapsed ? 'w-[260px] lg:w-[76px] lg:px-2' : 'w-[260px]',
        open ? 'translate-x-0' : '-translate-x-full',
      )}>
        <div className={cn(
          'flex items-center gap-2.5 pb-4 pt-1',
          collapsed ? 'px-2 lg:flex-col lg:justify-center lg:gap-2 lg:px-0' : 'px-2',
        )}>
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-green-600 text-white shadow-sm"
            title={branding?.department_name || 'Khoa Cơ khí - Xây dựng'}
          >
            <GraduationCap className="size-5" />
          </span>
          <div className={cn('min-w-0 flex-1 leading-tight', collapsed && 'lg:hidden')}>
            <b className="block truncate text-sm text-gray-900">{branding?.department_name || 'Khoa Cơ khí - Xây dựng'}</b>
            <span className="block truncate text-[11px] text-gray-500">{branding?.app_name || 'Theo dõi điểm danh và chuyên cần của sinh viên'}</span>
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            className="hidden shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-green-50 hover:text-green-700 lg:grid lg:place-items-center"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
          <button className="ml-auto rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 lg:hidden" onClick={() => setOpen(false)} aria-label="Đóng menu">
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {items.map((it) => {
            const on = page.split('/')[0] === it.key || (it.key === 'classes' && page.startsWith('class/'));
            const Icon = it.icon;
            return (
              <button
                key={it.key}
                onClick={() => { onNavigate(it.key); setOpen(false); }}
                aria-current={on ? 'page' : undefined}
                title={collapsed ? it.label : undefined}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                  collapsed && 'lg:justify-center lg:px-0',
                  on ? 'bg-green-600 text-white shadow-sm' : 'text-gray-700 hover:bg-green-50 hover:text-green-800',
                )}
              >
                <Icon className="size-[18px] shrink-0" />
                <span className={cn('truncate', collapsed && 'lg:hidden')}>{it.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="relative mt-auto border-t border-gray-100 pt-2">
          <button
            onClick={() => setMenu((v) => !v)}
            aria-expanded={menu}
            title={collapsed ? `${user.full_name} (${roleLabel})` : undefined}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-green-50',
              collapsed && 'lg:justify-center lg:px-0',
            )}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-800">{initials(user.full_name)}</span>
            <span className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
              <span className="block truncate text-sm font-semibold text-gray-900">{user.full_name}</span>
              <span className="block text-[11px] text-gray-500">{roleLabel}</span>
            </span>
            <ChevronDown className={cn('size-4 text-gray-400 transition-transform', menu && 'rotate-180', collapsed && 'lg:hidden')} />
          </button>
          {menu && (
            <div className={cn(
              'absolute bottom-full left-0 mb-1 animate-fade overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg',
              collapsed ? 'w-full lg:bottom-0 lg:left-full lg:mb-0 lg:ml-2 lg:w-48' : 'w-full',
            )}>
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

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-2.5 border-b border-gray-200 bg-white/95 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] shadow-xs backdrop-blur sm:px-4 lg:hidden">
          <button onClick={() => setOpen(true)} className="grid size-10 shrink-0 place-items-center rounded-lg text-gray-600 hover:bg-green-50" aria-label="Mở menu">
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-bold text-gray-900">{branding?.department_name || 'Khoa Cơ khí - Xây dựng'}</span>
            <span className="block truncate text-[11px] text-gray-500">{branding?.school_name || 'Trường Cao đẳng An Giang'}</span>
          </div>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-100 text-[11px] font-bold text-green-800">{initials(user.full_name)}</span>
        </header>

        <main className="mx-auto w-full max-w-[1500px] flex-1 px-3 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-7">
          {(user.role === 'teacher' || user.role === 'admin') && (
            <CheckinReminderBar onOpenClass={(id) => onNavigate(`class/${id}`)} />
          )}
          {children}
        </main>

        <footer className="border-t border-gray-100 px-4 py-4 text-center text-xs font-semibold tracking-wide text-gray-500 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-4 sm:px-6 sm:text-sm lg:px-8">
          <span className="hidden sm:block" aria-hidden="true" />
          <span>KHOA CƠ KHÍ - XÂY DỰNG THUỘC TRƯỜNG CAO ĐẲNG AN GIANG</span>
          <span className="mt-1 block text-xs font-medium text-gray-400 sm:mt-0 sm:justify-self-end sm:text-right">
            Phiên bản 2026
          </span>
        </footer>
      </div>

      <ChangePassword open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-lg font-extrabold tracking-tight text-gray-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">{subtitle}</p>}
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
