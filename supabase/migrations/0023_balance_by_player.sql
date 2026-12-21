-- 0023 — THE BALANCE, PLAYER BY PLAYER, AND WHO BUYS (tests/analytics.mjs §6g)
--
-- WHY (the operator): "Last 30 days: Calm 90%, Moderate 64%, Hard 89% win
-- rates — but heavily concentrated in a few repeat players … Add a win-rate
-- view that counts each player once: win rate on a player's FIRST
-- non-prologue game by difficulty, win rate by how many games a player has
-- finished (1st, 2nd–5th, 6th+), and the number of distinct players behind
-- each difficulty's wins. Show the concentration so a few grinders can't hide
-- in an average." And of the store: "One player bought 16 cards for 3,500
-- gold — 75% of all gold ever spent. Confirm whether that device is mine or a
-- tester's and belongs in the excluded list."
--
-- WHAT. Two NEW doors; nothing here re-makes an older function:
--   * analytics_players — the full game's games (the journey is left out,
--     0022's analytics__journey), three ways:
--       first  each player's FIRST full game ever, by difficulty, for the
--              players whose first game started in the period: one game a
--              player, so nobody counts twice;
--       ranks  the finished games of the period by which finished game of
--              its player's life it was (their 1st, 2nd to 5th, 6th or
--              later), by difficulty and for all of them together: games,
--              wins, the players behind them, and `avg`, the mean of the
--              players' own win rates (each player once);
--       modes  each difficulty's finished games in the period: the players,
--              the distinct WINNERS, `avg` as above, `half` (the fewest
--              players who together hold half of the wins), the five players
--              who won the most (as numbers, never as ids), the wins that
--              played a card and the day the median win came.
--     A player's first game and the rank of a finished game are read over
--     ALL of history, whatever the period and the device filter, so a
--     regular never reads as a newcomer because the period is short.
--   * analytics_buyers — every device that bought a card in the period, the
--     biggest spender first, with its games, its wins, its latest device, the
--     builds it played and whether it is one of yours, a tester's or on a
--     network of yours. LIKE THE DEVICE LIST (0010's analytics_devices) it
--     hands back ids, behind the passphrase alone, so "Mine?" can mark one —
--     and like it, it always shows everyone, hidden devices included, since
--     its whole purpose is to say which those are.
--
-- HOW TO APPLY. One idempotent paste, after 0022 (it refuses, naming it,
-- without it, and without 0019 for the buyers). It never touches an older
-- function, a table or a row.
--
-- SEALED like 0010: the helper is granted to nobody; the doors answer only
-- the 0003 passphrase (or its header, 0015).

do $guard$ begin
  if to_regprocedure('public.analytics__ok(text)') is null
     or to_regprocedure('public.analytics__journey(text)') is null
     or to_regprocedure('public.analytics__games(timestamptz, timestamptz, text, text, boolean, timestamptz)') is null then
    raise exception '0023_balance_by_player.sql needs 0022_headline_no_prologue.sql applied first';
  end if;
  if to_regclass('public.gold_purchases') is null then
    raise exception '0023_balance_by_player.sql needs 0019_gold_store.sql applied first';
  end if;
end $guard$;

-- ===========================================================================
-- 1. EVERY FULL GAME, NUMBERED IN ITS PLAYER'S LIFE
-- ===========================================================================
-- nth: which full game of the player's this is (1 = their first ever).
-- fin: which FINISHED full game (won or lost) — NULL for one that was not.
-- The numbers are taken over all of history; the caller cuts the period.
create or replace function public.analytics__lives(p_everyone boolean)
returns table (
  user_id uuid, started_at timestamptz, mode text, device text, result text, day integer,
  cards_played integer, nth bigint, fin bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with g as (
    select x.user_id, x.run_id, x.started_at, coalesce(nullif(x.mode, ''), 'other') as mode, x.device, x.result, x.day, x.cards_played
    from public.analytics__games(null, null, null, null, p_everyone) x
    where not public.analytics__journey(x.mode)
  )
  select g.user_id, g.started_at, g.mode, g.device, g.result, g.day, g.cards_played,
         row_number() over (partition by g.user_id order by g.started_at, g.run_id),
         case when g.result in ('won', 'lost')
              then row_number() over (partition by g.user_id, (g.result in ('won', 'lost')) order by g.started_at, g.run_id) end
  from g
$$;
revoke all on function public.analytics__lives(boolean) from public;
revoke all on function public.analytics__lives(boolean) from anon, authenticated;

-- ===========================================================================
-- 2. THE BALANCE, EACH PLAYER ONCE
-- ===========================================================================
create or replace function public.analytics_players(
  p_token text, p_from timestamptz default null, p_to timestamptz default null,
  p_device text default null, p_everyone boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.analytics__ok(p_token) then
    return jsonb_build_object('ok', false, 'reason', 'bad_token');
  end if;
  return (
    with l as materialized (select * from public.analytics__lives(p_everyone)),
    w as (
      select * from l
      where (p_from is null or l.started_at >= p_from) and (p_to is null or l.started_at < p_to)
        and (p_device is null or l.device = p_device)
    ),
    f as (select w.*, case when w.fin = 1 then '1' when w.fin <= 5 then '2-5' else '6+' end as bucket from w where w.fin is not null),
    -- one row a player within a cell, so an average of players is one of players
    rp as (
      select f.bucket, m.mode, f.user_id, count(*) as games, count(*) filter (where f.result = 'won') as won
      from f cross join lateral (values (f.mode), ('all')) as m(mode)
      group by f.bucket, m.mode, f.user_id
    ),
    mp as (
      select f.mode, f.user_id, count(*) as games, count(*) filter (where f.result = 'won') as won
      from f group by f.mode, f.user_id
    ),
    -- the winners of a difficulty, the most wins first, with the wins so far
    wn as (
      select mp.mode, mp.games, mp.won,
             row_number() over (partition by mp.mode order by mp.won desc, mp.games, mp.user_id) as rk,
             sum(mp.won) over (partition by mp.mode order by mp.won desc, mp.games, mp.user_id) as run,
             sum(mp.won) over (partition by mp.mode) as tot
      from mp where mp.won > 0
    )
    select jsonb_build_object('ok', true,
      'first', (
        select coalesce(jsonb_agg(x order by x->>'mode'), '[]'::jsonb) from (
          select jsonb_build_object('mode', w.mode, 'players', count(*),
            'won', count(*) filter (where w.result = 'won'), 'lost', count(*) filter (where w.result = 'lost')) as x
          from w where w.nth = 1 group by w.mode) s),
      'ranks', (
        select coalesce(jsonb_agg(x order by x->>'mode', x->>'bucket'), '[]'::jsonb) from (
          select jsonb_build_object('bucket', rp.bucket, 'mode', rp.mode, 'games', sum(rp.games), 'won', sum(rp.won),
            'players', count(*), 'avg', round(avg(100.0 * rp.won / rp.games), 1)) as x
          from rp group by rp.bucket, rp.mode) s),
      'modes', (
        select coalesce(jsonb_agg(x order by x->>'mode'), '[]'::jsonb) from (
          select jsonb_build_object('mode', mp.mode, 'games', sum(mp.games), 'won', sum(mp.won),
            'players', count(*), 'winners', count(*) filter (where mp.won > 0),
            'avg', round(avg(100.0 * mp.won / mp.games), 1),
            'half', (select min(wn.rk) from wn where wn.mode = mp.mode and wn.run * 2 >= wn.tot),
            'top', (select coalesce(jsonb_agg(jsonb_build_object('won', wn.won, 'games', wn.games) order by wn.rk), '[]'::jsonb)
                      from wn where wn.mode = mp.mode and wn.rk <= 5),
            'cards_wins', (select count(*) from f where f.mode = mp.mode and f.result = 'won' and f.cards_played > 0),
            'median_day', (select percentile_cont(0.5) within group (order by f.day) from f where f.mode = mp.mode and f.result = 'won' and f.day is not null)) as x
          from mp group by mp.mode) s)));
end;
$$;
revoke all on function public.analytics_players(text, timestamptz, timestamptz, text, boolean) from public;
grant execute on function public.analytics_players(text, timestamptz, timestamptz, text, boolean) to anon, authenticated;

-- ===========================================================================
-- 3. WHO BUYS
-- ===========================================================================
create or replace function public.analytics_buyers(
  p_token text, p_from timestamptz default null, p_to timestamptz default null, p_limit integer default 10)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_net text := public.analytics__net();
begin
  if not public.analytics__ok(p_token) then
    return jsonb_build_object('ok', false, 'reason', 'bad_token');
  end if;
  return (
    with p as (
      select * from public.gold_purchases g
      where (p_from is null or g.created_at >= p_from) and (p_to is null or g.created_at < p_to)
    ),
    b as (
      select p.user_id, count(*) as purchases, sum(p.price) as gold, min(p.created_at) as first_at, max(p.created_at) as last_at
      from p group by p.user_id
      order by sum(p.price) desc, count(*) desc, p.user_id
      limit greatest(1, least(coalesce(p_limit, 10), 50))
    ),
    gm as (
      select x.user_id, count(*) as games, count(*) filter (where x.result = 'won') as wins,
             min(x.build) as build0, max(x.build) as build1
      from public.analytics__games(null, null, null, null, true) x
      where x.user_id in (select b.user_id from b) and not public.analytics__journey(x.mode)
      group by x.user_id
    ),
    tl as (
      select t.user_id, (array_agg(t.device order by t.created_at desc) filter (where t.device is not null))[1] as device,
             min(t.created_at) as seen0,
             v_net is not null and coalesce(bool_or(t.net = v_net), false) as here,
             coalesce(bool_or(t.props->>'cards_test' = 'true'), false) as tester,
             coalesce(bool_or(t.net in (select n.net from public.analytics_excluded_nets n)), false) as on_marked_net
      from public.telemetry t where t.user_id in (select b.user_id from b)
      group by t.user_id
    )
    select jsonb_build_object('ok', true,
      'purchases', (select count(*) from p), 'gold', (select coalesce(sum(p.price), 0) from p),
      'players', (select count(distinct p.user_id) from p),
      'buyers', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', b.user_id, 'purchases', b.purchases, 'gold', b.gold, 'first', b.first_at, 'last', b.last_at,
          'games', coalesce(gm.games, 0), 'wins', coalesce(gm.wins, 0), 'build0', gm.build0, 'build1', gm.build1,
          'device', tl.device, 'seen', tl.seen0, 'here', coalesce(tl.here, false), 'tester', coalesce(tl.tester, false),
          'on_marked_net', coalesce(tl.on_marked_net, false),
          'mine', exists (select 1 from public.analytics_excluded e where e.user_id = b.user_id),
          'label', (select e.label from public.analytics_excluded e where e.user_id = b.user_id))
          order by b.gold desc, b.purchases desc, b.user_id), '[]'::jsonb)
        from b left join gm on gm.user_id = b.user_id left join tl on tl.user_id = b.user_id)));
end;
$$;
revoke all on function public.analytics_buyers(text, timestamptz, timestamptz, integer) from public;
grant execute on function public.analytics_buyers(text, timestamptz, timestamptz, integer) to anon, authenticated;

-- PostgREST learns the new doors at once
notify pgrst, 'reload schema';
