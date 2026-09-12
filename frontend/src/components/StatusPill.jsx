import { STATUS_LABEL } from '../lib/format';

export default function StatusPill({ status }) {
  return <span className={`status-pill ${status}`}>{STATUS_LABEL[status] || status}</span>;
}
