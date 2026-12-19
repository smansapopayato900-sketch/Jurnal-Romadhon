// Supabase Edge Function: cleanup-proofs
// Jaring pengaman terjadwal (setiap jam) untuk menghapus file bukti foto & voice note
// dari laporan yang sudah disetujui ('disetujui') atau dinilai ('dinilai')
// tetapi kolom photo_path / audio_path masih belum kosong.
//
// TODO (Penjadwalan & Secrets):
// 1. Deploy fungsi: `supabase functions deploy cleanup-proofs --no-verify-jwt`
// 2. Set Edge Function Secrets:
//    - SUPABASE_URL
//    - SUPABASE_SERVICE_ROLE_KEY
//    - CRON_SECRET (string acak panjang, mis. openssl rand -hex 32)
// 3. Jadwalkan setiap jam (cron `0 * * * *`) lewat Supabase Cron (pg_cron + pg_net)
//    atau GitHub Actions / cron eksternal dengan header `x-cron-secret: <CRON_SECRET>`.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const incomingSecret = req.headers.get('x-cron-secret') ?? '';

  if (!cronSecret || !incomingSecret || !constantTimeEqual(incomingSecret, cronSecret)) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid CRON_SECRET' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase service configuration' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const nowIso = new Date().toISOString();
  let deletedPhotos = 0;
  let deletedAudio = 0;
  const warnings: string[] = [];

  // 1. Bersihkan foto sholat yang sudah disetujui tetapi photo_path belum null
  while (true) {
    const { data: pendingPhotos, error: photoErr } = await supabase
      .from('prayer_reports')
      .select('id, photo_path')
      .eq('review_status', 'disetujui')
      .not('photo_path', 'is', null)
      .limit(200);

    if (photoErr) {
      warnings.push(`Query prayer_reports gagal: ${photoErr.message}`);
      break;
    }
    if (!pendingPhotos || pendingPhotos.length === 0) break;

    const paths = pendingPhotos.map((r) => r.photo_path as string).filter(Boolean);
    if (paths.length > 0) {
      const { error: removeErr } = await supabase.storage.from('proof-photos').remove(paths);
      if (removeErr) {
        // Jangan kosongkan photo_path bila file gagal dihapus; baris dicoba lagi pada jalannya berikutnya.
        warnings.push(`Gagal hapus proof-photos: ${removeErr.message}`);
        break;
      }
    }

    const ids = pendingPhotos.map((r) => r.id as string);
    const { error: updErr } = await supabase
      .from('prayer_reports')
      .update({ photo_path: null, proof_deleted_at: nowIso })
      .in('id', ids);

    if (updErr) {
      warnings.push(`Gagal kosongkan photo_path: ${updErr.message}`);
      break;
    }

    deletedPhotos += paths.length;
    if (pendingPhotos.length < 200) break;
  }

  // 2. Bersihkan voice note hafalan yang sudah dinilai tetapi audio_path belum null
  while (true) {
    const { data: pendingAudio, error: audioErr } = await supabase
      .from('memorization_submissions')
      .select('id, audio_path')
      .eq('review_status', 'dinilai')
      .not('audio_path', 'is', null)
      .limit(200);

    if (audioErr) {
      warnings.push(`Query memorization_submissions gagal: ${audioErr.message}`);
      break;
    }
    if (!pendingAudio || pendingAudio.length === 0) break;

    const paths = pendingAudio.map((r) => r.audio_path as string).filter(Boolean);
    if (paths.length > 0) {
      const { error: removeErr } = await supabase.storage.from('voice-notes').remove(paths);
      if (removeErr) {
        // Jangan kosongkan audio_path bila file gagal dihapus; baris dicoba lagi pada jalannya berikutnya.
        warnings.push(`Gagal hapus voice-notes: ${removeErr.message}`);
        break;
      }
    }

    const ids = pendingAudio.map((r) => r.id as string);
    const { error: updErr } = await supabase
      .from('memorization_submissions')
      .update({ audio_path: null, audio_deleted_at: nowIso })
      .in('id', ids);

    if (updErr) {
      warnings.push(`Gagal kosongkan audio_path: ${updErr.message}`);
      break;
    }

    deletedAudio += paths.length;
    if (pendingAudio.length < 200) break;
  }

  return new Response(
    JSON.stringify({
      ok: warnings.length === 0,
      deleted_photos: deletedPhotos,
      deleted_audio: deletedAudio,
      warnings,
      executed_at: nowIso,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
});
