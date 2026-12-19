interface AvatarProps {
  name: string;
  tone?: 'cyan' | 'yellow';
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
};

export function Avatar({ name, tone = 'cyan', size = 'md' }: AvatarProps) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={`rounded-full flex items-center justify-center font-display font-bold shrink-0 ${
        tone === 'yellow' ? 'clay-yellow' : 'clay-cyan'
      } ${SIZE_MAP[size]}`}
      aria-label={name}
    >
      {initials || 'JR'}
    </div>
  );
}
