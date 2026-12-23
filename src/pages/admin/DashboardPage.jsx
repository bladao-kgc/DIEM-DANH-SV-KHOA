import { useEffect, useState } from 'react';
import { Users, BookOpen, UserCog, CalendarDays, Loader2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/feedback';

export default function DashboardPage({ onNavigate }) {
  const [loading, setLoading] = useState(true);
  const [stat, setStat] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [{ classes }, { teachers }, me] = await Promise.all([
          api('/api/classes'), api('/api/admin/teachers').catch(() => ({ teachers: [] })), api('/api/me'),
        ]);
        setStat({
          classes: classes.length,
          students: classes.reduce((a, c) => a + (c.student_count || 0), 0),
          teachers: teachers.length,
          sessions: classes.reduce((a, c) => a + (c.session_count || 0), 0),
          rows: classes,
          role: me.user.role,
        });
      } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <div className="grid place-items-center py-24 text-gray-400"><Loader2 className="animate-spin" /></div>;
  const s = stat || { classes: 0, students: 0, teachers: 0, sessions: 0, rows: [] };

  return (
    <>
      <PageHeader title="Tổng quan" subtitle="Bức tranh chuyên cần của khoa trong học kỳ hiện tại" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KPICard icon={BookOpen} label="Lớp học" value={s.classes} tone="green" />
        <KPICard icon={Users} label="Sinh viên" value={s.students} tone="green" />
        <KPICard icon={UserCog} label="Giáo viên" value={s.teachers} tone="blue" />
        <KPICard icon={CalendarDays} label="Buổi đã điểm danh" value={s.sessions} tone="amber" />
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="border-b border-gray-100 px-4 py-3 sm:px-5"><h3 className="text-sm font-bold text-gray-900">Các lớp đang giảng dạy</h3></div>
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[540px] text-sm">
            <thead><tr className="bg-green-50 text-xs font-semibold text-green-800">
              <th className="px-4 py-2.5 text-left">Lớp</th>
              <th className="px-3 py-2.5 text-left">Môn học</th>
              <th className="px-3 py-2.5 text-center">Sinh viên</th>
              <th className="px-3 py-2.5 text-center">Buổi</th>
              <th className="px-3 py-2.5 text-left">Giáo viên</th>
            </tr></thead>
            <tbody>
              {s.rows.map((c) => (
                <tr key={c.id} className="border-t border-gray-100">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-gray-900">{c.name}</div>
                    <div className="text-[11px] text-green-600 font-bold">{c.id}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-gray-500">{c.subject}</td>
                  <td className="px-3 py-2.5 text-center tabular">{c.student_count}</td>
                  <td className="px-3 py-2.5 text-center tabular">{c.session_count}</td>
                  <td className="px-3 py-2.5 text-xs">{c.teacher || <Badge variant="warn">Chưa phân công</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function KPICard({ icon: Icon, label, value, tone }) {
  const map = { green: 'bg-green-100 text-green-700', blue: 'bg-sky-100 text-sky-700', amber: 'bg-amber-100 text-amber-700' };
  return (
    <Card className="flex items-center gap-2.5 px-3.5 py-3.5 sm:gap-3 sm:px-5 sm:py-4">
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl sm:size-11 ${map[tone]}`}><Icon className="size-4 sm:size-5" /></span>
      <div className="min-w-0">
        <div className="text-xl font-extrabold tabular text-gray-900 sm:text-2xl">{value}</div>
        <div className="truncate text-[11px] font-semibold text-gray-500 sm:text-xs">{label}</div>
      </div>
    </Card>
  );
}
