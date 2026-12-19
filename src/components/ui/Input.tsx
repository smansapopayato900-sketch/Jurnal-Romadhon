import React, { useId } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  rightElement?: React.ReactNode;
}

export function Input({
  label,
  error,
  hint,
  rightElement,
  id,
  className = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <label htmlFor={inputId} className="text-sm font-bold text-[#0A3D4D] px-1">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={inputId}
          className={`w-full min-h-[46px] px-4 py-2.5 rounded-[18px] clay-in text-[#0A3D4D] placeholder-[#3F6B78] font-semibold text-sm transition-shadow ${
            rightElement ? 'pr-12' : ''
          } ${error ? 'ring-2 ring-[#9F1D2E]' : ''} ${className}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...rest}
        />
        {rightElement && <div className="absolute right-1.5 flex items-center">{rightElement}</div>}
      </div>
      {error && (
        <p id={errorId} className="text-xs font-bold text-[#9F1D2E] px-1">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={hintId} className="text-xs text-[#3F6B78] px-1">
          {hint}
        </p>
      )}
    </div>
  );
}
