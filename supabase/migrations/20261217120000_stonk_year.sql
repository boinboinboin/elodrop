-- EloStonk's calendar years, for the year in review (web/components/year-in-review, /year/<year> and /year/<year>/me):
-- the managers' table of a year and the players' year as stocks. A year never mixes the two scorings (the old one
-- through 2026, the new one from 1 January 2027), so its points add up: 2026 is the fall 2026 season. Read in the
-- browser, as the leaderboards are; anon too (the public story), names only by nickname, hidden profiles left out.

/** Each member's year: points, rounds played, the best round, ranked (weekly, with the scores) */
create or replace view public.stonk_year_table as
  select t.year, pr.nickname, t.points, t.rounds, t.best, rank() over (partition by t.year order by t.points desc)::integer as rank
  from (
    select extract(year from round)::integer as year, user_id, sum(points)::numeric(10, 1) as points, count(*)::integer as rounds, max(points) as best
    from public.stonk_scores_mv
    group by 1, user_id
  ) t
  join public.profiles pr on pr.user_id = t.user_id and not pr.hidden;
grant select on public.stonk_year_table to anon, authenticated;

/** Each player's year as a stock: points, matches, rounds with a match, the best round, how many squads picked them and
 *  made them captain (over the rounds), ranked by points (nightly, with the points) */
create or replace view public.stonk_year_players as
  select y.year, y.player_id, sp.name, y.points, y.matches, y.rounds, y.best, y.picks, y.captains,
    rank() over (partition by y.year order by y.points desc)::integer as rank
  from (
    select extract(year from pt.round)::integer as year, pt.player_id,
      sum(pt.points)::numeric(10, 1) as points, sum(pt.matches)::integer as matches,
      (count(*) filter (where pt.matches > 0))::integer as rounds, max(pt.points) as best,
      coalesce(sum(o.picks), 0)::integer as picks, coalesce(sum(o.captains), 0)::integer as captains
    from public.stonk_points pt
    left join public.stonk_ownership_mv o on o.round = pt.round and o.player_id = pt.player_id
    group by 1, pt.player_id
  ) y
  left join public.stonk_players sp on sp.player_id = y.player_id;
grant select on public.stonk_year_players to anon, authenticated;
