-- EloStonk's rounds without play: a round with no tournament on any of its days and no senior team match (Christmas,
-- the summer) gets no Thursday reminder before it, and once played wins no one a league round (everyone has 0, and ties
-- would give each a win), nor is it the "last round" whose winners the leagues show.
--
-- Ahead: the pipeline says which of the next two rounds have play (elostonk/players.json `scheduled`, from the season
-- plan's tournaments and the team fixtures: pipeline/site/elostonk.mjs), kept in stonk_schedule by the nightly import.
-- A round it hasn't said anything about is reminded of as before. Played: a round has play if any player who can be
-- picked had a match in it (stonk_points.matches).

-- ---------------------------------------------------------------------------------------------------------------------
-- Ahead: the coming rounds with and without play
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.stonk_schedule (
  round date primary key,
  scheduled boolean not null,
  updated_at timestamptz not null default now()
);
alter table public.stonk_schedule enable row level security;
-- No policies: only the import and the reminder (security definer) read and write it

-- The nightly import (as in *_stonk_rules_leagues_standings.sql), now with the coming rounds' play
create or replace function public.stonk_import() returns text
language plpgsql security definer set search_path = '' as $$
declare
  base text := (select value #>> '{}' from public.settings where key = 'data_url');
  res record;
  players jsonb;
  file jsonb;
  r text;
  imported integer := 0;
begin
  select status, content into res from extensions.http_get(base || '/elostonk/players.json');
  -- Not there yet (before the pipeline's first export with the game) or the bucket away: nothing changes tonight
  if res.status <> 200 then
    return format('players.json: %s, nothing imported', res.status);
  end if;
  players := res.content::jsonb;
  update public.stonk_players set eligible = false where eligible;
  insert into public.stonk_players (player_id, name, club, gender, eligible, updated_at)
    select (p ->> 0)::integer, p ->> 1, p ->> 2, p ->> 3, true, now()
    from jsonb_array_elements(players -> 'players') p
  on conflict (player_id) do update set name = excluded.name, club = excluded.club, gender = excluded.gender, eligible = true, updated_at = now();

  -- The coming rounds with and without play (not in a file from before it was added)
  insert into public.stonk_schedule (round, scheduled, updated_at)
    select key::date, value::boolean, now() from jsonb_each_text(coalesce(players -> 'scheduled', '{}'::jsonb))
  on conflict (round) do update set scheduled = excluded.scheduled, updated_at = now();

  for r in select jsonb_array_elements_text(players -> 'rounds') loop
    -- A final round is imported once
    continue when exists (select 1 from public.stonk_rounds where round = r::date and final);
    select status, content into res from extensions.http_get(base || '/elostonk/rounds/' || r || '.json');
    continue when res.status <> 200;
    file := res.content::jsonb;
    insert into public.stonk_rounds (round, final, imported_at) values (r::date, (file ->> 'final')::boolean, now())
      on conflict (round) do update set final = excluded.final, imported_at = now();
    delete from public.stonk_points where round = r::date;
    insert into public.stonk_points (round, player_id, points, matches)
      select r::date, key::integer, (value ->> 0)::numeric, (value ->> 1)::integer from jsonb_each(file -> 'points');
    imported := imported + 1;
  end loop;
  return format('%s players, %s rounds', jsonb_array_length(players -> 'players'), imported);
end
$$;
revoke execute on function public.stonk_import() from public, anon, authenticated;

/** The members to remind now (as in *_push_stonk_reminder.sql), and only before a round with play: not one the
 *  pipeline says has none */
create or replace function public.stonk_reminder_users() returns table (user_id uuid, round date)
language sql stable security definer set search_path = '' as $$
  select p.user_id, public.stonk_next_round()
  from public.profiles p
  where p.stonk_reminders
    and not exists (select 1 from public.stonk_schedule q where q.round = public.stonk_next_round() and not q.scheduled)
    and exists (select 1 from public.push_subscriptions d where d.user_id = p.user_id)
    and not exists (select 1 from public.stonk_picks s where s.user_id = p.user_id and s.round = public.stonk_next_round())
    and exists (select 1 from public.stonk_picks s where s.user_id = p.user_id
      and s.round in (public.stonk_next_round() - 7, public.stonk_next_round() - 14))
    and not exists (select 1 from public.push_stonk_sent r where r.user_id = p.user_id and r.round = public.stonk_next_round())
$$;
revoke execute on function public.stonk_reminder_users() from public, anon, authenticated;
grant execute on function public.stonk_reminder_users() to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- Played: no wins in a round without play
-- ---------------------------------------------------------------------------------------------------------------------
/** Each squad's points in each round, by nickname (as in *_stonk_half_year_seasons.sql), and whether the round had
 *  play (the leagues' last round with winners is the newest that had) */
create or replace view public.stonk_round_scores as
  select s.round, s.season, pr.nickname, s.points, s.final,
    exists (select 1 from public.stonk_points pt where pt.round = s.round and pt.matches > 0) as played
  from public.stonk_scores_mv s
  join public.profiles pr on pr.user_id = s.user_id and not pr.hidden;
grant select on public.stonk_round_scores to anon, authenticated;

/** A league's table (as in *_stonk_half_year_seasons.sql), its round wins counting only rounds with play */
create or replace view public.stonk_league_table as
  select m.league_id, t.season, pr.nickname, t.points, t.rounds, t.best,
    rank() over (partition by m.league_id, t.season order by t.points desc)::integer as rank,
    (select count(*)::integer from public.stonk_scores_mv s
      where s.user_id = m.user_id and s.season = t.season
        and exists (select 1 from public.stonk_points pt where pt.round = s.round and pt.matches > 0)
        and s.points = (select max(o.points) from public.stonk_scores_mv o
          join public.stonk_league_members om on om.user_id = o.user_id and om.league_id = m.league_id
          join public.profiles op on op.user_id = o.user_id and not op.hidden
          where o.round = s.round)) as wins
  from public.stonk_league_members m
  join public.profiles pr on pr.user_id = m.user_id and not pr.hidden
  join public.stonk_totals_mv t on t.user_id = m.user_id and t.season is not null
  where public.is_league_member(m.league_id);
grant select on public.stonk_league_table to authenticated;
