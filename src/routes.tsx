import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminClassesSeasonsPage } from './pages/admin/AdminClassesSeasonsPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminExportPage } from './pages/admin/AdminExportPage';
import { AdminRecapPage } from './pages/admin/AdminRecapPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { LoginPage } from './pages/auth/LoginPage';
import { SectionPlaceholderPage } from './pages/common/SectionPlaceholderPage';
import { StudentHomePage } from './pages/student/StudentHomePage';
import { StudentMemorizationPage } from './pages/student/StudentMemorizationPage';
import { StudentPrayersPage } from './pages/student/StudentPrayersPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentProgressPage } from './pages/student/StudentProgressPage';
import { StudentTilawahPage } from './pages/student/StudentTilawahPage';
import { WaliDashboardPage } from './pages/wali/WaliDashboardPage';
import { WaliQueuePage } from './pages/wali/WaliQueuePage';
import { WaliRecapPage } from './pages/wali/WaliRecapPage';
import { WaliStudentDetailPage } from './pages/wali/WaliStudentDetailPage';
import { WaliStudentsPage } from './pages/wali/WaliStudentsPage';
import { UserRole } from './types';

function RoleHomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#DDF4F8] flex items-center justify-center">
        <div className="clay rounded-[32px] px-8 py-6 font-display text-lg font-bold text-[#0A3D4D]">
          Memuat Jurnal Ramadhan...
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/masuk" replace />;
  if (user.role === 'siswa') return <Navigate to="/siswa" replace />;
  if (user.role === 'wali') return <Navigate to="/wali" replace />;
  return <Navigate to="/admin" replace />;
}

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#DDF4F8] flex items-center justify-center">
        <div className="clay rounded-[32px] px-8 py-6 font-display text-lg font-bold text-[#0A3D4D]">
          Memuat sesi...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/masuk" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <RoleHomeRedirect />;
  }

  return <>{children}</>;
}

export function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<RoleHomeRedirect />} />
      <Route path="/masuk" element={user ? <RoleHomeRedirect /> : <LoginPage />} />

      {/* Rute Siswa */}
      <Route
        path="/siswa"
        element={
          <ProtectedRoute allowedRoles={['siswa']}>
            <StudentHomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/siswa/lapor"
        element={
          <ProtectedRoute allowedRoles={['siswa']}>
            <StudentPrayersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/siswa/tilawah"
        element={
          <ProtectedRoute allowedRoles={['siswa']}>
            <StudentTilawahPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/siswa/hafalan"
        element={
          <ProtectedRoute allowedRoles={['siswa']}>
            <StudentMemorizationPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/siswa/progres"
        element={
          <ProtectedRoute allowedRoles={['siswa']}>
            <StudentProgressPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/siswa/profil"
        element={
          <ProtectedRoute allowedRoles={['siswa']}>
            <StudentProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Rute Wali */}
      <Route
        path="/wali"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <WaliDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/antrean"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <WaliQueuePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/siswa"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <WaliStudentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/siswa/:studentId"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <WaliStudentDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/hafalan"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <WaliQueuePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/rekap"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <WaliRecapPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/pengumuman"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <AdminAnnouncementsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wali/pengaturan"
        element={
          <ProtectedRoute allowedRoles={['wali']}>
            <SectionPlaceholderPage
              title="Pengaturan Wali"
              subtitle="Preferensi tampilan dan notifikasi perwalian"
              description="Pengaturan preferensi akun wali akan dilengkapi pada tahap lanjutan."
              backTo="/wali"
              backLabel="Kembali ke Dasbor Wali"
            />
          </ProtectedRoute>
        }
      />

      {/* Rute Admin */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/pengguna"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/kelas"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminClassesSeasonsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/rekap"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminRecapPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/ekspor"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminExportPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/pengumuman"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminAnnouncementsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/pengaturan"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminSettingsPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
