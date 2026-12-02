-- The nightly pipeline run an hour later: 02:15 UTC (03:15 in Norway in winter, 04:15 in summer), started by
-- pipeline_nightly() (*_pipeline_nightly.sql) as before. It takes 6 to 21 minutes, then deploys the day's merges
-- (.github/workflows/deploy.yml), well before EloStonk's import of its files at 04:00 UTC (*_elostonk.sql: stonk-import).
-- GitHub's fallback schedule moves with it (.github/workflows/pipeline.yml). Safe to run again: cron.schedule replaces
-- the job of the same name.
select cron.schedule('pipeline-nightly', '15 2 * * *', $$select public.pipeline_nightly()$$);
