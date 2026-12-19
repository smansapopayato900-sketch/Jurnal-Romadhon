-- ============================================================================
-- JURNAL RAMADHAN - SKEMA SUPABASE POSTGRESQL, FUNGSI, TRIGGER, RLS & STORAGE
-- Jalankan di SQL Editor proyek Supabase Anda.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. TABEL UTAMA
-- ============================================================================

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  grade text not null
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('siswa', 'wali', 'admin')),
  full_name text not null,
  nis text unique,
  username text unique,
  class_id uuid references public.classes(id) on delete set null,
  wali_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_wali_id on public.profiles(wali_id);
create index if not exists idx_profiles_class_id on public.profiles(class_id);

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  hijri_year text not null,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null
);

-- Pengaturan bawaan
insert into public.app_settings (key, value) values
  (
    'photo_rule',
    '{
      "mode": "random_pairs",
      "pairs": [
        ["subuh", "dzuhur"],
        ["dzuhur", "ashar"],
        ["ashar", "maghrib"],
        ["maghrib", "isya"],
        ["subuh", "isya"]
      ],
      "fixed_prayers": ["maghrib", "isya"]
    }'::jsonb
  ),
  (
    'export_schedule',
    '{"day_of_week": 1, "time": "08:00"}'::jsonb
  ),
  (
    'leaderboard_enabled',
    '{"enabled": false}'::jsonb
  ),
  (
    'prayer_location',
    '{"lat": -5.147665, "lng": 119.432732, "method": 20, "timezone": "Asia/Makassar", "city_label": "Makassar"}'::jsonb
  )
on conflict (key) do nothing;

create table if not exists public.photo_requirements (
  student_id uuid not null references public.profiles(id) on delete cascade,
  report_date date not null,
  prayers text[] not null,
  primary key (student_id, report_date)
);

create table if not exists public.prayer_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete restrict,
  report_date date not null,
  prayer text not null check (prayer in ('subuh', 'dzuhur', 'ashar', 'maghrib', 'isya')),
  status text not null check (status in ('jamaah_masjid', 'jamaah_rumah', 'munfarid', 'tidak')),
  absence_reason text check (absence_reason in ('haid', 'sakit', 'safar', 'lainnya')),
  imam_name text,
  photo_path text,
  signature_data text,
  photo_required boolean not null default false,
  proof_deleted_at timestamptz,
  captured_at timestamptz,
  review_status text not null default 'menunggu' check (review_status in ('menunggu', 'disetujui', 'ditolak')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  reviewer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, report_date, prayer)
);

create index if not exists idx_prayer_reports_date on public.prayer_reports(report_date);
create index if not exists idx_prayer_reports_status on public.prayer_reports(review_status);
create index if not exists idx_prayer_reports_student_date on public.prayer_reports(student_id, report_date);

create table if not exists public.sunnah_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  report_date date not null,
  type text not null,
  done boolean not null default false,
  unique (student_id, report_date, type)
);

create table if not exists public.quran_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete restrict,
  report_date date not null,
  unit text not null check (unit in ('halaman', 'juz', 'ayat')),
  amount numeric not null check (amount > 0),
  surah_from int,
  ayah_from int,
  surah_to int,
  ayah_to int,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_quran_reports_student_date on public.quran_reports(student_id, report_date);

create table if not exists public.memorization_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete restrict,
  report_date date not null,
  surah_no int not null check (surah_no between 1 and 114),
  ayah_from int not null check (ayah_from > 0),
  ayah_to int not null check (ayah_to >= ayah_from),
  audio_path text,
  audio_deleted_at timestamptz,
  duration_sec int not null check (duration_sec between 1 and 90),
  review_status text not null default 'menunggu' check (review_status in ('menunggu', 'dinilai')),
  grade text check (grade in ('lancar', 'perlu_diulang', 'belum_lancar')),
  reviewer_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_memorization_status on public.memorization_submissions(review_status);

