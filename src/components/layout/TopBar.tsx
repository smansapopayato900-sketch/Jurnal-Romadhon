import { Bell, LogOut, Moon, Search } from 'lucide-react';
import { PWAInstallButton } from '../ui/PWAControls';

interface TopBarProps {
  greeting: string;
  subtitle?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  notificationCount?: number;
  onNotificationClick?: () => void;
  onLogout?: () => void;
}

export function TopBar({
  greeting,
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Cari nama siswa atau kelas...',
  notificationCount = 0,
  onNotificationClick,
  onLogout,
}: TopBarProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2">
      <div className="flex items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="lg:hidden w-10 h-10 rounded-[14px] clay-yellow flex items-center justify-center shrink-0">
            <Moon className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D4D] truncate">
              {greeting}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm font-semibold text-[#3F6B78] truncate">{subtitle}</p>
            )}
          </div>
        </div>
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar"
            className="lg:hidden min-h-[44px] min-w-[44px] rounded-[16px] clay flex items-center justify-center text-[#0A3D4D] cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap min-w-0 sm:shrink-0">
        {onSearchChange && (
          <div className="relative flex-1 min-w-[180px] sm:w-64">
            <Search
              className="w-4 h-4 text-[#3F6B78] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-[18px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>
        )}

        <PWAInstallButton compact />

        {onNotificationClick && (
          <button
            type="button"
            onClick={onNotificationClick}
            aria-label="Notifikasi"
            className="relative min-h-[44px] min-w-[44px] rounded-[18px] clay flex items-center justify-center text-[#0A3D4D] hover:bg-[#E8F8FB] transition-colors cursor-pointer shrink-0"
          >
            <Bell className="w-5 h-5" />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full clay-yellow text-[#06323F] text-[11px] font-extrabold flex items-center justify-center tabular-nums">
                {notificationCount}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
