-- 0022 — THE JOURNEY IS NOT IN THE HEADLINE (tests/analytics.mjs §6f)
--
-- WHY (the operator): "The headline win rate counts prologue games (100% by
-- design), showing 84%. Exclude prologue runs from the headline win rate and
-- finished rate; show them in the Prologue section only." Every new device
-- plays the three guided games first (0018's modes 'prologue_1',
-- 'prologue_2', 'prologue_3'), and each is MADE to be won: counted beside
-- the full game they lift its win rate and its finished rate by design, and
-- a release that only grew the journey read "Better".
--
-- WHAT. The headline (analytics__window) and the dashboard door's own tables
-- (analytics_dashboard) leave the journey's games out — unless the
-- difficulty filter names a journey game itself, when they are what was
-- asked for. The headline describes the FULL GAME; the journey has its own
-- section (0018's analytics_prologue, untouched: it reads analytics__games,
-- which is untouched too, as are analytics_devices, analytics_first_quick
-- and the gold and traffic doors). So:
--   * games, won / lost / quit / left / open, FINISHED and WIN RATE, games
--     per player, the medians, hours, left early, time per player — the
--     full game's games alone;
--   * PLAYERS, NEW, PLAYED AGAIN and the FIRST-GAME HOOK are the full
--     game's too: a player is new to it the first time they start a game
--     that is not the journey's, "played again" is a second such game within
--     the week, and the hook scores that first such game. Read with the
--     journey in, every new device's "first game" was the journey's game 1
--     (about five minutes by design, so the hook read low) and its game 2
--     was "played again" (so that read high) — the win rate's distortion
--     again. The journey's own played-again is the Prologue section's;
--   * every table the dashboard door draws from the same games — the days,
--     the funnel, where they stop, by difficulty, device, landform and
--     origin card, cards played or not, the deck's own rows (the journey's
--     card plays are scripted: Master Builders and Iron Legion would top
--     "most played" by design) and the left-out devices' count;
--   * EXCEPT THE ERRORS: "Hit an error" and the errors list still read
--     every game, the journey's included. They were never a share of the
--     Games tile (every game, the run filter aside, from build 107 on), an
--     error is not won by design, and an error a new player hits in the
--     journey is the one most worth seeing — the Prologue section has no
--     errors table of its own.
-- The release comparison (analytics_compare) asks analytics__window, so both
-- of its windows leave the journey out with it.
--
-- HOW TO APPLY. One idempotent paste, after 0021 (it refuses, naming it,
-- without 0010). It re-makes two of 0010's functions under their own
-- signatures (create or replace: the grants stand, no overload is left
-- behind): RE-PASTING 0010 PUTS THE JOURNEY BACK IN THE HEADLINE — paste
-- this file again after any re-paste of 0010. It never touches
-- analytics_summary or analytics_cards.
--
-- SEALED like 0010: the new helper is granted to nobody; the dashboard door
-- answers only the 0003 passphrase (or its header, 0015), as before.

do $guard$ begin
  if to_regprocedure('public.analytics__ok(text)') is null
     or to_regprocedure('public.analytics__hidden()') is null
     or to_regprocedure('public.analytics__games(timestamptz, timestamptz, text, text, boolean, timestamptz)') is null
     or to_regprocedure('public.analytics__window(timestamptz, timestamptz, text, text, integer, boolean, timestamptz)') is null then
    raise exception '0022_headline_no_prologue.sql needs 0010_dashboard.sql applied first';
  end if;
end $guard$;

-- ===========================================================================
-- 1. WHICH GAMES ARE THE JOURNEY'S
-- ===========================================================================
-- one place for the three modes (0018's); a NULL mode (a row from before
-- modes were sent) is the full game's, never the journey's
create or replace function public.analytics__journey(p_mode text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_mode in ('prologue_1', 'prologue_2', 'prologue_3'), false)
$$;
revoke all on function public.analytics__journey(text) from public;
revoke all on function public.analytics__journey(text) from anon, authenticated;

