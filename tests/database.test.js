import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333';
test('Postgres schema: separate private tasks, family assignments, quota and reminder claims',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; grant usage on schema auth to authenticated,service_role;
   create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant execute on function auth.uid() to authenticated,service_role;`);
  await db.exec(await readFile(new URL('../supabase/001_schema.sql',import.meta.url),'utf8'));
  const notesSql=await readFile(new URL('../supabase/003_task_notes.sql',import.meta.url),'utf8');await db.exec(notesSql);await db.exec(notesSql);const itemsSql=await readFile(new URL('../supabase/004_task_items.sql',import.meta.url),'utf8');
  await db.query("insert into auth.users(id,email) values ($1,'a@example.test'),($2,'b@example.test'),($3,'c@example.test')",[A,B,C]);
  const as=async id=>{await db.exec('reset role; set role authenticated;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
  await as(A);
  await db.query("insert into public.tasks(assigned_to,title) values($1,'Privada A')",[A]);
  assert.equal((await db.query('select count(*)::int n from public.tasks')).rows[0].n,1);
  const f=(await db.query('select public.create_family() as id')).rows[0].id;
  const code=(await db.query('select invite_code from public.families')).rows[0].invite_code;
  await as(B);assert.equal((await db.query('select count(*)::int n from public.tasks')).rows[0].n,0);
  await db.query('select public.join_family($1)',[code]);assert.equal((await db.query('select count(*)::int n from public.family_members')).rows[0].n,2);
  await db.query("insert into public.tasks(assigned_to,family_id,title,scheduled_at) values($1,$2,'Compartilhada',now()-interval '1 minute')",[A,f]);
  await assert.rejects(()=>db.query("insert into public.tasks(assigned_to,title) values($1,'Inválida')",[A]));
  await as(A);assert.equal((await db.query('select count(*)::int n from public.tasks')).rows[0].n,2);
  await db.query("update public.tasks set notes='Levar documentos' where title='Privada A'");assert.equal((await db.query("select notes from public.tasks where title='Privada A'")).rows[0].notes,'Levar documentos');
  await assert.rejects(()=>db.query('update public.tasks set notes=repeat($1,2001)',['x']));
  await db.query("update public.tasks set notes=$1 where title='Privada A'",['Levar documentos\n\n  Ligar antes  ']);
  await db.exec('reset role;');await db.exec(itemsSql);await db.exec(itemsSql);await as(A);
  assert.deepEqual((await db.query("select items from public.tasks where title='Privada A'")).rows[0].items,[{text:'Levar documentos',done:false},{text:'Ligar antes',done:false}]);
  await db.query("update public.tasks set items=$1 where title='Privada A'",[JSON.stringify([{text:'Feito',done:true}])]);
  await assert.rejects(()=>db.query("update public.tasks set items='{}'::jsonb where title='Privada A'"));
  await db.query("insert into public.push_subscriptions(user_id,endpoint,subscription) values($1,'https://fcm.googleapis.com/fcm/send/test','{\"endpoint\":\"https://fcm.googleapis.com/fcm/send/test\"}')",[A]);
  assert.equal((await db.query('select public.consume_ai_quota(1) as allowed')).rows[0].allowed,true);
  assert.equal((await db.query('select public.consume_ai_quota(1) as allowed')).rows[0].allowed,false);
  await as(C);assert.equal((await db.query('select count(*)::int n from public.tasks')).rows[0].n,0);
  await assert.rejects(()=>db.query('select public.join_family($1)',[code]));
  await db.exec('reset role; set role service_role;');
  assert.equal((await db.query('select * from public.claim_due_reminders()')).rows.length,1);
  assert.equal((await db.query('select * from public.claim_due_reminders()')).rows.length,0);
 }finally{await db.close();}
});
