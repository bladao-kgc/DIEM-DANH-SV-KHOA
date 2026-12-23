import { cn } from '@/lib/utils';

export function Input({ className, ...p }) {
  return (
    <input
      className={cn(
        'flex h-10 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors',
        'placeholder:text-gray-400 focus-visible:outline-none focus-visible:border-green-500 focus-visible:ring-2 focus-visible:ring-green-100',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...p}
    />
  );
}

export function Textarea({ className, ...p }) {
  return (
    <textarea
      className={cn(
        'flex min-h-[76px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm',
        'placeholder:text-gray-400 focus-visible:outline-none focus-visible:border-green-500 focus-visible:ring-2 focus-visible:ring-green-100',
        className,
      )}
      {...p}
    />
  );
}

export function Select({ className, children, ...p }) {
  return (
    <select
      className={cn(
        'flex h-10 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors',
        'focus-visible:outline-none focus-visible:border-green-500 focus-visible:ring-2 focus-visible:ring-green-100',
        className,
      )}
      {...p}
    >
      {children}
    </select>
  );
}

export function Label({ className, children, required, ...p }) {
  return (
    <label className={cn('mb-1.5 block text-[13px] font-semibold text-gray-700', className)} {...p}>
      {children}{required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
  );
}

export function Field({ label, required, className, children }) {
  return (
    <div className={cn('mb-4', className)}>
      <Label required={required}>{label}</Label>
      {children}
    </div>
  );
}
