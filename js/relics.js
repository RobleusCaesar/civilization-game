/* ================= WILDERNESS RELICS (tests/relics.mjs) =================
   The works of a vanished people, finer and far greater than anything the
   player can raise, half-swallowed by the land and hidden deep in the wild
   country. The player stumbles on one while exploring, takes what it holds
   (goods, people who lived in its shadow, soldiers, a herd, a boat, a
   vision, or a card's blessing cast on the spot), and can tap it ever after
   to read what it is.

   THIRTY, IN THREE SIZES (operator, build 242: "expand to 30. Maybe 10 big,
   10 medium, and 10 small. Big maps can have a big and small item; a small
   map might only have a medium item inside it… There should be some awe and
   wonder"). A BIG relic is a monument many tiles across and several stories
   high (the aqueduct's three tiers of arches stand four villagers tall); a
   MEDIUM one a ruin of a few tiles; a SMALL one a single stone, a well, a
   sword. A large or extra-large board hides one big and one small; the
   smallest board one medium (falling back a size where no ground fits).
   The main relic is S.relic, the small second S.relic2 — every older reader
   of S.relic (the cards' map, the journey, the eclipse foretelling) keeps
   working on the main one.

   TRUE SCALE. A relic's art is as wide as its footprint (128 art px a tile)
   and as TALL as the thing really is: it rises above its footprint, bottom-
   anchored. What rises above the footprint is drawn in the unit pass like a
   mountain strip (Relics.drawUpper, from R.draw), so anyone standing NORTH
   of the footprint is behind it and anyone on it or south of it in front.

   WALLED GROUND, WRITING NO TILE. Placement only READS the map (but the
   Twin Kings' and the mountain aqueduct's raised rock); a relic's land
   tiles are walled through the block grid (Relics.solidTiles, build 275),
   like a building's, never through the terrain — but its `walk` tiles, the
   Lost City's streets and the Gate of Kings' passage — and it is seated
   only where its walls cut no ground off (`_cuts`). Tile data is
   bit-identical with relics on and off (pinned). If no valid site exists,
   no relic is placed and the map is never re-rolled.

   DISCOVERY fires the first time the player's own fog reveal uncovers any
   footprint tile (G.updateVisibility calls checkDiscovery). The reward is
   rolled at that moment on ONE draw (the run's G.rand on foot, or the
   roll a card passes — Scout's Fire passes Math.random, since no card draws
   the run's RNG), granted once, and the record rides in the save. A dev
   x-ray (G.freeVis) and the title demo are not exploration.

   THE AI IS BLIND TO IT. A relic is not a building and not a unit; nothing
   in ai.js can see it (verified by the contract).

   ART: assets/features/relic/relic-{W}x{H}-{key}-a.png, the footprint in the
   filename, width W×128; fetched only for the relics a world hides
   (Relics.wantArt), never at boot. A 404 falls back to the procedural
   placeholder below — never an error, never a broken map. */
