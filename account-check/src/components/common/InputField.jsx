import { forwardRef } from 'react';

const InputField = forwardRef(function InputField(
  {
    id,
    name,
    label,
    type = 'text',
    value,
    onChange,
    onBlur,
    placeholder,
    autoComplete,
    maxLength,
    disabled = false,
    required = false,
    leftIcon: LeftIcon,
    rightElement,
    borderClass = 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20',
    error,
    helperContent,
    inputClassName = '',
  },
  ref
) {
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id || name}
          className="mb-1.5 flex items-center justify-between text-sm font-medium text-slate-700"
        >
          <span>
            {label}
            {required && <span className="ml-0.5 text-red-500">*</span>}
          </span>
        </label>
      )}
      <div className="relative flex items-center">
        {LeftIcon && (
          <div className="pointer-events-none absolute left-3 flex items-center text-slate-400">
            <LeftIcon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
        <input
          ref={ref}
          id={id || name}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={maxLength}
          disabled={disabled}
          required={required}
          className={`block w-full rounded-lg border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
            LeftIcon ? 'pl-9' : 'pl-3.5'
          } ${rightElement ? 'pr-10' : 'pr-3.5'} ${borderClass} ${inputClassName}`}
        />
        {rightElement && (
          <div className="absolute right-3 flex items-center">{rightElement}</div>
        )}
      </div>
      {error && (
        <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
      {helperContent && <div className="mt-1.5">{helperContent}</div>}
    </div>
  );
});

export default InputField;
