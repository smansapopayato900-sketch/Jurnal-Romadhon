import React from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Home,
  Megaphone,
  Mic,
  Settings,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useStudentReminders } from '../../hooks/useStudentReminders';
import { OfflineIndicator, PWAInstallBanner } from '../ui/PWAControls';
import { BottomNav } from './BottomNav';
import { NavItemConfig, Sidebar } from './Sidebar';

interface AppShellProps {
  children: React.ReactNode;
  pendingReviewCount?: number;
}

export function AppShell({ children, pendingReviewCount = 0 }: AppShellProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useStudentReminders(user?.id, user?.role);

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    navigate('/masuk', { replace: true });
  };

  let navItems: NavItemConfig[] = [];
  let infoTitle: string | undefined;
  let infoBody: string | undefined;

  if (user.role === 'siswa') {
    navItems = [
      { to: '/siswa', label: 'Beranda', icon: <Home className="w-5 h-5" />, end: true },
      { to: '/siswa/lapor', label: 'Lapor', icon: <CheckSquare className="w-5 h-5" /> },
      { to: '/siswa/tilawah', label: 'Tilawah', icon: <BookOpen className="w-5 h-5" /> },
      { to: '/siswa/progres', label: 'Progres', icon: <TrendingUp className="w-5 h-5" /> },
      { to: '/siswa/profil', label: 'Profil', icon: <User className="w-5 h-5" /> },
      { to: '/siswa/hafalan', label: 'Hafalan', icon: <Mic className="w-5 h-5" /> },
    ];
    infoTitle = 'Tips Hemat Kuota';
    infoBody = 'Foto wajib untuk setiap sholat berjamaah di masjid dan otomatis dikecilkan sekitar 40 KB.';
  } else if (user.role === 'wali') {
    navItems = [
      { to: '/wali', label: 'Beranda', icon: <Home className="w-5 h-5" />, end: true },
      {
        to: '/wali/antrean',
        label: 'Antrean Verifikasi',
        icon: <ClipboardList className="w-5 h-5" />,
        badge: pendingReviewCount,
      },
      { to: '/wali/siswa', label: 'Siswa Binaan', icon: <Users className="w-5 h-5" /> },
      { to: '/wali/hafalan', label: 'Setoran Hafalan', icon: <Mic className="w-5 h-5" /> },
      { to: '/wali/rekap', label: 'Rekap dan Laporan', icon: <BookOpen className="w-5 h-5" /> },
      { to: '/wali/pengumuman', label: 'Pengumuman', icon: <Megaphone className="w-5 h-5" /> },
      { to: '/wali/pengaturan', label: 'Pengaturan', icon: <Settings className="w-5 h-5" /> },
    ];
    infoTitle = 'Pengingat Harian';
    infoBody = 'Foto & audio bukti otomatis dihapus setelah Anda menyetujui agar penyimpanan hemat.';
  } else {
    navItems = [
      { to: '/admin', label: 'Beranda', icon: <Home className="w-5 h-5" />, end: true },
      { to: '/admin/pengguna', label: 'Pengguna', icon: <Users className="w-5 h-5" /> },
      { to: '/admin/kelas', label: 'Kelas & Musim', icon: <CalendarDays className="w-5 h-5" /> },
      { to: '/admin/rekap', label: 'Rekap Sekolah', icon: <FileSpreadsheet className="w-5 h-5" /> },
      { to: '/admin/ekspor', label: 'Ekspor Data', icon: <Download className="w-5 h-5" /> },
      { to: '/admin/pengumuman', label: 'Pengumuman', icon: <Megaphone className="w-5 h-5" /> },
      { to: '/admin/pengaturan', label: 'Pengaturan', icon: <Settings className="w-5 h-5" /> },
    ];
    infoTitle = 'Ekspor Mingguan';
    infoBody = 'Jadwal ekspor otomatis dicatat setiap pekan dalam format ZIP berisi CSV.';
  }

  const mobileNav = navItems.slice(0, 5);

  return (
    <div className="min-h-screen flex bg-[#DDF4F8] text-[#0A3D4D]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-[16px] focus:clay-yellow focus:text-sm focus:font-extrabold focus:text-[#06323F]"
      >
        Lompati ke konten utama
      </a>

      <Sidebar
        user={user}
        navItems={navItems}
        infoTitle={infoTitle}
        infoBody={infoBody}
        onLogout={() => void handleLogout()}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-24 lg:pb-10 max-w-[1440px] mx-auto w-full focus:outline-none"
      >
        <PWAInstallBanner />
        {children}
      </main>

      <BottomNav items={mobileNav} />
      <OfflineIndicator />
    </div>
  );
}
