-- EloStonk's Thursday reminder: who gets it (supabase/migrations/*_push_stonk_reminder.sql). Run with
-- `pnpm dlx supabase test db` (the local stack running).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- e1: saved for last round; e2: for the round before; e3: only three rounds ago; e4: already saved for the next round;
-- e5: no device; e6: the reminder turned off
insert into auth.users (id, email, created_at, aud, role)
  select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'e' || n || '@example.com', now(), 'authenticated', 'authenticated' from generate_series(1, 6) n;
insert into public.profiles (user_id, nickname, birth_year, stonk_reminders)
  select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'Echo' || n, 1990, n <> 6 from generate_series(1, 6) n;
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'https://push.example/e' || n, 'key', 'secret' from generate_series(1, 6) n where n <> 5;

-- Squads for past rounds, past the trigger that saves for the next round only
alter table public.stonk_picks disable trigger check_picks;
insert into public.stonk_picks (user_id, round, players, captain) values
  ('00000000-0000-0000-0000-0000000000e1', public.stonk_next_round() - 7, '{1,2,3,4,5}', 1),
  ('00000000-0000-0000-0000-0000000000e2', public.stonk_next_round() - 14, '{1,2,3,4,5}', 1),
  ('00000000-0000-0000-0000-0000000000e3', public.stonk_next_round() - 21, '{1,2,3,4,5}', 1),
  ('00000000-0000-0000-0000-0000000000e4', public.stonk_next_round() - 7, '{1,2,3,4,5}', 1),
  ('00000000-0000-0000-0000-0000000000e4', public.stonk_next_round(), '{1,2,3,4,5}', 1),
  ('00000000-0000-0000-0000-0000000000e5', public.stonk_next_round() - 7, '{1,2,3,4,5}', 1),
  ('00000000-0000-0000-0000-0000000000e6', public.stonk_next_round() - 7, '{1,2,3,4,5}', 1);
alter table public.stonk_picks enable trigger check_picks;

create function pg_temp.reminded() returns uuid[] language sql as $$
  select coalesce(array_agg(user_id order by user_id), '{}') from public.stonk_reminder_users()
$$;
create function pg_temp.as_user(id text) returns void language sql as $$
  select set_config('role', 'authenticated', true), set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.as_owner() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true)
$$;

select ok('00000000-0000-0000-0000-0000000000e1' = any (pg_temp.reminded()), 'saved for last round, not this one: reminded');
select ok('00000000-0000-0000-0000-0000000000e2' = any (pg_temp.reminded()), 'saved for the round before: reminded');
select ok(not '00000000-0000-0000-0000-0000000000e3' = any (pg_temp.reminded()), 'saved three rounds ago only: not');
select ok(not '00000000-0000-0000-0000-0000000000e4' = any (pg_temp.reminded()), 'saved for the next round already: not');
select ok(not '00000000-0000-0000-0000-0000000000e5' = any (pg_temp.reminded()), 'no device: not');
select ok(not '00000000-0000-0000-0000-0000000000e6' = any (pg_temp.reminded()), 'the reminder turned off: not');
select is((select round from public.stonk_reminder_users() limit 1), public.stonk_next_round(), 'about the round not yet locked');

-- A round without play (*_stonk_quiet_rounds.sql): no one is reminded; one with play, or not known, as before
insert into public.stonk_schedule (round, scheduled) values (public.stonk_next_round(), false);
select is(cardinality(pg_temp.reminded()), 0, 'before a round without play: no one');
update public.stonk_schedule set scheduled = true where round = public.stonk_next_round();
select ok('00000000-0000-0000-0000-0000000000e1' = any (pg_temp.reminded()), 'before a round with play: as before');

insert into public.push_stonk_sent (user_id, round) values ('00000000-0000-0000-0000-0000000000e1', public.stonk_next_round());
select ok(not '00000000-0000-0000-0000-0000000000e1' = any (pg_temp.reminded()), 'once per round');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select throws_ok($$select * from stonk_reminder_users()$$, '42501', null, 'a member can''t list who is reminded');
update profiles set stonk_reminders = false where user_id = '00000000-0000-0000-0000-0000000000e1';
select pg_temp.as_owner();
select is((select stonk_reminders from public.profiles where user_id = '00000000-0000-0000-0000-0000000000e1'), false, 'a member turns their reminder off');

select * from finish();
rollback;
