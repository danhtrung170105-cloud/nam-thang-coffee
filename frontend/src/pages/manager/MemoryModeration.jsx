import { useEffect, useState } from 'react';
import { Check, Clock3, Heart, RefreshCw, Trash2 } from 'lucide-react';
import StaffShell from '../../components/StaffShell';
import Loading from '../../components/Loading';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatDateTime } from '../../lib/format';
import { MANAGER_NAV } from './nav';
import './memory-moderation.css';

export default function MemoryModeration() {
  const { push } = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState('PENDING');
  const [memories, setMemories] = useState(null);
  const [workingId, setWorkingId] = useState(null);

  const load = () => {
    setMemories(null);
    api.get('/customer-memories/moderation', { status }).then(setMemories).catch((error) => {
      setMemories([]);
      push(error.message || 'Không thể tải danh sách kiểm duyệt', 'error');
    });
  };
  useEffect(load, [status]);

  const approve = async (memory) => {
    setWorkingId(memory.id);
    try {
      await api.post(`/customer-memories/${memory.id}/approve`);
      push(`Đã duyệt “${memory.title}”`, 'success');
      load();
    } catch (error) {
      push(error.message || 'Không thể duyệt kỷ niệm', 'error');
    } finally {
      setWorkingId(null);
    }
  };
  const remove = async (memory) => {
    if (!(await confirm({ message: `Xóa vĩnh viễn kỷ niệm “${memory.title}”?`, tone: 'danger', confirmLabel: 'Xóa vĩnh viễn' }))) return;
    setWorkingId(memory.id);
    try {
      await api.del(`/customer-memories/${memory.id}`);
      push('Đã xóa kỷ niệm', 'success');
      load();
    } catch (error) {
      push(error.message || 'Không thể xóa kỷ niệm', 'error');
    } finally {
      setWorkingId(null);
    }
  };

  return <StaffShell navItems={MANAGER_NAV}>
    <div className="work-top memory-moderation-heading">
      <div><span className="staff-page-kicker">KIỂM DUYỆT NỘI DUNG</span><h1>Kỷ niệm khách hàng</h1><p>Bài mới và mọi bài đã chỉnh sửa đều phải được duyệt trước khi xuất hiện công khai.</p></div>
      <button className="memory-refresh" onClick={load}><RefreshCw size={16} /> Làm mới</button>
    </div>
    <section className="memory-moderation-card">
      <div className="memory-moderation-tabs">
        <button className={status === 'PENDING' ? 'active' : ''} onClick={() => setStatus('PENDING')}><Clock3 size={16} /> Chờ duyệt</button>
        <button className={status === 'APPROVED' ? 'active' : ''} onClick={() => setStatus('APPROVED')}><Check size={16} /> Đã duyệt</button>
      </div>
      {memories === null ? <Loading /> : memories.length === 0 ? <p className="memory-moderation-empty">{status === 'PENDING' ? 'Không có bài nào đang chờ duyệt.' : 'Chưa có kỷ niệm nào đã duyệt.'}</p> : <div className="memory-moderation-list">
        {memories.map((memory) => <article key={memory.id} className={memory.imageUrl ? undefined : 'no-image'}>
          {memory.imageUrl && <img src={memory.imageUrl} alt="" />}
          <div className="memory-moderation-copy"><span>{status === 'PENDING' ? 'CHỜ DUYỆT' : 'ĐÃ CÔNG KHAI'}</span><h2>{memory.title}</h2><p className="memory-moderation-meta">{memory.authorName} · gửi lúc {formatDateTime(memory.updatedAt || memory.createdAt)} · <Heart size={13} /> {memory.likes || 0}</p><p>{memory.content}</p></div>
          <div className="memory-moderation-actions">
            {status === 'PENDING' && <button className="approve" disabled={workingId === memory.id} onClick={() => approve(memory)}><Check size={16} /> {workingId === memory.id ? 'Đang duyệt…' : 'Duyệt đăng'}</button>}
            <button className="delete" disabled={workingId === memory.id} onClick={() => remove(memory)}><Trash2 size={16} /> Xóa</button>
          </div>
        </article>)}
      </div>}
    </section>
  </StaffShell>;
}
