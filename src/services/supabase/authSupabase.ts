import { cachedRead } from '../../lib/offlineCache';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { translateSupabaseError } from '../../lib/supabaseErrors';
import { Profile, UserRole } from '../../types';
import { AuthService, DemoAccountInfo, LoginInput } from '../contracts';

const PROFILE_WITH_CLASS_COLUMNS =
  'id, role, full_name, nis, username, class_id, wali_id, is_active, created_at, classes(name)';

function mapProfile(row: Record<string, unknown>): Profile {
  return {
    id: row.id as string,
    role: row.role as UserRole,
    full_name: row.full_name as string,
    nis: (row.nis as string | null) ?? null,
    username: (row.username as string | null) ?? null,
    class_id: (row.class_id as string | null) ?? null,
    wali_id: (row.wali_id as string | null) ?? null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at as string,
    class_name: (row.classes as { name?: string } | null)?.name ?? undefined,
  };
}

export const supabaseAuthService: AuthService = {
  toEmail(identifier: string, role: UserRole): string {
    const clean = identifier.trim().toLowerCase();
    if (role === 'siswa') {
      return clean.includes('@') ? clean : `${clean}@siswa.local`;
    }
    return clean.includes('@') ? clean : `${clean}@sekolah.local`;
  },

  async login(input: LoginInput): Promise<Profile> {
    const supabase = getSupabaseClient();
    const email = this.toEmail(input.identifier, input.role);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });

    if (error || !data.user) {
      throw new Error(translateSupabaseError(error, 'Identitas atau kata sandi tidak sesuai.'));
    }

    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select(PROFILE_WITH_CLASS_COLUMNS)
      .eq('id', data.user.id)
      .single();

    if (profileErr || !profile) {
      await supabase.auth.signOut();
      throw new Error(translateSupabaseError(profileErr, 'Profil pengguna tidak ditemukan di sistem.'));
    }

    const typedProfile = mapProfile(profile as unknown as Record<string, unknown>);

    if (!typedProfile.is_active) {
      await supabase.auth.signOut();
      throw new Error('Akun dinonaktifkan. Hubungi admin sekolah.');
    }

    if (typedProfile.role !== input.role) {
      await supabase.auth.signOut();
      throw new Error('Peran akun tidak cocok dengan tab yang dipilih.');
    }

    return typedProfile;
  },

  async logout(): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal keluar dari sesi akun.'));
    }
  },

  async getCurrentUser(): Promise<Profile | null> {
    const supabase = getSupabaseClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) return null;

    let profile: unknown;
    try {
      profile = await cachedRead(`profile_${session.user.id}`, async () => {
        const { data, error } = await supabase
          .from('profiles')
          .select(PROFILE_WITH_CLASS_COLUMNS)
          .eq('id', session.user.id)
          .single();
        if (error || !data) {
          throw new Error(translateSupabaseError(error, 'Profil tidak ditemukan.'));
        }
        return data as unknown;
      });
    } catch {
      return null;
    }

    const typedProfile = mapProfile(profile as unknown as Record<string, unknown>);
    if (!typedProfile.is_active) {
      await supabase.auth.signOut();
      return null;
    }

    return typedProfile;
  },

  getDemoAccounts(): DemoAccountInfo[] {
    return [];
  },
};
