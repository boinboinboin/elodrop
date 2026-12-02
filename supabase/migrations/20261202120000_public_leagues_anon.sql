-- EloStonk's public leagues listed to signed-out visitors too (components/elostonk/Leagues.tsx), who join or make one
-- after signing in. The view (*_league_codes_public.sql) runs as its owner and shows only a public league's id, name and
-- size, while it has room; the leagues themselves stay hidden from anyone not in them.
grant select on public.stonk_public_leagues to anon;
