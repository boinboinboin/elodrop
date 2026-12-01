-- The traffic watch's start (supabase/migrations/*_traffic_watch_trigger.sql). Run with `pnpm dlx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is((select command from cron.job where jobname = 'traffic-watch'), $$select public.start_workflow('traffic-watch.yml')$$, 'the cron job starts the watch');
select is((select schedule from cron.job where jobname = 'traffic-watch'), '40 */3 * * *', 'every 3 hours, at :40');

-- Only the cron jobs (the owner) start runs: not the site's visitors nor its members
select set_config('role', 'anon', true);
select throws_ok($$select public.start_workflow('traffic-watch.yml')$$, '42501', null, 'not a visitor');
select set_config('role', 'authenticated', true);
select throws_ok($$select public.start_workflow('traffic-watch.yml')$$, '42501', null, 'nor a member');

-- Only a workflow's file name, nothing else of GitHub's API
select set_config('role', 'postgres', true);
select throws_ok($$select public.start_workflow('../../issues')$$, 'P0001', 'Not a workflow file: ../../issues', 'only a workflow file');

-- Without a token in Vault it fails (kept in cron.job_run_details) without asking GitHub
delete from vault.secrets where name = 'github_actions_token';
select throws_ok($$select public.start_workflow('traffic-watch.yml')$$, 'P0001', null, 'no token: an error, not a request');

select * from finish();
rollback;
