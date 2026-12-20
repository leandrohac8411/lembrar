-- Lembrar: run once on a new Supabase project. All user data is protected by RLS.
begin;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80)
);
create table public.families (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique default replace(gen_random_uuid()::text,'-',''),
  created_at timestamptz not null default now()
);
create table public.family_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index family_members_family_idx on public.family_members(family_id);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
  assigned_to uuid not null references auth.users(id) on delete cascade,
  family_id uuid references public.families(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  category text not null default 'Pessoal' check (char_length(category) between 1 and 60),
  kind text not null default 'task' check (kind in ('task','event','idea')),
  scheduled_at timestamptz,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index tasks_assignment_idx on public.tasks(assigned_to,scheduled_at);
create index tasks_family_idx on public.tasks(family_id);
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint text not null unique check (length(endpoint) <= 4096 and endpoint ~ '^https://'),
  subscription jsonb not null,
  created_at timestamptz not null default now()
);
create index push_user_idx on public.push_subscriptions(user_id);
create table public.reminder_deliveries (
  task_id uuid not null references public.tasks(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  scheduled_at timestamptz not null,
  claimed_at timestamptz not null default now(),
  status text not null default 'sending' check (status in ('sending','sent','failed')),
  attempts int not null default 1,
  primary key(task_id,subscription_id,scheduled_at)
);
create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, requests int not null default 0,
  primary key(user_id,day)
);

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.tasks enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminder_deliveries enable row level security;
alter table public.ai_usage enable row level security;

-- Security definer helpers avoid circular RLS lookups. They only expose the caller's family.
create function public.my_family() returns uuid language sql stable security definer set search_path = '' as $$
  select family_id from public.family_members where user_id=auth.uid()
$$;
create function public.is_member_of(p_family uuid,p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select p_family is not null and p_family=public.my_family()
    and exists(select 1 from public.family_members m where m.family_id=p_family and m.user_id=p_user)
$$;
revoke all on function public.my_family() from public;
revoke all on function public.is_member_of(uuid,uuid) from public;
grant execute on function public.my_family(),public.is_member_of(uuid,uuid) to authenticated;

create policy "own or family profiles" on public.profiles for select to authenticated
using (id=auth.uid() or public.is_member_of(public.my_family(),id));
create policy "update own profile" on public.profiles for update to authenticated
using (id=auth.uid()) with check(id=auth.uid());
create policy "insert own profile" on public.profiles for insert to authenticated
with check (id=auth.uid());
create policy "read own family" on public.families for select to authenticated
using (id=public.my_family());
create policy "read membership" on public.family_members for select to authenticated
using (user_id=auth.uid() or family_id=public.my_family());

create policy "read permitted tasks" on public.tasks for select to authenticated using(
  (family_id is null and created_by=auth.uid() and assigned_to=auth.uid())
  or (family_id is not null and family_id=public.my_family())
);
create policy "create permitted tasks" on public.tasks for insert to authenticated with check(
  created_by=auth.uid() and ((family_id is null and assigned_to=auth.uid())
  or (family_id is not null and public.is_member_of(family_id,assigned_to)))
);
create policy "update permitted tasks" on public.tasks for update to authenticated
using ((family_id is null and created_by=auth.uid() and assigned_to=auth.uid())
 or (family_id is not null and family_id=public.my_family()))
with check ((family_id is null and created_by=auth.uid() and assigned_to=auth.uid())
 or (family_id is not null and public.is_member_of(family_id,assigned_to)));
create policy "delete permitted tasks" on public.tasks for delete to authenticated using(
 (family_id is null and created_by=auth.uid() and assigned_to=auth.uid())
 or (family_id is not null and family_id=public.my_family()));
create policy "read own push" on public.push_subscriptions for select to authenticated using (user_id=auth.uid());
create policy "insert own push" on public.push_subscriptions for insert to authenticated with check(user_id=auth.uid() and subscription->>'endpoint'=endpoint);
create policy "update own push" on public.push_subscriptions for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and subscription->>'endpoint'=endpoint);
create policy "delete own push" on public.push_subscriptions for delete to authenticated using(user_id=auth.uid());

revoke all on public.profiles,public.families,public.family_members,public.tasks,public.push_subscriptions,public.reminder_deliveries,public.ai_usage from anon,authenticated;
grant select on public.profiles,public.families,public.family_members,public.tasks,public.push_subscriptions to authenticated;
grant insert(id,name),update(name) on public.profiles to authenticated;
grant insert(created_by,assigned_to,family_id,title,category,kind,scheduled_at,done) on public.tasks to authenticated;
grant update(title,category,kind,scheduled_at,done,assigned_to) on public.tasks to authenticated;
grant delete on public.tasks to authenticated;
grant insert(user_id,endpoint,subscription), update(user_id,endpoint,subscription),delete on public.push_subscriptions to authenticated;
grant all on public.profiles,public.families,public.family_members,public.tasks,public.push_subscriptions,public.reminder_deliveries,public.ai_usage to service_role;

