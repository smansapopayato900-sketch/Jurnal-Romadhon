// Supabase Edge Function: admin-create-user
// Menangani aksi admin yang memerlukan Auth Admin API (Service Role Key di server):
//   - action: 'create' (default) -> buat 1 atau banyak akun (siswa/wali/admin) & profilnya
//   - action: 'update'           -> ubah data profil & sinkronkan email Auth bila NIS/username berubah
//   - action: 'reset_password'   -> reset kata sandi pengguna via Auth Admin API
//
// TODO (Deployment & Konfigurasi):
// 1. Deploy fungsi: `supabase functions deploy admin-create-user`
// 2. Pastikan environment secrets berikut sudah diset di Supabase Dashboard -> Edge Functions -> Secrets:
//    - SUPABASE_URL
//    - SUPABASE_ANON_KEY
//    - SUPABASE_SERVICE_ROLE_KEY
//    - ALLOWED_ORIGIN (contoh: https://jurnal-ramadhan.sekolah.sch.id)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface CreateUserItem {
  role: 'siswa' | 'wali' | 'admin';
  full_name: string;
  nis?: string | null;
  username?: string | null;
  email?: string | null;
  password: string;
  class_id?: string | null;
  wali_id?: string | null;
}

interface UpdateUserPayload {
  id: string;
  role: 'siswa' | 'wali' | 'admin';
  full_name: string;
  nis?: string | null;
  username?: string | null;
  class_id?: string | null;
  wali_id?: string | null;
  is_active: boolean;
}

