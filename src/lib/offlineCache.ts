import { isSupabaseNetworkError } from './supabaseErrors';

const PREFIX = 'jr_cache_';

/**
 * Ambil data dari server dan simpan salinannya di perangkat. Bila jaringan
 * terputus, kembalikan salinan terakhir. Error selain jaringan tetap dilempar.
 */
export async function cachedRead<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const value = await fetcher();
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Penyimpanan penuh atau diblokir: abaikan
    }
    return value;
  } catch (err) {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (offline || isSupabaseNetworkError(err)) {
      let raw: string | null = null;
      try {
        raw = localStorage.getItem(PREFIX + key);
      } catch {
        raw = null;
      }
      if (raw !== null) return JSON.parse(raw) as T;
    }
    throw err;
  }
}
