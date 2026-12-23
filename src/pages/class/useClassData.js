import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Tải chi tiết lớp + tiện ích cập nhật tối ưu (optimistic) */
export function useClassData(classId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setError('');
      const d = await api(`/api/classes/${classId}`);
      setData(d);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [classId]);

  useEffect(() => { setLoading(true); reload(); }, [reload]);

  return { data, loading, error, reload };
}

/** Sắp xếp buổi học */
export const sortSessions = (ss) => [...ss].sort((a, b) => (a.date + a.start_h).localeCompare(b.date + b.start_h));

/** Lấy trạng thái điểm danh cho ma trận */
export function buildAttendanceMap(records) {
  const map = new Map();
  for (const r of records) map.set(`${r.session_id}:${r.student_id}`, r);
  return map;
}

export function scoresMap(scores) {
  const map = new Map();
  for (const s of scores) map.set(`${s.exam_id}:${s.student_id}`, s);
  return map;
}
