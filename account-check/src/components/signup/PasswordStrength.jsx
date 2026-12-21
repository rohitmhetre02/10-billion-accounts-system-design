import { Check, Circle } from 'lucide-react';
import { evaluatePasswordStrength } from '../../utils/validators';

export default function PasswordStrength({ password = '' }) {
  const { requirements, score, label, color, textColor, validationMessage } =
    evaluatePasswordStrength(password);

  return (
    <div className="space-y-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">Password strength</span>
        <span className={`font-semibold ${textColor}`}>
          {password ? label : 'Enter password'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              password && segment <= score ? color : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      {password.length >= 8 && validationMessage && (
        <p className="text-[11px] font-medium text-red-600" role="alert">
          {validationMessage}
        </p>
      )}

      <ul className="grid grid-cols-1 gap-1 pt-0.5 sm:grid-cols-2">
        {requirements.map((req) => (
          <li
            key={req.id}
            className={`flex items-center gap-1.5 text-[11px] ${
              req.met ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {req.met ? (
              <Check className="h-3 w-3 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-2.5 w-2.5 shrink-0 text-slate-300" />
            )}
            <span>{req.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
