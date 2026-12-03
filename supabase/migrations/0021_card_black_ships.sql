-- 0021 — A THIRTY-SEVENTH CARD: BLACK SHIPS (tests/deck-sync.mjs holds the
-- catalog to the game's; tests/gold.mjs and tests/analytics.mjs apply it on a
-- real PostgreSQL after every other migration, and twice)
--
-- WHY. The operator, build 247: "Create an iron card that is a level two dock
-- with two fire ships that comes with it." The game's half is Deck.CATALOG's
-- `black_ships` (js/deck.js) and its effect in js/deckfx-army.js. The record
-- refuses to grant, buy or sell a card it does not list ('bad_cards',
-- 'no_card'), so the card needs its row here before the game that deals it
-- is played against the cloud.
--
-- WHAT.
--   0. the guard: 0008 (the catalog) must be applied first — it refuses,
--      naming it
--   1. the catalog: black_ships, an Iron card, no starter copies, active
--   2. the price list (where 0019 is applied): the Iron tier's price, as
--      0019 seeds every Iron card
--
-- One idempotent paste, after 0020. RE-PASTING 0008 RETIRES IT (0008 marks
-- every card missing from its own seed inactive): paste 0021 again after any
-- re-paste of 0008. A re-paste of 0019 keeps its price (0019 prices every
-- active card in the catalog).

do $guard$ begin
  if to_regclass('public.card_catalog') is null then
    raise exception '0021_card_black_ships.sql needs 0008_cards.sql applied first';
  end if;
end $guard$;

-- ===========================================================================
-- 1. THE CATALOG
-- ===========================================================================
insert into public.card_catalog (card_key, tier, starter_qty, active) values
  ('black_ships', 'iron', 0, true)
on conflict (card_key) do update
  set tier = excluded.tier, starter_qty = excluded.starter_qty, active = true;

-- ===========================================================================
-- 2. THE PRICE (0019's Iron price, where the price list exists)
-- ===========================================================================
do $price$ begin
  if to_regclass('public.card_prices') is not null then
    insert into public.card_prices (card_key, price) values ('black_ships', 200)
    on conflict (card_key) do update set price = excluded.price;
  end if;
end $price$;
