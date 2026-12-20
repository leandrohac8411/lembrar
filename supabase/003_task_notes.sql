-- Lembrar: task details. Run once in the SQL Editor on a database created with 001_schema.sql.
-- Safe to run again.
alter table public.tasks add column if not exists notes text;
alter table public.tasks drop constraint if exists tasks_notes_length;
alter table public.tasks add constraint tasks_notes_length check (notes is null or char_length(notes) <= 2000);
grant insert(notes), update(notes) on public.tasks to authenticated;
notify pgrst, 'reload schema';
