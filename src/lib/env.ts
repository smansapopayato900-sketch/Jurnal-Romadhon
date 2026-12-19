export type DataMode = 'mock' | 'supabase';

interface AppEnv {
  dataMode: DataMode;
  supabaseUrl: string;
  supabaseAnonKey: string;
  schoolName: string;
  prayerLat: number;
  prayerLng: number;
  prayerMethod: number;
  timezone: string;
}

const rawMode = import.meta.env.VITE_DATA_MODE;
const dataMode: DataMode = rawMode === 'supabase' ? 'supabase' : 'mock';

const parsedLat = Number(import.meta.env.VITE_PRAYER_LAT);
const parsedLng = Number(import.meta.env.VITE_PRAYER_LNG);
const parsedMethod = Number(import.meta.env.VITE_PRAYER_METHOD);

export const env: AppEnv = {
  dataMode,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  schoolName: import.meta.env.VITE_SCHOOL_NAME ?? 'SMA Islam Terpadu Nusantara',
  prayerLat: Number.isFinite(parsedLat) && parsedLat !== 0 ? parsedLat : -5.147665,
  prayerLng: Number.isFinite(parsedLng) && parsedLng !== 0 ? parsedLng : 119.432732,
  prayerMethod: Number.isFinite(parsedMethod) && parsedMethod > 0 ? parsedMethod : 20,
  timezone: import.meta.env.VITE_TIMEZONE ?? 'Asia/Makassar',
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    env.supabaseUrl &&
      env.supabaseAnonKey &&
      !env.supabaseUrl.includes('your-project-id') &&
      !env.supabaseAnonKey.includes('your-supabase-anon-key')
  );
}
