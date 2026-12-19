-- ============================================================================
-- MIGRASI 001: PERBAIKAN KEAMANAN JURNAL RAMADHAN
-- Jalankan SEKALI di Supabase SQL Editor, setelah SUPABASE_SCHEMA.sql.
-- Aman dijalankan ulang (memakai create or replace / drop if exists).
-- Isi:
--   A. Siswa boleh menghapus foto miliknya sendiri selama laporan belum disetujui
--   B. Trigger laporan sholat: foto wajib dihitung server, tanggal masa depan ditolak
--   C. Trigger pengaman setoran hafalan (siswa tidak bisa mengisi kolom penilaian)
--   D. Tambah WITH CHECK pada policy update wali/admin
-- ============================================================================

begin;

-- A. SISWA MENGHAPUS FOTO LAMA (kirim ulang setelah ditolak) ------------------
drop policy if exists "storage_student_delete_own" on storage.objects;
create policy "storage_student_delete_own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'proof-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.prayer_reports pr
      where pr.photo_path = storage.objects.name
        and pr.review_status = 'disetujui'
    )
  );

-- B. TRIGGER LAPORAN SHOLAT ---------------------------------------------------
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
    -- Waktu wajib foto SELALU dihitung server; nilai kiriman klien diabaikan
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

  -- Validasi wajib foto & tanda tangan jika berjamaah di masjid pada waktu wajib foto
  if new.photo_required
     and new.status = 'jamaah_masjid'
     and new.proof_deleted_at is null then
    if coalesce(trim(new.photo_path), '') = '' then
      raise exception 'Foto bersama imam wajib diunggah untuk waktu sholat ini.';
    end if;
    if coalesce(trim(new.signature_data), '') = '' then
      raise exception 'Tanda tangan imam wajib diisi untuk waktu sholat ini.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- C. TRIGGER PENGAMAN SETORAN HAFALAN -----------------------------------------
create or replace function public.memorization_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = auth.uid();

  if v_role = 'siswa' then
    if tg_op = 'INSERT' then
      if new.student_id <> auth.uid() then
        raise exception 'Siswa hanya boleh mengirim setoran miliknya sendiri.';
      end if;
      new.review_status := 'menunggu';
      new.grade := null;
      new.reviewer_note := null;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.audio_deleted_at := null;
    else
      raise exception 'Setoran tidak dapat diubah, kirim setoran baru.';
    end if;
  elsif tg_op = 'UPDATE' then
    -- Penilaian pertama: catat siapa dan kapan oleh server
    if old.review_status = 'menunggu' and new.review_status = 'dinilai' then
      if new.grade is null then
        raise exception 'Nilai hafalan wajib diisi.';
      end if;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_memorization_guard on public.memorization_submissions;
create trigger trg_memorization_guard
  before insert or update on public.memorization_submissions
  for each row execute function public.memorization_guard();

-- D. WITH CHECK PADA POLICY UPDATE WALI/ADMIN ---------------------------------
drop policy if exists "prayer_update_wali_admin" on public.prayer_reports;
create policy "prayer_update_wali_admin" on public.prayer_reports for update to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  )
  with check (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

drop policy if exists "memo_update_wali_admin" on public.memorization_submissions;
create policy "memo_update_wali_admin" on public.memorization_submissions for update to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  )
  with check (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

commit;
