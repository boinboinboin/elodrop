-- The nightly pipeline run's start (supabase/migrations/*_pipeline_nightly.sql). Run with `pnpm dlx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is((select schedule from cron.job where jobname = 'pipeline-nightly'), '15 2 * * *', 'started every night at 02:15 UTC (*_pipeline_nightly_later.sql)');

-- Only the cron job (the owner) starts runs: not the site's visitors nor its members
select set_config('role', 'anon', true);
select throws_ok($$select public.pipeline_nightly()$$, '42501', null, 'not a visitor');
select set_config('role', 'authenticated', true);
select throws_ok($$select public.pipeline_nightly()$$, '42501', null, 'nor a member');

-- Without a token in Vault it fails (kept in cron.job_run_details) without asking GitHub
select set_config('role', 'postgres', true);
delete from vault.secrets where name = 'github_actions_token';
select throws_ok($$select public.pipeline_nightly()$$, 'P0001', null, 'no token: an error, not a request');

select * from finish();
rollback;