function buildCorsHeaders(req: Request): Record<string, string> {
  // TODO: Set secret ALLOWED_ORIGIN pada produksi (mis. domain Vercel sekolah)
  const configuredOrigin = Deno.env.get('ALLOWED_ORIGIN') ?? '';
  const reqOrigin = req.headers.get('Origin') ?? '';
  // Hanya izinkan origin yang sama persis dengan ALLOWED_ORIGIN; jika belum diset, tidak ada header CORS.
  const origin = configuredOrigin && reqOrigin === configuredOrigin ? configuredOrigin : '';

  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function toSyntheticEmail(item: {
  role: 'siswa' | 'wali' | 'admin';
  nis?: string | null;
  username?: string | null;
  email?: string | null;
  full_name: string;
}): string {
  if (item.email && item.email.includes('@')) return item.email.trim().toLowerCase();
  // Username berisi '@' dianggap email asli (cocok dengan halaman login)
  if (item.username && item.username.includes('@')) return item.username.trim().toLowerCase();
  if (item.role === 'siswa' && item.nis) {
    return `${item.nis.trim().toLowerCase()}@siswa.local`;
  }
  const slug = (item.username ?? item.full_name).trim().toLowerCase().replace(/\s+/g, '.');
  return `${slug}@sekolah.local`;
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Konfigurasi server Supabase belum lengkap' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // 1. Verifikasi JWT pemanggil & pastikan role = 'admin' di tabel profiles
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user: caller },
    error: callerErr,
  } = await callerClient.auth.getUser();

  if (callerErr || !caller) {
    return new Response(JSON.stringify({ error: 'Token sesi tidak valid' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', caller.id)
    .single();

  if (!callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
    return new Response(JSON.stringify({ error: 'Akses ditolak: khusus admin aktif' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: {
    action?: 'create' | 'update' | 'reset_password';
    users?: CreateUserItem[];
    user?: UpdateUserPayload;
    user_id?: string;
    new_password?: string;
  };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Isi permintaan bukan JSON yang valid' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const action = body.action ?? 'create';

  // 2A. Aksi Reset Kata Sandi
  if (action === 'reset_password') {
    const userId = body.user_id?.trim();
    const newPassword = body.new_password ?? '';
    if (!userId || newPassword.length < 6) {
      return new Response(
        JSON.stringify({ ok: false, error: 'ID pengguna dan kata sandi (min. 6 karakter) wajib diisi' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { error: resetErr } = await adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    });
    if (resetErr) {
      return new Response(JSON.stringify({ ok: false, error: resetErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // 2B. Aksi Ubah Data Pengguna
  if (action === 'update') {
    const u = body.user;
    if (!u?.id || !u.full_name?.trim()) {
      return new Response(JSON.stringify({ ok: false, error: 'Data pengguna tidak lengkap' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Admin tidak boleh menonaktifkan atau menurunkan peran dirinya sendiri
    if (u.id === caller.id && (u.role !== 'admin' || !u.is_active)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Anda tidak dapat menonaktifkan atau mengubah peran akun Anda sendiri' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Email Auth hanya disinkronkan untuk siswa (berbasis NIS); wali/admin dengan email asli tidak diubah
    let authUpdErr: { message: string } | null = null;
    if (u.role === 'siswa' && u.nis?.trim()) {
      const nextEmail = toSyntheticEmail({
        role: u.role,
        nis: u.nis,
        username: u.username,
        full_name: u.full_name,
      });
      const { error } = await adminClient.auth.admin.updateUserById(u.id, {
        email: nextEmail,
        email_confirm: true,
      });
      authUpdErr = error;
    }
    if (authUpdErr) {
      return new Response(JSON.stringify({ ok: false, error: authUpdErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: updatedProfile, error: profUpdErr } = await adminClient
      .from('profiles')
      .update({
        role: u.role,
        full_name: u.full_name.trim(),
        nis: u.role === 'siswa' ? u.nis?.trim() ?? null : null,
        username: u.role !== 'siswa' ? u.username?.trim().toLowerCase() ?? null : null,
        class_id: u.class_id ?? null,
        wali_id: u.role === 'siswa' ? u.wali_id ?? null : null,
        is_active: u.is_active,
      })
      .eq('id', u.id)
      .select('*, classes(name)')
      .single();

    if (profUpdErr || !updatedProfile) {
      return new Response(
        JSON.stringify({ ok: false, error: profUpdErr?.message ?? 'Gagal memperbarui profil' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ ok: true, profile: updatedProfile }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // 2C. Aksi Buat 1 atau Banyak Akun (Impor CSV)
  const users = Array.isArray(body.users) ? body.users : [];
  if (users.length === 0) {
    return new Response(JSON.stringify({ error: 'Daftar pengguna kosong' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const results: Array<{
    identifier: string;
    full_name: string;
    ok: boolean;
    error?: string;
    id?: string;
    profile?: Record<string, unknown>;
  }> = [];

  for (const item of users) {
    const email = toSyntheticEmail(item);
    if (!item.password || item.password.length < 6) {
      results.push({
        identifier: email,
        full_name: item.full_name,
        ok: false,
        error: 'Kata sandi minimal 6 karakter',
      });
      continue;
    }
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: item.password,
      email_confirm: true,
    });

    if (createErr || !created.user) {
      results.push({
        identifier: email,
        full_name: item.full_name,
        ok: false,
        error: createErr?.message ?? 'Gagal membuat akun Auth',
      });
      continue;
    }

    const { data: profile, error: profileErr } = await adminClient
      .from('profiles')
      .insert({
        id: created.user.id,
        role: item.role,
        full_name: item.full_name.trim(),
        nis: item.role === 'siswa' ? item.nis?.trim() ?? null : null,
        username: item.role !== 'siswa' ? item.username?.trim().toLowerCase() ?? null : null,
        class_id: item.class_id ?? null,
        wali_id: item.role === 'siswa' ? item.wali_id ?? null : null,
        is_active: true,
      })
      .select('*, classes(name)')
      .single();

    if (profileErr || !profile) {
      // TODO: Rollback user Auth jika insert profiles gagal agar tidak menjadi yatim
      await adminClient.auth.admin.deleteUser(created.user.id);
      results.push({
        identifier: email,
        full_name: item.full_name,
        ok: false,
        error: profileErr?.message ?? 'Gagal membuat baris profil',
      });
    } else {
      results.push({
        identifier: email,
        full_name: item.full_name,
        ok: true,
        id: created.user.id,
        profile,
      });
    }
  }

  return new Response(JSON.stringify({ results }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
