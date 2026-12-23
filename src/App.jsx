import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import AppShell from '@/components/AppShell';
import Login from '@/pages/Login';
import ClassesPage from '@/pages/ClassesPage';
import ClassDetailPage from '@/pages/class/ClassDetailPage';
import StudentPage from '@/pages/StudentPage';
import DashboardPage from '@/pages/admin/DashboardPage';
import TeachersPage from '@/pages/admin/TeachersPage';
import AccountsPageAdmin from '@/pages/admin/AccountsPage';
import SettingsPage from '@/pages/admin/SettingsPage';
import AuditPage from '@/pages/admin/AuditPage';

/** Đọc route đơn giản từ URL hash: #classes, #class/OT3301, #teachers ... */
function useHashRoute() {
  const [route, setRoute] = useState(window.location.hash.replace(/^#\/?/, '') || '');
  useEffect(() => {
    const onHash = () => setRoute(window.location.hash.replace(/^#\/?/, ''));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = (r) => { window.location.hash = `#/${r}`; };
  return [route, navigate];
}

export default function App() {
  const { user } = useAuth();
  const [route, navigate] = useHashRoute();

  if (!user) return <Login />;

  // Sinh viên chỉ có 1 màn hình
  if (user.role === 'student') {
    return <AppShell page="student" onNavigate={() => { }}><StudentPage /></AppShell>;
  }

  const openClass = (id) => navigate(`class/${id}`);
  const [seg, param] = route.split('/');

  let content;
  if (seg === 'class' && param) content = <ClassDetailPage classId={param} onBack={() => navigate('classes')} />;
  else if (seg === 'classes') content = <ClassesPage onOpenClass={openClass} />;
  else if (seg === 'teachers' && user.role === 'admin') content = <TeachersPage />;
  else if (seg === 'accounts' && user.role === 'admin') content = <AccountsPageAdmin />;
  else if (seg === 'settings' && user.role === 'admin') content = <SettingsPage />;
  else if (seg === 'audit' && user.role === 'admin') content = <AuditPage />;
  else content = <DashboardPage user={user} />;

  return <AppShell page={seg || 'dashboard'} onNavigate={navigate}>{content}</AppShell>;
}
