import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import InputField from '../common/InputField';

export default function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  placeholder = 'Enter password',
  autoComplete = 'new-password',
  disabled = false,
  required = true,
  error,
  helperContent,
  borderClass,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <InputField
      id={id}
      name={name}
      type={visible ? 'text' : 'password'}
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete={autoComplete}
      disabled={disabled}
      required={required}
      leftIcon={Lock}
      error={error}
      helperContent={helperContent}
      borderClass={borderClass}
      rightElement={
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          className="rounded p-0.5 text-slate-400 transition-colors hover:text-slate-600 focus:outline-none"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
}
