-- Run this once in the Supabase SQL editor after the site is online. It calls the site every minute, so that
-- follow-ups go out on hosts that stop the server between requests, such as Vercel. It isn't a migration,
-- because the address and the key belong to one deployment. Replace both values first.
select vault.create_secret('https://your-site.example', 'site_url');
select vault.create_secret('the value of CRON_KEY', 'cron_key');

create extension if not exists pg_net with schema extensions;
select cron.schedule('send-due-messages', '* * * * *', $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') || '/api/messages/run',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_key')),
    timeout_milliseconds := 30000)
$$);

-- To check it, wait a minute and run: select status_code, content from net._http_response order by id desc limit 3;
-- To stop it: select cron.unschedule('send-due-messages');
