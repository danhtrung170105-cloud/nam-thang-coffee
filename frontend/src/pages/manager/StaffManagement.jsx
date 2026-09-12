import { useEffect, useState } from 'react';
import { AlertTriangle, AtSign, LockKeyhole, Mail, Plus, Trash2, UserRound, Users, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../lib/format';
import { MANAGER_NAV } from './nav';
import './staff-management.css';

const ROLES = ['STAFF', 'BARISTA', 'CASHIER', 'MANAGER'];
const emptyForm = { fullName: '', username: '', email: '', password: '', role: 'STAFF' };

export default function StaffManagement() {
  const [staff, setStaff] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [memberToDelete, setMemberToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { push } = useToast();
  const { user } = useAuth();

  const load = () => {
    api.get('/users/staff').then(setStaff).catch(() => setStaff([]));
  };

  useEffect(load, []);

  const create = async () => {
    if (!form.fullName.trim() || !form.username.trim() || !form.email.trim() || !form.password.trim()) return;
    try {
      await api.post('/users/staff', form);
      setForm(emptyForm);
      push('Đã tạo tài khoản nhân sự', 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể tạo tài khoản', 'error');
    }
  };

  const toggleActive = async (u) => {
    await api.patch(`/users/${u.id}/active`, null, { active: !u.active });
    load();
  };

  const deleteMember = async () => {
    if (!memberToDelete || deleting) return;
    setDeleting(true);
    try {
      await api.del(`/users/${memberToDelete.id}`);
      push(`Đã xoá tài khoản ${memberToDelete.fullName}`, 'success');
      setMemberToDelete(null);
      load();
    } catch (err) {
      push(err.message || 'Không thể xoá tài khoản', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (staff === null) return <StaffShell navItems={MANAGER_NAV}><Loading /></StaffShell>;

  return (
    <StaffShell navItems={MANAGER_NAV}>
      <div className="work-top staff-page-heading">
        <div>
          <span className="staff-page-kicker">QUẢN LÝ ĐỘI NGŨ</span>
          <h1>Nhân sự</h1>
          <p>Tạo và quản lý tài khoản phục vụ, pha chế, thu ngân, quản lý.</p>
        </div>
        <div className="staff-count"><b>{staff.length}</b><span>tài khoản nhân sự</span></div>
      </div>

      <section className="staff-create-card">
        <div className="staff-create-heading"><span className="staff-create-icon"><Plus size={18} /></span><div><h2>Thêm nhân sự</h2><p>Tạo tài khoản và phân quyền truy cập cho thành viên mới.</p></div></div>
        <div className="staff-create-fields">
          <label><span>Họ và tên</span><div><UserRound size={16} /><input placeholder="Ví dụ: Nguyễn Minh Anh" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} /></div></label>
          <label><span>Tên đăng nhập</span><div><AtSign size={16} /><input placeholder="minh_anh" value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} /></div></label>
          <label><span>Email công việc</span><div><Mail size={16} /><input type="email" placeholder="minhanh@namthang.local" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></div></label>
          <label><span>Mật khẩu tạm thời</span><div><LockKeyhole size={16} /><input type="password" placeholder="Tối thiểu 6 ký tự" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} /></div></label>
          <label><span>Vai trò</span><select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select></label>
        </div>
        <button className="staff-create-submit" onClick={create}><Plus size={17} /> Tạo tài khoản nhân sự</button>
      </section>

      <div className="work-heading staff-list-heading"><div><Users size={19} /><span>Danh sách nhân sự</span></div><small>{staff.length} thành viên đang được quản lý</small></div>
      <section className="staff-list-card">
        {staff.map((u) => (
          <div className="staff-member" key={u.id}>
            <div className="staff-avatar">{u.fullName?.trim().split(/\s+/).slice(-2).map((name) => name[0]).join('').toUpperCase()}</div>
            <div className="staff-member-main">
              <b>{u.fullName}</b>
              <span>@{u.username || 'chưa-cập-nhật'}</span>
              <small><Mail size={13} /> {u.email}</small>
            </div>
            <span className="staff-role">{ROLE_LABEL[u.role]}</span>
            {String(u.id) === String(user?.id)
              ? <span className="staff-status is-current">Tài khoản hiện tại</span>
              : <div className="staff-member-actions"><button className={`staff-status ${u.active ? 'is-active' : 'is-inactive'}`} onClick={() => toggleActive(u)}>{u.active ? 'Đang hoạt động' : 'Đã khoá'}</button><button className="staff-delete-button" onClick={() => setMemberToDelete(u)} aria-label={`Xoá ${u.fullName}`} title="Xoá tài khoản"><Trash2 size={16} /></button></div>}
          </div>
        ))}
      </section>
      {memberToDelete && <div className="staff-delete-overlay" role="presentation" onMouseDown={() => !deleting && setMemberToDelete(null)}>
        <section className="staff-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-member-title" onMouseDown={(event) => event.stopPropagation()}>
          <button className="staff-delete-close" onClick={() => setMemberToDelete(null)} disabled={deleting} aria-label="Đóng"><X size={17} /></button>
          <span className="staff-delete-icon"><AlertTriangle size={22} /></span>
          <h2 id="delete-member-title">Xoá tài khoản nhân sự?</h2>
          <p>Bạn sắp xoá <b>{memberToDelete.fullName}</b> (@{memberToDelete.username || memberToDelete.email}). Thao tác này không thể hoàn tác.</p>
          <div className="staff-delete-dialog-actions"><button onClick={() => setMemberToDelete(null)} disabled={deleting}>Huỷ</button><button className="danger" onClick={deleteMember} disabled={deleting}>{deleting ? 'Đang xoá...' : 'Xoá tài khoản'}</button></div>
        </section>
      </div>}
    </StaffShell>
  );
}
