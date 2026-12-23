import { cn } from '@/lib/utils';
import { badgeVariants, cardClass } from './styles';

export const Card = ({ className, ...p }) => <div className={cn(cardClass, className)} {...p} />;
export const CardHeader = ({ className, ...p }) => (
  <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4', className)} {...p} />
);
export const CardTitle = ({ className, ...p }) => <h3 className={cn('text-base font-bold text-gray-900', className)} {...p} />;
export const CardDescription = ({ className, ...p }) => <p className={cn('text-xs text-gray-500', className)} {...p} />;
export const CardContent = ({ className, ...p }) => <div className={cn('p-5', className)} {...p} />;
export const CardFooter = ({ className, ...p }) => <div className={cn('flex items-center gap-2 border-t border-gray-100 px-5 py-3', className)} {...p} />;

export const Badge = ({ className, variant, ...p }) => (
  <span className={cn(badgeVariants({ variant }), className)} {...p} />
);

/** Nhãn nhỏ dạng "chip" có chấm màu */
export const ToneText = ({ tone = 'ok', className, ...p }) => (
  <span className={cn(
    tone === 'ok' && 'text-green-700 font-semibold',
    tone === 'warn' && 'text-amber-700 font-semibold',
    tone === 'bad' && 'text-red-600 font-semibold',
    className,
  )} {...p} />
);
