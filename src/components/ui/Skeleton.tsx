interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = 'h-6 w-full' }: SkeletonProps) {
  return (
    <div
      className={`animate-pulse rounded-[16px] bg-[#CEF3F8]/80 ${className}`}
      aria-hidden="true"
    />
  );
}
