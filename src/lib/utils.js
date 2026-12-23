import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Ghép class Tailwind có xử lý xung đột (chuẩn shadcn/ui) */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/** Định dạng số ngày -> vi-VN */
export function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function weekday(iso) {
  if (!iso) return '';
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return days[new Date(iso + 'T00:00:00').getDay()];
}

export function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function initials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}

/** Trả về mức màu theo điểm: đỏ < 5, vàng 5–6.5, xanh >= 6.5 */
export function gradeTone(score) {
  if (score == null || score === '') return 'text-gray-400';
  const n = Number(score);
  if (n < 5) return 'text-red-600';
  if (n < 6.5) return 'text-amber-600';
  return 'text-green-700';
}

export function gradeBadge(score) {
  if (score == null) return 'gray';
  const n = Number(score);
  if (n < 5) return 'bad';
  if (n < 6.5) return 'warn';
  return 'ok';
}
