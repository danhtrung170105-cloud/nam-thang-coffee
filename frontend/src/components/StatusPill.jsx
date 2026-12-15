import { STATUS_LABEL } from '../lib/format';
import { useLanguage } from '../lib/useLanguage';

const EN_STATUS_LABEL = {
  CREATED: 'Awaiting confirmation', CONFIRMED: 'Confirmed', PREPARING: 'Preparing',
  READY: 'Ready', SERVED: 'Served', COMPLETED: 'Completed', CANCELLED: 'Cancelled',
};

export default function StatusPill({ status }) {
  const english = useLanguage() === 'en';
  return <span className={`status-pill ${status}`}>{(english ? EN_STATUS_LABEL : STATUS_LABEL)[status] || status}</span>;
}
