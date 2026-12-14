-- EloStonk's seasons are half years from 2027, when the scoring changed (pipeline/site/elostonk.mjs: a tenth of the
-- points, tournaments by placement): spring (January to June) and fall (July to December), each its own table, the
-- earlier ones kept. A season is year × 10 + 1 (spring) or 2 (fall): 20262 is fall 2026 (the first rounds, the old
-- scoring), 20271 spring 2027; they sort in order (web/utils/rounds.ts seasonOfRound, in step). All time counts the new
-- scoring only, from 1 January 2027: the old points were ten times bigger.
--
-- A materialized view can't be changed in place, so stonk_scores_mv is made again, and with it everything built on it
-- (dropped by cascade), each as its latest migration has it (*_stonk_catch_up.sql, *_stonk_rules_leagues_standings.sql).
-- They're filled as they're made; stonk_refresh() refreshes them by name, unchanged.

drop materialized view if exists public.stonk_scores_mv cascade;

/** Each squad's points in each round, and its season (weekly) */
create materialized view public.stonk_scores_mv as
  select q.round,
    (extract(year from q.round) * 10 + case when extract(month from q.round) >= 7 then 2 else 1 end)::integer as season,
    q.user_id,
    coalesce(sum(pt.points * case when pt.player_id = q.captain then 2 else 1 end), 0)::numeric(8, 1) as points,
    r.final
  from public.stonk_squads_mv q
  join public.stonk_rounds r on r.round = q.round
  left join public.stonk_points pt on pt.round = q.round and pt.player_id = any (q.players)
  group by q.round, q.user_id, r.final;
create index stonk_scores_mv_round_idx on public.stonk_scores_mv (round);
create index stonk_scores_mv_season_idx on public.stonk_scores_mv (season);

/** Each member's season and all time (the new scoring's rounds, from 2027): points, rounds played and the best round (weekly) */
create materialized view public.stonk_totals_mv as
  select season, user_id, sum(points)::numeric(10, 1) as points, count(*)::integer as rounds, max(points) as best
  from public.stonk_scores_mv group by season, user_id
  union all
  select null, user_id, sum(points)::numeric(10, 1), count(*)::integer, max(points)
  from public.stonk_scores_mv where round >= date '2027-01-01' group by user_id;
create index stonk_totals_mv_season_idx on public.stonk_totals_mv (season);

/** Each member's season total, rank and round rank after every round they played (weekly, with the scores) */
create materialized view public.stonk_standings_mv as
  select season, round, user_id, total,
    rank() over (partition by season, round order by total desc)::integer as rank,
    count(*) over (partition by season, round)::integer as entries,
    rank() over (partition by season, round order by points desc)::integer as round_rank
  from (
    select season, round, user_id, points, sum(points) over (partition by season, user_id order by round)::numeric(10, 1) as total
    from public.stonk_scores_mv
  ) s;
create index stonk_standings_mv_season_user_id_idx on public.stonk_standings_mv (season, user_id);

-- None of them is read directly: only through the views below
revoke all on public.stonk_scores_mv, public.stonk_totals_mv, public.stonk_standings_mv from anon, authenticated;

/** Each squad's points in each round, by nickname (the user's id stays inside) */
create view public.stonk_round_scores as
  select s.round, s.season, pr.nickname, s.points, s.final
  from public.stonk_scores_mv s
  join public.profiles pr on pr.user_id = s.user_id and not pr.hidden;
grant select on public.stonk_round_scores to anon, authenticated;

/** The season's table, ranked */
create view public.stonk_season_table as
  select t.season, pr.nickname, t.points, t.rounds, t.best, rank() over (partition by t.season order by t.points desc)::integer as rank
  from public.stonk_totals_mv t
  join public.profiles pr on pr.user_id = t.user_id and not pr.hidden
  where t.season is not null;
grant select on public.stonk_season_table to anon, authenticated;

/** All time, ranked */
create view public.stonk_alltime_table as
  select pr.nickname, t.points, t.rounds, t.best, rank() over (order by t.points desc)::integer as rank
  from public.stonk_totals_mv t
  join public.profiles pr on pr.user_id = t.user_id and not pr.hidden
  where t.season is null;
grant select on public.stonk_alltime_table to anon, authenticated;

/** The standings by nickname: a member's rank after each round, for their chart */
create view public.stonk_standings as
  select s.season, s.round, pr.nickname, s.total, s.rank, s.entries, s.round_rank
  from public.stonk_standings_mv s
  join public.profiles pr on pr.user_id = s.user_id and not pr.hidden;
grant select on public.stonk_standings to anon, authenticated;

/** A league's table, for its members only: the season's points and round wins (the league's best score in a round, ties
 *  to each), weekly as the leaderboards */
create view public.stonk_league_table as
  select m.league_id, t.season, pr.nickname, t.points, t.rounds, t.best,
    rank() over (partition by m.league_id, t.season order by t.points desc)::integer as rank,
    (select count(*)::integer from public.stonk_scores_mv s
      where s.user_id = m.user_id and s.season = t.season
        and s.points = (select max(o.points) from public.stonk_scores_mv o
          join public.stonk_league_members om on om.user_id = o.user_id and om.league_id = m.league_id
          join public.profiles op on op.user_id = o.user_id and not op.hidden
          where o.round = s.round)) as wins
  from public.stonk_league_members m
  join public.profiles pr on pr.user_id = m.user_id and not pr.hidden
  join public.stonk_totals_mv t on t.user_id = m.user_id and t.season is not null
  where public.is_league_member(m.league_id);
grant select on public.stonk_league_table to authenticated;

/** A league's round tables, for its members only */
create view public.stonk_league_round_scores as
  select m.league_id, s.round, s.season, pr.nickname, s.points, s.final
  from public.stonk_league_members m
  join public.profiles pr on pr.user_id = m.user_id and not pr.hidden
  join public.stonk_scores_mv s on s.user_id = m.user_id
  where public.is_league_member(m.league_id);
grant select on public.stonk_league_round_scores to authenticated;
