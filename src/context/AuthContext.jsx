import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';

export const DEFAULT_BRANDING = {
  school_name: 'Trường Cao đẳng An Giang',
  department_name: 'Khoa Cơ khí - Xây dựng',
  app_name: 'Theo dõi điểm danh và chuyên cần của sinh viên',
  login_intro: 'Chào mừng quay trở lại! Hệ thống hỗ trợ quản lý buổi học, điểm danh, điểm tác phong và kết quả kiểm tra trực tuyến.',
};

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null });
  const [branding, setBranding] = useState(DEFAULT_BRANDING);

  const applyTitle = useCallback((b) => {
    if (b?.app_name && b?.department_name) {
      document.title = `${b.app_name} — ${b.department_name}`;
    }
  }, []);

  const refreshBranding = useCallback(async () => {
    try {
      const r = await api('/api/public/branding');
      if (r?.branding) {
        setBranding(r.branding);
        applyTitle(r.branding);
      }
    } catch {
      /* giữ mặc định */
    }
  }, [applyTitle]);

  const refresh = useCallback(async () => {
    try {
      const me = await api('/api/me');
      setState({ loading: false, user: me.user });
    } catch {
      setState({ loading: false, user: null });
    }
  }, []);

  useEffect(() => {
    refresh();
    refreshBranding();
  }, [refresh, refreshBranding]);

  const login = useCallback(async (username, password) => {
    const r = await api('/api/auth/login', { method: 'POST', body: { username, password } });
    setState({ loading: false, user: r.user });
    return r.user;
  }, []);

  const logout = useCallback(async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { }
    setState({ loading: false, user: null });
  }, []);

  return (
    <AuthCtx.Provider value={{ ...state, branding, refreshBranding, login, logout, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
}