create table if not exists public.fasting_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  report_date date not null,
  status text not null check (status in ('penuh', 'tidak', 'uzur')),
  reason text,
  unique (student_id, report_date)
);

create table if not exists public.targets (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles(id) on delete cascade,
  daily_tilawah_juz numeric not null default 1,
  hafalan_target_ayat int not null default 30
);

create table if not exists public.student_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  wali_id uuid not null references public.profiles(id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  target_class_id uuid references public.classes(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.reminders_log (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  sent_by uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now()
);

create table if not exists public.export_logs (
  id uuid primary key default gen_random_uuid(),
  exported_by uuid not null references public.profiles(id) on delete cascade,
  range_from date not null,
  range_to date not null,
  tables text[] not null,
  row_count int not null default 0,
  created_at timestamptz not null default now()
);

-- 2. FUNGSI HELPER & DETERMINISTIC PHOTO REQUIREMENT
-- ============================================================================

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.get_photo_requirement(p_report_date date)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student_id uuid := auth.uid();
  v_existing text[];
  v_rule jsonb;
  v_mode text;
  v_pairs jsonb;
  v_pair_count int;
  v_hash_idx int;
  v_selected text[];
begin
  if v_student_id is null then
    raise exception 'Harus masuk terlebih dahulu';
  end if;

  select prayers into v_existing
  from public.photo_requirements
  where student_id = v_student_id and report_date = p_report_date;

  if v_existing is not null then
    return v_existing;
  end if;

  select value into v_rule
  from public.app_settings
  where key = 'photo_rule';

  v_mode := coalesce(v_rule->>'mode', 'random_pairs');

  if v_mode = 'all' then
    v_selected := array['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
  elsif v_mode = 'fixed' then
    select array_agg(elem) into v_selected
    from jsonb_array_elements_text(coalesce(v_rule->'fixed_prayers', '["maghrib","isya"]'::jsonb)) as elem;
  else
    v_pairs := coalesce(
      v_rule->'pairs',
      '[["subuh","dzuhur"],["dzuhur","ashar"],["ashar","maghrib"],["maghrib","isya"],["subuh","isya"]]'::jsonb
    );
    v_pair_count := jsonb_array_length(v_pairs);
    if v_pair_count <= 0 then
      v_selected := array['maghrib', 'isya'];
    else
      v_hash_idx := abs(hashtext(v_student_id::text || ':' || p_report_date::text)) % v_pair_count;
      select array_agg(elem) into v_selected
      from jsonb_array_elements_text(v_pairs->v_hash_idx) as elem;
    end if;
  end if;

  insert into public.photo_requirements (student_id, report_date, prayers)
  values (v_student_id, p_report_date, coalesce(v_selected, array['maghrib', 'isya']))
  on conflict (student_id, report_date) do nothing;

  return coalesce(v_selected, array['maghrib', 'isya']);
end;
$$;

-- 3. TRIGGER VALIDASI FOTO WAJIB & PENGUNCIAN REVIEW
-- ============================================================================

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

  -- Cek apakah sholat ini termasuk jadwal wajib foto dari server
  select prayers into v_req_prayers
  from public.photo_requirements
  where student_id = new.student_id and report_date = new.report_date;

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

drop trigger if exists trg_validate_prayer_report on public.prayer_reports;
create trigger trg_validate_prayer_report
  before insert or update on public.prayer_reports
  for each row execute function public.validate_prayer_report();

-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.classes enable row level security;
alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.app_settings enable row level security;
alter table public.photo_requirements enable row level security;
alter table public.prayer_reports enable row level security;
alter table public.sunnah_reports enable row level security;
alter table public.quran_reports enable row level security;
alter table public.memorization_submissions enable row level security;
alter table public.fasting_reports enable row level security;
alter table public.targets enable row level security;
alter table public.student_notes enable row level security;
alter table public.announcements enable row level security;
alter table public.reminders_log enable row level security;
alter table public.export_logs enable row level security;

-- Classes & Seasons & App Settings: semua user terautentikasi bisa membaca, admin kelola
create policy "classes_select_auth" on public.classes for select to authenticated using (true);
create policy "classes_admin_all" on public.classes for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "seasons_select_auth" on public.seasons for select to authenticated using (true);
create policy "seasons_admin_all" on public.seasons for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "app_settings_select_auth" on public.app_settings for select to authenticated using (true);
create policy "app_settings_admin_all" on public.app_settings for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Profiles
create policy "profiles_select_own_or_wali_or_admin" on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or wali_id = auth.uid()
    or public.current_user_role() = 'admin'
  );
create policy "profiles_admin_all" on public.profiles for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Photo Requirements
create policy "photo_req_select_own_wali_admin" on public.photo_requirements for select to authenticated
  using (
    student_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

-- Prayer Reports
create policy "prayer_select_own_wali_admin" on public.prayer_reports for select to authenticated
  using (
    student_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );
create policy "prayer_insert_student" on public.prayer_reports for insert to authenticated
  with check (
    student_id = auth.uid()
    and review_status = 'menunggu'
    and reviewed_by is null
    and reviewed_at is null
  );
create policy "prayer_update_student" on public.prayer_reports for update to authenticated
  using (student_id = auth.uid() and review_status <> 'disetujui')
  with check (student_id = auth.uid() and review_status = 'menunggu');
create policy "prayer_update_wali_admin" on public.prayer_reports for update to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

-- Sunnah, Quran, Fasting: milik sendiri + wali baca + admin
create policy "sunnah_student_all" on public.sunnah_reports for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "sunnah_wali_admin_select" on public.sunnah_reports for select to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

create policy "quran_student_all" on public.quran_reports for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "quran_wali_admin_select" on public.quran_reports for select to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

create policy "fasting_student_all" on public.fasting_reports for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "fasting_wali_admin_select" on public.fasting_reports for select to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

-- Memorization Submissions
create policy "memo_select_own_wali_admin" on public.memorization_submissions for select to authenticated
  using (
    student_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );
create policy "memo_insert_student" on public.memorization_submissions for insert to authenticated
  with check (student_id = auth.uid() and review_status = 'menunggu');
create policy "memo_update_wali_admin" on public.memorization_submissions for update to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = student_id and p.wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

-- Targets, Notes, Announcements, Reminders, Export Logs
create policy "targets_select_all_auth" on public.targets for select to authenticated using (true);
create policy "targets_admin_all" on public.targets for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "notes_wali_admin" on public.student_notes for all to authenticated
  using (
    wali_id = auth.uid()
    or student_id = auth.uid()
    or public.current_user_role() = 'admin'
  )
  with check (
    wali_id = auth.uid()
    or public.current_user_role() = 'admin'
  );

create policy "announcements_select_auth" on public.announcements for select to authenticated using (true);
create policy "announcements_wali_admin_insert" on public.announcements for insert to authenticated
  with check (public.current_user_role() in ('wali', 'admin'));
create policy "announcements_admin_delete" on public.announcements for delete to authenticated
  using (public.current_user_role() = 'admin');

create policy "reminders_wali_admin" on public.reminders_log for all to authenticated
  using (
    student_id = auth.uid()
    or sent_by = auth.uid()
    or public.current_user_role() = 'admin'
  )
  with check (public.current_user_role() in ('wali', 'admin'));

create policy "export_logs_admin" on public.export_logs for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- 5. STORAGE BUCKETS PRIVAT (proof-photos & voice-notes)
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('proof-photos', 'proof-photos', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('voice-notes', 'voice-notes', false)
on conflict (id) do nothing;

-- Siswa unggah di folder {uid}/..., wali membaca & menghapus milik binaan, admin penuh
create policy "storage_student_insert_own" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('proof-photos', 'voice-notes')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "storage_select_own_wali_admin" on storage.objects for select to authenticated
  using (
    bucket_id in ('proof-photos', 'voice-notes')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.profiles p
        where p.id::text = (storage.foldername(name))[1]
          and p.wali_id = auth.uid()
      )
      or public.current_user_role() = 'admin'
    )
  );

create policy "storage_delete_wali_admin" on storage.objects for delete to authenticated
  using (
    bucket_id in ('proof-photos', 'voice-notes')
    and (
      exists (
        select 1 from public.profiles p
        where p.id::text = (storage.foldername(name))[1]
          and p.wali_id = auth.uid()
      )
      or public.current_user_role() = 'admin'
    )
  );

-- 6. FUNGSI AGREGASI SERVER-SIDE UNTUK WALI (STATISTIK & REKAP)
-- ============================================================================

create or replace function public.get_students_progress_summary(
  p_wali_id uuid,
  p_include_all boolean default false,
  p_class_id uuid default null,
  p_report_date date default current_date,
  p_season_start date default current_date,
  p_search text default '',
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  student_id uuid,
  student_name text,
  nis text,
  class_id uuid,
  class_name text,
  today_prayers_count int,
  today_fasting text,
  prayer_attendance_pct int,
  tilawah_total_juz numeric,
  memorization_approved_ayat int,
  fasting_full_days int,
  streak_days int,
  total_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with elapsed as (
    select greatest(1, least(30, (p_report_date - p_season_start) + 1)) as days_count
  ),
  filtered_students as (
    select
      p.id,
      p.full_name,
      p.nis,
      p.class_id,
      coalesce(c.name, '-') as class_name
    from public.profiles p
    left join public.classes c on c.id = p.class_id
    where p.role = 'siswa'
      and p.is_active = true
      and (p_include_all or p.wali_id = p_wali_id)
      and (p_class_id is null or p.class_id = p_class_id)
      and (
        coalesce(trim(p_search), '') = ''
        or p.full_name ilike '%' || trim(p_search) || '%'
        or coalesce(p.nis, '') ilike '%' || trim(p_search) || '%'
        or coalesce(c.name, '') ilike '%' || trim(p_search) || '%'
      )
  )
  select
    fs.id as student_id,
    fs.full_name as student_name,
    fs.nis,
    fs.class_id,
    fs.class_name,
    coalesce((
      select count(*)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date = p_report_date
        and pr.status <> 'tidak'
    ), 0) as today_prayers_count,
    (
      select fr.status
      from public.fasting_reports fr
      where fr.student_id = fs.id and fr.report_date = p_report_date
      limit 1
    ) as today_fasting,
    least(100, round(
      coalesce((
        select count(*)::numeric
        from public.prayer_reports pr
        where pr.student_id = fs.id
          and pr.report_date between p_season_start and p_report_date
          and pr.status <> 'tidak'
      ), 0) / ((select days_count from elapsed) * 5.0) * 100
    ))::int as prayer_attendance_pct,
    round(coalesce((
      select sum(
        case qr.unit
          when 'juz' then qr.amount
          when 'halaman' then qr.amount / 20.0
          else qr.amount / 200.0
        end
      )
      from public.quran_reports qr
      where qr.student_id = fs.id
        and qr.report_date between p_season_start and p_report_date
    ), 0), 1) as tilawah_total_juz,
    coalesce((
      select sum((ms.ayah_to - ms.ayah_from + 1))::int
      from public.memorization_submissions ms
      where ms.student_id = fs.id
        and ms.review_status = 'dinilai'
        and ms.grade = 'lancar'
    ), 0) as memorization_approved_ayat,
    coalesce((
      select count(*)::int
      from public.fasting_reports fr
      where fr.student_id = fs.id
        and fr.report_date between p_season_start and p_report_date
        and fr.status = 'penuh'
    ), 0) as fasting_full_days,
    coalesce((
      select count(distinct pr.report_date)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date between p_season_start and p_report_date
        and pr.status <> 'tidak'
    ), 0) as streak_days,
    count(*) over() as total_count
  from filtered_students fs
  order by fs.full_name asc
  limit p_limit
  offset p_offset;
$$;

create or replace function public.get_wali_recap(
  p_wali_id uuid,
  p_include_all boolean default false,
  p_class_id uuid default null,
  p_from_date date default current_date - 6,
  p_to_date date default current_date
)
returns table (
  student_id uuid,
  student_name text,
  nis text,
  class_id uuid,
  class_name text,
  days_count int,
  prayers_completed int,
  prayers_jamaah_masjid int,
  prayers_jamaah_rumah int,
  prayers_munfarid int,
  prayers_tidak int,
  prayer_attendance_pct int,
  tilawah_juz numeric,
  memorization_ayat_lancar int,
  fasting_full_days int,
  fasting_uzur_days int
)
language sql
stable
security invoker
set search_path = public
as $$
  with span as (
    select greatest(1, (p_to_date - p_from_date) + 1)::int as days_count
  ),
  filtered_students as (
    select
      p.id,
      p.full_name,
      p.nis,
      p.class_id,
      coalesce(c.name, '-') as class_name
    from public.profiles p
    left join public.classes c on c.id = p.class_id
    where p.role = 'siswa'
      and p.is_active = true
      and (p_include_all or p.wali_id = p_wali_id)
      and (p_class_id is null or p.class_id = p_class_id)
  )
  select
    fs.id as student_id,
    fs.full_name as student_name,
    fs.nis,
    fs.class_id,
    fs.class_name,
    (select days_count from span) as days_count,
    coalesce((
      select count(*)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date between p_from_date and p_to_date
        and pr.status <> 'tidak'
    ), 0) as prayers_completed,
    coalesce((
      select count(*)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date between p_from_date and p_to_date
        and pr.status = 'jamaah_masjid'
    ), 0) as prayers_jamaah_masjid,
    coalesce((
      select count(*)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date between p_from_date and p_to_date
        and pr.status = 'jamaah_rumah'
    ), 0) as prayers_jamaah_rumah,
    coalesce((
      select count(*)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date between p_from_date and p_to_date
        and pr.status = 'munfarid'
    ), 0) as prayers_munfarid,
    coalesce((
      select count(*)::int
      from public.prayer_reports pr
      where pr.student_id = fs.id
        and pr.report_date between p_from_date and p_to_date
        and pr.status = 'tidak'
    ), 0) as prayers_tidak,
    least(100, round(
      coalesce((
        select count(*)::numeric
        from public.prayer_reports pr
        where pr.student_id = fs.id
          and pr.report_date between p_from_date and p_to_date
          and pr.status <> 'tidak'
      ), 0) / ((select days_count from span) * 5.0) * 100
    ))::int as prayer_attendance_pct,
    round(coalesce((
      select sum(
        case qr.unit
          when 'juz' then qr.amount
          when 'halaman' then qr.amount / 20.0
          else qr.amount / 200.0
        end
      )
      from public.quran_reports qr
      where qr.student_id = fs.id
        and qr.report_date between p_from_date and p_to_date
    ), 0), 1) as tilawah_juz,
    coalesce((
      select sum((ms.ayah_to - ms.ayah_from + 1))::int
      from public.memorization_submissions ms
      where ms.student_id = fs.id
        and ms.report_date between p_from_date and p_to_date
        and ms.review_status = 'dinilai'
        and ms.grade = 'lancar'
    ), 0) as memorization_ayat_lancar,
    coalesce((
      select count(*)::int
      from public.fasting_reports fr
      where fr.student_id = fs.id
        and fr.report_date between p_from_date and p_to_date
        and fr.status = 'penuh'
    ), 0) as fasting_full_days,
    coalesce((
      select count(*)::int
      from public.fasting_reports fr
      where fr.student_id = fs.id
        and fr.report_date between p_from_date and p_to_date
        and fr.status = 'uzur'
    ), 0) as fasting_uzur_days
  from filtered_students fs
  order by fs.class_name asc, fs.full_name asc;
$$;