const Relics = {
  MAX_PER_MAP: 1,      // 0 disables placement entirely (the contract's off switch)
  EDGE_MARGIN: 3,      // never inside this ring of the map edge
  DEEP_R: 20,          // "deep wilderness": this far from both halls, relaxing by tier
  /* how deep each size must lie, tried in turn: a monument wants the wild
     country, but a 50-tile board has less of it */
  DEEP: { big: [20, 16, 13], medium: [20, 15, 12], small: [18, 13, 10] },
  APART: 14,           // the small second relic keeps this far from the main one
  /* THE WINDFALL, per resource, by size. Gold keeps its own smaller scale
     (a hall's level-2 line is 45 gold). */
  REWARD: { food: [50, 150], wood: [50, 150], stone: [50, 150], gold: [20, 60] },

  /* THE THIRTY. `tier` big | medium | small; `land` the landforms it may hide
     in (null = any); `base` the ground its footprint stands on; `need` a hard
     adjacency, `wish` a soft one; `give` what the find holds:
       res    {good: [lo, hi]}          goods (one roll spreads over them)
       units  [{kind, n}]               the player's, out of the ruins
       herd   {kind, n}                 wild beasts gathered round it
       boat   kind                      a hull of the player's on the nearest water
       bless  {id, days} | {id, charges} a card's blessing, cast on the spot
       chart  r                         the land round it charted (the view from it)
       vision 'rival'                   the rival's hall and town seen, once
     `res` (the first good) is kept for older readers. Flavor is the panel's
     text (operator, build 275: "more mysterious, interesting and exciting…
     a little mythology… that may or may not be correct"): what stands
     there, a legend told as hearsay (the hill folk say, the old songs say —
     never the narrator's own claim of who built it), and last what the find
     truly holds, so the story never promises what the grant does not give. */
  DEFS: {
    /* ---------------- BIG ---------------- */
    aqueduct: { key: 'aqueduct', tier: 'big', name: 'The Broken Aqueduct', land: null, res: 'stone', w: 7, h: 2,
      base: 'span', forms: ['aqueductm', 'aqueducte'],
      give: { res: { stone: [300, 450] } },
      flavor: 'A long arcade of dressed stone strides across the water on legs of pale rock, finer than any mason alive could cut. Its middle spans lie broken in the current, and fish swim through the arches of what fell. The shepherds say it once carried a river through the sky to a city of a thousand fountains, until the river grew proud and the sky let it fall. Whatever the truth, the stones are the best your masons have ever been given.' },
    /* ITS OTHER FORM: the same find, cut out of a mountain range (operator,
       build 245: "the aqueduct needs to be attached to a mountain too
       otherwise how does the water get up there… butted up against other
       mountains so it looks like it's part of the mountain range… then it
       would be okay to have the water flowing off of the other side"). A
       form is never dealt by itself: `_pick` tries it beside the relic it
       is a form of, and it is counted as that one. Its first four columns
       ARE mountain (raised, like the Twin Kings); its arcade stands solid
       on the meadow beyond. */
    aqueductm: { key: 'aqueductm', tier: 'big', form: 'aqueduct', name: 'The Broken Aqueduct', land: null, res: 'stone', w: 8, h: 2,
      base: 'grass', raise: { back: 3, cols: [0, 4] }, solid: true, backTo: { t: 10, rows: 3, bonus: 1.2 },
      give: { res: { stone: [300, 450] } },
      flavor: 'Out of the living mountain runs a tunnel no pick of yours could bore, and out of the tunnel an arcade of dressed stone, striding off toward nothing. Water still runs from the dark along its channel and spills from the broken end in a white thread. The old ones say a king bargained with the mountain for its blood, to fill the baths of a city now lost, and the mountain still keeps its side of the bargain. The fallen stones are yours to carry home.' },
    // …and the same, the range to its east (its picture the first one mirrored)
    aqueducte: { key: 'aqueducte', tier: 'big', form: 'aqueduct', name: 'The Broken Aqueduct', land: null, res: 'stone', w: 8, h: 2,
      base: 'grass', raise: { back: 3, cols: [4, 8] }, solid: true, backTo: { t: 10, rows: 3, bonus: 1.2 },
      give: { res: { stone: [300, 450] } },
      flavor: 'Out of the living mountain runs a tunnel no pick of yours could bore, and out of the tunnel an arcade of dressed stone, striding off toward nothing. Water still runs from the dark along its channel and spills from the broken end in a white thread. The old ones say a king bargained with the mountain for its blood, to fill the baths of a city now lost, and the mountain still keeps its side of the bargain. The fallen stones are yours to carry home.' },
    fallen: { key: 'fallen', tier: 'big', name: 'The Fallen Colossus', land: null, res: 'stone', w: 6, h: 3,
      base: 'grass',
      give: { res: { stone: [220, 320], gold: [50, 90] } },
      flavor: 'Two stone legs still stand on their pedestal, snapped at the knee and taller than any roof. The crowned head lies a spear-throw away, its open eyes on the sky. Travellers’ tales say it held up the sky over a whole kingdom, and when its people forgot its name, it let go. Some swear it turns its head in the night. Among the shards about its feet, old offerings of gold still glint.' },
    sentinels: { key: 'sentinels', tier: 'big', name: 'The Twin Kings', land: null, res: 'gold', w: 5, h: 2,
      base: 'grass', raise: { back: 4 }, backTo: { t: 10, rows: 4, bonus: 1.2 },
      give: { units: [{ kind: 'elite', n: 3 }] },
      flavor: 'Two kings stare out of the mountain’s face, each as tall as a tower, one with a hand raised in warning. The hill folk will not say their names, only that they were brothers who swore to guard the pass until the world ended, and were turned to stone to keep the oath. Three warriors in old bronze camp at their feet and have for longer than they remember, keeping a watch nobody asked of them. They will keep it for you now.' },
    /* THE CITY'S STREETS ARE WALKED (operator, build 245: "the major east
       west street, and the bottom portion of the north south street, would
       be cool if villagers and military units could walk those roads… the
       characters walk under the entrance arches"): `walk` lists the
       footprint tiles that stay open ground; every other tile of a `solid`
       relic is a wall (Bld.rebuildBlock's code 4, never built on). `fronts`
       are the parts of its picture that stand in FRONT of a man walking the
       street (Relics.occlude): the south gate, its passage cut open, laid
       back over anyone north of its foot. In the shipped art's pixels
       (`art` its width); the picture is padded half a tile each side so the
       gate's passage is one tile's middle. */
    lostcity: { key: 'lostcity', tier: 'big', name: 'The Lost City', land: null, res: 'stone', w: 9, h: 5,
      base: 'grass', solid: true,
      walk: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [4, 2], [4, 3], [4, 4]],
      fronts: [{ art: 1152, x0: 494, y0: 634, x1: 674, y1: 808, foot: 803,
        cut: [[555, 808], [555, 712], [562, 703], [574, 699], [595, 699], [607, 703], [614, 712], [614, 808]] }],
      give: { units: [{ kind: 'villager', n: 4 }], res: { stone: [150, 250] } },
      flavor: 'Streets of fitted stone, walls still standing shoulder-high, a temple with half its dome open to the rain. Trees grow out of the houses and the fountain in the square is full of leaves. Some say the whole city walked away in a single night and left its supper on the tables. A few families glean among the ruins and swear they hear bells under the ground on still evenings. They come gladly to a hall with a fire in it, and bring what stone they can carry.' },
    amphitheater: { key: 'amphitheater', tier: 'big', name: 'The Silent Arena', land: null, res: 'stone', w: 7, h: 3,
      base: 'grass',
      give: { units: [{ kind: 'axeman', n: 4 }] },
      flavor: 'Tier on tier of stone seats rise round a floor of trampled grass, room for a whole people to watch and roar. The seats are silent now, but the echo is not: a whisper on the sand is heard on the highest row. They say the champions who died here were never let go, and fight again at every new moon for a crowd of ghosts. Four living fighters still train on the sand for no one, and they would rather fight for someone.' },
    acropolis: { key: 'acropolis', tier: 'big', name: 'The Fallen Acropolis', land: null, res: 'food', w: 6, h: 3,
      base: 'grass',
      give: { bless: { id: 'golden_age', days: 20 }, res: { food: [150, 250] } },
      flavor: 'A temple of white columns crowns its stepped hill, its roof long fallen and olive trees growing in its hall. The old songs say a goddess of plenty lived here, and the land for three days around never knew hunger while her fire burned. Stand among the columns at dusk and the air smells of bread and honey. Something of the old plenty follows you home: for a season, everything your people touch seems to flourish.' },
    starcircle: { key: 'starcircle', tier: 'big', name: 'The Great Henge', land: null, res: 'gold', w: 5, h: 4,
      base: 'grass', wish: { ts: [3, 10], r: 4 },
      give: { res: { gold: [80, 130] } },
      flavor: 'A ring of standing stones, each the height of three men, older than the names of the hills. Nobody knows how they were dragged here; the tales say giants danced in a ring and the dawn caught them and turned them to stone. On the longest day the sun still rises exactly through the gap in the east. Your seers learn to read the sky from it, and will see the sun’s darkening coming. Gold lies buried at the foot of the tallest stone.' },
    dragonbones: { key: 'dragonbones', tier: 'big', name: 'The Dragon’s Grave', land: null, res: 'gold', w: 7, h: 3,
      base: 'grass',
      give: { res: { gold: [150, 240] } },
      flavor: 'A skull the size of a house, a spine that runs off into the grass, ribs that arch higher than any roof. The ground beneath it is still black, and nothing grows inside the ribs. The old wives say it was the last of the fire-worms, brought down by a hero whose name was burned out of every song. Whatever it was, it died on its bed, and dragons sleep on gold. What it slept on was never carried away.' },
    leviathan: { key: 'leviathan', tier: 'big', name: 'The Leviathan Fall', land: null, res: 'food', w: 6, h: 2,
      base: 'grass', need: { ts: [2], r: 1 },
      give: { res: { food: [320, 480] } },
      flavor: 'A whale’s ribs arch out of the sand, bleached and picked clean, taller than a raised hall. The fisher folk say it is no whale but the old sea-king himself, who came ashore to court a mortal woman and could not find the water again. The shallows round it still teem with the fish that fed on him, and the sea seems glad to give: your people come home with their arms full.' },
    /* THE GATE IS WALKED THROUGH (operator, build 275: "for this one in
       particular, you should be able to walk under the arch and have the
       perspective accurate like it is with other arches"): the picture is
       padded half a tile each side (7x2) so the arch's passage stands on one
       column's middle; that column is open ground, the rest walled. A man
       north of the gate's foot has its front laid back over him, the
       passage cut out of it, so under the arch he is seen through the
       opening and behind the gate only through it (`fronts`, the Lost
       City's rule). */
    kingsgate: { key: 'kingsgate', tier: 'big', name: 'The Gate of Kings', land: null, res: 'stone', w: 7, h: 2,
      base: 'grass',
      walk: [[3, 0], [3, 1]],
      fronts: [{ art: 896, x0: 256, y0: 120, x1: 640, y1: 562, foot: 556,
        cut: [[400, 562], [400, 360], [408, 338], [422, 322], [442, 312], [464, 309], [486, 312], [506, 322], [520, 338], [528, 360], [528, 562]] }],
      give: { bless: { id: 'master_builders', charges: 3 }, res: { stone: [120, 200] } },
      flavor: 'Two towers and the broken arch between them, a gate to a city that is no longer anywhere. Stone kings stand in its niches, one crowned, one headless, and the old road still runs straight through it, north to nowhere. Some say any army that marches under the arch comes home victorious; others, that it never comes home at all. The stones were laid by masters, and your masons walk home from it with their heads full of how it was done.' },

    /* ---------------- MEDIUM ---------------- */
    lonetower: { key: 'lonetower', tier: 'medium', name: 'The Lone Tower', land: null, res: 'stone', w: 2, h: 2,
      base: 'grass', wish: { ts: [3, 10], r: 3 },
      give: { chart: 14, res: { stone: [80, 140] } },
      flavor: 'A round tower stands alone on the rise, roofless, its stair spiralling up to open sky, and nobody remembers a wall or a town around it. The herders say a queen was shut in it for a hundred years to watch for a ship that never came, and that from the top you can see three days’ walk in every direction. They are right about the view. Your scouts climb it and come down with the land around it drawn on their minds.' },
    ghostharbor: { key: 'ghostharbor', tier: 'medium', name: 'The Ghost Harbor', land: null, res: 'wood', w: 4, h: 2,
      base: 'shore', boatNear: 3,
      give: { boat: 'transport', res: { wood: [150, 250] } },
      flavor: 'A stone breakwater curls out into the water, its mooring rings still set fast, and the boathouse beyond it stands open to the tide. At dawn, the fishermen say, you can hear oars where no boat is, and a ferryman calling across the water. One boat lies sound in the old boathouse, dry and tarred, as if someone meant to come back for it. Nobody has. It is yours, with the good timber of the boathouse.' },
    drowned: { key: 'drowned', tier: 'medium', name: 'The Drowned Village', land: null, res: 'wood', w: 3, h: 2,
      base: 'water', shoreBeside: true, boatNear: 2,
      give: { boat: 'fishboat', res: { wood: [150, 240] } },
      flavor: 'Rows of black pilings break the surface in lines too straight for nature, and one roof ridge still shows above the water. The tale goes that the village turned a stranger away from its fires one night, and by morning the lake had risen over every hearth. Nobody left in a hurry: the doors were shut, and one boat was left tied up as if its owner would be back for the evening catch. Your people take it, and the sound timber with it.' },
    burnedhall: { key: 'burnedhall', tier: 'medium', name: 'The Burned Hall', land: null, res: 'wood', w: 3, h: 3,
      base: 'grass',
      give: { units: [{ kind: 'villager', n: 2 }] },
      flavor: 'A great house, burned down to a ring of charred posts around a hearthstone the wind has swept clean. It burned in a single night, the story goes, when its lord broke a vow sworn on that very hearth. Two of the people who lived here never left, keeping the cold stone as if the fire might come back by itself. They are glad of a new fire, and they come home with you.' },
    buriedking: { key: 'buriedking', tier: 'medium', name: 'The Buried King', land: null, res: 'stone', w: 3, h: 2,
      base: 'grass',
      give: { res: { stone: [140, 220], gold: [30, 60] } },
      flavor: 'A marble king rises from the earth to his chest, one arm lifted, as if he were climbing out of his grave. The earth has had him for an age, yet every spring he seems to stand a finger higher. The gravediggers’ tale says he is not buried, only waiting, and that when his hand is free his kingdom will rise with him. For now the marble around him is fine and plentiful, and a little gold glints at his shoulders.' },
    springtemple: { key: 'springtemple', tier: 'medium', name: 'The Temple of the Spring', land: null, res: 'food', w: 3, h: 3,
      base: 'grass',
      give: { bless: { id: 'harvest_festival', days: 12 }, res: { food: [80, 140] } },
      flavor: 'A ring of slender columns circles a spring that has never once run dry, not in the worst summer anyone remembers, and flowers grow from the cracks of its floor in every season. The midwives say a river spirit lives in the water and blesses every hand that drinks from it. Those who drink go home and find the fields kinder: for a while, every harvest seems to swell.' },
    barrow: { key: 'barrow', tier: 'medium', name: 'The Barrow of Kings', land: null, res: 'gold', w: 3, h: 2,
      base: 'grass',
      give: { units: [{ kind: 'defender', n: 3 }], res: { gold: [20, 40] } },
      flavor: 'A long grassy mound with a doorway of great stones, its passage running deep into the hill. Inside, kings lie in a row with their spears across their chests, and the air smells of cold bronze. The tales warn that the dead keep what is theirs, but the bronze laid in with them was too good to leave in the dark. Three of your people come out armed with it, a few gold rings in their pouches, and nothing follows them. Yet.' },
    cyclopean: { key: 'cyclopean', tier: 'medium', name: 'The Cyclopean Wall', land: null, res: 'stone', w: 4, h: 2,
      base: 'grass', wish: { ts: [10], r: 3 },
      give: { res: { stone: [280, 380] } },
      flavor: 'A wall runs across the land, every block larger than a house, fitted without mortar so closely a knife finds no seam, and two stone lions guard a gate that leads nowhere. No people of this age could lift a single block; the herders say one-eyed giants raised it in a night to fence in their cattle. Whoever built it built for forever, and the blocks that have fallen are a quarry’s worth for your masons.' },
    trackway: { key: 'trackway', tier: 'medium', name: 'The Bog Trackway', land: null, res: 'gold', w: 3, h: 1,
      /* A ROAD LIES ON THE GROUND (operator, build 282, with a screenshot of
         it: "Soldiers were also appearing behind the old road. Also this old
         road is too big, should be slightly smaller and more faded"). `flat`:
         all of its picture is laid in the ground pass, under everyone, and
         none of it rises over a man north of it. `fade`: how strongly it and
         the mire round it are laid, so the turf shows through. Three tiles
         long where it was four. */
      flat: true, fade: 0.58,
      base: 'grass', need: { ts: [2], r: 2 },
      give: { res: { gold: [60, 100] } },
      flavor: 'A road of split oak runs dead level across the mire, its joinery still tight after untold years in the black water. Beside it lie the offerings paid for a safe crossing: shields, cups, a bronze cauldron, a necklace of amber. The bog, they say, takes one traveller in ten for its own, and the offerings were to buy back the other nine. None of them were ever collected. Gold is gold, and the bog has had its due.' },
    fold: { key: 'fold', tier: 'medium', name: 'The Shepherd King’s Fold', land: null, res: 'food', w: 3, h: 2,
      base: 'grass',
      give: { herd: { kind: 'cow', n: 5 } },
      flavor: 'A great fold of dry stone, a carved ram on its gatepost, big enough to pen a whole tribe’s herds. The shepherd king who built it, the tale goes, could call any beast by its secret name. The wild cattle of the hills still come down to it at dusk as if he were there to count them, and a herd stands about the fold now, waiting for someone to.' },

    /* ---------------- SMALL ---------------- */
    milestone: { key: 'milestone', tier: 'small', name: 'The Old Milestone', land: null, res: 'stone', w: 1, h: 1,
      base: 'grass',
      give: { chart: 10 },
      flavor: 'A carved stone post on a road that is no longer there. Its letters count the miles to a city whose name nobody can read, though some claim the last line says ‘every road leads home’. Its arrows still point true: your scouts follow them a little way and come back having seen far.' },
    shrine: { key: 'shrine', tier: 'small', name: 'The Wayside Shrine', land: null, res: 'food', w: 1, h: 1,
      base: 'grass',
      give: { res: { food: [100, 170] } },
      flavor: 'A little stone shrine to a goddess with a sheaf of grain in her arms. Someone still leaves offerings on its step, fresh bread and milk, every time anyone looks. Nobody has ever seen who. Take what lies on the altar and leave a word of thanks, and it will feed your people for days.' },
    hoard: { key: 'hoard', tier: 'small', name: 'The Buried Hoard', land: null, res: 'gold', w: 1, h: 1,
      base: 'grass',
      give: { res: { gold: [50, 90] } },
      flavor: 'A cracked clay urn, turned up by roots, spilling coins with a stranger’s face on them. The face is the same on every coin, and the old folk say it belongs to a king who buried his treasure to hide it from his own sons. He meant to come back for it. Nobody came back.' },
    sword: { key: 'sword', tier: 'small', name: 'The Sword in the Stone', land: null, res: 'gold', w: 1, h: 1,
      base: 'grass',
      give: { units: [{ kind: 'elite', n: 1 }] },
      flavor: 'A sword driven to the hilt into a block of stone, bright as the day it was forged and untouched by rust. Many have tried it, and the stone still keeps their fingermarks. The tale says it comes free only for someone who does not need it. One of your people drew it without thinking, and now walks home beside you, sword in hand.' },
    menhir: { key: 'menhir', tier: 'small', name: 'The Carved Menhir', land: null, res: 'stone', w: 1, h: 1,
      base: 'grass',
      give: { bless: { id: 'quick_hands', days: 6 }, res: { stone: [60, 100] } },
      flavor: 'A single standing stone, three times a man’s height, covered in spirals that seem to turn if you watch them too long. The tale says a smith-god raised it to mark the place he first struck fire. Those who lay their hands on it go home restless and strong, and for a few days each works as if they had twice the hands.' },
    stonehead: { key: 'stonehead', tier: 'small', name: 'The Stone Head', land: null, res: 'stone', w: 2, h: 1,
      base: 'grass',
      give: { res: { stone: [120, 180] } },
      flavor: 'A great carved head, sunk to the chin in the turf, a helmeted face with blank eyes that seem to follow you. The rest of the statue is somewhere underneath, the children say, standing in the dark with its arms crossed, waiting to be asked a question. Your people dig a little round the chin and come home with good stone, and no answer.' },
    well: { key: 'well', tier: 'small', name: 'The Old Well', land: null, res: 'food', w: 1, h: 1,
      base: 'grass',
      give: { units: [{ kind: 'villager', n: 1 }], res: { food: [60, 100] } },
      flavor: 'A mossy stone well with a rotted bucket, its water still cold and sweet. The tale says a wish dropped into it is always granted, but only the wish you did not know you had. A girl was drawing from it when your people came, though no house stands for miles. She has nowhere else to be, and comes home with you carrying a full bucket.' },
    chariot: { key: 'chariot', tier: 'small', name: 'The Bronze Chariot', land: null, res: 'gold', w: 2, h: 1,
      base: 'grass',
      give: { units: [{ kind: 'rider', n: 2 }] },
      flavor: 'A war chariot of bronze, green with age, overturned where it fell, one wheel still turned to the sky. Its driver, the songs say, raced the sun from one end of the sky to the other and lost. The horses that pulled it are bones, but their wild children graze nearby, and two of them let themselves be ridden.' },
    cairn: { key: 'cairn', tier: 'small', name: 'The Hunter’s Cairn', land: null, res: 'food', w: 1, h: 1,
      base: 'grass',
      give: { herd: { kind: 'deer', n: 4 } },
      flavor: 'A heap of stones crowned with antlers, the old hunters’ thanks to the herds. The tale says every antler on it was given by a stag who chose to die so a hungry tribe could live. The deer still come here to graze, without fear. Tread softly and you will find them close by.' },
    tripod: { key: 'tripod', tier: 'small', name: 'The Oracle’s Tripod', land: null, res: 'gold', w: 1, h: 1,
      base: 'grass',
      give: { vision: 'rival' },
      flavor: 'A bronze tripod stands over a crack in the earth, breathing a thin, sweet smoke. The old priestesses sat here and answered kings in riddles. Look into the smoke and you see a hall that is not yours, its people at their work, as clear as day. Whether the smoke tells the truth about anything else, nobody can say.' },
  },

  // the map's relics, the main one first
  list() { return [S.relic, S.relic2].filter(Boolean); },
  // the relic a key is (a form answers the relic it is a form of)
  kindOf(key) { const d = this.DEFS[key]; return d && d.form ? d.form : key; },
  // the raised columns of a relic of mountain, [c0, c1)
  _cols(d) { return d.raise && d.raise.cols ? d.raise.cols : [0, d.w]; },

  /* ---------------- placement (G.newGame, after the camps) ----------------
     Seeded off the MAP SEED through its own hash — zero draws from the run's
     RNG, so a relic on or off can never shift a card deal — and every probe
     comes from that one stream, so a seed always hides the same relics in
     the same places. */
  place(gen) {
    S.relic = null; S.relic2 = null;
    if (this.MAX_PER_MAP < 1) return null;
    const rng = mulberry32(hashSeed(String(S.seed == null ? '' : S.seed) + '::relic'));
    const land = (S.map && S.map.landform) || (gen && gen.landform) || null;
    const big = CFG.W >= 50;
    const main = this._pick(big ? ['big', 'medium', 'small'] : ['medium', 'small'], rng, land, null);
    if (main) S.relic = main;
    if (big && main) {
      const second = this._pick(['small'], rng, land, main);
      if (second) S.relic2 = second;
    }
    for (const r of [S.relic, S.relic2]) if (r) this.raiseGround(r, S.map);
    if (typeof Bld !== 'undefined') Bld._block = null;   // a solid relic walls its tiles
    this.wantArt();
    return S.relic;
  },
  /* A RELIC THAT IS A MOUNTAIN STANDS ON MOUNTAIN (`raise`: the Twin Kings —
     operator, build 244: "recreate the whole mountain and replace what would
     be a procedurally generated mountain"). Its footprint becomes MOUNTAIN
     tiles, in the map and in the player's memory of it, so the rock it draws
     is rock nobody walks through; the mountain kit leaves those tiles to it
     (R.mtnTerr). Asked again at load for a save whose relic stood on grass. */
  raiseGround(r, map) {
    const d = this.DEFS[r.key];
    if (!d || !d.raise || !map || !map.terrain) return false;
    const idx = MapGen.idx, t = map.terrain, [c0, c1] = this._cols(d);
    for (let dy = 0; dy < r.h; dy++) for (let dx = c0; dx < c1; dx++) {
      const v = t[idx(r.x + dx, r.y + dy)];
      if (v !== T.GRASS && v !== T.MOUNTAIN) return false;
    }
    if (!this._ringArc(r.x, r.y, r.w, r.h, t)) return false;
    for (let dy = 0; dy < r.h; dy++) for (let dx = c0; dx < c1; dx++) {
      const i = idx(r.x + dx, r.y + dy);
      t[i] = T.MOUNTAIN;
      if (map.seenTerrain) map.seenTerrain[i] = T.MOUNTAIN;
    }
    if (typeof Bld !== 'undefined') Bld._block = null;
    if (typeof R !== 'undefined') R._mtnDirty = true;
    return true;
  },
  // walkable ground for the raise's seal check: the terrain alone (a building
  // on it is a building on walkable ground, and sites are kept away anyway)
  _walkT(v) { return v === T.GRASS || v === T.RAMP || v === T.STUMPS || v === T.BARREN || v === T.PEBBLES || v === T.RUIN || v === T.CAMP || v === T.GOLDORE || v === T.PAVE; },
  /* A SOLID BLOCK CAN NEVER CUT THE MAP if the walkable tiles of the ring
     round it are ONE run: whatever path crossed the footprint can go round it
     along the run. Most of the ring open, and one run of it. */
  _ringArc(x, y, w, h, t) {
    const ring = [];
    for (let dx = -1; dx <= w; dx++) ring.push([x + dx, y - 1]);
    for (let dy = 0; dy <= h; dy++) ring.push([x + w, y + dy]);
    for (let dx = w - 1; dx >= -1; dx--) ring.push([x + dx, y + h]);
    for (let dy = h - 1; dy >= 0; dy--) ring.push([x - 1, y + dy]);
    const open = ring.map(([a, b]) => MapGen.onBoard(a, b) && this._walkT(t[MapGen.idx(a, b)]) ? 1 : 0);
    const n = open.reduce((a, b) => a + b, 0);
    if (n < ring.length * 0.5) return false;
    if (n === ring.length) return true;
    let runs = 0;
    for (let i = 0; i < open.length; i++) if (open[i] && !open[(i + open.length - 1) % open.length]) runs++;
    return runs === 1;
  },
  /* DOES A WALLED RELIC HERE CUT THE MAP? The walkable land is labelled
     (4-connected: the pathfinder never cuts a corner) with the footprint as
     the terrain has it and again with its walled tiles taken out; it cuts if
     the walkable tiles round it fall into more pieces than they were in, or
     a walk tile inside (a street, a passage) is left with no way out. */
  _cuts(def, x, y, terr) {
    const W = CFG.W, H = CFG.H, idx = MapGen.idx;
    const open = new Set((def.walk || []).map(([a, b]) => a + ',' + b));
    const wall = (a, b) => a >= x && a < x + def.w && b >= y && b < y + def.h && !open.has((a - x) + ',' + (b - y));
    const label = (walled) => {
      const L = new Int32Array(W * H);
      let n = 0;
      for (let j = 0; j < W * H; j++) {
        if (L[j]) continue;
        const a0 = j % W, b0 = (j / W) | 0;
        if (!MapGen.onBoard(a0, b0) || !this._walkT(terr[j]) || (walled && wall(a0, b0))) continue;
        n++; L[j] = n;
        const st = [j];
        while (st.length) {
          const k = st.pop(), a = k % W, b = (k / W) | 0;
          for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const na = a + da, nb = b + db;
            if (!MapGen.onBoard(na, nb)) continue;
            const m = nb * W + na;
            if (L[m] || !this._walkT(terr[m]) || (walled && wall(na, nb))) continue;
            L[m] = n; st.push(m);
          }
        }
      }
      return L;
    };
    const before = label(false), after = label(true);
    const ring = [];
    for (let dy = -1; dy <= def.h; dy++) for (let dx = -1; dx <= def.w; dx++) {
      if (dx >= 0 && dx < def.w && dy >= 0 && dy < def.h) continue;
      const a = x + dx, b = y + dy;
      if (MapGen.onBoard(a, b) && before[idx(a, b)]) ring.push(idx(a, b));
    }
    const nb = new Set(ring.map(i => before[i])).size, na = new Set(ring.map(i => after[i])).size;
    if (na > nb) return true;
    const out = new Set(ring.map(i => after[i]));
    for (const [a, b] of def.walk || []) {
      const i = idx(x + a, y + b);
      if (after[i] && !out.has(after[i])) return true;
    }
    return false;
  },
  /* EVERY RELIC IS WALLED GROUND (operator, build 275: "you should have to
     work around these structures like all the other buildings. You shouldn't
     be able to walk on top of them"): its land tiles but its `walk` ones (the
     Lost City's streets, the Gate of Kings' passage) take Bld.rebuildBlock's
     code 4, so nobody walks over it and nothing is built there; its water
     stays water (a hull's road is decided before buildings). `solid: false`
     would let one be walked again. Keyed on where the relics lie, so asked
     per tile it costs a lookup. */
  isSolid(d) { return !!d && d.solid !== false; },
  solidTiles() {
    const key = [S.relic, S.relic2].map(r => r ? r.key + '@' + r.x + ',' + r.y : '-').join('|');
    if (this._solidKey === key && this._solidS) return this._solidS;
    const set = new Set();
    for (const r of [S.relic, S.relic2]) {
      const d = r && this.DEFS[r.key];
      if (!this.isSolid(d)) continue;
      const open = new Set((d.walk || []).map(([a, b]) => a + ',' + b));
      for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) {
        if (open.has(dx + ',' + dy) || !MapGen.inB(r.x + dx, r.y + dy)) continue;
        const i = MapGen.idx(r.x + dx, r.y + dy), v = S.map.terrain[i];
        if (v !== T.WATER && v !== T.MOAT) set.add(i);
      }
    }
    this._solidKey = key; this._solidS = set;
    return set;
  },
  solidAt(x, y) { return MapGen.inB(x, y) && this.solidTiles().has(MapGen.idx(x, y)); },
  // the footprints a relic of mountain takes from the mountain kit
  mtnHole() {
    let hole = null;
    for (const r of [S.relic, S.relic2]) {
      const d = r && this.DEFS[r.key];
      if (!d || !d.raise) continue;
      const img = this.art(r.key);
      if (!img || !img.width) continue;   // no picture yet: the kit dresses it as plain mountain
      const [c0, c1] = this._cols(d);
      for (let dy = 0; dy < r.h; dy++) for (let dx = c0; dx < c1; dx++) (hole || (hole = new Set())).add(MapGen.idx(r.x + dx, r.y + dy));
    }
    return hole;
  },
  _pick(tiers, rng, land, away) {
    /* the order the kinds are tried in is a HASH of the seed and the kind,
       not a shuffle off the stream: the first few draws of seeds that differ
       by a letter came out alike, and three kinds won most of the worlds.
       The deep rings shrink with a smaller board (a 38-tile world has little
       ground twenty tiles from both halls, and only a lake's drowned village
       could ever be that far out). */
    const sd = String(S.seed == null ? '' : S.seed), f = Math.min(1, CFG.W / 55);
    for (const tier of tiers) {
      // a FORM (the aqueduct cut out of a range) is tried beside the relic it
      // is a form of, never dealt by itself
      const pool = Object.values(this.DEFS).filter(d => d.tier === tier && !d.form && (!d.land || d.land.indexOf(land) >= 0) &&
        (!away || (d.key !== away.key && d.key !== this.kindOf(away.key))));
      const ord = {};
      for (const d of pool) ord[d.key] = mulberry32(hashSeed(sd + '::relic::' + d.key) ^ 0x9e3779b9)();
      pool.sort((a, b) => ord[a.key] - ord[b.key]);
      for (const deep0 of this.DEEP[tier]) {
        const deep = deep0 * f;
        for (const def0 of pool) {
          // the forms first: a mountain to carry the water up is the better seat
          for (const def of (def0.forms || []).map(k => this.DEFS[k]).concat([def0])) {
            const spot = this._site(def, rng, deep, away);
            if (spot) return { key: def.key, x: spot.x, y: spot.y, w: def.w, h: def.h, found: 0, amount: 0 };
          }
        }
      }
    }
    return null;   // no worthy ground — this map simply keeps its secret elsewhere
  },
  _site(def, rng, deep, away) {
    const W = CFG.W, H = CFG.H, M = this.EDGE_MARGIN;
    const spanX = W - 2 * M - def.w, spanY = H - 2 * M - def.h;
    if (spanX < 1 || spanY < 1) return null;
    let best = null, bs = -1;
    /* a crossing is rare ground (a stream or a cove's mouth, banks either
       side): it is looked for over the whole board, ties broken by the stream */
    const every = def.base === 'span' || !!def.raise, N = every ? spanX * spanY : 400, j0 = every ? (rng() * N) | 0 : 0;
    for (let t = 0; t < N; t++) {
      const x = every ? M + ((t + j0) % N) % spanX : M + ((rng() * spanX) | 0);
      const y = every ? M + (((t + j0) % N) / spanX | 0) : M + ((rng() * spanY) | 0);
      if (away && Math.hypot(x + def.w / 2 - away.x - away.w / 2, y + def.h / 2 - away.y - away.h / 2) < this.APART) continue;
      const s = this._score(def, x, y, deep);
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return bs >= 0 ? best : null;
  },
  // -1 = the ground refuses; otherwise a score (soft wishes + depth)
  _score(def, x, y, deep) {
    const terr = S.map.terrain, idx = MapGen.idx;
    const P0 = S.map.spawns.player, A0 = S.map.spawns.ai;
    const cx = x + def.w / 2, cy = y + def.h / 2;
    if (Math.hypot(cx - P0.x, cy - P0.y) < deep || Math.hypot(cx - A0.x, cy - A0.y) < deep) return -1;
    /* never at the foot of the high ground's back or side (Tiers.atFoot, build 273): the drop there is a
       crease, and a relic against it reads as standing on the top */
    if (typeof Tiers !== 'undefined' && Tiers.atFoot && S.map.tiered)
      for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++)
        if (Tiers.atFoot(x + dx, y + dy)) return -1;
    /* the ground under it: grass, water (the drowned village), or a SHORE —
       its back row on the bank, its front row in the water (the harbour's
       quay runs out over the real water) */
    if (def.base === 'span') {
      /* A SPAN strides across water: every tile of it grass or water, both
         ends of its front row on the bank, three tiles of water or more
         under it (operator, build 244: the aqueduct "looked placed on the
         game board" — it stands in a river now, the water under its arches) */
      for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
        const v = terr[idx(x + dx, y + dy)];
        // its two ends stand on the banks; between them, water or grass
        if ((dx === 0 || dx === def.w - 1) ? v !== T.GRASS : (v !== T.WATER && v !== T.GRASS)) return -1;
      }
      /* and the water RUNS UNDER it: columns wet through its whole depth and
         on past it, north or south — a crossing over a stream or a cove's
         mouth, never an arcade laid along a shore */
      const wetT = (a, b) => MapGen.inB(a, b) && terr[idx(a, b)] === T.WATER;
      let through = 0;
      for (let dx = 1; dx < def.w - 1; dx++) {
        let col = true;
        for (let dy = 0; dy < def.h; dy++) if (!wetT(x + dx, y + dy)) col = false;
        if (col && (wetT(x + dx, y - 1) || wetT(x + dx, y + def.h))) through++;
      }
      if (through < 2) return -1;
    } else if (def.raise) {
      /* A RELIC THAT IS A MOUNTAIN stands at the FRONT OF A RANGE (operator,
         build 245: "it shouldn't be its own hill, it should be butted up
         against another mountain, so it looks like the front of a mountain
         range"): its footprint grass or the range's own rock, the range
         behind it (its back row and the row above, `raise.back` tiles of
         mountain or more), and its face looking out over open ground */
      /* (a relic only PART mountain — the aqueduct's tunnel — raises its
         `cols`; the rest of it stands on the meadow beside the range, and the
         range runs on behind and to the side of the mountain part) */
      const [c0, c1] = this._cols(def);
      for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
        const v = terr[idx(x + dx, y + dy)];
        if (dx >= c0 && dx < c1 ? (v !== T.GRASS && v !== T.MOUNTAIN) : v !== T.GRASS) return -1;
      }
      let back = 0, front = 0, own = 0;
      // (a crag on the high ground is a picture of its own, never a range to stand in front of: js/crags.js)
      const mtnT = (a, b) => MapGen.inB(a, b) && terr[idx(a, b)] === T.MOUNTAIN && !(typeof Crags !== 'undefined' && Crags.at && Crags.at(a, b));
      for (let dx = c0; dx < c1; dx++) {
        if (mtnT(x + dx, y - 1)) back++;
        if (mtnT(x + dx, y)) back++;
        if (mtnT(x + dx, y + def.h - 1)) own++;
      }
      if (c1 < def.w || c0 > 0) for (let dy = 0; dy < def.h; dy++) if (mtnT(c0 > 0 ? x + c1 : x - 1, y + dy)) back++;
      for (let dx = 0; dx < def.w; dx++)
        if (MapGen.inB(x + dx, y + def.h) && this._walkT(terr[idx(x + dx, y + def.h)])) front++;
      if (back < (def.raise.back || 4) || front < def.w - 1 || own > 1) return -1;
    } else for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
      const want = def.base === 'water' || (def.base === 'shore' && dy === def.h - 1) ? T.WATER : T.GRASS;
      if (terr[idx(x + dx, y + dy)] !== want) return -1;
    }
    // a relic that raises its own mountain never cuts the map in two (the solid rest: `_cuts`, last)
    if (def.raise && !this._ringArc(x, y, def.w, def.h, terr)) return -1;
    /* a monument cut into a mountain's face wants the mountain at its back:
       `backTo` scores every tile of it in the rows behind (and with `n`,
       demands that many). The Twin Kings' picture is its own cliff, so they
       stand as a carved crag where no range is near, and against the range
       wherever one is */
    let backS = 0;
    if (def.backTo) {
      let m = 0;
      for (let dy = 1; dy <= def.backTo.rows; dy++) for (let dx = 0; dx < def.w; dx++) {
        const nx = x + dx, ny = y - dy;
        if (MapGen.inB(nx, ny) && terr[idx(nx, ny)] === def.backTo.t) m++;
      }
      if (def.backTo.n && m < def.backTo.n) return -1;
      backS = m * (def.backTo.bonus || 0.6);   // the more mountain at its back, the better the seat
    }
    /* never on or beside a RESOURCE NODE — a relic must not read as claiming
       (or crowding) anything harvestable, and it never sits where a gold
       seam's works would rise around it */
    const NODE = { [T.FOREST]: 1, [T.HILLS]: 1, [T.FERTILE]: 1, [T.GOLDORE]: 1 };
    // (a monument cut into a mountain's face has the mountain, and whatever
    // lies in its folds, at its back: only its sides and front are asked)
    for (let dy = def.backTo ? 0 : -1; dy <= def.h; dy++) for (let dx = -1; dx <= def.w; dx++) {
      const nx = x + dx, ny = y + dy;
      if (MapGen.inB(nx, ny) && NODE[terr[idx(nx, ny)]]) return -1;
    }
    /* …nor in a war band's yard, nor where a building stands */
    for (const b of S.buildings) {
      const sz = Bld.size(b);
      if (b.x < x + def.w + 2 && b.x + sz > x - 2 && b.y < y + def.h + 2 && b.y + sz > y - 2) return -1;
    }
    /* …and a tall relic never stands where its art would hang off the board:
       the rows above its footprint, as high as it rises, are on the board */
    const rise = this.riseTiles(def);
    if (y - rise < 1) return -1;
    const within = (ts, r) => {
      for (let dy = -r; dy < def.h + r; dy++) for (let dx = -r; dx < def.w + r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (MapGen.inB(nx, ny) && ts.indexOf(terr[idx(nx, ny)]) >= 0) return true;
      }
      return false;
    };
    if (def.need && !within(def.need.ts, def.need.r)) return -1;
    if (def.shoreBeside) {   // the drowned village stands off a real shore
      let land = false;
      for (let dy = -1; dy <= def.h && !land; dy++) for (let dx = -1; dx <= def.w; dx++) {
        const nx = x + dx, ny = y + dy;
        if (MapGen.inB(nx, ny) && terr[idx(nx, ny)] === T.GRASS) { land = true; break; }
      }
      if (!land) return -1;
    }
    /* never squatting a CHOKE: a land relic wants broadly open ground around
       it, so it can't visually sit astride the one narrow pass (it blocks
       nothing either way — this is about how the map reads) */
    if (def.base === 'grass' && !def.backTo) {
      let open = 0, all = 0;
      const R0 = 2;
      for (let dy = -R0; dy < def.h + R0; dy++) for (let dx = -R0; dx < def.w + R0; dx++) {
        const nx = x + dx, ny = y + dy;
        all++;
        if (MapGen.inB(nx, ny) && Path.passable(nx, ny)) open++;
      }
      if (open < all * 0.62) return -1;
    }
    // a walled relic never cuts the map in two (asked last: it floods the board where the ring cannot vouch)
    if (!def.raise && this.isSolid(def) && !this._ringArc(x, y, def.w, def.h, terr) && this._cuts(def, x, y, terr)) return -1;
    let s = Math.min(Math.hypot(cx - P0.x, cy - P0.y), Math.hypot(cx - A0.x, cy - A0.y)) * 0.1;
    if (def.wish && within(def.wish.ts, def.wish.r)) s += 10;
    s += backS;
    return s;
  },
  // how many tiles a relic's art rises above its footprint (from its art, else its size)
  /* measured off the shipped art (its height in tiles over the footprint,
     rounded up) — placement runs before any picture is fetched */
  RISE: { aqueduct: 0, aqueductm: 2, aqueducte: 2, fallen: 1, sentinels: 2, lostcity: 2, amphitheater: 2, acropolis: 2,
    starcircle: 0, dragonbones: 1, leviathan: 1, kingsgate: 3, lonetower: 2, ghostharbor: 1,
    drowned: 0, burnedhall: 0, buriedking: 1, springtemple: 1, barrow: 1, cyclopean: 1,
    trackway: 1, fold: 0, milestone: 0, shrine: 1, hoard: 0, sword: 1, menhir: 2,
    stonehead: 1, well: 1, chariot: 1, cairn: 1, tripod: 1 },
  riseTiles(def) {
    const img = window.Assets && Assets.relicArt && Assets.relicArt[def.key];
    const art = img && img.width ? Math.max(0, Math.ceil(def.w * img.height / img.width - def.h - 0.001)) : 0;
    return Math.max(art, this.RISE[def.key] || 0);
  },
  // ask for the art of the relics this world hides (never at boot)
  wantArt() {
    if (!window.Assets || !Assets.wantRelic) return;
    for (const r of this.list()) Assets.wantRelic(r.key);
  },

  /* ---------------- discovery (G.updateVisibility) ----------------
     The reward is rolled on ONE draw: the run's RNG (G.rand) — the find of
     a hand that walked there — or the `roll` a card's light passes (Scout's
     Fire charting a ring the relic lies in, js/deckfx-rival.js), which is
     Math.random: NO CARD DRAWS THE RUN'S RNG. Everything else the find does
     (where a soldier steps out, which way a deer faces) draws no RNG of the
     run's at all. */
  checkDiscovery(roll) {
    if (this.MAX_PER_MAP < 1) return;
    if (window.Screens && Screens._demo) return;      // the title demo does not go treasure-hunting
    if (G.freeVis) return;                            // a dev x-ray is not exploration
    for (const r of this.list()) {
      if (r.found) continue;
      /* a relic placed with `sight` (a journey world, whose map opens revealed —
         Scenarios.populate) is found when one of the clan SEES it, not when its
         tile is merely charted */
      const expl = r.sight ? (G.vis || []) : S.map.explored, idx = MapGen.idx;
      let seen = false;
      for (let dy = 0; dy < r.h && !seen; dy++) for (let dx = 0; dx < r.w; dx++)
        if (expl[idx(r.x + dx, r.y + dy)]) { seen = true; break; }
      if (seen) this.grant(r, roll);
    }
  },
  grant(r, roll) {
    const def = this.DEFS[r.key] || {};
    const give = def.give || { res: { [def.res || 'stone']: this.REWARD[def.res] || [50, 150] } };
    const u = roll ? roll() : G.rand();
    const got = [];
    let first = 0;
    r.found = S.day || 1;
    // a card's blessing, cast on the spot — where cards are not, its goods instead
    let blessed = false;
    if (give.bless) blessed = this._bless(give.bless, got);
    // goods: one roll, spread over the goods it holds
    const res = Object.assign({}, give.res || {});
    if (give.bless && !blessed && !Object.keys(res).length) res.gold = [40, 80];
    let k = 0;
    for (const good of Object.keys(res)) {
      const [lo, hi] = res[good];
      const amt = lo + Math.floor(((u + k * 0.6180339) % 1) * (hi - lo + 1));
      S.res[good] = (S.res[good] || 0) + amt;
      if (!k) first = amt;
      got.push('+' + amt + ' ' + good);
      k++;
    }
    r.amount = first;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (give.units) for (const g of give.units) {
      const n = this._spawn(g.kind, 'P', g.n, cx, cy);
      if (n) got.push(n + ' ' + (n === 1 ? (CFG.UNITS[g.kind].name || g.kind).toLowerCase() : this._plural(g.kind)) + ' join you');
    }
    if (give.herd) {
      const n = this._spawn(give.herd.kind, 'W', give.herd.n, cx, cy);
      if (n) got.push('a herd of ' + n + ' ' + this._plural(give.herd.kind) + ' nearby');
    }
    if (give.boat) {
      const n = this._boat(give.boat, r);
      if (n) got.push('a ' + (CFG.UNITS[give.boat].name || give.boat).toLowerCase() + ' of your own');
    }
    if (give.chart) {
      if (G.reveal) G.reveal(Math.round(cx), Math.round(cy), give.chart);
      got.push('the land round it charted');
    }
    if (give.vision === 'rival') {
      const tc = Bld.tcOf && Bld.tcOf('A');
      if (tc && G.reveal) {
        G.reveal(Math.round(Bld.cx(tc)), Math.round(Bld.cy(tc)), 7);
        got.push('a vision of the rival’s hall');
      } else { S.res.gold = (S.res.gold || 0) + 50; got.push('+50 gold'); }
    }
    r.got = got.join(', ');
    if (window.R && R.startBondSpark) {
      R.startBondSpark(cx - 0.5, cy - 0.5);
      if (got.length) R.float(cx, cy - 0.6, got[0], '#ffe9a3');
    }
    // a journey world's guide says the find herself (Prologue's 'relic' aside): one voice
    const said = `✨ ${def.name} — ${r.got || 'found'}`;
    if (typeof UI !== 'undefined' && UI.toast && !(window.Prologue && Prologue.quiet && Prologue.quiet(said))) UI.toast(said, 'note', 7000);
    G.log(`✨ ${def.name} found — ${r.got || 'its secret kept'}`, true);
  },
  _plural(kind) {
    const nm = ((CFG.UNITS[kind] && CFG.UNITS[kind].name) || kind).toLowerCase();
    if (typeof UI !== 'undefined' && UI.plural) return UI.plural(nm).toLowerCase();
    return /s$/.test(nm) ? nm : nm + 's';
  },
  // out of the ruins, one to a tile on open ground near the relic
  _spawn(kind, owner, n, cx, cy) {
    if (!CFG.UNITS[kind] || typeof Units === 'undefined' || !Units.spawn) return 0;
    const taken = new Set();
    let made = 0;
    for (let i = 0; i < n; i++) {
      const spot = MapGen.findNear(Math.round(cx), Math.round(cy + 0.5), 7, (x, y) =>
        !taken.has(x + ',' + y) && MapGen.onBoard(x, y) && Path.passable(x, y, owner) && !Bld.at(x, y));
      if (!spot) break;
      taken.add(spot.x + ',' + spot.y);
      const u = Units.spawn(kind, owner, spot.x, spot.y, owner === 'P' ? { card: true } : {});
      if (u) made++;
    }
    return made;
  },
  // a hull of the player's, on the nearest water that floats it
  _boat(kind, r) {
    if (!CFG.UNITS[kind] || typeof Units === 'undefined' || !Units.spawn) return 0;
    const spot = MapGen.findNear(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2), 8, (x, y) =>
      MapGen.onBoard(x, y) && Path.passable(x, y, 'P', 'water') && !Bld.at(x, y));
    if (!spot) return 0;
    return Units.spawn(kind, 'P', spot.x, spot.y, { card: true }) ? 1 : 0;
  },
  // a card's blessing, cast at the find: a timed card's run, or charges in hand
  _bless(b, got) {
    try {
      if (!window.Deck || !Deck.on || !Deck.on() || !Deck.card || !Deck.card(b.id)) return false;
      const name = Deck.card(b.id).name || b.id;
      if (b.charges) {
        const run = Deck.run();
        run.charges[b.id] = (run.charges[b.id] | 0) + b.charges;
        const fx = Deck.FX && Deck.FX[b.id];
        if (fx && fx.syncTab) fx.syncTab(true);
        got.push(name + ' ×' + b.charges);
        return true;
      }
      if (!Deck.addTimed) return false;
      Deck.addTimed(b.id, b.days);
      got.push(name + ' for ' + b.days + ' days');
      return true;
    } catch (e) { return false; }
  },

  // is a FOUND relic under this tile? (the inspect tap — never before discovery)
  hitAt(x, y) { return this.which(x, y) >= 0; },
  which(x, y) {
    const L = [S.relic, S.relic2];
    for (let i = 0; i < 2; i++) {
      const r = L[i];
      if (r && r.found && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
    }
    return -1;
  },
  at(i) { return i === 1 ? S.relic2 : S.relic; },

  /* ---------------- rendering (render.js hooks) ---------------- */
  art(key) {
    const hand = window.Assets && Assets.relicArt && Assets.relicArt[key];
    return hand || this._placeholder(this.DEFS[key]);
  },
  _ph: {},
  /* the 404 stand-in: worked pale stones half-sunk in a ragged patch of old
     ground, lichen creeping back over them. Drawn once per relic at the
     world's own 32px-per-tile density; hand art replaces it file by file. */
  _placeholder(def) {
    if (!def) return document.createElement('canvas');
    if (this._ph[def.key]) return this._ph[def.key];
    const s = 32, c = document.createElement('canvas');
    c.width = def.w * s; c.height = def.h * s;
    const q = c.getContext('2d');
    // MASK TO POSITIVE: hashSeed can exceed 2^31, and ART.rng's `seed|0`
    // would wrap it negative — a Park-Miller stream below zero paints nothing
    const rr = ART.rng((hashSeed(def.key + '::ph') & 0x7fffffff) || 1);
    for (let i = 0; i < def.w * def.h * 34; i++) {
      const a = rr() * Math.PI * 2, d = Math.pow(rr(), 0.55);
      const px = c.width / 2 + Math.cos(a) * d * (c.width * 0.46);
      const py = c.height / 2 + Math.sin(a) * d * (c.height * 0.40);
      q.globalAlpha = 0.5 - d * 0.3;
      q.fillStyle = rr() < 0.5 ? '#4a3c26' : '#5c4a2e';
      q.fillRect(px | 0, py | 0, 2, 1);
    }
    q.globalAlpha = 1;
    const ST = ART.PALETTE.stone, GR = ART.PALETTE.grass;
    const n = def.w * def.h * 3 + 3;
    for (let i = 0; i < n; i++) {
      const bw = 4 + ((rr() * 6) | 0), bh = 3 + ((rr() * 3) | 0);
      const px = 2 + ((rr() * (c.width - bw - 4)) | 0);
      const py = 2 + ((rr() * (c.height - bh - 4)) | 0);
      q.fillStyle = '#241d15'; q.fillRect(px - 1, py + 1, bw + 2, bh + 1);
      q.fillStyle = ST[2]; q.fillRect(px, py, bw, bh);
      q.fillStyle = ST[3]; q.fillRect(px, py, bw, 1);
      q.fillStyle = ST[1]; q.fillRect(px, py + bh - 1, bw, 1);
      if (rr() < 0.6) { q.fillStyle = GR[2]; q.fillRect(px + ((rr() * bw) | 0), py + ((rr() * bh) | 0), 2, 1); }
    }
    this._ph[def.key] = c;
    return c;
  },
  // where a relic's art lands in the world, and whether the player knows it is there
  /* The world rect the context `g` can show: its canvas through its
     transform (the world pass's, or a test's translated scratch), with a
     tile's margin; null when it turns or is no canvas (nothing is culled). */
  _shown(g) {
    const m = g && g.getTransform ? g.getTransform() : null, c = g && g.canvas;
    if (!m || m.b || m.c || !m.a || !m.d || !c || !c.width) return null;
    const TL = CFG.TILE, xa = -m.e / m.a, xb = (c.width - m.e) / m.a, ya = -m.f / m.d, yb = (c.height - m.f) / m.d;
    return { x0: Math.min(xa, xb) - TL, x1: Math.max(xa, xb) + TL, y0: Math.min(ya, yb) - TL, y1: Math.max(ya, yb) + TL };
  },
  // whether a relic's picture (v) or its land's layers (gr) reach that rect
  _meets(sh, v, gr) {
    const hit = (x0, y0, x1, y1) => x1 > sh.x0 && x0 < sh.x1 && y1 > sh.y0 && y0 < sh.y1;
    if (hit(v.x, Math.min(v.y, v.top), v.x + v.w, v.y + v.h)) return true;
    for (const cv of gr ? [gr.under, gr.front] : []) if (cv && hit(cv._ox, cv._oy, cv._ox + cv.width / 2, cv._oy + cv.height / 2)) return true;
    return false;
  },
  _view(r, unseen) {
    const TL = CFG.TILE, expl = S.map.explored, idx = MapGen.idx;
    let anyE = false, anyV = false;
    for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) {
      const i = idx(r.x + dx, r.y + dy);
      if (expl[i]) anyE = true;
      if (G.vis && G.vis[i]) anyV = true;
    }
    if (!anyE && !unseen) return null;
    const img = this.art(r.key);
    if (!img || !img.width) return null;
    const dw = r.w * TL, dh = dw * (img.height / img.width);
    const d = this.DEFS[r.key] || {}, y = (r.y + r.h) * TL - dh;
    // `top` is where the ground pass's share of it begins: a flat one is all ground
    return { img, x: r.x * TL, y, w: dw, h: dh, top: d.flat ? y : r.y * TL, vis: anyV, a: d.fade || 1 };
  },
  _blit(g, v, y0, y1) {
    // the source rows that land between world y0 and y1
    const sy0 = Math.max(0, (y0 - v.y) / v.h * v.img.height), sy1 = Math.min(v.img.height, (y1 - v.y) / v.h * v.img.height);
    if (sy1 <= sy0) return;
    g.globalAlpha = (v.vis ? 1 : 0.6) * (v.a || 1);   // remembered, not watched — ghosted like a building
    g.drawImage(v.img, 0, sy0, v.img.width, sy1 - sy0, v.x, v.y + sy0 / v.img.height * v.h, v.w, (sy1 - sy0) / v.img.height * v.h);
    g.globalAlpha = 1;
  },
  /* ---------------- THE GROUND A RELIC STANDS IN ----------------
     (operator, build 243: "The base of these relics need to feel like they
     are coming out of the game board, not sitting on top of it… abandoned
     roads to a city, or maybe the remains of a battle"). The art carries no
     ground of its own; the land round it is painted here, from the art's own
     silhouette, at the V4/V5 ground's density (two cells a world pixel):
       under  worn earth thinning into the meadow, a contact shadow, fallen
              stone in the art's own colours, and each kind's extra — the old
              roads out of a city or through a gate, the litter of a battle
              at a gate
       front  grass, weeds and a bush or two growing up over the foot
     A PICTURE, NEVER A RULE: no tile, path, save or RNG (every choice is a
     hash of the relic's place); it lies only on open ground (never water, a
     wood, a deposit, a crag or a building's plot) and is cached per relic and
     picture, rebuilt only when the picture lands or the ground under it
     changes kind. A page that cannot read the picture (file://) seats it on
     its footprint instead. */
  GROUND: {
    aqueduct: { rubble: 0.9 },
    aqueductm: { rubble: 1.2, soil: 'scree' },
    aqueducte: { rubble: 1.2, soil: 'scree' },
    fallen: { rubble: 1.3 },
    sentinels: { rubble: 1.4, soil: 'scree' },
    lostcity: { extra: 'roads', rubble: 0.9, roads: [[0, 0.515, -1, 0, 0.21], [1, 0.515, 1, 0, 0.21], [0.507, 1, 0, 1, 0.24]] },
    amphitheater: { rubble: 1.1, soil: 'sand' },
    acropolis: { rubble: 1.1 },
    starcircle: { rubble: 0.5 },
    dragonbones: { soil: 'char', rubble: 0.2, bones: 1 },
    leviathan: { soil: 'sand', rubble: 0, bones: 1 },
    kingsgate: { extra: 'roads', rubble: 1.2, battle: 1, roads: [[0.5, 1, 0, 1, 0.34], [0.5, 0.6, 0, -1, 0.3]] },
    lonetower: { rubble: 1 },
    ghostharbor: { rubble: 0.8, shore: 1 },
    burnedhall: { soil: 'char', rubble: 0.4 },
    buriedking: { rubble: 1 },
    springtemple: { rubble: 0.7 },
    barrow: { rubble: 0.4 },
    cyclopean: { rubble: 1.3 },
    trackway: { soil: 'mire', rubble: 0 },
    fold: { rubble: 0.6 }
  },
  _gc: {},
  _layer(g, gr, cv, vis, a) {
    if (!cv) return;
    const R0 = window.R, paint = () => {
      g.globalAlpha = (vis ? 1 : 0.6) * (a || 1);
      g.imageSmoothingEnabled = false;
      g.drawImage(cv, cv._ox, cv._oy, cv.width / 2, cv.height / 2);
      g.globalAlpha = 1;
    };
    if (R0 && R0.clipBoard) R0.clipBoard(g, paint); else paint();
  },
  // the ground a relic's grounding may paint on: open land, never a resource,
  // water, a crag, a building's plot (asked per tile)
  _open(tx, ty) {
    if (!MapGen.onBoard(tx, ty)) return 0;
    const t = S.map.terrain[MapGen.idx(tx, ty)];
    if (t !== T.GRASS && t !== T.STUMPS && t !== T.BARREN && t !== T.PEBBLES && t !== T.RUIN && t !== T.CAMP) return 0;
    if (window.Bld && Bld.at && Bld.at(tx, ty)) return 0;
    return 1;
  },
  _wet(tx, ty) {
    if (!MapGen.onBoard(tx, ty)) return 0;
    const t = S.map.terrain[MapGen.idx(tx, ty)];
    return t === T.WATER || t === T.MOAT ? 1 : 0;
  },
  ground(r, v, sync) {
    const def = this.DEFS[r.key], cfg = this.GROUND[r.key];
    if (!def || !cfg || !v || !v.img || !v.img.width) return null;
    // the key: the picture, the place, and the kind of every tile it reaches
    const TL = CFG.TILE, big = def.tier === 'big';
    const reach = cfg.extra === 'roads' ? 5 : 0;
    const mT = big ? 2 : 1;
    const tx0 = r.x - mT - reach, tx1 = r.x + r.w + mT + reach, ty0 = r.y - 1 - (cfg.extra === 'roads' ? reach : 0), ty1 = r.y + r.h + mT + reach;
    const key = r.key + ':' + r.x + ':' + r.y + ':' + v.img.width + 'x' + v.img.height + ':' + (window.Assets && Assets.relicArt && Assets.relicArt[r.key] ? 'a' : 'p');
    const c0 = this._gc[key], now = performance.now();
    // the ground round it is asked again a second at a time, never a frame
    if (c0 && now - c0.at < 1000) return c0;
    let sig = '';
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) sig += this._open(tx, ty) ? '1' : this._wet(tx, ty) ? '2' : '0';
    if (c0 && c0.sig === sig) { c0.at = now; return c0; }
    /* a region is a million cells or more, so it is painted as a JOB, a slice
       a frame (BUDGET_MS between them all), the old picture standing until
       the new one is done; `sync` (tests, and nothing else) finishes it now */
    let job = this._jobs[key];
    if (!job || job.sig !== sig) job = this._jobs[key] = { sig, it: this._paint(r, def, cfg, v, mT, reach) };
    const dl = sync ? Infinity : this._spent < 0 ? 0 : Math.max(0, this.BUDGET_MS - this._spent);
    if (dl <= 0 && !sync) return c0 || null;
    const t0 = performance.now();
    this._dl = t0 + dl;
    let st;
    try { st = job.it.next(); } catch (e) { st = { done: true, value: null }; }
    this._spent += performance.now() - t0;
    if (!st.done) return c0 || null;
    delete this._jobs[key];
    const gr = st.value;
    if (!gr) return null;
    gr.sig = sig; gr.at = now;
    this._gc = { [key]: gr, ...Object.fromEntries(Object.entries(this._gc).filter(([k]) => k !== key).slice(0, 3)) };
    return gr;
  },
  BUDGET_MS: 4,
  OPEN_WAIT_MS: 7000,
  _jobs: {},
  _spent: 0,
  _dl: Infinity,
  // asked by a slice of the paint at a row's end: is the frame's share spent?
  _due() { return performance.now() > this._dl; },
  *_paint(r, def, cfg, v, mT, reach) {
    const TL = CFG.TILE, K = 2;
    const hx = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + ((s | 0) + r.x * 97 + r.y * 131) * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    const vn = (x, y, s) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = hx(x0, y0, s), b = hx(x0 + 1, y0, s), c = hx(x0, y0 + 1, s), d = hx(x0 + 1, y0 + 1, s);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    const fbm = (x, y, s) => vn(x, y, s) * 0.62 + vn(x * 2.3, y * 2.3, s + 11) * 0.38;
    /* the same noise over the region's cells, its lattices read once: the
       passes below ask it of every cell of a region of a million or more */
    const field = (sc, s) => {
      const lat = (f, ss) => {
        const LW = Math.ceil(W2 * f / sc) + 2, LH = Math.ceil(H2 * f / sc) + 2, L = new Float32Array(LW * LH);
        for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) L[j * LW + i] = hx(i, j, ss);
        return { L, LW, f: f / sc };
      };
      const A = lat(1, s), B = lat(2.3, s + 11);
      const at = (o, x, y) => {
        const X = x * o.f, Y = y * o.f, x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const k = y0 * o.LW + x0, a = o.L[k], b = o.L[k + 1], c = o.L[k + o.LW], d = o.L[k + o.LW + 1];
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      };
      return (x, y) => at(A, x, y) * 0.62 + at(B, x, y) * 0.38;
    };
    let W2 = 0, H2 = 0;
    const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(q => (q + 0.5) / 16);
    const bay = (x, y) => BAY[(y & 3) * 4 + (x & 3)];
    const hex = q => [parseInt(q.slice(1, 3), 16), parseInt(q.slice(3, 5), 16), parseInt(q.slice(5, 7), 16)];
    const SOIL = {
      earth: ['#4f3a26', '#654a30', '#7a5c3c', '#8f6f49'],
      scree: ['#4d4540', '#625852', '#776c63', '#8d8176'],
      sand: ['#7d6646', '#957b55', '#ad9268', '#c2a87d'],
      char: ['#1f1a17', '#2c2520', '#3b322a', '#4d4136'],
      mire: ['#2a2a1c', '#363723', '#44462b', '#535634']
    };
    const soil = (SOIL[cfg.soil] || SOIL.earth).map(hex);
    const GRASS = ['#24561f', '#2f6b27', '#3d8130', '#4f983a', '#6cb04b', '#93c766'].map(hex);
    const DRY = ['#5e5236', '#7a6c47', '#978a5f', '#b3a67c'].map(hex);
    const BUSH = ['#10291a', '#183d22', '#21552a', '#2d6c31', '#41873a', '#5fa24a'].map(hex);
    const PETAL = ['#e9e3d0', '#b9a3d6'].map(hex);
    // the region: the footprint, a margin round it, and the extras' reach
    const big = def.tier === 'big';
    const fx0 = r.x * TL, fy0 = r.y * TL, fw = r.w * TL, fh = r.h * TL;
    const padX = (mT + reach) * TL, padTop = Math.max(TL, fy0 - v.y > 0 ? 0 : 0) + (cfg.extra === 'roads' ? reach * TL : TL), padBot = (mT + reach) * TL;
    const ox = Math.floor(fx0 - padX), oy = Math.floor(fy0 - padTop);
    const W = Math.ceil((fw + 2 * padX) * K), H = Math.ceil((fh + padTop + padBot) * K);
    if (W * H > 9e6) return null;
    W2 = W; H2 = H;
    /* the ground is asked of every cell, so the tiles are read once: a grid of
       the region's tiles (and a margin for the jittered openness), each cell
       finding its tile through its row and column */
    const tX0 = Math.floor(ox / TL) - 2, tY0 = Math.floor(oy / TL) - 2;
    const TW = Math.ceil((ox + W / K) / TL) + 3 - tX0, TH = Math.ceil((oy + H / K) / TL) + 3 - tY0;
    const OG = new Uint8Array(TW * TH);
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) OG[ty * TW + tx] = this._open(tX0 + tx, tY0 + ty) ? 1 : this._wet(tX0 + tx, tY0 + ty) ? 2 : 0;
    const tileOf = (cx, cy) => {
      const tx = Math.floor((ox + cx / K) / TL) - tX0, ty = Math.floor((oy + cy / K) / TL) - tY0;
      return tx < 0 || ty < 0 || tx >= TW || ty >= TH ? 0 : OG[ty * TW + tx];
    };
    const openC = (cx, cy) => tileOf(cx, cy) === 1 ? 1 : 0;
    const wetC = (cx, cy) => tileOf(cx, cy) === 2 ? 1 : 0;
    // ---- the art's silhouette on the cell grid (its part on the footprint)
    const op = new Uint8Array(W * H);
    let stone = null, read = false;
    try {
      // only the art's own box is drawn and read (cut to the region)
      const ax0 = Math.max(0, Math.floor((v.x - ox) * K)), ay0 = Math.max(0, Math.floor((v.y - oy) * K));
      const ax1 = Math.min(W, Math.ceil((v.x + v.w - ox) * K)), ay1 = Math.min(H, Math.ceil((v.y + v.h - oy) * K));
      const aw = Math.max(1, ax1 - ax0), ah = Math.max(1, ay1 - ay0);
      const mc = document.createElement('canvas'); mc.width = aw; mc.height = ah;
      const mg = mc.getContext('2d', { willReadFrequently: true });
      mg.imageSmoothingEnabled = false;
      mg.drawImage(v.img, (v.x - ox) * K - ax0, (v.y - oy) * K - ay0, v.w * K, v.h * K);
      const cols = [], bandY = (fy0 - oy) * K, SB = 32;
      if (this._due()) yield;
      for (let yy = 0, a = null, a0 = 0; yy < ah; yy++) for (let xx = 0; xx < aw; xx++) {
        // read in strips of rows, a slice at a time
        if (xx === 0 && (yy - a0 >= SB || !a)) {
          if (a && this._due()) yield;
          a0 = yy; a = mg.getImageData(0, yy, aw, Math.min(SB, ah - yy)).data;
        }
        const j = ((yy - a0) * aw + xx) * 4; if (a[j + 3] <= 110) continue;
        const i = (ay0 + yy) * W + ax0 + xx;
        op[i] = 1;
        const R1 = a[j], G1 = a[j + 1], B1 = a[j + 2], mx = Math.max(R1, G1, B1), mn = Math.min(R1, G1, B1);
        if (mx > 60 && (mx - mn) / mx < 0.28 && ay0 + yy >= bandY && ((xx | yy) & 1) === 0) cols.push([R1, G1, B1, R1 * 0.3 + G1 * 0.59 + B1 * 0.11]);
      }
      read = true;
      if (cols.length > 40) {
        cols.sort((p, q) => p[3] - q[3]);
        const at = f => cols[Math.min(cols.length - 1, Math.floor(cols.length * f))];
        stone = [at(0.04), at(0.3), at(0.6), at(0.9)];
      }
    } catch (e) { /* a tainted picture: seat it on its footprint below */ }
    if (this._due()) yield;
    const band = Math.floor((fy0 - oy) * K);
    if (!read) for (let y = band; y < band + fh * K; y++) for (let x = Math.floor((fx0 - ox) * K); x < (fx0 - ox + fw) * K; x++) op[y * W + x] = 1;
    if (!stone) stone = [[52, 50, 44], [85, 83, 75], [112, 109, 99], [167, 162, 148]];
    // where the art meets the ground, column by column: its lowest opaque cell
    // on the footprint band
    const foot = new Int32Array(W).fill(-1);
    for (let x = 0; x < W; x++) for (let y = H - 1; y >= band; y--) if (op[y * W + x]) { foot[x] = y; break; }
    // distance from the art's part on the ground (8-neighbour, cells)
    const Rm = Math.round((big ? 1.15 : 0.8) * TL * K);
    const D = new Int16Array(W * H).fill(32767), q = new Int32Array(W * H);
    let qn = 0;
    if (this._due()) yield;
    for (let y = band; y < H; y++) for (let x = 0; x < W; x++) if (op[y * W + x]) { D[y * W + x] = 0; q[qn++] = y * W + x; }
    const yMin = band - (Rm >> 1);
    for (let qi = 0; qi < qn; qi++) {   // breadth first: each cell is reached first at its least distance
      if ((qi & 4095) === 0 && this._due()) yield;
      const k = q[qi], d = D[k] + 1; if (d > Rm) continue;
      const x = k % W, y = (k / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy; if (ny < yMin || ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx; if (nx < 0 || nx >= W) continue;
          const n = ny * W + nx; if (D[n] === 32767) { D[n] = d; q[qn++] = n; }
        }
      }
    }
    const u = new Uint8ClampedArray(W * H * 4), f = new Uint8ClampedArray(W * H * 4);
    const bu = [W, H, -1, -1], bf = [W, H, -1, -1];   // what each layer holds, as it is painted
    const put = (buf, x, y, c, al) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const bb = buf === u ? bu : bf;
      if (x < bb[0]) bb[0] = x; if (x > bb[2]) bb[2] = x; if (y < bb[1]) bb[1] = y; if (y > bb[3]) bb[3] = y;
      const i = (y * W + x) * 4, A = al == null ? 1 : al;
      if (A >= 1 || !buf[i + 3]) { buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = Math.round(A * 255); return; }
      const ba = buf[i + 3] / 255, na = A + ba * (1 - A);
      for (let j = 0; j < 3; j++) buf[i + j] = Math.round((c[j] * A + buf[i + j] * ba * (1 - A)) / na);
      buf[i + 3] = Math.round(na * 255);
    };
    const darken = (c, k) => [c[0] * k | 0, c[1] * k | 0, c[2] * k | 0];
    /* how open the ground is about a cell, asked at four points thrown a
       little off it by a slow noise: where open land meets a wood or a shore
       the earth thins out raggedly instead of stopping on a tile's edge */
    const W4 = (W >> 2) + 1, OF = new Float32Array(W4 * ((H >> 2) + 1)).fill(-1);
    const openF = (x, y) => {   // on a 4-cell grid: it is a slow field, and asked of every cell
      const k = (y >> 2) * W4 + (x >> 2);
      if (OF[k] >= 0) return OF[k];
      const bx = x & ~3, by = y & ~3;
      let n = 0;
      for (let j = 0; j < 4; j++) {
        const jx = (fbm(bx / 11, by / 11, 201 + j) - 0.5) * 40, jy = (fbm(bx / 11, by / 11, 211 + j) - 0.5) * 40;
        n += openC(Math.round(bx + jx), Math.round(by + jy));
      }
      return (OF[k] = n / 4);
    };
    // a dither in world-pixel clumps, broken by noise: never a checker of single cells
    const dith = (x, y) => bay(x >> 1, y >> 1) * 0.55 + hx(x >> 1, y >> 1, 7) * 0.45;
    // ---- 1. worn earth thinning into the meadow
    const up = Rm >> 1, n3 = field(13, 3), n9 = field(7, 9), n5 = field(7, 5);
    for (let y = Math.max(0, band - up); y < H; y++) {
      if (this._due()) yield;
      for (let x = 0; x < W; x++) {
      const k = y * W + x, d = D[k]; if (d > Rm || !openC(x, y)) continue;
      const of = openF(x, y); if (!of) continue;
      const t = d / Rm, n = n3(x, y);
      // behind its foot (north of the footprint) the earth thins sooner, raggedly
      const back = y >= band ? 1 : Math.max(0, (y - band + up) / up + (n9(x, y) - 0.5) * 0.8);
      const dens = (Math.pow(1 - t, 1.5) * (0.45 + 0.75 * n) + (op[k] ? 0.5 : 0)) * of * Math.min(1, back);
      if (dens > dith(x, y) * 0.95 + 0.06) {
        const sc = n5(x, y) + (1 - t) * 0.3;
        put(u, x, y, soil[Math.min(3, Math.max(0, Math.floor(sc * 3.2)))]);
      }
      }
    }
    // ---- 2. its shadow, cast down and to the right (the game's light is top-left)
    for (let y = band; y < H; y++) {
      if (this._due()) yield;
      for (let x = 0; x < W; x++) {
      if (op[y * W + x] || D[y * W + x] > 8) continue;
      let s = 0;
      for (let j = 1; j <= 5 && !s; j++) { const sx = x - j, sy = y - Math.ceil(j * 0.7); if (sx >= 0 && sy >= band && op[sy * W + sx]) s = j; }
      if (s && openC(x, y)) put(u, x, y, [14, 24, 10], 0.32 - s * 0.035);
      }
    }
    if (this._due()) yield;
    // ---- 3. fallen stone round it, in the art's own colours
    const stoneAt = (cx, cy, w, h, buf) => {
      for (let yy = -1; yy <= h; yy++) for (let xx = -1; xx <= w; xx++) {
        const edge = yy < 0 || yy === h || xx < 0 || xx === w;
        if (edge && ((xx < 0 || xx === w) && (yy < 0 || yy === h))) continue;   // round the corners
        const c = edge ? stone[0] : yy === 0 ? stone[3] : xx === w - 1 || yy === h - 1 ? stone[1] : stone[2];
        put(buf, cx + xx, cy + yy, c);
      }
      // its own shadow on the grass
      for (let xx = 0; xx <= w; xx++) put(buf, cx + xx, cy + h + 1, [14, 24, 10], 0.3);
    };
    const RUB = cfg.rubble || 0;
    for (let gy = 0; gy < H; gy += 9) for (let gx = 0; gx < W; gx += 9) {
      const cx = gx + Math.floor(hx(gx, gy, 21) * 8), cy = gy + Math.floor(hx(gx, gy, 22) * 8);
      if (cx >= W || cy >= H) continue;
      const d = D[cy * W + cx]; if (d > Rm * 1.05 || d < 2 || !openC(cx, cy)) continue;
      const t = d / Rm, p = RUB * (0.5 * Math.pow(1 - t, 1.2) + 0.08);
      if (hx(gx, gy, 23) > p) continue;
      const w = 2 + Math.floor(hx(gx, gy, 24) * (t < 0.4 ? 5 : 3)), h = 1 + Math.floor(hx(gx, gy, 25) * (t < 0.4 ? 3 : 2));
      stoneAt(cx, cy, w, h, u);
    }
    if (this._due()) yield;
    // ---- 4. each kind's own litter
    const R0 = window.R;
    if (cfg.extra === 'roads') this._roads(r, cfg, v, { W, H, K, ox, oy, TL, u, put, stone, hx, fbm, openC, wetC, GRASS });
    if (cfg.battle) this._battle(r, { W, H, K, ox, oy, TL, u, put, hx, openC, D, Rm, band });
    if (this._due()) yield;
    // ---- 5. grass and weeds growing up over its foot, and a bush or two
    const tuft = (buf, x, y, hgt, pal) => {
      for (let b = -2; b <= 2; b++) {
        const bh = Math.max(1, hgt - Math.abs(b) * 2 + Math.floor(hx(x + b, y, 41) * 2));
        const lean = b < 0 ? -1 : b > 0 ? 1 : 0;
        for (let j = 0; j < bh; j++) {
          const px = x + b + (j > bh * 0.6 ? lean : 0);
          put(buf, px, y - j, pal[Math.min(pal.length - 1, 1 + Math.floor((j / bh) * (pal.length - 2)) + (b === 0 ? 1 : 0))]);
        }
        put(buf, x + b, y + 1, darken(pal[0], 0.8));
      }
    };
    for (let x = 0; x < W; x++) {
      const fy = foot[x]; if (fy < 0) continue;
      if (!openC(x, fy + 2) && !openC(x, fy - 2)) continue;
      const n = fbm(x / 9, fy / 9, 31);
      if (n < 0.42 || hx(x, fy, 32) > 0.34) continue;
      const pal = cfg.soil === 'sand' || cfg.soil === 'char' ? (hx(x, 0, 33) < 0.5 ? DRY : GRASS.slice(0, 5)) : GRASS.slice(0, 5);
      tuft(f, x, fy + 1 + Math.floor(hx(x, fy, 34) * 3), 4 + Math.floor(hx(x, fy, 35) * 6), pal);
      if (hx(x, fy, 36) < 0.08) put(f, x + 1, fy - 3, PETAL[hx(x, fy, 37) < 0.6 ? 0 : 1]);
    }
    // tufts and flowers out in the worn margin, thinning with it
    for (let gy = 0; gy < H; gy += 7) for (let gx = 0; gx < W; gx += 7) {
      const cx = gx + Math.floor(hx(gx, gy, 51) * 6), cy = gy + Math.floor(hx(gx, gy, 52) * 6);
      if (cx >= W || cy >= H) continue;
      const d = D[cy * W + cx]; if (d > Rm || d < 3 || !openC(cx, cy)) continue;
      if (hx(gx, gy, 53) > 0.16 * (1 - d / Rm) + 0.03) continue;
      // the margin's weeds are the meadow's own darker greens: a bright fleck
      // on worn earth reads as confetti, not grass
      tuft(u, cx, cy, 3 + Math.floor(hx(gx, gy, 54) * 4), cfg.soil === 'char' || cfg.soil === 'sand' ? DRY : GRASS.slice(0, 4));
      if (hx(gx, gy, 55) < 0.15) put(u, cx + 2, cy - 2, PETAL[hx(gx, gy, 56) < 0.7 ? 0 : 1]);
    }
    // a bush at each end of its foot, standing in front
    const bush = (buf, cx, cy, rad) => {
      for (let yy = -rad; yy <= 1; yy++) for (let xx = -rad - 2; xx <= rad + 2; xx++) {
        const e = (xx * xx) / ((rad + 2) * (rad + 2)) + (yy * yy) / (rad * rad); if (e > 1) continue;
        const lump = fbm((cx + xx) / 3, (cy + yy) / 3, 61);
        if (e > 0.75 && lump < 0.5) continue;
        const lit = -xx - yy * 1.4;
        const i = Math.max(0, Math.min(5, Math.round(2.2 + lit / (rad + 1) + (lump - 0.5) * 2)));
        put(buf, cx + xx, cy + yy, e > 0.8 ? BUSH[0] : BUSH[i]);
      }
      for (let xx = -rad - 1; xx <= rad + 1; xx++) put(buf, cx + xx + 2, cy + 2, [14, 24, 10], 0.3);
    };
    let lx = -1, rx = -1;
    for (let x = 0; x < W; x++) if (foot[x] >= 0) { if (lx < 0) lx = x; rx = x; }
    if (lx >= 0 && cfg.soil !== 'mire') {
      const rad = big ? 7 : 5;
      if (openC(lx, foot[lx] + 2) && hx(lx, 1, 71) < 0.85) bush(f, lx + 2, foot[lx] + 1, rad);
      if (openC(rx, foot[rx] + 2) && hx(rx, 1, 72) < 0.85) bush(f, rx - 2, foot[rx] + 1, rad - 1);
    }
    if (this._due()) yield;
    /* each layer is cut to what it holds (a full region is megabytes of
       canvas — the memory iOS purges the terrain to win back) */
    const crop = (buf, bb) => {
      let [x0, y0, x1, y1] = bb;
      if (x1 < 0) return null;
      x0 &= ~1; y0 &= ~1;   // whole world pixels, so the layer lands on the grid
      const cw = x1 - x0 + 1 + ((x1 - x0 + 1) & 1), ch = y1 - y0 + 1 + ((y1 - y0 + 1) & 1);
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const id = new ImageData(cw, ch);
      for (let y = 0; y < ch && y0 + y < H; y++) id.data.set(buf.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + Math.min(W, x0 + cw)) * 4), y * cw * 4);
      c.getContext('2d').putImageData(id, 0, 0);
      c._ox = ox + x0 / K; c._oy = oy + y0 / K;
      return c;
    };
    const under = crop(u, bu);
    if (this._due()) yield;
    return { under, front: crop(f, bf), ox, oy };
  },
  /* the old roads out of a city, or through a gate: broken flagstones running
     out over the land, the grass taking them back as they go, stopping at
     water, a wood or a crag. [ax, ay, dx, dy, w]: where on the picture it
     leaves (fractions of the art), which way it runs, and its half-width in
     tiles. */
  _roads(r, cfg, v, o) {
    const { W, H, K, ox, oy, TL, u, put, stone, hx, fbm, openC } = o;
    for (const [ax, ay, dx, dy, hw] of cfg.roads || []) {
      let x = (v.x + ax * v.w - ox) * K, y = (v.y + ay * v.h - oy) * K;
      const half = (hw || 0.21) * TL * K, len = 5 * TL * K;
      let side = 0;
      for (let s = 0; s < len; s += 1) {
        const t = s / len;
        // it bends a little over its length, never zig-zags or doubles back
        side = (fbm(s / 150, 0, 81 + ax * 7) - 0.5) * TL * K * 0.7 * Math.min(1, s / (2 * TL * K));
        const cx = x + dx * s + (dy ? side : 0), cy = y + dy * s + (dx ? side : 0);
        if (!openC(Math.round(cx), Math.round(cy))) { if (s > TL * K * 0.5) break; else continue; }
        for (let w = -half; w <= half; w++) {
          const px = Math.round(cx + (dy ? w : 0)), py = Math.round(cy + (dx ? w : 0));
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          // flagstones on a lattice along the road, a gap of earth between them
          const along = Math.floor(s / 6), across = Math.floor((w + half) / 5);
          const keep = 1.05 - t * 0.95 + (fbm(px / 10, py / 10, 83) - 0.5) * 0.8 - (Math.abs(w) > half - 1.5 ? 0.2 : 0);
          if (hx(along, across, 84) > keep) continue;
          const sx = s % 6, sw = (w + half) % 5;
          const seam = sx === 0 || sw < 0.9;
          const c = seam ? stone[0] : hx(along, across, 85) < 0.5 ? stone[2] : stone[1];
          put(u, px, py, sx === 1 && !seam ? stone[3] : c);
        }
      }
    }
  },
  /* the litter of a battle fought at a gate: round shields, broken spears,
     a helm — weathered to the colours of the ground, never gory */
  _battle(r, o) {
    const { W, H, K, ox, oy, TL, u, put, hx, openC, D, Rm, band } = o;
    const WOOD = [[58, 40, 26], [92, 66, 42], [122, 92, 60]], BRONZE = [[46, 66, 52], [74, 104, 80], [110, 140, 112]], IRON = [[44, 46, 48], [86, 88, 90], [128, 130, 128]];
    let n = 0;
    for (let gy = band; gy < H && n < 14; gy += 11) for (let gx = 0; gx < W && n < 14; gx += 11) {
      const cx = gx + Math.floor(hx(gx, gy, 101) * 9), cy = gy + Math.floor(hx(gx, gy, 102) * 9);
      if (cx >= W || cy >= H) continue;
      const d = D[cy * W + cx]; if (d < 4 || d > Rm * 1.3 || !openC(cx, cy)) continue;
      if (hx(gx, gy, 103) > 0.3) continue;
      n++;
      const kind = hx(gx, gy, 104);
      if (kind < 0.45) {        // a round shield lying face up
        const pal = hx(gx, gy, 105) < 0.5 ? WOOD : BRONZE, rad = 4 + Math.floor(hx(gx, gy, 106) * 2);
        for (let yy = -rad; yy <= rad; yy++) for (let xx = -rad; xx <= rad; xx++) {
          const e = (xx * xx + yy * yy * 1.6) / (rad * rad); if (e > 1) continue;
          put(u, cx + xx, cy + yy, e > 0.7 ? pal[0] : e < 0.12 ? IRON[2] : (xx + yy < 0 ? pal[2] : pal[1]));
        }
      } else if (kind < 0.85) { // a broken spear
        const len = 10 + Math.floor(hx(gx, gy, 107) * 8), sl = hx(gx, gy, 108) < 0.5 ? 1 : -1;
        for (let j = 0; j < len; j++) put(u, cx + j, cy + Math.round(j * 0.35 * sl), j > len - 4 ? IRON[1] : WOOD[1]);
        put(u, cx + len, cy + Math.round(len * 0.35 * sl), IRON[2]);
      } else {                  // a helm
        for (let yy = -2; yy <= 1; yy++) for (let xx = -3; xx <= 3; xx++) {
          if (yy === -2 && Math.abs(xx) > 1) continue;
          put(u, cx + xx, cy + yy, yy === 1 ? IRON[0] : xx < 0 ? IRON[2] : IRON[1]);
        }
      }
    }
  },
  /* drawn after the terrain cache + formation layer, before buildings: the
     part of a relic standing ON its footprint lies in the land under
     everything that moves. Fog does the rest — remembered ground dims it,
     unexplored ground has nothing drawn at all. */
  draw(g) {
    if (this.MAX_PER_MAP < 1) return;
    this._up = [];
    this._fr = [];
    this._spent = 0;
    const shown = this._shown(g);
    for (const r of this.list()) {
      const v = this._view(r);
      if (!v) {
        // still in the fog: its ground is painted now, a slice a frame, so it is
        // ready long before anyone walks out to it
        // (never in a world's first moments, when the ground itself is still
        // arriving and every frame is spoken for: it lies in the dark yet)
        if (window.R && performance.now() - (R.openedAt || -1e9) < this.OPEN_WAIT_MS) continue;
        const w = this._view(r, true);
        if (w) this.ground(r, w);
        continue;
      }
      const gr = this.ground(r, v);
      // nothing of it (its picture, its land) in what `g` can show: its ground
      // goes on being painted above, and nothing is laid (the smoothness gate)
      if (shown && !this._meets(shown, v, gr)) continue;
      const RW = window.R && R.relayWood ? R : null;      // the tall wood in front of it stays in front (R.relayWood)
      if (gr) {
        this._layer(g, gr, gr.under, v.vis, v.a);
        const u = gr.under;
        if (RW && u) RW.relayWood(g, u._ox, u._oy, u._ox + u.width / 2, u._oy + u.height / 2);
      }
      this._blit(g, v, v.top, v.y + v.h);
      if (gr) this._layer(g, gr, gr.front, v.vis, v.a);
      if (RW) RW.relayWood(g, v.x, v.top, v.x + v.w, v.y + v.h, v.y + v.h);
      if (v.y < v.top) this._up.push({ v, row: r.y });
      this._fronts(r, v);
    }
    this._up.sort((a, b) => a.row - b.row);
    this._upI = 0;
  },
  /* WHAT STANDS IN FRONT OF A MAN ON ITS STREET (`fronts`): the Lost City's
     south gate, its passage cut open, is laid back over anyone whose feet
     are north of the gate's foot — clipped to his own picture (the forts'
     rule, R.occludeByForts), so he walks UNDER the arch: his legs in the
     passage, the lintel over his head, and behind the gate his waist and
     up showing over its wall. A picture only: no rule reads it. */
  _fronts(r, v) {
    const d = this.DEFS[r.key];
    if (!d || !d.fronts) return;
    const img = v.img, k = v.h / img.height;
    if (!window.Assets || Assets.relicArt[r.key] !== img) return;   // the stand-in has no gate
    for (const f of d.fronts) {
      if (img.width !== f.art) continue;
      const cv = this._frontCv(img, f);
      (this._fr || (this._fr = [])).push({ cv, x: v.x + f.x0 * k, y: v.y + f.y0 * k,
        w: (f.x1 - f.x0) * k, h: (f.y1 - f.y0) * k, foot: v.y + f.foot * k, vis: v.vis });
    }
  },
  _frontCv(img, f) {
    const c = img._cfFront || (img._cfFront = new Map());
    if (c.has(f)) return c.get(f);
    const cv = document.createElement('canvas');
    cv.width = f.x1 - f.x0; cv.height = f.y1 - f.y0;
    const q = cv.getContext('2d');
    q.drawImage(img, f.x0, f.y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
    if (f.cut) {
      q.globalCompositeOperation = 'destination-out';
      q.fillStyle = '#000';
      q.beginPath();
      f.cut.forEach(([a, b], i) => i ? q.lineTo(a - f.x0, b - f.y0) : q.moveTo(a - f.x0, b - f.y0));
      q.closePath(); q.fill();
    }
    c.set(f, cv);
    return cv;
  },
  // called by R.draw after each unit (beside R.occludeByForts)
  occlude(g, u) {
    const fr = this._fr;
    if (!fr || !fr.length) return 0;
    const TL = CFG.TILE;
    const lean = typeof R !== 'undefined' && R.workLean ? R.workLean(u) : null;
    const wx = lean ? lean.x : u.x, wy = lean ? lean.y : u.y;
    const B = typeof R !== 'undefined' && R.unitBox ? R.unitBox(u) : TL;
    const foot = wy * TL + TL / 2 - CFG.SPRITE_LIFT;
    const cx0 = wx * TL - B, cy0 = foot - B * 1.8, cx1 = wx * TL + B, cy1 = foot + TL * 0.6;
    let n = 0;
    for (const f of fr) {
      if (foot >= f.foot) continue;
      const x0 = Math.max(cx0, f.x), y0 = Math.max(cy0, f.y), x1 = Math.min(cx1, f.x + f.w), y1 = Math.min(cy1, f.y + f.h);
      if (x1 <= x0 || y1 <= y0) continue;
      g.save();
      g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
      if (!f.vis) g.globalAlpha = 0.6;
      g.drawImage(f.cv, f.x, f.y, f.w, f.h);
      g.restore();
      n++;
    }
    return n;
  },
  /* …and what RISES above the footprint is drawn in the unit pass, like a
     mountain strip: once the units north of its footprint are drawn (they
     stand behind it), before those on it or south of it. R.draw calls this
     with each unit's feet, then with Infinity. */
  drawUpper(g, uptoY) {
    const up = this._up;
    if (!up) return;
    while (this._upI < up.length && up[this._upI].row <= uptoY) {
      const { v } = up[this._upI++];
      this._blit(g, v, v.y, v.top);
    }
  },
  // a discovered relic is a LANDMARK: a small gold pip on the minimap
  drawMini(g) {
    for (const r of this.list()) {
      if (!r.found) continue;
      g.fillStyle = '#ffe9a3';
      g.fillRect(r.x * 2 - 1, r.y * 2 - 1, 4, 4);
      g.fillStyle = '#b98a2e';
      g.fillRect(r.x * 2, r.y * 2, 2, 2);
    }
  },
};

// classic-script global, same deal as every other module here
window.Relics = Relics;
