-- ============================================================================
-- MIGRASI 003: FOTO KAMERA DI SEMUA WAKTU, WAKTU YANG DIPERIKSA DIRAHASIAKAN
-- Jalankan SEKALI di Supabase SQL Editor, setelah migrasi 001 dan 002.
-- Aman dijalankan ulang (memakai create or replace).
-- Perubahan:
--   - Siswa wajib melampirkan foto kamera untuk SETIAP laporan "jamaah_masjid"
--     di kelima waktu sholat. Pesan error sama untuk semua waktu, sehingga
--     tidak membocorkan waktu mana yang termasuk daftar periksa.
--   - Tanda tangan imam tidak lagi wajib.
--   - Kolom photo_required tetap dihitung server (get_photo_requirement), tetapi
--     artinya kini "wajib diperiksa wali". Aplikasi siswa tidak menampilkannya.
--   - Pemeriksaan foto hanya untuk peran siswa, agar wali/admin tetap bisa
--     memproses laporan lama yang dikirim tanpa foto.
-- ============================================================================

begin;

create or replace function public.validate_prayer_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req_prayers text[];
  v_role text;
begin
  select role into v_role from public.profiles where id = auth.uid();

  if v_role = 'siswa' then
    -- Siswa hanya boleh melapor untuk dirinya sendiri
    if new.student_id <> auth.uid() then
      raise exception 'Siswa hanya boleh mengisi laporan miliknya sendiri.';
    end if;
    -- Tanggal masa depan ditolak (zona WITA)
    if new.report_date > (now() at time zone 'Asia/Makassar')::date then
      raise exception 'Tanggal laporan tidak boleh di masa depan.';
    end if;
    -- Waktu yang diperiksa wali SELALU dihitung server; nilai kiriman klien diabaikan
    v_req_prayers := public.get_photo_requirement(new.report_date);
  else
    select prayers into v_req_prayers
    from public.photo_requirements
    where student_id = new.student_id and report_date = new.report_date;
  end if;

  if v_req_prayers is not null then
    new.photo_required := (new.prayer = any(v_req_prayers));
  end if;

  -- Siswa tidak boleh mengedit laporan yang sudah disetujui dan tidak boleh mengubah kolom review
  if tg_op = 'UPDATE' and v_role = 'siswa' then
    if old.review_status = 'disetujui' then
      raise exception 'Laporan yang sudah disetujui tidak dapat diubah.';
    end if;
    if new.review_status <> 'menunggu'
       or new.reviewed_by is distinct from null
       or new.reviewed_at is distinct from null then
      raise exception 'Siswa tidak diizinkan mengubah status verifikasi.';
    end if;
  end if;

  -- Foto kamera wajib untuk setiap laporan berjamaah di masjid (semua waktu, hanya siswa)
  if v_role = 'siswa'
     and new.status = 'jamaah_masjid'
     and new.proof_deleted_at is null then
    if coalesce(trim(new.photo_path), '') = '' then
      raise exception 'Foto bersama imam wajib diambil langsung dari kamera.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

commit;
