-- Migrasi 002: perbaikan akses catatan pembinaan (student_notes)
-- Masalah: policy notes_wali_admin berlaku untuk semua perintah dan mengizinkan
-- student_id = auth.uid(), sehingga siswa bisa membaca dan menghapus catatan wali tentang dirinya.
-- Perbaikan: siswa tidak punya akses sama sekali; wali hanya mengelola catatan miliknya; admin penuh.
-- Jalankan sendiri di Supabase SQL Editor. Aman dijalankan ulang.

begin;

drop policy if exists "notes_wali_admin" on public.student_notes;
drop policy if exists "notes_select_wali_admin" on public.student_notes;
drop policy if exists "notes_insert_wali_admin" on public.student_notes;
drop policy if exists "notes_update_wali_admin" on public.student_notes;
drop policy if exists "notes_delete_wali_admin" on public.student_notes;

create policy "notes_select_wali_admin" on public.student_notes for select to authenticated
  using (
    wali_id = auth.uid()
    or public.current_user_role() = 'admin'
  );

create policy "notes_insert_wali_admin" on public.student_notes for insert to authenticated
  with check (
    (public.current_user_role() = 'wali' and wali_id = auth.uid())
    or public.current_user_role() = 'admin'
  );

create policy "notes_update_wali_admin" on public.student_notes for update to authenticated
  using (
    wali_id = auth.uid()
    or public.current_user_role() = 'admin'
  )
  with check (
    wali_id = auth.uid()
    or public.current_user_role() = 'admin'
  );

create policy "notes_delete_wali_admin" on public.student_notes for delete to authenticated
  using (
    wali_id = auth.uid()
    or public.current_user_role() = 'admin'
  );

commit;
