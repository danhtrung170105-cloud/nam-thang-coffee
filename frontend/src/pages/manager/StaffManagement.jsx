import { useEffect, useState } from 'react';
import { AlertTriangle, AtSign, Eye, History, LockKeyhole, Mail, Plus, ShieldCheck, Trash2, UserRound, Users, X } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime, ROLE_LABEL } from '../../lib/format';
import { MANAGER_NAV } from './nav';
import './staff-management.css';

const ROLES = ['BARISTA', 'CASHIER', 'MANAGER'];
const emptyForm = { fullName: '', username: '', email: '', password: '', role: 'CASHIER' };

export default function StaffManagement() {
  const [staff, setStaff] = useState(null);
  const [audit, setAudit] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [memberToDelete, setMemberToDelete] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { push } = useToast();
  const { user } = useAuth();

  const load = () => {
    api.get('/users/staff').then(setStaff).catch(() => setStaff([]));
    api.get('/users/staff/audit').then(setAudit).catch(() => setAudit([]));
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
    try {
      await api.patch(`/users/${u.id}/active`, null, { active: !u.active });
      setSelectedMember((current) => current && String(current.id) === String(u.id) ? { ...current, active: !u.active } : current);
      push(u.active
        ? `${u.fullName} đã bị khóa và sẽ tự đăng xuất khỏi hệ thống.`
        : `${u.fullName} đã được mở lại tài khoản.`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể thay đổi trạng thái tài khoản.', 'error');
    }
  };

  const changeRole = async (u, role) => {
    if (role === u.role) return;
    try {
      await api.patch(`/users/${u.id}/role`, null, { role });
      setSelectedMember((current) => current && String(current.id) === String(u.id) ? { ...current, role } : current);
      push(`Đã đổi vai trò của ${u.fullName}`, 'success');
      load();
    } catch (err) {
      push(err.message || 'Không thể đổi vai trò', 'error');
    }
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
          <p>Tạo và quản lý tài khoản pha chế, thu ngân kiêm phục vụ, quản lý.</p>
        </div>
        <div className="staff-count"><b>{staff.length}</b><span>tài khoản nhân sự</span></div>
      </div>

      <section className="staff-create-card">
        <div className="staff-create-heading"><span className="staff-create-icon"><Plus size={18} /></span><div><h2>Thêm nhân sự</h2><p>Tạo tài khoản và phân quyền truy cập cho thành viên mới.</p></div></div>
        <div className="staff-create-fields">
          <label><span>Họ và tên</span><div><UserRound size={16} /><input placeholder="Ví dụ: Nguyễn Minh Anh" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />{form.fullName && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, fullName: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div></label>
          <label><span>Tên đăng nhập</span><div><AtSign size={16} /><input placeholder="minh_anh" value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} />{form.username && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, username: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div></label>
          <label><span>Email công việc</span><div><Mail size={16} /><input type="email" placeholder="minhanh@namthang.local" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />{form.email && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, email: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div></label>
          <label><span>Mật khẩu tạm thời</span><div><LockKeyhole size={16} /><input type="password" placeholder="Tối thiểu 6 ký tự" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />{form.password && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((f) => ({ ...f, password: '' }))} aria-label="Xóa mật khẩu" tabIndex={-1}>
    <X size={13} />
  </button>
)}</div></label>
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
        <div className="staff-list-columns" aria-hidden="true">
          <span>NHÂN SỰ</span><span>TÊN ĐĂNG NHẬP</span><span>VAI TRÒ</span><span>TRẠNG THÁI</span><span>QUẢN LÝ</span>
        </div>
        {staff.map((u) => (
          <div className="staff-member" key={u.id}>
            <div className="staff-avatar">{u.fullName?.trim().split(/\s+/).slice(-2).map((name) => name[0]).join('').toUpperCase()}</div>
            <div className="staff-member-main">
              <b>{u.fullName}</b>
              <small><Mail size={13} /> {u.email}</small>
            </div>
            <span className="staff-username">@{u.username || 'chưa-cập-nhật'}</span>
            <span className="staff-role">{ROLE_LABEL[u.role]}</span>
            {String(u.id) === String(user?.id)
              ? <><span className="staff-status is-current">Tài khoản hiện tại</span><span aria-hidden="true" /></>
              : <><button className={`staff-status ${u.active ? 'is-active' : 'is-inactive'}`} onClick={() => toggleActive(u)}>{u.active ? 'Đang hoạt động' : 'Đã khoá'}</button><div className="staff-member-actions"><button className="staff-detail-button" onClick={() => setSelectedMember(u)}><Eye size={15} /> Chi tiết</button><button className="staff-delete-button" onClick={() => setMemberToDelete(u)} aria-label={`Xoá ${u.fullName}`} title="Xoá tài khoản"><Trash2 size={16} /></button></div></>}
          </div>
        ))}
      </section>
      {selectedMember && <div className="staff-detail-overlay" role="presentation" onMouseDown={() => setSelectedMember(null)}><section className="staff-detail-card" role="dialog" aria-modal="true" aria-labelledby="staff-detail-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="staff-detail-heading"><div><span className="staff-create-icon"><ShieldCheck size={18} /></span><div><h2 id="staff-detail-title">Hồ sơ quản trị: {selectedMember.fullName}</h2><p>@{selectedMember.username || 'chưa-cập-nhật'} · tạo lúc {selectedMember.createdAt ? formatDateTime(selectedMember.createdAt) : 'chưa có dữ liệu cũ'}</p></div></div><button className="staff-detail-close" onClick={() => setSelectedMember(null)} aria-label="Đóng chi tiết"><X size={17} /></button></div>
        <div className="staff-detail-controls"><label>Vai trò<select value={selectedMember.role} disabled={String(selectedMember.id) === String(user?.id)} onChange={(e) => changeRole(selectedMember, e.target.value)}>{ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}</select></label><div><span>Trạng thái truy cập</span><b className={selectedMember.active ? 'status-copy active' : 'status-copy inactive'}>{selectedMember.active ? 'Đang hoạt động' : 'Đã khoá'}</b></div>{String(selectedMember.id) !== String(user?.id) && <button className="staff-detail-status-action" onClick={() => toggleActive(selectedMember)}>{selectedMember.active ? 'Khoá tài khoản' : 'Mở lại tài khoản'}</button>}</div>
        <div className="staff-audit-heading"><History size={17} /><div><h3>Lịch sử quản trị</h3><p>Nhật ký tạo mới, đổi quyền, khóa/mở và xoá tài khoản.</p></div></div>
        <div className="staff-audit-list">{audit.filter((log) => String(log.targetUserId) === String(selectedMember.id)).length === 0 ? <p className="empty">Chưa có thao tác nào được ghi nhận cho tài khoản này. Nhật ký bắt đầu ghi từ thời điểm hệ thống được cập nhật.</p> : audit.filter((log) => String(log.targetUserId) === String(selectedMember.id)).map((log) => <div className="staff-audit-row" key={log.id}><div><b>{log.detail}</b><small>Thực hiện bởi {log.actorName || 'Hệ thống'}</small></div><time>{formatDateTime(log.createdAt)}</time></div>)}</div>
      </section></div>}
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
