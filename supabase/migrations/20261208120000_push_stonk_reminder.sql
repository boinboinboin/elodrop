-- EloStonk's reminder (README: "Notifications"): on Thursday at 17:00 in Norway, the day before the round locks (Friday
-- 14:00), a member with notifications on gets one if they haven't saved a squad for that round yet, so last round's
-- carries over, but saved one for either of the two rounds before it (an active player, not someone who left the game).
-- Once per member and round. A member can turn this one off and keep the draws' (profiles.stonk_reminders, the account
-- page's Notifications part). The Edge Function push-stonk (supabase/functions) sends it, called by the cron job below.

-- On unless the member turns it off
alter table public.profiles add column if not exists stonk_reminders boolean not null default true;
grant update (stonk_reminders) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The function's memory: who has been reminded about which round
-- ---------------------------------------------------------------------------------------------------------------------
create table public.push_stonk_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  round date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, round)
);
alter table public.push_stonk_sent enable row level security;
-- No policies: only the function (the service role) reads and writes it
grant select, insert on public.push_stonk_sent to service_role;

/** The members to remind now: notifications on (a device) and the reminder too, no squad saved for the round not yet
 *  locked, one saved for either of the two rounds before it, and not reminded about this round yet */
create or replace function public.stonk_reminder_users() returns table (user_id uuid, round date)
language sql stable security definer set search_path = '' as $$
  select p.user_id, public.stonk_next_round()
  from public.profiles p
  where p.stonk_reminders
    and exists (select 1 from public.push_subscriptions d where d.user_id = p.user_id)
    and not exists (select 1 from public.stonk_picks s where s.user_id = p.user_id and s.round = public.stonk_next_round())
    and exists (select 1 from public.stonk_picks s where s.user_id = p.user_id
      and s.round in (public.stonk_next_round() - 7, public.stonk_next_round() - 14))
    and not exists (select 1 from public.push_stonk_sent r where r.user_id = p.user_id and r.round = public.stonk_next_round())
$$;
revoke execute on function public.stonk_reminder_users() from public, anon, authenticated;
grant execute on function public.stonk_reminder_users() to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- Thursdays at 15:00 and 16:00 UTC: one of them is 17:00 in Norway (summer, winter), and the function sends only then
-- ---------------------------------------------------------------------------------------------------------------------
select cron.schedule('push-stonk', '0 15,16 * * 4', $$
  select net.http_post(url := (select value #>> '{}' from public.settings where key = 'functions_url') || '/push-stonk', body := '{}'::jsonb)
$$);
