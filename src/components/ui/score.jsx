import { cn } from '@/lib/utils';
import { gradeBadge, gradeTone } from '@/lib/utils';
import { Badge } from './card';

/** Ô điểm với màu theo mức (đỏ < 5 < vàng < 6.5 < xanh) */
export function ScoreCell({ score, max = 10, editable, onChange, className, size = 'md' }) {
  if (editable) {
    return (
      <input
        type="number" step="0.1" min="0" max={max}
        value={score ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="—"
        aria-label="Điểm"
        className={cn(
          'w-16 rounded-lg border border-gray-200 bg-white text-center font-semibold tabular shadow-sm',
          size === 'sm' ? 'h-8 text-xs' : 'h-9 text-sm',
          'placeholder:text-gray-300 focus-visible:border-green-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-100',
          score !== '' && score != null && 'border-green-300 bg-green-50/50',
          gradeTone(score),
          className,
        )}
      />
    );
  }
  if (score == null || score === '') return <span className="text-gray-300">—</span>;
  return (
    <Badge variant={gradeBadge(score)} className={cn('tabular', size === 'sm' && 'px-2 py-0 text-[11px]', className)}>
      {Number(score).toFixed(1)}
    </Badge>
  );
}

/** Thước đo tỷ lệ vắng */
export function AbsenceMeter({ percent = 0, limit = 20, size = 'md' }) {
  const ratio = limit ? (percent / limit) * 100 : 0;
  const tone = percent >= limit ? 'bad' : percent >= limit * 0.7 ? 'warn' : 'ok';
  return (
    <div className={cn('flex items-center gap-2', size === 'sm' && 'text-xs')}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100">
        <div className={cn('h-full rounded-full',
          tone === 'bad' ? 'bg-red-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-green-500')}
          style={{ width: `${Math.min(100, Math.max(2, ratio))}%` }} />
      </div>
      <span className={cn('tabular font-semibold',
        tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-700' : 'text-green-700')}>
        {percent}%
      </span>
    </div>
  );
}
