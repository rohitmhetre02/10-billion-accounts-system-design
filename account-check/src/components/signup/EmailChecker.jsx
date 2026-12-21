import { Mail, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import InputField from '../common/InputField';
import LoadingSpinner from '../common/LoadingSpinner';
import AvailabilityStatus from '../common/AvailabilityStatus';
import { AVAILABILITY_STATUS } from '../../utils/constants';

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

export default function EmailChecker({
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
      id="email"
      name="email"
      type="email"
      label="Email Address"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Enter email address"
      maxLength={254}
      autoComplete="email"
      disabled={disabled}
      required
      leftIcon={Mail}
      rightElement={renderRightIcon()}
      borderClass={getBorderClass(status)}
      helperContent={
        <AvailabilityStatus status={status} message={message} onRetry={onRetry} />
      }
    />
  );
}
