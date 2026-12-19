import React from 'react';

export type CardTone = 'surface' | 'cyan' | 'yellow' | 'softYellow';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  padding?: 'sm' | 'md' | 'lg';
}

const TONE_CLASSES: Record<CardTone, string> = {
  surface: 'clay bg-[#F4FDFE] text-[#0A3D4D]',
  cyan: 'clay-cyan text-[#06323F]',
  yellow: 'clay-yellow text-[#06323F]',
  softYellow: 'clay bg-[#FFE9A8] text-[#06323F]',
};

const PAD_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'p-4 rounded-[26px]',
  md: 'p-4 sm:p-6 rounded-[32px]',
  lg: 'p-5 sm:p-7 md:p-8 rounded-[36px]',
};

export function Card({
  tone = 'surface',
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div className={`${TONE_CLASSES[tone]} ${PAD_CLASSES[padding]} ${className}`} {...rest}>
      {children}
    </div>
  );
}
