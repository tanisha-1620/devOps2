import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';

const STATUS_MAP = {
  Critical: { cls: 'badge-critical', Icon: ShieldAlert },
  Rejected: { cls: 'badge-critical', Icon: XCircle },
  Ineligible: { cls: 'badge-critical', Icon: XCircle },
  Warning: { cls: 'badge-warning', Icon: AlertTriangle },
  Urgent: { cls: 'badge-warning', Icon: AlertTriangle },
  Pending: { cls: 'badge-warning', Icon: Clock },
  Optimal: { cls: 'badge-optimal', Icon: CheckCircle2 },
  Fulfilled: { cls: 'badge-optimal', Icon: CheckCircle2 },
  Eligible: { cls: 'badge-optimal', Icon: CheckCircle2 },
  Active: { cls: 'badge-optimal', Icon: CheckCircle2 },
  Approved: { cls: 'badge-info', Icon: CheckCircle2 },
  Upcoming: { cls: 'badge-info', Icon: Clock },
  Routine: { cls: 'badge-neutral', Icon: Clock },
  Completed: { cls: 'badge-neutral', Icon: CheckCircle2 },
};

export default function StatusBadge({ label }) {
  const entry = STATUS_MAP[label] || { cls: 'badge-neutral', Icon: Clock };
  const { cls, Icon } = entry;
  return (
    <span className={`badge ${cls}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