-- a game the headline counts: the full game's, or a journey game the filter
-- itself names (p_mode 'prologue_1' asks for exactly that game, and gets it)
create or replace function public.analytics__counted(p_game_mode text, p_mode text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select public.analytics__journey(p_mode) or not public.analytics__journey(p_game_mode)
$$;
revoke all on function public.analytics__counted(text, text) from public;
revoke all on function public.analytics__counted(text, text) from anon, authenticated;

-- ===========================================================================
-- 2. THE HEADLINE (0010's analytics__window, the journey left out)
-- ===========================================================================
-- the headline numbers of one window.
--
-- THE LENGTH FILTER (p_min_seconds) drops only a game whose KNOWN length is
-- short: a bounce is not a game. A game with no ending row at all ('open'
-- — still running, or its rows were blocked, or it was left from the menu)
-- has no known length and stays in: dropping it made "finished" a share of
-- the games that happened to report, and "No signal yet" could never show.
-- The ERRORS are counted over every game, the filter aside: a game that
-- crashed in its first minute is the one most worth seeing.
--
-- NEW PLAYERS are everyone whose first game ever started in the window, among
-- the games in the window's scope (difficulty, device) BEFORE the length
-- filter: a new player who bounced in the first minute and never came back is
-- exactly who "played again" and the first-game hook exist to count, so the
-- filter must not quietly remove them from both.
--
-- THE JOURNEY (0022): every number here is the FULL GAME's — `a` leaves the
-- journey's games out (analytics__counted), and "first game", "new" and
-- "played again" read only the full game's starts — save the errors, which
-- read every game (`a0`), the journey's included (the header says why).
--
-- THE CLUSTER SUMS ('robust'): games come in bunches per player, so a test
-- that treats every game as an independent trial cries "Better" or "Worse"
-- far more often than 5% of the time. For each per-game rate the page gets,
-- per window, k and n and the per-player sums Σk², Σk·n, Σn² and the number
-- of players m with any games in it, and tests the change player by player
-- (the cluster-robust variance); for the count of games, Σg² per player.
create or replace function public.analytics__window(
  p_from timestamptz, p_to timestamptz, p_mode text, p_device text,
  p_min_seconds integer, p_everyone boolean, p_seen_by timestamptz default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with a0 as (select * from public.analytics__games(p_from, p_to, p_mode, p_device, p_everyone, p_seen_by)),
  a as (select * from a0 where public.analytics__counted(a0.mode, p_mode)),
  g as (
    select * from a
    where coalesce(p_min_seconds, 0) <= 0 or a.seconds is null or a.seconds >= p_min_seconds
  ),
  hid as (select distinct h.user_id from public.analytics__hidden() h where not coalesce(p_everyone, false)),
  -- a player's FIRST game ever (any difficulty, any device; the same devices
  -- left out), for "new" — the full game's first: a journey game is not it
  firsts as (
    select t.user_id, min(t.created_at) as first_at
    from public.telemetry t
    where t.kind = 'run_start' and t.run_id is not null and t.created_at <= now()
      and public.analytics__counted(t.mode, p_mode)
      and not exists (select 1 from hid where hid.user_id = t.user_id)
    group by t.user_id
  ),
  players as (select distinct g.user_id from g),
  newbies as (
    select f.user_id, f.first_at from firsts f
    where f.user_id in (select x.user_id from a x)
      and (p_from is null or f.first_at >= p_from)
      and (p_to   is null or f.first_at <  p_to)
  ),
  -- PLAYED AGAIN: a new player who started a SECOND game within 7 days of
  -- their first (the same sitting counts — a second game is the hook).
  -- Counted only for players whose week had passed by the time the window is
  -- read (p_seen_by, else now): a week that has not happened yet is not a "no".
  ripe as (select n.* from newbies n where n.first_at <= coalesce(p_seen_by, now()) - interval '7 days'),
  back as (
    select r.user_id from ripe r
    where (select count(distinct t.run_id) from public.telemetry t
           where t.user_id = r.user_id and t.kind = 'run_start' and t.run_id is not null
             and public.analytics__counted(t.mode, p_mode)
             and t.created_at >= r.first_at and t.created_at < r.first_at + interval '7 days') >= 2
  ),
  -- THE FIRST-GAME HOOK: each new player's TRUE first game (whatever its
  -- difficulty or device), counted only when that game is in the filter —
  -- under "Hard", a player who started on Calm is scored on nothing rather
  -- than on a later game wearing the name "first". Whether it held them for
  -- ten minutes of play; a first game with no ending row at all ('open') says
  -- nothing either way and is left out of both sides.
  first_games as (
    select f.* from (
      select distinct on (x.user_id) x.*
      from a x join newbies n on n.user_id = x.user_id and x.started_at = n.first_at
      order by x.user_id, x.run_id
    ) f
    where f.result <> 'open'
  ),
  per_player as (select g.user_id, sum(g.seconds) as secs from g where g.seconds is not null group by g.user_id),
  pp as (
    select g.user_id, count(*)::bigint as n,
           count(*) filter (where g.result in ('won', 'lost'))::bigint as d,
           count(*) filter (where g.result = 'won')::bigint as w
    from g group by g.user_id
  ),
  -- the errors read every game, the journey's included
  pe as (
    select a0.user_id, count(*) filter (where a0.errors is not null)::bigint as n,
           count(*) filter (where coalesce(a0.errors, 0) > 0)::bigint as k
    from a0 group by a0.user_id
  ),
  fb as (
    select f.kind from public.feedback f
    where (p_from is null or f.created_at >= p_from)
      and (p_to   is null or f.created_at <  p_to)
      and (coalesce(p_everyone, false) or not exists (select 1 from hid where hid.user_id = f.user_id))
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'players',     (select count(*) from players),
    'new_players', (select count(*) from newbies),
    'returning',   (select count(*) from players p where p.user_id not in (select n.user_id from newbies n)),
    'games',       (select count(*) from g),
    'won',   (select count(*) from g where result = 'won'),
    'lost',  (select count(*) from g where result = 'lost'),
    'quit',  (select count(*) from g where result = 'quit'),
    'left',  (select count(*) from g where result = 'left'),
    'open',  (select count(*) from g where result = 'open'),
    'finished_pct', (select round(100.0 * count(*) filter (where result in ('won', 'lost')) / nullif(count(*), 0), 1) from g),
    'win_pct',      (select round(100.0 * count(*) filter (where result = 'won')
                            / nullif(count(*) filter (where result in ('won', 'lost')), 0), 1) from g),
    'games_per_player', (select round(count(*)::numeric / nullif(count(distinct user_id), 0), 2) from g),
    'median_minutes',   (select round((percentile_cont(0.5) within group (order by seconds) / 60.0)::numeric, 1) from g where seconds is not null),
    'median_day',       (select percentile_cont(0.5) within group (order by day) from g where day is not null),
    'hours',            (select round((coalesce(sum(seconds), 0) / 3600.0)::numeric, 1) from g),
    'left_early_pct',   (select round(100.0 * count(*) filter (where result in ('left', 'quit') and coalesce(day, 0) < 10)
                            / nullif(count(*), 0), 1) from g),
    'back_ripe',  (select count(*) from ripe),
    'back',       (select count(*) from back),
    'back_pct',   (select round(100.0 * (select count(*) from back) / nullif((select count(*) from ripe), 0), 1)),
    'hook_n',     (select count(*) from first_games),
    'hook',       (select count(*) from first_games where coalesce(seconds, 0) >= 600),
    'hook_pct',   (select round(100.0 * count(*) filter (where coalesce(seconds, 0) >= 600)
                          / nullif(count(*), 0), 1) from first_games),
    'player_minutes', (select round((percentile_cont(0.5) within group (order by secs) / 60.0)::numeric, 1) from per_player),
    'err_n',      (select count(*) from a0 where errors is not null),
    'err_games',  (select count(*) from a0 where coalesce(errors, 0) > 0),
    'robust', jsonb_build_object(
      'games',    (select jsonb_build_object('g', coalesce(sum(n), 0), 'gg', coalesce(sum(n * n), 0), 'm', count(*)) from pp),
      'finished', (select jsonb_build_object('k', coalesce(sum(d), 0), 'n', coalesce(sum(n), 0), 'kk', coalesce(sum(d * d), 0),
                     'kn', coalesce(sum(d * n), 0), 'nn', coalesce(sum(n * n), 0), 'm', count(*) filter (where n > 0)) from pp),
      'win',      (select jsonb_build_object('k', coalesce(sum(w), 0), 'n', coalesce(sum(d), 0), 'kk', coalesce(sum(w * w), 0),
                     'kn', coalesce(sum(w * d), 0), 'nn', coalesce(sum(d * d), 0), 'm', count(*) filter (where d > 0)) from pp),
      'err',      (select jsonb_build_object('k', coalesce(sum(k), 0), 'n', coalesce(sum(n), 0), 'kk', coalesce(sum(k * k), 0),
                     'kn', coalesce(sum(k * n), 0), 'nn', coalesce(sum(n * n), 0), 'm', count(*) filter (where n > 0)) from pe)),
    'reports', jsonb_build_object(
      'bug',   (select count(*) from fb where kind = 'bug'),
      'crash', (select count(*) from fb where kind = 'crash'),
      'idea',  (select count(*) from fb where kind = 'idea'),
      'other', (select count(*) from fb where kind = 'other'))
  );
$$;
revoke all on function public.analytics__window(timestamptz, timestamptz, text, text, integer, boolean, timestamptz) from public;
revoke all on function public.analytics__window(timestamptz, timestamptz, text, text, integer, boolean, timestamptz) from anon, authenticated;

-- ===========================================================================
-- 3. THE DASHBOARD DOOR (0010's analytics_dashboard, the journey left out)
-- ===========================================================================
-- the whole page in one call.
--
-- EVERY DAY covers exactly the period the tiles count, in the OPERATOR'S days
-- (p_tz, the page's own time zone; a name PostgreSQL does not know falls back
-- to UTC and never raises): from p_from — or, with no start, the day of the
-- first game the tiles count — to p_to or now, at most the last 180 days
-- (`daily_info.capped` says when the chart shows less than the tiles count).
-- A day only partly inside the period carries `partial` and the stretch of it
-- that is in (`from`, `to`): the first day of "Last 30 days" starts at this
-- hour thirty days ago, and today is not over.
--
-- THE JOURNEY (0022): every table here is the full game's, as the headline
-- is — save the errors list, which reads every game (`everyg`).
create or replace function public.analytics_dashboard(
  p_token text, p_from timestamptz default null, p_to timestamptz default null,
  p_mode text default null, p_device text default null,
  p_min_seconds integer default 60, p_everyone boolean default false,
  p_tz text default 'UTC')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
  v_tz  text := 'UTC';
  v_end timestamptz := least(coalesce(p_to, now()), now());   -- the period ends here: nothing has started after now
  v_d0  date;
  v_d1  date;
  v_cap boolean := false;
begin
  if not public.analytics__ok(p_token) then
    return jsonb_build_object('ok', false, 'reason', 'bad_token');
  end if;
  if p_tz is not null and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then
    v_tz := p_tz;
  end if;
  -- the days the chart draws: the period's own, in v_tz
  v_d1 := ((v_end - interval '1 microsecond') at time zone v_tz)::date;
  if p_from is not null then
    v_d0 := (p_from at time zone v_tz)::date;
  else
    select (min(x.started_at) at time zone v_tz)::date into v_d0
    from public.analytics__games(null, p_to, p_mode, p_device, p_everyone) x
    where public.analytics__counted(x.mode, p_mode)
      and (coalesce(p_min_seconds, 0) <= 0 or x.seconds is null or x.seconds >= p_min_seconds);
  end if;
  if v_d0 is not null and v_d0 < v_d1 - 179 then
    v_d0 := v_d1 - 179;
    v_cap := true;
  end if;
  -- every game the period started, the journey's included: the errors read
  -- these (0022 — an error a new player hits in the journey is worth seeing)
  with everyg as (select * from public.analytics__games(p_from, p_to, p_mode, p_device, p_everyone)),
  -- the funnel and the bounce read EVERY game of the full game, the run
  -- filter aside; every table but the errors reads the full game's alone
  allg as (select * from everyg x where public.analytics__counted(x.mode, p_mode)),
  g as (
    select * from allg x
    where coalesce(p_min_seconds, 0) <= 0 or x.seconds is null or x.seconds >= p_min_seconds
  ),
  days as (
    select d::date as day,
           (d::date::timestamp at time zone v_tz) as ds,
           ((d::date + 1)::timestamp at time zone v_tz) as de
    from generate_series(v_d0::timestamp, v_d1::timestamp, interval '1 day') d
    where v_d0 is not null and v_d0 <= v_d1
  ),
  gd as (
    select (g.started_at at time zone v_tz)::date as day, count(*) as games, count(distinct g.user_id) as players,
           count(*) filter (where g.result = 'won') as won, count(*) filter (where g.result = 'lost') as lost
    from g group by 1
  ),
  hid as (select h.user_id, h.why from public.analytics__hidden() h),
  -- the deck's own rows (0008's kinds), on the same terms as the games: the
  -- window, the difficulty (the journey's left out — its plays are the
  -- script's), the device the run was started on, and nobody left out
  -- unless "everyone" is asked for
  cardrows as (
    select t.kind, t.user_id, t.props from public.telemetry t
    where t.kind in ('card_granted', 'card_played')
      and (p_from is null or t.created_at >= p_from)
      and (p_to   is null or t.created_at <  p_to)
      and (p_mode is null or t.mode = p_mode)
      and public.analytics__counted(t.mode, p_mode)
      and (p_device is null or exists (select 1 from public.telemetry s
                                       where s.run_id = t.run_id and s.kind = 'run_start' and s.device = p_device))
      and (coalesce(p_everyone, false) or not exists (select 1 from hid where hid.user_id = t.user_id))
  )
  select jsonb_build_object(
    'ok', true,
    'generated_at', now(),
    'headline', public.analytics__window(p_from, p_to, p_mode, p_device, p_min_seconds, p_everyone),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object(
                 'day', d.day,
                 'players', coalesce(x.players, 0),
                 'games',   coalesce(x.games, 0),
                 'won',     coalesce(x.won, 0),
                 'lost',    coalesce(x.lost, 0),
                 'partial', (p_from is not null and p_from > d.ds) or v_end < d.de,
                 'from',    case when (p_from is not null and p_from > d.ds) or v_end < d.de
                                 then greatest(d.ds, coalesce(p_from, d.ds)) end,
                 'to',      case when (p_from is not null and p_from > d.ds) or v_end < d.de
                                 then least(d.de, v_end) end)
               order by d.day), '[]'::jsonb)
              from days d left join gd x on x.day = d.day),
    'daily_info', jsonb_build_object('tz', v_tz, 'from', v_d0, 'to', v_d1, 'capped', v_cap, 'max_days', 180),
    -- WHERE PLAYERS STOP: a true funnel — every rung is inside the one before
    -- (a game that reached day 50 reached day 25) — and the outcomes apart:
    -- a game can be won or lost on any day, so "finished" is not a rung.
    'funnel', (select jsonb_build_object(
                 'started',  count(*),
                 'minute',   count(*) filter (where coalesce(seconds, 0) >= 60),
                 'day10',    count(*) filter (where coalesce(day, 0) >= 10),
                 'day25',    count(*) filter (where coalesce(day, 0) >= 25),
                 'day50',    count(*) filter (where coalesce(day, 0) >= 50),
                 'day100',   count(*) filter (where coalesce(day, 0) >= 100),
                 'finished', count(*) filter (where result in ('won', 'lost')),
                 'won',      count(*) filter (where result = 'won')) from allg),
    'by_mode', (select coalesce(jsonb_agg(x order by x->>'mode'), '[]'::jsonb) from (
                 select jsonb_build_object('mode', coalesce(mode, 'unknown'), 'games', count(*),
                   'won', count(*) filter (where result = 'won'), 'lost', count(*) filter (where result = 'lost'),
                   'win_pct', round(100.0 * count(*) filter (where result = 'won')
                                    / nullif(count(*) filter (where result in ('won', 'lost')), 0), 1),
                   'finished_pct', round(100.0 * count(*) filter (where result in ('won', 'lost')) / nullif(count(*), 0), 1),
                   'median_day', percentile_cont(0.5) within group (order by day)) as x
                 from g group by mode) s),
    'left_at', (select jsonb_build_object(
                 'day', jsonb_build_object(
                   'd0_4',    count(*) filter (where coalesce(day, 0) < 5),
                   'd5_9',    count(*) filter (where day between 5 and 9),
                   'd10_24',  count(*) filter (where day between 10 and 24),
                   'd25_49',  count(*) filter (where day between 25 and 49),
                   'd50_99',  count(*) filter (where day between 50 and 99),
                   'd100',    count(*) filter (where day >= 100)),
                 'minutes', jsonb_build_object(
                   'm0_2',    count(*) filter (where coalesce(seconds, 0) < 120),
                   'm2_10',   count(*) filter (where seconds >= 120 and seconds < 600),
                   'm10_30',  count(*) filter (where seconds >= 600 and seconds < 1800),
                   'm30',     count(*) filter (where seconds >= 1800)),
                 'left', count(*) filter (where result = 'left'),
                 'quit', count(*) filter (where result = 'quit'))
               from g where result in ('left', 'quit')),
    'cards', (select jsonb_build_object(
                 'with_games', count(*) filter (where cards_played > 0),
                 'with_won',   count(*) filter (where cards_played > 0 and result = 'won'),
                 'with_lost',  count(*) filter (where cards_played > 0 and result = 'lost'),
                 'without_games', count(*) filter (where cards_played = 0),
                 'without_won',   count(*) filter (where cards_played = 0 and result = 'won'),
                 'without_lost',  count(*) filter (where cards_played = 0 and result = 'lost'),
                 'played',     coalesce(sum(cards_played), 0)) from g)
             || jsonb_build_object(
                 'earned',   (select count(*) from cardrows where kind = 'card_granted'),
                 'earners',  (select count(distinct user_id) from cardrows where kind = 'card_granted'),
                 'plays',    (select count(*) from cardrows where kind = 'card_played'),
                 'players_played', (select count(distinct user_id) from cardrows where kind = 'card_played'),
                 'earned_by_tier', (select coalesce(jsonb_object_agg(tier, n), '{}'::jsonb) from (
                    select coalesce(nullif(props->>'tier', ''), 'unknown') as tier, count(*) as n
                    from cardrows where kind = 'card_granted' group by 1) x),
                 'top_played', (select coalesce(jsonb_agg(jsonb_build_object('card', card, 'plays', n) order by n desc, card), '[]'::jsonb) from (
                    select coalesce(nullif(props->>'card', ''), 'unknown') as card, count(*) as n
                    from cardrows where kind = 'card_played' group by 1 order by 2 desc, 1 limit 8) x)),
    -- THE ERRORS PLAYERS HIT (from build 107 on): the first error each game
    -- caught, most common first — every game, so a crash in the first
    -- minute is here even when the run filter hides the game itself, and
    -- the journey's games are here too (0022)
    'errors_top', (select coalesce(jsonb_agg(jsonb_build_object('err', err, 'games', n, 'players', p,
                      'build', bld, 'last', lst) order by n desc, lst desc), '[]'::jsonb) from (
                    select err, count(*) as n, count(distinct user_id) as p, max(build) as bld,
                           max(coalesce(ended_at, started_at)) as lst
                    from everyg where err is not null
                    group by err order by count(*) desc, max(coalesce(ended_at, started_at)) desc limit 8) x),
    'by_origin', (select coalesce(jsonb_agg(x order by (x->>'games')::int desc, x->>'origin'), '[]'::jsonb) from (
                 select jsonb_build_object('origin', origin, 'games', count(*),
                   'won', count(*) filter (where result = 'won'), 'lost', count(*) filter (where result = 'lost')) as x
                 from g where origin is not null group by origin) s),
    'by_device', (select coalesce(jsonb_agg(x order by x->>'device'), '[]'::jsonb) from (
                 select jsonb_build_object('device', coalesce(device, 'unknown'), 'games', count(*),
                   'players', count(distinct user_id),
                   'win_pct', round(100.0 * count(*) filter (where result = 'won')
                                    / nullif(count(*) filter (where result in ('won', 'lost')), 0), 1),
                   'finished_pct', round(100.0 * count(*) filter (where result in ('won', 'lost')) / nullif(count(*), 0), 1)) as x
                 from g group by device) s),
    'by_landform', (select coalesce(jsonb_agg(x order by (x->>'games')::int desc), '[]'::jsonb) from (
                 select jsonb_build_object('landform', coalesce(landform, 'unknown'), 'games', count(*),
                   'win_pct', round(100.0 * count(*) filter (where result = 'won')
                                    / nullif(count(*) filter (where result in ('won', 'lost')), 0), 1),
                   'finished_pct', round(100.0 * count(*) filter (where result in ('won', 'lost')) / nullif(count(*), 0), 1)) as x
                 from g group by landform) s),
    'tutorial', (select jsonb_build_object(
                 'games', count(*) filter (where tutorial),
                 'finished', count(*) filter (where tutorial and result in ('won', 'lost')),
                 'won', count(*) filter (where tutorial and result = 'won')) from g),
    'hidden', jsonb_build_object(
                 'everyone', coalesce(p_everyone, false),
                 'yours',   (select count(distinct user_id) from hid where why = 'yours'),
                 'testers', (select count(distinct user_id) from hid where why = 'tester'),
                 'network', (select count(distinct user_id) from hid where why = 'network'),
                 'devices', (select count(distinct user_id) from hid),
                 'nets',    (select count(*) from public.analytics_excluded_nets),
                 -- their games on the tiles' own terms: the run filter too, and
                 -- the journey's left out with everyone else's
                 'games',   (select count(*) from public.analytics__games(p_from, p_to, p_mode, p_device, true) a
                             where a.user_id in (select user_id from hid)
                               and public.analytics__counted(a.mode, p_mode)
                               and (coalesce(p_min_seconds, 0) <= 0 or a.seconds is null or a.seconds >= p_min_seconds))),
    -- WHEN EACH BUILD WENT LIVE (every row names its build from 107 on): the
    -- first row seen on it, everyone's included — the operator's own device
    -- is usually first to load a deploy, and that IS the moment. Builds
    -- before 107 carry no stamp; the page knows their moments by hand. A
    -- client cannot choose a row's time any more (the stamp trigger above),
    -- but a row from before this file could have: nothing from the future is
    -- read, and the page refuses a moment it cannot parse or that falls
    -- before the build's own patch note.
    'builds', (select coalesce(jsonb_object_agg(b::text, first_at), '{}'::jsonb) from (
                 select case when coalesce(t.props->>'build', '') ~ '^[0-9]{1,6}$' then (t.props->>'build')::integer end as b,
                        min(t.created_at) as first_at
                 from public.telemetry t
                 where coalesce(t.props->>'build', '') ~ '^[0-9]{1,6}$' and t.created_at <= now()
                 group by 1) x),
    'filters', jsonb_build_object(
                 'modes',   (select coalesce(jsonb_agg(distinct t.mode) filter (where t.mode is not null), '[]'::jsonb) from public.telemetry t),
                 'devices', (select coalesce(jsonb_agg(distinct t.device) filter (where t.device is not null), '[]'::jsonb) from public.telemetry t)),
    'inbox', (select jsonb_build_object(
                 'new',     count(*) filter (where f.status = 'new'),
                 'open',    count(*) filter (where f.status in ('new', 'triaged', 'sent')),
                 'total',   count(*)) from public.feedback f)
  ) into v_out;
  return v_out;
end;
$$;
revoke all on function public.analytics_dashboard(text, timestamptz, timestamptz, text, text, integer, boolean, text) from public;
revoke all on function public.analytics_dashboard(text, timestamptz, timestamptz, text, text, integer, boolean, text) from anon, authenticated;
grant execute on function public.analytics_dashboard(text, timestamptz, timestamptz, text, text, integer, boolean, text) to anon, authenticated;
