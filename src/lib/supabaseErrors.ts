interface ErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  name?: string;
  status?: number;
}

export function isSupabaseNetworkError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('koneksi internet bermasalah') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  );
}

const KNOWN_INDONESIAN_PREFIXES = [
  'laporan yang sudah disetujui',
  'siswa tidak diizinkan',
  'foto bersama imam wajib',
  'tanda tangan imam wajib',
  'harus masuk terlebih dahulu',
  'identitas atau kata sandi',
  'akun dinonaktifkan',
  'peran akun tidak cocok',
  'laporan sholat sudah disetujui',
  'catatan penolakan wajib',
  'musim ramadhan aktif belum',
  'konfigurasi supabase belum lengkap',
];

export function translateSupabaseError(err: unknown, fallback: string): string {
  if (!err) return fallback;

  if (isSupabaseNetworkError(err)) {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda lalu coba lagi.';
  }

  const obj = (typeof err === 'object' ? err : {}) as ErrorLike;
  const rawMessage =
    typeof err === 'string' ? err : obj.message ?? (err instanceof Error ? err.message : '');
  const lower = rawMessage.toLowerCase();
  const detailsLower = (obj.details ?? '').toLowerCase();
  const code = obj.code ?? '';

  if (KNOWN_INDONESIAN_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return rawMessage;
  }

  // PostgreSQL & PostgREST error codes
  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('classes_name') || detailsLower.includes('(name)')) {
      return 'Nama kelas sudah digunakan.';
    }
    if (lower.includes('profiles_nis') || detailsLower.includes('(nis)')) {
      return 'NIS sudah terdaftar pada akun lain.';
    }
    if (lower.includes('profiles_username') || detailsLower.includes('(username)')) {
      return 'Username sudah terdaftar pada akun lain.';
    }
    if (lower.includes('prayer_reports')) {
      return 'Laporan untuk waktu sholat pada tanggal ini sudah tercatat.';
    }
    if (lower.includes('fasting_reports')) {
      return 'Laporan puasa pada tanggal ini sudah ada.';
    }
    return 'Data yang sama sudah terdaftar di sistem.';
  }

  if (code === '23503' || lower.includes('foreign key constraint')) {
    return 'Data terkait tidak ditemukan atau masih digunakan oleh data lain.';
  }

  if (code === '23502' || lower.includes('null value in column')) {
    return 'Ada kolom wajib yang belum diisi.';
  }

  if (code === '23514' || lower.includes('check constraint')) {
    if (lower.includes('duration_sec')) {
      return 'Durasi rekaman harus antara 1 hingga 90 detik.';
    }
    if (lower.includes('ayah')) {
      return 'Rentang ayat yang dipilih tidak valid.';
    }
    if (lower.includes('amount')) {
      return 'Jumlah tilawah harus lebih dari 0.';
    }
    return 'Data tidak memenuhi aturan validasi sistem.';
  }

  if (code === '22P02' || lower.includes('invalid input syntax')) {
    return 'Format identitas atau parameter data tidak valid.';
  }

  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return 'Anda tidak memiliki hak akses untuk melakukan aksi ini.';
  }

  if (code === 'PGRST116' || lower.includes('json object requested, multiple (or no) rows')) {
    return 'Data yang diminta tidak ditemukan.';
  }

  if (code === 'PGRST301' || lower.includes('jwt expired') || obj.status === 401) {
    return 'Sesi masuk Anda telah berakhir. Silakan masuk kembali.';
  }

  // Auth errors
  if (lower.includes('invalid login credentials')) {
    return 'Identitas atau kata sandi tidak sesuai.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Akun email belum dikonfirmasi.';
  }
  if (lower.includes('user already registered')) {
    return 'Akun dengan identitas tersebut sudah terdaftar.';
  }
  if (lower.includes('password should be at least')) {
    return 'Kata sandi minimal terdiri dari 6 karakter.';
  }

  // Storage errors
  if (lower.includes('bucket not found')) {
    return 'Bucket penyimpanan berkas belum tersedia di Supabase.';
  }
  if (lower.includes('payload too large') || lower.includes('maximum allowed size')) {
    return 'Ukuran berkas melebihi batas maksimal penyimpanan.';
  }
  if (lower.includes('object not found')) {
    return 'Berkas bukti tidak ditemukan di penyimpanan.';
  }

  // Edge Function errors
  if (
    obj.name === 'FunctionsFetchError' ||
    obj.name === 'FunctionsRelayError' ||
    lower.includes('failed to send a request to the edge function')
  ) {
    return 'Layanan fungsi server (Edge Function) tidak dapat dijangkau. Pastikan fungsi sudah dideploy.';
  }
  if (
    obj.name === 'FunctionsHttpError' ||
    lower.includes('edge function returned a non-2xx status code')
  ) {
    return fallback;
  }

  return fallback;
}