-- Profile creation for manually invited users.
create function public.on_auth_user_created() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,name)
  values(new.id,left(coalesce(nullif(btrim(new.raw_user_meta_data->>'name'),''),split_part(new.email,'@',1),'Pessoa'),80))
  on conflict(id) do nothing;
  return new;
end $$;
create trigger lembrar_new_user after insert on auth.users for each row execute function public.on_auth_user_created();
insert into public.profiles(id,name) select id,left(coalesce(nullif(btrim(raw_user_meta_data->>'name'),''),split_part(email,'@',1),'Pessoa'),80) from auth.users on conflict(id) do nothing;

create function public.create_family() returns uuid language plpgsql security definer set search_path='' as $$
declare f uuid;
begin
 if auth.uid() is null then raise exception 'Não autenticado'; end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 f:=public.my_family();
 if f is not null then return f; end if;
 insert into public.families default values returning id into f;
 insert into public.family_members(user_id,family_id) values(auth.uid(),f);
 return f;
end $$;
create function public.join_family(p_code text) returns uuid language plpgsql security definer set search_path='' as $$
declare f uuid;
begin
 if auth.uid() is null then raise exception 'Não autenticado'; end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 if public.my_family() is not null then raise exception 'Você já faz parte de uma família'; end if;
 select id into f from public.families where invite_code=lower(btrim(p_code)) for update;
 if f is null then raise exception 'Código inválido ou expirado'; end if;
 insert into public.family_members(user_id,family_id) values(auth.uid(),f);
 update public.families set invite_code=replace(gen_random_uuid()::text,'-','') where id=f;
 return f;
end $$;
create function public.rotate_family_invite() returns text language plpgsql security definer set search_path='' as $$
declare code text;
begin
 update public.families set invite_code=replace(gen_random_uuid()::text,'-','') where id=public.my_family() returning invite_code into code;
 if code is null then raise exception 'Crie uma família primeiro'; end if;
 return code;
end $$;
revoke all on function public.create_family(),public.join_family(text),public.rotate_family_invite() from public;
grant execute on function public.create_family(),public.join_family(text),public.rotate_family_invite() to authenticated;

-- Bound the free API allowance before sending anything to Groq.
create function public.consume_ai_quota(p_limit int default 40) returns boolean language plpgsql security definer set search_path='' as $$
declare n int; d date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if auth.uid() is null then return false; end if;
 insert into public.ai_usage(user_id,day,requests) values(auth.uid(),d,1)
 on conflict (user_id,day) do update set requests=public.ai_usage.requests+1
 where public.ai_usage.requests<least(greatest(p_limit,1),40)
 returning requests into n;
 return n is not null;
end $$;
revoke all on function public.consume_ai_quota(int) from public;
grant execute on function public.consume_ai_quota(int) to authenticated;

-- Privileged atomic claim. No task contents are returned, so lock-screen reminders are private.
create function public.claim_due_reminders() returns table(task_id uuid, subscription_id uuid, scheduled_at timestamptz, subscription jsonb)
language sql security definer set search_path='' as $$
 with candidates as (
   select t.id as task_id,s.id as subscription_id,t.scheduled_at
   from public.tasks t join public.push_subscriptions s on s.user_id=t.assigned_to
   left join public.reminder_deliveries d on d.task_id=t.id and d.subscription_id=s.id and d.scheduled_at=t.scheduled_at
   where not t.done and t.scheduled_at<=now() and t.scheduled_at>now()-interval '2 hours'
     and (d.task_id is null or (d.status<>'sent' and d.attempts<3 and d.claimed_at<now()-interval '5 minutes'))
   order by t.scheduled_at limit 75
 ), claimed as (
   insert into public.reminder_deliveries as rd(task_id,subscription_id,scheduled_at)
   select c.task_id,c.subscription_id,c.scheduled_at from candidates c
   on conflict on constraint reminder_deliveries_pkey do update set
   status='sending',claimed_at=now(),attempts=rd.attempts+1
   where rd.status<>'sent' and rd.attempts<3 and rd.claimed_at<now()-interval '5 minutes'
   returning rd.task_id,rd.subscription_id,rd.scheduled_at
 )
 select c.task_id,c.subscription_id,c.scheduled_at,s.subscription from claimed c join public.push_subscriptions s on s.id=c.subscription_id
$$;
revoke all on function public.claim_due_reminders() from public,anon,authenticated;
grant execute on function public.claim_due_reminders() to service_role;
commit;
