import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-6 rounded-[28px] bg-[#E8F8FB]">
      <div className="w-14 h-14 rounded-full bg-[#CEF3F8] text-[#0A3D4D] flex items-center justify-center mb-3 clay-sm">
        {icon}
      </div>
      <h3 className="font-display text-lg font-bold text-[#0A3D4D]">{title}</h3>
      <p className="text-sm text-[#3F6B78] max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
