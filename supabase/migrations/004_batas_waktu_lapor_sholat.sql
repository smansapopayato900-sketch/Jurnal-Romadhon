-- MIGRASI 004: siswa hanya boleh melapor sholat dalam rentang waktunya.
-- Jalankan di Supabase SQL Editor setelah migrasi 003. Aman dijalankan ulang.

begin;

-- Waktu masuk sholat di Popayato (metode Kemenag: Subuh 20, Isya 18 derajat)
create or replace function public.prayer_start_time(p_date date, p_prayer text)
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  lat constant double precision := 0.507716;
  lng constant double precision := 121.465723;
  tz constant double precision := 8;
  d double precision;
  g double precision;
  q double precision;
  l double precision;
  e double precision;
  decl double precision;
  eqt double precision;
  noon double precision;
  alt double precision;
  h double precision;
  jam double precision;
begin
  d := (p_date - date '2000-01-01') - lng / 360;
  g := 357.529 + 0.98560028 * d;
  q := 280.459 + 0.98564736 * d;
  q := q - 360 * floor(q / 360);
  l := q + 1.915 * sind(g) + 0.020 * sind(2 * g);
  e := 23.439 - 0.00000036 * d;
  decl := asind(sind(e) * sind(l));
  eqt := q / 15 - atan2d(cosd(e) * sind(l), cosd(l)) / 15;
  eqt := eqt - 24 * round(eqt / 24);
  noon := 12 + tz - lng / 15 - eqt;

  if p_prayer = 'dzuhur' then
    jam := noon;
  else
    alt := case p_prayer
      when 'subuh' then -20
      when 'ashar' then atand(1 / (1 + tand(abs(lat - decl))))
      when 'maghrib' then -0.833
      when 'isya' then -18
    end;
    h := acosd((sind(alt) - sind(lat) * sind(decl)) / (cosd(lat) * cosd(decl))) / 15;
    jam := case when p_prayer = 'subuh' then noon - h else noon + h end;
  end if;

  return date_trunc('minute', (p_date::timestamp + jam * interval '1 hour') + interval '30 seconds')
    at time zone 'Asia/Makassar';
end;
$$;

create or replace function public.enforce_prayer_window()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_start timestamptz;
begin
  select role into v_role from public.profiles where id = auth.uid();
  -- Wali dan admin tidak dibatasi
  if v_role is distinct from 'siswa' then
    return new;
  end if;

  v_start := public.prayer_start_time(new.report_date, new.prayer::text);

  -- Toleransi 1 menit untuk selisih pembulatan dengan jadwal di aplikasi
  if now() < v_start - interval '1 minute' then
    raise exception 'Belum masuk waktu sholat %.', new.prayer;
  end if;

  if new.status::text <> 'tidak' and now() > v_start + interval '60 minutes' then
    raise exception 'Batas lapor sholat % sudah lewat (maksimal 60 menit).', new.prayer;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prayer_window on public.prayer_reports;
create trigger trg_prayer_window
  before insert or update on public.prayer_reports
  for each row execute function public.enforce_prayer_window();

commit;
