-- The players' EloStonk year (*_stonk_year.sql) counted every imported round, also those before the game opened (the
-- first squads played the round of 20 November 2026; the points go back to 9 October): only the rounds with a squad
-- count now, so a player's year is what they could have earned a manager. With it each player's best round (its day),
-- for the personal story's "you as a stock". stonk_squads_mv is refreshed nightly, as the points are.

/** Each player's year as a stock, in the rounds with a squad: points, matches, rounds with a match, the best round and
 *  its day, how many squads picked them and made them captain, ranked by points (nightly, with the points) */
create or replace view public.stonk_year_players as
  select y.year, y.player_id, sp.name, y.points, y.matches, y.rounds, y.best, y.picks, y.captains,
    rank() over (partition by y.year order by y.points desc)::integer as rank,
    y.best_round
  from (
    select extract(year from pt.round)::integer as year, pt.player_id,
      sum(pt.points)::numeric(10, 1) as points, sum(pt.matches)::integer as matches,
      (count(*) filter (where pt.matches > 0))::integer as rounds, max(pt.points) as best,
      coalesce(sum(o.picks), 0)::integer as picks, coalesce(sum(o.captains), 0)::integer as captains,
      (array_agg(pt.round order by pt.points desc, pt.round) filter (where pt.matches > 0))[1] as best_round
    from public.stonk_points pt
    left join public.stonk_ownership_mv o on o.round = pt.round and o.player_id = pt.player_id
    where exists (select 1 from public.stonk_squads_mv q where q.round = pt.round)
    group by 1, pt.player_id
  ) y
  left join public.stonk_players sp on sp.player_id = y.player_id;
grant select on public.stonk_year_players to anon, authenticated;
