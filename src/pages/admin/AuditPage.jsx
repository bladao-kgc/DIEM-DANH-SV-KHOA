import { useEffect, useMemo, useState } from 'react';import { Loader2, History } from 'lucide-react';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/AppShell';
import { Card, Badge } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';

const ACTION_LABEL = {
  login: 'Đăng nhập', logout: 'Đăng xuất', change_password: 'Đổi mật khẩu',
  create_teacher: 'Tạo giáo viên', update_teacher: 'Sửa giáo viên', delete_teacher: 'Xoá giáo viên',
  assign_teacher: 'Phân công giáo viên', update_settings: 'Cập nhật cấu hình', seed: 'Nạp dữ liệu mẫu',
  create_session: 'Thêm buổi học', delete_session: 'Xoá buổi học', bulk_attendance: 'Điểm danh hàng loạt',
  add_deduction: 'Ghi vi phạm', bulk_deduction: 'Ghi vi phạm hàng loạt', delete_deduction: 'Xoá vi phạm',
  create_exam: 'Thêm đầu điểm', delete_exam: 'Xoá đầu điểm', save_scores: 'Lưu điểm kiểm tra',
  create_student_accounts: 'Cấp tài khoản SV', reset_student_password: 'Đặt lại MK sinh viên',
  student_status: 'Khoá/mở SV', add_student: 'Thêm sinh viên', remove_student: 'Xoá SV khỏi lớp',
  create_class: 'Tạo lớp học', update_class: 'Sửa lớp học', delete_class: 'Xoá lớp học',
  import_students: 'Nhập danh sách từ file', update_account: 'Sửa tài khoản', delete_account: 'Xoá tài khoản',
  bulk_create_sessions: 'Tạo buổi định kỳ', backup: 'Sao lưu CSDL', auto_backup: 'Tự động sao lưu',
  restore_backup: 'Khôi phục CSDL', lock_default_admin: 'Khoá admin mặc định', reset_admin: 'Khôi phục admin',
};

export default function AuditPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api('/api/admin/audit').then((r) => setRows(r.rows)).finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PageHeader title="Nhật ký hoạt động" subtitle="Lịch sử thao tác trên hệ thống (300 mục gần nhất)" />
      <Card className="overflow-hidden">
        {loading ? <div className="grid place-items-center py-16 text-gray-400"><Loader2 className="animate-spin" /></div>
          : rows.length === 0 ? <EmptyState icon={History} title="Chưa có hoạt động" />
            : (
              <div className="scrollbar-thin max-h-[70vh] overflow-auto">
                <table className="w-full min-w-[580px] text-sm">
                  <thead className="sticky top-0"><tr className="bg-green-50 text-xs font-semibold text-green-800">
                    <th className="px-4 py-2.5 text-left">Thời gian</th>
                    <th className="px-3 py-2.5 text-left">Người dùng</th>
                    <th className="px-3 py-2.5 text-left">Hành động</th>
                    <th className="px-3 py-2.5 text-left">Đối tượng</th>
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-t border-gray-100">
                        <td className="px-4 py-2.5 whitespace-nowrap tabular text-xs text-gray-500">{r.created_at}</td>
                        <td className="px-3 py-2.5 text-xs">{r.full_name || <span className="text-gray-400">Hệ thống</span>}</td>
                        <td className="px-3 py-2.5"><Badge variant="gray">{ACTION_LABEL[r.action] || r.action}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-gray-500">{r.target || '—'}{r.detail ? ` · ${r.detail}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      </Card>
    </>
  );
}
