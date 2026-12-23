import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ============ Modal (Radix-free, dựa trên dialog gốc) ============ */
const ModalCtx = createContext(null);

export function Modal({ open, onClose, title, description, children, footer, width = 'md', className }) {
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/45 p-2.5 backdrop-blur-[2px] sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={cn('animate-fade flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl', widths[width], className)}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Đóng"
            className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">{footer}</div>}
      </div>
    </div>
  );
}

/* ============ Toast ============ */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

let seq = 0;
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const toast = useCallback((message, kind = 'success') => {
    const id = ++seq;
    setItems((arr) => [...arr, { id, message, kind }]);
    setTimeout(() => setItems((arr) => arr.filter((t) => t.id !== id)), 3600);
  }, []);

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-[100] flex flex-col gap-2 sm:bottom-4 sm:left-auto sm:right-4 sm:w-[380px]" role="status" aria-live="polite">
        {items.map((t) => {
          const Icon = t.kind === 'error' ? XCircle : t.kind === 'warn' ? AlertTriangle : CheckCircle2;
          return (
            <div key={t.id} className={cn(
              'animate-fade flex items-start gap-2.5 rounded-xl border-l-4 bg-white px-4 py-3 shadow-lg',
              t.kind === 'error' ? 'border-red-500' : t.kind === 'warn' ? 'border-amber-500' : 'border-green-500',
            )}>
              <Icon className={cn('mt-0.5 size-4 shrink-0',
                t.kind === 'error' ? 'text-red-500' : t.kind === 'warn' ? 'text-amber-500' : 'text-green-600')} />
              <p className="text-sm text-gray-800">{t.message}</p>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

/* ============ Confirm dialog ============ */
export function ConfirmDialog({ open, title, message, confirmText = 'Xác nhận', danger, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width="sm"
      footer={
        <>
          <button onClick={onClose} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50">Huỷ</button>
          <button onClick={() => { onConfirm(); onClose(); }}
            className={cn('rounded-lg px-4 py-2 text-sm font-semibold text-white', danger ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700')}>
            {confirmText}
          </button>
        </>
      }>
      <p className="text-sm text-gray-600">{message}</p>
    </Modal>
  );
}

/* ============ Tabs ============ */
export function Tabs({ value, onChange, items, className }) {
  return (
    <div className={cn('no-scrollbar flex max-w-full flex-nowrap gap-1 overflow-x-auto border-b border-gray-200', className)} role="tablist">
      {items.map((t) => {
        const active = t.value === value;
        const Icon = t.icon;
        return (
          <button key={t.value} role="tab" aria-selected={active} onClick={() => onChange(t.value)}
            className={cn('-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm',
              active ? 'border-green-600 text-green-700' : 'border-transparent text-gray-500 hover:text-green-700')}>
            {Icon && <Icon className="size-4 shrink-0" />}
            <span>{t.label}</span>
            {t.badge != null && <span className="ml-0.5 rounded-full bg-gray-100 px-1.5 text-[11px] tabular text-gray-600">{t.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ============ Progress ============ */
export function ProgressBar({ value, tone, className }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-gray-100', className)}>
      <div className={cn('h-full rounded-full transition-all',
        tone === 'bad' ? 'bg-red-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-green-500')}
        style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ============ Empty ============ */
export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
      {Icon && <div className="grid size-12 place-items-center rounded-full bg-green-50 text-green-600"><Icon className="size-6" /></div>}
      <p className="text-sm font-semibold text-gray-700">{title}</p>
      {children && <div className="max-w-sm text-xs text-gray-500">{children}</div>}
    </div>
  );
}
