import React from 'react';

export type ChipTone = 'cyan' | 'yellow' | 'success' | 'danger' | 'neutral';

interface ChipProps {
  tone?: ChipTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<ChipTone, string> = {
  cyan: 'bg-[#CEF3F8] text-[#06323F]',
  yellow: 'bg-[#FFE9A8] text-[#06323F]',
  success: 'bg-[#D9F7EE] text-[#0B5D47]',
  danger: 'bg-[#FDE8EA] text-[#9F1D2E]',
  neutral: 'bg-[#E8F8FB] text-[#3F6B78]',
};

export function Chip({ tone = 'cyan', icon, children, className = '' }: ChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
