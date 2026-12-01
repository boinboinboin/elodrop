-- The traffic watch (.github/workflows/traffic-watch.yml, pipeline/tools/traffic-watch.mjs), started from here every
-- 3 hours (at :40). GitHub's own schedule ran it every 9 hours or so instead of every 3 (Nov 2026: gaps of up to 16
-- hours), so a scraper's burst could pass unseen (Nov 30, 03:00 UTC: 26,000 ISR write units in one hour). GitHub's
-- schedule stays as the fallback: a run looks back to the last one, so one more does no harm.
--
-- start_workflow(file) starts any of the repository's workflows on main, as the nightly's pipeline_nightly()
-- (*_pipeline_nightly.sql) does, with the same token in Vault (github_actions_token: "Actions: Read and write" on the
-- repository alone). To start the watch by hand: select public.start_workflow('traffic-watch.yml');
-- How the runs went: select status, return_message, start_time from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'traffic-watch') order by start_time desc limit 8;
-- Safe to run again.

create extension if not exists http with schema extensions;

/** Starts a workflow of the repository on main (its file in .github/workflows), with `inputs` if it takes any */
create or replace function public.start_workflow(workflow text, inputs jsonb default '{}') returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := (select decrypted_secret from vault.decrypted_secrets where name = 'github_actions_token');
  res record;
begin
  -- Only a workflow's file name: nothing that could reach another path of the API
  if workflow !~ '^[A-Za-z0-9_-]+\.ya?ml$' then
    raise exception 'Not a workflow file: %', workflow;
  end if;
  if token is null then
    raise exception 'No GitHub token in Vault (github_actions_token): % waits for GitHub''s schedule', workflow;
  end if;
  select status, content into res from extensions.http((
    'POST',
    'https://api.github.com/repos/boinboinboin/elodrop/actions/workflows/' || workflow || '/dispatches',
    array[
      extensions.http_header('Authorization', 'Bearer ' || token),
      extensions.http_header('Accept', 'application/vnd.github+json'),
      extensions.http_header('X-GitHub-Api-Version', '2022-11-28'),
      extensions.http_header('User-Agent', 'elodrop-cron')
    ],
    'application/json',
    jsonb_build_object('ref', 'main', 'inputs', inputs)::text
  )::extensions.http_request);
  -- Started: 204 (or 200, with the run's details). Otherwise the error is kept in cron.job_run_details, and GitHub's
  -- schedule runs it later instead
  if res.status not in (200, 204) then
    raise exception 'GitHub answered %: %', res.status, left(res.content, 300);
  end if;
  return 'started';
end
$$;
-- Only the cron jobs (and the owner, in the SQL editor): the site's users can't start runs
revoke execute on function public.start_workflow(text, jsonb) from public, anon, authenticated;

select cron.schedule('traffic-watch', '40 */3 * * *', $$select public.start_workflow('traffic-watch.yml')$$);
