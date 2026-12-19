import { Profile, UserRole } from '../../types';
import { AuthService, DemoAccountInfo, LoginInput } from '../contracts';
import { getMockDb } from './mockDb';

const SESSION_KEY = 'jurnal_ramadhan_mock_session_v1';

export const mockAuthService: AuthService = {
  toEmail(identifier: string, role: UserRole): string {
    const clean = identifier.trim().toLowerCase();
    if (role === 'siswa') {
      return clean.includes('@') ? clean : `${clean}@siswa.local`;
    }
    return clean.includes('@') ? clean : `${clean}@sekolah.local`;
  },

  async login(input: LoginInput): Promise<Profile> {
    const db = getMockDb();
    const idClean = input.identifier.trim().toLowerCase();

    const matched = db.profiles.find((p) => {
      if (p.role !== input.role || !p.is_active) return false;
      if (input.role === 'siswa') {
        return (p.nis ?? '').toLowerCase() === idClean || `${p.nis}@siswa.local` === idClean;
      }
      const uname = (p.username ?? '').toLowerCase();
      return uname === idClean || `${uname}@sekolah.local` === idClean;
    });

    if (!matched) {
      throw new Error(
        input.role === 'siswa'
          ? 'NIS tidak ditemukan atau akun belum aktif.'
          : 'Username atau NIP tidak ditemukan.'
      );
    }

    const savedPassword = db.mock_passwords?.[matched.id];
    if (savedPassword) {
      if (input.password !== savedPassword) {
        throw new Error('Kata sandi tidak sesuai dengan kata sandi terbaru.');
      }
    } else if (input.password.trim().length < 4) {
      throw new Error('Kata sandi minimal 4 karakter.');
    }

    try {
      const storage = input.remember ? localStorage : sessionStorage;
      storage.setItem(SESSION_KEY, matched.id);
      if (input.remember) {
        sessionStorage.removeItem(SESSION_KEY);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Abaikan error storage
    }

    return matched;
  },

  async logout(): Promise<void> {
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Abaikan
    }
  },

  async getCurrentUser(): Promise<Profile | null> {
    let userId: string | null = null;
    try {
      userId = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
    } catch {
      userId = null;
    }
    if (!userId) return null;
    const db = getMockDb();
    return db.profiles.find((p) => p.id === userId && p.is_active) ?? null;
  },

  getDemoAccounts(): DemoAccountInfo[] {
    return [
      {
        role: 'siswa',
        label: 'Siswa Contoh',
        identifier: '2026001',
        password: 'ramadhan1448',
        name: 'Ahmad Fauzan (XI IPA 1)',
      },
      {
        role: 'wali',
        label: 'Wali Perwalian',
        identifier: 'ust.ridwan',
        password: 'ramadhan1448',
        name: 'Ust. Ridwan Kamil, S.Pd.I',
      },
      {
        role: 'admin',
        label: 'Admin Sekolah',
        identifier: 'admin.sekolah',
        password: 'ramadhan1448',
        name: 'Hendra Wijaya, M.Pd',
      },
    ];
  },
};
