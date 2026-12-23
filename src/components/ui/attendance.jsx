import { cn } from '@/lib/utils';

const STATES = [
  { key: 'present', label: 'Có mặt', short: 'C', title: 'Có mặt (đủ tiết)', cls: 'data-[on=true]:bg-green-600 data-[on=true]:text-white' },
  { key: 'V', label: 'Vắng', short: 'V', title: 'Vắng không phép (-1.0)', cls: 'data-[on=true]:bg-red-600 data-[on=true]:text-white' },
  { key: 'P', label: 'Có phép', short: 'P', title: 'Vắng có phép (-0.5)', cls: 'data-[on=true]:bg-amber-400 data-[on=true]:text-black' },
  { key: 'late', label: 'Trễ', short: 'T', title: 'Đi trễ', cls: 'data-[on=true]:bg-orange-500 data-[on=true]:text-white' },
  { key: 'exempt', label: 'Miễn', short: 'M', title: 'Miễn điểm danh', cls: 'data-[on=true]:bg-slate-600 data-[on=true]:text-white' },
];

export function AttendanceToggle({ value = 'present', onChange, disabled }) {
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-gray-200 bg-white" role="group" aria-label="Trạng thái điểm danh">
      {STATES.map((s) => {
        const on = value === s.key;
        return (
          <button key={s.key} type="button" disabled={disabled}
            data-on={on} title={s.title} aria-pressed={on}
            onClick={() => onChange?.(s.key)}
            className={cn(
              'h-7 min-w-8 border-r border-gray-200 px-1.5 text-xs font-bold tabular transition-colors last:border-r-0',
              'text-gray-500 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-500',
              'disabled:cursor-not-allowed disabled:opacity-60',
              s.cls,
            )}>
            {s.short}
          </button>
        );
      })}
    </div>
  );
}

export const STATE_LABEL = Object.fromEntries(STATES.map((s) => [s.key, s.label]));

export function statusBadgeTone(status) {
  if (status === 'V') return 'bad';
  if (status === 'P' || status === 'late') return 'warn';
  if (status === 'exempt') return 'gray';
  return 'ok';
}

/** Huy hiệu hiển thị trạng thái 1 buổi (chỉ đọc) */
export function StatusChip({ status, className }) {
  const map = {
    present: { label: 'Có mặt', cls: 'bg-green-50 text-green-700 ring-green-200', dot: 'bg-green-500' },
    V: { label: 'Vắng', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
    P: { label: 'Có phép', cls: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500' },
    late: { label: 'Trễ', cls: 'bg-orange-50 text-orange-700 ring-orange-200', dot: 'bg-orange-500' },
    exempt: { label: 'Miễn', cls: 'bg-slate-50 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
  }[status] || { label: status, cls: 'bg-gray-50 text-gray-600 ring-gray-200', dot: 'bg-gray-400' };
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', map.cls, className)}>
      <span className={cn('size-1.5 rounded-full', map.dot)} />{map.label}
    </span>
  );
}
