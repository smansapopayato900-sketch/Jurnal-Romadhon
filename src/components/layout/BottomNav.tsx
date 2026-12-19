import { NavLink } from 'react-router-dom';
import { NavItemConfig } from './Sidebar';

interface BottomNavProps {
  items: NavItemConfig[];
}

export function BottomNav({ items }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigasi bawah"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F4FDFE]/95 backdrop-blur-md border-t border-[#0A3D4D]/10 px-2 pt-1.5 pb-safe shadow-[0_-8px_24px_rgba(14,143,166,0.12)]"
    >
      <div
        className="grid items-center max-w-xl mx-auto gap-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `min-h-[46px] py-1.5 px-1 rounded-[18px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-all ${
                isActive ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78] hover:text-[#0A3D4D]'
              }`
            }
          >
            <span className="relative" aria-hidden="true">
              {item.icon}
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FFC93C] text-[#06323F] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              )}
            </span>
            <span className="truncate max-w-full">{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
