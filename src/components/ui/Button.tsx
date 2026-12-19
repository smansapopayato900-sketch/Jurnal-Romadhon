import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'yellow' | 'cyan' | 'surface' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  yellow:
    'clay-yellow text-[#06323F] font-bold hover:brightness-[1.03] active:scale-[0.98]',
  cyan:
    'clay-cyan text-[#06323F] font-bold hover:brightness-[1.03] active:scale-[0.98]',
  surface:
    'clay text-[#0A3D4D] font-bold hover:bg-[#E8F8FB] active:scale-[0.98]',
  ghost:
    'bg-transparent text-[#0A3D4D] font-semibold hover:bg-[#E8F8FB]/80 active:scale-[0.98]',
  danger:
    'bg-[#FDE8EA] text-[#9F1D2E] font-bold clay-sm hover:brightness-[0.98] active:scale-[0.98]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-4 py-2 text-sm rounded-[18px]',
  md: 'min-h-[46px] px-6 py-2.5 text-sm rounded-[20px]',
  lg: 'min-h-[52px] px-7 py-3 text-base rounded-[24px]',
};

export function Button({
  variant = 'yellow',
  size = 'md',
  loading = false,
  leftIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-transform duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
    </button>
  );
}
