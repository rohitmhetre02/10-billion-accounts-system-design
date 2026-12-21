import { AtSign, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import InputField from '../common/InputField';
import LoadingSpinner from '../common/LoadingSpinner';
import AvailabilityStatus from '../common/AvailabilityStatus';
import {
  AVAILABILITY_STATUS,
  USERNAME_EXAMPLES,
} from '../../utils/constants';

function getBorderClass(status) {
  switch (status) {
    case AVAILABILITY_STATUS.AVAILABLE:
      return 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/20';
    case AVAILABILITY_STATUS.TAKEN:
      return 'border-red-400 focus:border-red-500 focus:ring-red-500/20';
    case AVAILABILITY_STATUS.INVALID:
    case AVAILABILITY_STATUS.ERROR:
      return 'border-orange-400 focus:border-orange-500 focus:ring-orange-500/20';
    default:
      return 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20';
  }
}

export default function UsernameChecker({
  value,
  onChange,
  status,
  message,
  onRetry,
  disabled = false,
}) {
  const renderRightIcon = () => {
    switch (status) {
      case AVAILABILITY_STATUS.CHECKING:
        return <LoadingSpinner className="h-4 w-4 text-indigo-600" />;
      case AVAILABILITY_STATUS.AVAILABLE:
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
      case AVAILABILITY_STATUS.TAKEN:
        return <XCircle className="h-4 w-4 text-red-500" />;
      case AVAILABILITY_STATUS.INVALID:
      case AVAILABILITY_STATUS.ERROR:
        return <AlertTriangle className="h-4 w-4 text-orange-500" />;
      default:
        return null;
    }
  };

  return (
    <InputField
      id="username"
      name="username"
      label="Username"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Enter username"
      maxLength={30}
      autoComplete="username"
      disabled={disabled}
      required
      leftIcon={AtSign}
      rightElement={renderRightIcon()}
      borderClass={getBorderClass(status)}
      inputClassName="font-mono text-[13px]"
      helperContent={
        <div className="space-y-1.5">
          <AvailabilityStatus
            status={status}
            message={message}
            onRetry={onRetry}
          />
          {status === AVAILABILITY_STATUS.IDLE && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-slate-500">
              <span>Examples:</span>
              {USERNAME_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => onChange(example)}
                  className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {example}
                </button>
              ))}
            </div>
          )}
        </div>
      }
    />
  );
}
