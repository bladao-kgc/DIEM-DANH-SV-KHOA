import { useState } from 'react';
import { ArrowLeft, Users, CalendarDays, AlertTriangle, Loader2, GraduationCap, ClipboardCheck, Award, UserCog } from 'lucide-react';
import { useClassData } from './useClassData';
import { PageHeader } from '@/components/AppShell';
import { Tabs, EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/card';
import AttendanceTab from './AttendanceTab';
import ConductTab from './ConductTab';
import ExamsTab from './ExamsTab';
import AccountsTab from './AccountsTab';

export default function ClassDetailPage({ classId, onBack }) {
  const { data, loading, error, reload } = useClassData(classId);
  const [tab, setTab] = useState('attendance');

  if (loading) return <div className="grid place-items-center py-24 text-gray-400"><Loader2 className="animate-spin" /></div>;
  if (error) return <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>;
  if (!data) return null;

  const c = data.class;
  const risky = data.students.filter((s) => (data.stats[s.id]?.absentPercent ?? 0) >= data.maxPct).length;

  return (
    <div>
      <button onClick={onBack} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-green-700">
        <ArrowLeft className="size-4" /> Danh sách lớp
      </button>

      <PageHeader title={`${c.id} · ${c.name}`}
        subtitle={`${c.subject || ''} · ${c.semester || ''} · ${c.schedule || ''}`}
        actions={
          <div className="flex gap-2">
            <MiniStat icon={Users} label="Sinh viên" value={data.students.length} />
            <MiniStat icon={CalendarDays} label="Buổi học" value={data.sessions.length} />
            <MiniStat icon={AlertTriangle} label="Vượt phép" value={risky} tone={risky ? 'bad' : 'ok'} />
          </div>
        } />

      <Tabs value={tab} onChange={setTab} className="mb-4"
        items={[
          { value: 'attendance', label: 'Điểm danh', icon: ClipboardCheck, badge: data.sessions.length },
          { value: 'conduct', label: 'Điểm tác phong', icon: AlertTriangle },
          { value: 'exams', label: 'Điểm kiểm tra', icon: Award, badge: data.exams.length },
          { value: 'accounts', label: 'Tài khoản SV', icon: UserCog },
        ]} />

      {tab === 'attendance' && <AttendanceTab data={data} reload={reload} />}
      {tab === 'conduct' && <ConductTab data={data} reload={reload} />}
      {tab === 'exams' && <ExamsTab data={data} reload={reload} />}
      {tab === 'accounts' && <AccountsTab data={data} reload={reload} />}
    </div>
  );
}

const MiniStat = ({ icon: Icon, label, value, tone }) => (
  <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-1.5">
    <Icon className={`size-4 ${tone === 'bad' ? 'text-red-500' : 'text-green-600'}`} />
    <div className="leading-tight">
      <div className={`text-sm font-extrabold tabular ${tone === 'bad' ? 'text-red-600' : 'text-gray-900'}`}>{value}</div>
      <div className="text-[10px] text-gray-500">{label}</div>
    </div>
  </div>
);
