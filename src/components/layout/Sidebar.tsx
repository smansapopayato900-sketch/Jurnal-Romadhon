import React from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, Moon, Sparkles } from 'lucide-react';
import { Profile } from '../../types';
import { Avatar } from '../ui/Avatar';

export interface NavItemConfig {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  end?: boolean;
}

interface SidebarProps {
  user: Profile;
  navItems: NavItemConfig[];
  infoTitle?: string;
  infoBody?: string;
  onLogout: () => void;
}

export function Sidebar({ user, navItems, infoTitle, infoBody, onLogout }: SidebarProps) {
  return (
    <aside className="hidden lg:flex lg:flex-col w-[272px] shrink-0 p-4 gap-4 sticky top-0 h-screen">
      <div className="clay rounded-[34px] p-5 flex flex-col h-full justify-between gap-4">
        <div className="flex flex-col gap-5 overflow-y-auto pr-1">
          {/* Logo Bulan Sabit */}
          <div className="flex items-center gap-3 px-1">
            <div className="w-11 h-11 rounded-[16px] clay-yellow flex items-center justify-center shrink-0">
              <Moon className="w-6 h-6 text-[#06323F]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-bold text-[#0A3D4D] leading-tight truncate">
                Jurnal Ramadhan
              </p>
              <p className="text-xs font-semibold text-[#3F6B78] truncate">
                {user.role === 'wali'
                  ? 'Portal Wali Kelas'
                  : user.role === 'admin'
                    ? 'Portal Admin Sekolah'
                    : 'Portal Siswa'}
              </p>
            </div>
          </div>

          {/* Menu Navigasi */}
          <nav className="flex flex-col gap-1.5" aria-label="Navigasi utama">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[44px] px-4 py-2.5 rounded-[20px] flex items-center justify-between gap-3 text-sm font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'clay-cyan text-[#06323F]'
                      : 'text-[#3F6B78] hover:bg-[#E8F8FB] hover:text-[#0A3D4D]'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold clay-yellow text-[#06323F] tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Kartu info & profil */}
        <div className="flex flex-col gap-3 pt-2">
          {infoTitle && infoBody && (
            <div className="rounded-[24px] bg-[#FFE9A8] p-4 text-[#06323F] clay-sm">
              <div className="flex items-center gap-2 font-display text-sm font-bold">
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{infoTitle}</span>
              </div>
              <p className="text-xs font-semibold mt-1 leading-relaxed text-[#06323F]">{infoBody}</p>
            </div>
          )}

          <div className="rounded-[24px] bg-[#E8F8FB] p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={user.full_name} tone="cyan" size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0A3D4D] truncate">{user.full_name}</p>
                <p className="text-[11px] font-semibold text-[#3F6B78] truncate">
                  {user.class_name ?? user.username ?? user.nis ?? user.role}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="min-h-[44px] min-w-[44px] rounded-[14px] bg-[#F4FDFE] text-[#0A3D4D] flex items-center justify-center hover:bg-[#FDE8EA] hover:text-[#9F1D2E] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
