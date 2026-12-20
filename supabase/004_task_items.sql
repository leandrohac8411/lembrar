-- Lembrar: checklist items inside a task. Run once in the SQL Editor (after 003_task_notes.sql). Safe to run again.
-- Each item is {"text": "...", "done": false}. Existing details text becomes one item per line.
alter table public.tasks add column if not exists items jsonb not null default '[]'::jsonb;
alter table public.tasks drop constraint if exists tasks_items_shape;
alter table public.tasks add constraint tasks_items_shape check (
  jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50 and octet_length(items::text) <= 20000
);
update public.tasks t set items = coalesce((
  select jsonb_agg(jsonb_build_object('text', left(btrim(l), 300), 'done', false))
  from regexp_split_to_table(t.notes, E'\n') as l where btrim(l) <> ''
), '[]'::jsonb)
where t.notes is not null and btrim(t.notes) <> '' and t.items = '[]'::jsonb;
grant insert(items), update(items) on public.tasks to authenticated;
notify pgrst, 'reload schema';
