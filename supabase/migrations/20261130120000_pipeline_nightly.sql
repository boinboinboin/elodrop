-- The nightly pipeline run (.github/workflows/pipeline.yml), started from here at 01:15 UTC (02:15 in Norway in winter,
-- 03:15 in summer). GitHub's own schedule started it 7 to 9 hours late (Nov 2026: between 07:30 and 11:00 UTC), while a
-- run asked for through GitHub's API starts at once. The run's `nightly` input makes it run as a scheduled one (not as a
-- manual one, which would rebuild everything every night). GitHub's schedule stays as the fallback: it stops at once
-- when a run asked for that day has already succeeded. Safe to run again.
--
-- The GitHub token is kept in Vault, never in a table (the settings are public): a fine-grained token for the
-- repository only, with the permission "Actions: Read and write" alone (it starts runs; it can't change the code).
-- The owner saves it in the SQL editor:
--   select vault.create_secret('<token>', 'github_actions_token', 'Starts the nightly pipeline run (pipeline_nightly)');
-- and, when it's renewed:
--   select vault.update_secret((select id from vault.secrets where name = 'github_actions_token'), '<new token>');
-- To start a run by hand (as the nightly one): select public.pipeline_nightly();
-- How the last nights went: select status, return_message, start_time from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'pipeline-nightly') order by start_time desc limit 7;

create extension if not exists http with schema extensions;

create or replace function public.pipeline_nightly() returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := (select decrypted_secret from vault.decrypted_secrets where name = 'github_actions_token');
  res record;
begin
  if token is null then
    raise exception 'No GitHub token in Vault (github_actions_token): the run waits for GitHub''s schedule';
  end if;
  select status, content into res from extensions.http((
    'POST',
    'https://api.github.com/repos/boinboinboin/elodrop/actions/workflows/pipeline.yml/dispatches',
    array[
      extensions.http_header('Authorization', 'Bearer ' || token),
      extensions.http_header('Accept', 'application/vnd.github+json'),
      extensions.http_header('X-GitHub-Api-Version', '2022-11-28'),
      extensions.http_header('User-Agent', 'elodrop-nightly')
    ],
    'application/json',
    '{"ref": "main", "inputs": {"nightly": "true"}}'
  )::extensions.http_request);
  -- Started: 204 (or 200, with the run's details). Otherwise the error is kept in cron.job_run_details, and GitHub's
  -- schedule runs it later instead
  if res.status not in (200, 204) then
    raise exception 'GitHub answered %: %', res.status, left(res.content, 300);
  end if;
  return 'started';
end
$$;
-- Only the cron job (and the owner, in the SQL editor): the site's users can't start runs
revoke execute on function public.pipeline_nightly() from public, anon, authenticated;

select cron.schedule('pipeline-nightly', '15 1 * * *', $$select public.pipeline_nightly()$$);
