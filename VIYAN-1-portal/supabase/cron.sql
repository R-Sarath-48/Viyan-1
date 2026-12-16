-- Hourly trigger for the alerts function. The function itself only acts at the
-- "Daily alert time" set on the admin page (default 20:00 IST), so you never need to edit this again.
-- 1. Database → Extensions: enable pg_cron and pg_net.
-- 2. Replace the three <...> values below, then run this in the SQL editor.
select cron.schedule(
  'viyan-alerts-hourly',
  '0 * * * *',
  $$
  select net.http_post(
    url     := 'https://<PROJECT-REF>.supabase.co/functions/v1/alerts',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer <ANON-KEY>',
      'x-cron-secret', '<CRON_SECRET>'),
    body    := '{"mode":"daily"}'::jsonb
  );
  $$
);
-- To stop it:  select cron.unschedule('viyan-alerts-hourly');
