-- Run only after deployment. Replace the two placeholders, keep the secret private.
-- Enable Cron, pg_net and Vault in the Supabase dashboard if not already enabled.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('https://SEU-PROJETO.vercel.app/api/reminders','lembrar_reminder_url');
select vault.create_secret('MESMO_CRON_SECRET_DA_VERCEL','lembrar_reminder_secret');
select cron.schedule('lembrar-reminders','* * * * *',$$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='lembrar_reminder_url'),
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='lembrar_reminder_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
$$);
-- To disable reminders: select cron.unschedule('lembrar-reminders');
