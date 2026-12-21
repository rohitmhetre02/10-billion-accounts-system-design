import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RotateCw,
  XCircle,
} from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';
import { AVAILABILITY_STATUS } from '../../utils/constants';

const STATUS_STYLES = {
  [AVAILABILITY_STATUS.IDLE]: {
    text: 'text-slate-500',
    icon: Info,
    iconColor: 'text-slate-400',
  },
  [AVAILABILITY_STATUS.INVALID]: {
    text: 'text-amber-700',
    icon: AlertTriangle,
    iconColor: 'text-amber-500',
  },
  [AVAILABILITY_STATUS.CHECKING]: {
    text: 'text-indigo-600',
    icon: null,
    iconColor: 'text-indigo-600',
  },
  [AVAILABILITY_STATUS.AVAILABLE]: {
    text: 'text-emerald-700 font-medium',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  [AVAILABILITY_STATUS.TAKEN]: {
    text: 'text-red-600 font-medium',
    icon: XCircle,
    iconColor: 'text-red-500',
  },
  [AVAILABILITY_STATUS.ERROR]: {
    text: 'text-orange-700 font-medium',
    icon: AlertTriangle,
    iconColor: 'text-orange-500',
  },
};

export default function AvailabilityStatus({ status, message, onRetry }) {
  const config = STATUS_STYLES[status] || STATUS_STYLES[AVAILABILITY_STATUS.IDLE];
  const Icon = config.icon;

  return (
    <div
      className={`flex items-start justify-between gap-2 text-xs leading-relaxed ${config.text}`}
      aria-live="polite"
    >
      <div className="flex items-start gap-1.5">
        {status === AVAILABILITY_STATUS.CHECKING ? (
          <LoadingSpinner className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
        ) : (
          Icon && (
            <Icon
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${config.iconColor}`}
              aria-hidden="true"
            />
          )
        )}
        <span>{message}</span>
      </div>

      {status === AVAILABILITY_STATUS.ERROR && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700 transition-colors hover:bg-orange-100"
        >
          <RotateCw className="h-3 w-3" />
          Retry
        </button>
      )}
    </div>
  );
}
