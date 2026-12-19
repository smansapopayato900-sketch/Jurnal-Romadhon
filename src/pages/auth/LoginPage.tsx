import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  LogIn,
  Mic,
  Moon,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { PWAInstallButton } from '../../components/ui/PWAControls';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { env } from '../../lib/env';
import { authService } from '../../services';
import { UserRole } from '../../types';

const ROLE_TABS: Array<{ id: UserRole; label: string }> = [
  { id: 'siswa', label: 'Siswa' },
  { id: 'wali', label: 'Wali' },
  { id: 'admin', label: 'Admin' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('siswa');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  const demoAccounts = authService.getDemoAccounts();

  const redirectForRole = (userRole: UserRole) => {
    if (userRole === 'siswa') navigate('/siswa', { replace: true });
    else if (userRole === 'wali') navigate('/wali', { replace: true });
    else navigate('/admin', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim() || !password) {
      setErrorMsg('Harap isi identitas dan kata sandi terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await login({
        identifier,
        password,
        role,
        remember,
      });
      showToast({
        variant: 'success',
        title: `Selamat datang, ${profile.full_name}`,
      });
      redirectForRole(profile.role);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke akun.';
      setErrorMsg(msg);
      showToast({ variant: 'error', title: 'Gagal masuk', description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickFill = (acc: (typeof demoAccounts)[number]) => {
    setRole(acc.role);
    setIdentifier(acc.identifier);
    setPassword(acc.password);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen bg-[#DDF4F8] flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Panel Kiri Cyan (padat di mobile, penuh di desktop) */}
        <Card
          tone="cyan"
          padding="lg"
          className="lg:col-span-6 flex flex-col justify-between gap-6 relative overflow-hidden"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-[18px] clay-yellow flex items-center justify-center shrink-0">
                <Moon className="w-7 h-7 text-[#06323F]" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-xl font-bold text-[#06323F] leading-tight">
                  Jurnal Ramadhan
                </p>
                <p className="text-xs font-bold text-[#06323F]">{env.schoolName}</p>
              </div>
            </div>
            <PWAInstallButton compact />
          </div>

          <div className="py-2 lg:py-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold text-[#06323F] leading-[1.12] [text-wrap:balance]">
              Ibadah harian, tercatat rapi.
            </h1>
            <p className="mt-3 text-sm sm:text-base font-semibold text-[#06323F] max-w-md">
              Catat sholat berjamaah, tilawah Al-Qur’an, setoran hafalan, dan puasa Ramadhan langsung dari genggaman.
            </p>
          </div>

          {/* Tiga kartu mengambang (disembunyikan di layar ekstra kecil agar login tetap ringkas) */}
          <div className="hidden sm:grid grid-cols-3 gap-3">
            <div className="clay rounded-[24px] p-4 flex flex-col gap-1.5">
              <div className="w-9 h-9 rounded-[12px] clay-yellow flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
              </div>
              <p className="text-xs font-bold text-[#3F6B78] mt-1">Sholat hari ini</p>
              <p className="font-display text-lg font-bold text-[#0A3D4D] tabular-nums">
                5 dari 5
              </p>
            </div>

            <div className="clay rounded-[24px] p-4 flex flex-col gap-1.5">
              <div className="w-9 h-9 rounded-[12px] bg-[#CEF3F8] flex items-center justify-center">
                <Flame className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
              </div>
              <p className="text-xs font-bold text-[#3F6B78] mt-1">Streak aktif</p>
              <p className="font-display text-lg font-bold text-[#0A3D4D] tabular-nums">
                12 hari
              </p>
            </div>

            <div className="clay rounded-[24px] p-4 flex flex-col gap-1.5">
              <div className="w-9 h-9 rounded-[12px] bg-[#FFE9A8] flex items-center justify-center">
                <Mic className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
              </div>
              <p className="text-xs font-bold text-[#3F6B78] mt-1">Setoran hafalan</p>
              <p className="font-display text-lg font-bold text-[#0A3D4D]">Lancar</p>
            </div>
          </div>
        </Card>

        {/* Panel Kanan Form Login */}
        <Card tone="surface" padding="lg" className="lg:col-span-6 flex flex-col justify-between gap-6">
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Chip tone="yellow" icon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}>
                Ramadhan 1448 H
              </Chip>
              <span className="text-xs font-bold text-[#3F6B78]">
                Mode: {env.dataMode === 'supabase' ? 'Terhubung Server' : 'Simulasi Lokal (Mock)'}
              </span>
            </div>

            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D4D]">
                Masuk ke akun
              </h2>
              <p className="text-sm font-semibold text-[#3F6B78] mt-1">
                Pilih peran Anda lalu masukkan identitas sekolah.
              </p>
            </div>

            {/* Segmented Control Peran */}
            <div
              className="grid grid-cols-3 gap-1.5 p-1.5 rounded-[22px] clay-in"
              role="tablist"
              aria-label="Pilih peran akun"
            >
              {ROLE_TABS.map((tab) => {
                const active = role === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setRole(tab.id);
                      setErrorMsg(null);
                    }}
                    className={`min-h-[44px] rounded-[18px] text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'clay-cyan text-[#06323F]'
                        : 'text-[#3F6B78] hover:text-[#0A3D4D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <Input
              label={role === 'siswa' ? 'Nomor Induk Siswa (NIS)' : 'Username atau NIP'}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={role === 'siswa' ? 'Contoh: 2026001' : 'Contoh: ust.ridwan'}
              autoComplete="username"
              required
            />

            <Input
              label="Kata Sandi"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              autoComplete="current-password"
              required
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="min-h-[44px] min-w-[44px] rounded-[14px] flex items-center justify-center text-[#3F6B78] hover:text-[#0A3D4D] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            <div className="flex items-center justify-between gap-2 text-sm">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[44px]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-5 h-5 rounded accent-[#29CFE0] cursor-pointer"
                />
                <span className="font-bold text-[#0A3D4D]">Ingat saya</span>
              </label>

              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="font-bold text-[#0A3D4D] hover:underline cursor-pointer min-h-[44px] px-1"
              >
                Lupa kata sandi?
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-[18px] bg-[#FDE8EA] text-[#9F1D2E] px-4 py-3 text-xs font-bold"
              >
                {errorMsg}
              </div>
            )}

            <Button
              type="submit"
              variant="yellow"
              size="lg"
              loading={submitting}
              className="w-full"
              leftIcon={<LogIn className="w-5 h-5" aria-hidden="true" />}
            >
              Masuk
            </Button>

            <p className="text-center text-xs font-bold text-[#3F6B78]">
              Belum punya akun? Hubungi admin sekolah.
            </p>
          </form>

          {/* Akun contoh untuk mode mock */}
          {demoAccounts.length > 0 && (
            <div className="pt-4 border-t border-[#0A3D4D]/10 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#3F6B78]">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>Isi otomatis akun contoh (Mode Mock):</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => handleQuickFill(acc)}
                    className="min-h-[44px] px-3 py-2 rounded-[16px] bg-[#E8F8FB] hover:bg-[#CEF3F8] text-left transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-extrabold text-[#0A3D4D]">{acc.label}</p>
                    <p className="text-[11px] font-semibold text-[#3F6B78] truncate">{acc.name}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Bantuan Reset Kata Sandi"
      >
        <p className="text-sm text-[#0A3D4D] leading-relaxed">
          Demi keamanan akun siswa dan wali, pengaturan ulang kata sandi dilakukan langsung oleh
          <strong> Admin Sekolah</strong> atau wali kelas Anda. Silakan hubungi operator sekolah
          dengan menyebutkan nama lengkap serta NIS/NIP Anda.
        </p>
        <div className="mt-5 flex justify-end">
          <Button variant="cyan" onClick={() => setForgotOpen(false)}>
            Tutup
          </Button>
        </div>
      </Modal>
    </div>
  );
}
