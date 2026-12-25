"use strict";
/* PATCH NOTES — what changed, in the players' own words (tests/patch-notes.mjs).

   THE RULE: a release a player would notice and care about (a new feature,
   a rework, a fix to something they hit) adds an entry here, at the TOP, and
   its `build` is the shared code version every `js/` script tag in
   index.html carries (`?v=N`) on that release. A small one — a word, a
   button's text, a fix nobody would miss — still bumps the version and
   ships without one (operator, after build 207). The contract fails only on
   a note numbered past the code.

   HOW TO WRITE ONE. Newest first. `date` is the day it shipped (YYYY-MM-DD),
   `title` a few words a player would use, and `items` the changes a PLAYER
   would notice, each a plain sentence: what you will see, never how it was
   done. No function names, file names, version jargon or brackets — the
   contract refuses camelCase, dotted names and parentheses, because those
   are the tells that a line was written for us and not for them. Group a
   day's work into one entry; a fix nobody can see does not need a line.

   Shown by the settings page's Patch Notes tab (js/settings.js): the newest
   open, the rest folded, and a red dot on the tab until the newest has been
   seen on this device. */
const PATCH_NOTES = [
  {
    build: 297, date: '2026-12-25', title: 'Steadier builders',
    items: [
      'Villagers building together no longer shuffle on the spot. Each one walks up to a side of the works and stays there, with the corners used only when the sides are full.',
    ],
  },
  {
    build: 296, date: '2026-12-24', title: 'Dragon fire, and villagers at work',
    items: [
      'The black dragon breathes real fire. It splits the ground where it strikes, and every soldier and building it catches burns in its own shape and falls to ash.',
      'Every villager job is redrawn: chopping, mining, hoeing, building, picking berries and reaching for fruit, at all three ages, with hands that stay on the tool.',
      'Villagers fishing from the shore hold a proper rod, with a thread, a float and now and then a catch.',
      'Berry bushes are fuller and sharper.',
      'In the drier lands, ferns, ivy and thick grass now grow at the feet of the trees and round the fruit, with paler open ground between.',
    ],
  },
  {
    build: 293, date: '2026-12-24', title: 'The dock stays put',
    items: [
      'A dock keeps facing the shore you built it on. Putting a building beside it used to swing it round sideways.',
      'A dock that had already turned in one of your saved games turns back when you load it.',
    ],
  },
  {
    build: 292, date: '2026-12-24', title: 'Everyone in their place',
    items: [
      'Set a rally point on a tree and your new villagers chop it, wherever on the tree you tap. A tap on its top leaves used to send them to stand on the grass behind it.',
      'A villager sent to the middle of a wood, to a tree that is full or to one that has just been felled now takes the nearest one beside it.',
      'If the way is blocked on the road, people find another way round. If there is no way at all, they tell you instead of stopping without a word.',
      'Ships no longer pile up on one spot. Each one leaves the dock, sails and anchors in water of its own, so you can count your fleet.',
      'Villagers building together each take their own side of the site.',
      'The bear is his old fierce self again.',
    ],
  },
  {
    build: 291, date: '2026-12-24', title: 'Mountains stand in the way',
    items: [
      'Nobody can shoot over a mountain any more. It stops arrows, bolts, stones and warship fire, from you, the rival and the raiders alike, and archers on a tower are no exception.',
      'Order a shot with a mountain in the way and your archers and siege engines walk to the nearest ground with a clear one. If there is none, they tell you.',
      'A narrow path between a mountain and the shore can now be seen. People used to vanish under the rock on it.',
    ],
  },
  {
    build: 289, date: '2026-12-23', title: 'Hold the high ground',
    items: [
      'Archers, horse archers and siege engines on a plateau now hit a quarter harder at anyone below. Those shots fly red, and so does the number they strike for.',
      'The rival plays by the same rule, and so do its towers, so think twice before marching up to a plateau.',
      'Select a unit on a plateau and its attack shows the bonus.',
      'A tower built on a plateau sees two tiles farther. Everyone else up there sees one.',
      'Building on cleared ground takes one step less. Tap the felled trees, broken rock or bare soil, tap Build, and the work starts.',
      'In the journey, Mira only asks for what you can really do. If the food runs short she sends you to the berries and rings them, in place of a button you cannot use.',
    ],
  },
  {
    build: 288, date: '2026-12-23', title: 'Much faster, and wild new ground',
    items: [
      'The game runs far more smoothly on phones and laptops, most of all in grown towns, in battles, with archers on towers and while a card is running. Worlds open sooner too.',
      'If your device still struggles, the map is drawn a little softer to keep the game moving.',
      'New worlds hold wild ground that gives nothing and takes up room: reed marshes, peat bogs, limestone pavements and sinkholes. Each region has only what belongs there.',
      'Nobody can cross a marsh, a bog or a sinkhole, so they shield a town or squeeze a road. Everyone can walk over a limestone pavement, but nothing can be built on it.',
      'There are several kinds of each, and no two are the same shape. Tap one to read what it is.',
      'The huge berry and apple fields are gone. The same food now grows in small patches, so farms spread out more naturally.',
      'New worlds have about a fifth more mountain.',
      'Games you already started keep the land they have.',
    ],
  },
  {
    build: 283, date: '2026-12-22', title: 'A shorter road on Calm',
    items: [
      'On Calm, an Ancient Wonder now costs 3,600 food, 3,600 wood, 2,800 stone and 1,050 gold, down from 6,000, 6,000, 4,000 and 1,500.',
      'On Calm, raising your Town Center to level 2 now costs 200 wood, 120 stone and 30 gold, down from 300, 225 and 45.',
      'The game now says plainly that builders share the work on a Wonder. Its 45 days are for one builder, and ten need about five.',
      'A Wonder under way shows the days left for the builders on it now.',
      'The Wonder keeps its Send builder button, so you can add idle villagers to the work one tap at a time.',
      'Starting a Wonder no longer warns that the rival is coming while the peace holds.',
      'Moderate and Hard play as before.',
    ],
  },
  {
    build: 282, date: '2026-12-22', title: 'Nobody hides behind a quarry',
    items: [
      'Villagers working a quarry, a mine or a lumber camp at the foot of a mountain now stand in front of it. The building could be drawn over them.',
      'Anyone standing at the door of a building beside a mountain is drawn in front of it too.',
      'Soldiers walk over the edge of the old bog road instead of vanishing behind it, and the road is smaller and more weathered.',
    ],
  },
  {
    build: 280, date: '2026-12-21', title: 'Hard is hard again',
    items: [
      'On Hard, the rival clan hires villagers faster and works its land harder, so its hall, walls and army keep pace with yours.',
      'Its army can grow larger, and it keeps coming long after the first raids.',
      'Four soldiers guard its hall from the first day, so an early rush has to be earned.',
      'Calm and Moderate play as before.',
    ],
  },
  {
    build: 278, date: '2026-12-19', title: 'A warmer village',
    items: [
      'The whole village has been redrawn: homes, halls, yards, farms, camps, walls and docks, from the first stakes to the ruins they leave.',
      'Windows glow with firelight as the day ends.',
      'Meadows, woods, berry bushes, stone and mountains wear new, sunlit art, and the wild animals are drawn in more detail.',
      'The top bar and the menus wear carved wooden pictures.',
      'A first visit downloads fewer files, and busy coasts cost less to draw, so big towns stay smooth.',
    ],
  },
  {
    build: 277, date: '2026-12-18', title: 'High ground',
    items: [
      'New worlds now rise in plateaus and hills, with rock walls you must walk around and grassy slopes you can climb.',
      'Some coasts end in sea cliffs, where boats cannot land.',
      'Units and buildings on high ground see a little farther, and climbing a slope is slower than walking on flat ground.',
      'Plateaus can hold small rocky peaks, stone, trees or berries, and the dry ones grow hardy, windswept woods.',
      'Nothing can be built on a slope or a cliff, and sappers cannot dig on the high ground.',
      'Games you have already started keep their land as it was, and the first three journey games are unchanged.',
    ],
  },
  {
    build: 276, date: '2026-12-18', title: 'Smoother armies and ancient ruins',
    items: [
      'Big armies marching beside or through the woods no longer stutter.',
      'A first visit downloads far less before and during play, which helps older phones and slow connections.',
      'The edge of the fog now fades softly instead of in squares.',
      'Ancient relics are solid ruins you walk around, like buildings. You can still walk the streets of the Lost City and pass under the arch of the Gate of Kings.',
      'Every relic has a new legend to read when you find it.',
      'Games open with the build menu and the map folded away, so the world comes first. Tap Build or the map button to bring them back.',
      'While you set out a building, the cancel button no longer covers the Build button.',
    ],
  },
  {
    build: 259, date: '2026-12-08', title: 'Ground worth building on',
    items: [
      'Berry bushes and fruit trees picked bare now leave rounded patches of worked earth in the meadow, instead of square brown tiles.',
      'Tap picked bare ground, a felled stand or broken rock to see what it is and what can be built there, with a button that sets that building out on the spot.',
      'Ground where you could build a farm, a lumber camp or a quarry right now carries a small stake with a strip of your clan\'s cloth.',
      'In the first game the hall needs 200 wood instead of 250.',
    ],
  },
  {
    build: 257, date: '2026-12-07', title: 'A quicker first fire',
    items: [
      'A brand new player goes straight from the loading screen into the first game, with no menu to get past.',
      'The first game is shorter: gather food, wood and stone, build a house, train villagers and raise the hall.',
      'In the first game the hall asks only for wood and stone. Your berries train new villagers to gather it faster.',
      'The lumber camp, the quarry, the rally point, the road, the farm and the hunt now open the second game instead.',
      'When Mira asks for a building, it is already waiting on a good spot. Tap it once to build.',
      'Anywhere in the game, a building you have placed can be built by tapping it, as well as with the check mark.',
      'Skip the journey can be found over the first game and in the pause menu.',
      'Music and sound wait for your first tap, and play on more phones and browsers.',
      'After your first gold reward, the end screen points you to the Marketplace, and its button wears a red dot when you can afford a card you do not have.',
    ],
  },
  {
    build: 255, date: '2026-12-07', title: 'Fields in the land',
    items: [
      'Farms are redrawn as rounded fields set into the land, with raised ridges of crop instead of a flat square.',
      'Each level grows a different crop behind its own boundary: sprouts behind a woven hurdle, barley behind a brushwood hedge, then ripe wheat behind a stone wall with stooks and a scarecrow.',
      'The level 3 farm no longer has a house on it.',
      'A farm worked by one villager is tended from its edge, so you can see her hoe the field.',
      'A burning farm burns as a field, and a destroyed one leaves its own burnt field instead of a burnt hut.',
      'A new farm is staked out, its ridges raised and then sown as it is built.',
    ],
  },
  {
    build: 254, date: '2026-12-06', title: 'The small things',
    items: [
      'A new, more detailed first Town Center: a great roundhouse under layered thatch with a carved stag post at its door.',
      'The level 3 Town Center now rises in three proper building stages instead of flat drawings.',
      'Hearth smoke drifts up in soft round wisps from the smoke hole, instead of grey squares.',
      'Villagers and soldiers walking behind a house, the hall or a workshop are hidden behind it instead of standing on its roof.',
      'Two workers at a lumber camp, quarry or mine stand at either side of it, so you can see the work between them.',
      'Hunters at the lodge tend the hides on the racks instead of swinging an axe over the fire.',
      'Lone berry bushes are always drawn in the same style as the rest.',
      'A building site no longer shows a health bar until it is actually attacked, and its progress bar is never hidden behind trees.',
      'Days left on a build read the same everywhere, and a greyed out train or upgrade button says what it is waiting for, with the missing goods in red.',
      'The mouse wheel scrolls the build menu on a computer.',
      'The first game no longer shows an empty build bar before you can build.',
      'The New Game, origin, loading, guide, settings and reward screens were tidied: matching lettering and buttons, nothing overlapping, and pages that no longer jump around.',
    ],
  },
  {
    build: 253, date: '2026-12-06', title: 'A real European forest',
    items: [
      'The forests are drawn again as real European woods: full, leafy beeches, limes and oaks, and stands of dark spruce, every tree taller than the people who fell it.',
      'Every wood is a mix of great trees, small young trees and undergrowth: bushes, ferns, saplings, wildflowers, fallen logs, mushrooms and mossy rocks.',
      'Broadleaf woods grow wide oaks, tall limes and birches in clumps of their own kind, with the odd leaning tree at the edge, and no two trees side by side look alike.',
      'The small things of the forest floor are bigger and more detailed: clusters of porcini and parasol mushrooms, clumps of bluebells, young beech saplings and mossy slate rocks.',
      'Some woods are evergreen: tall spruce and blue-green fir over a dark floor of fallen needles and cones.',
      'A wood thins out gradually toward open meadow, keeps back from the shore, and grows sparse and rocky at the foot of the mountains.',
      'Big forests open onto quiet glades, with a trail leading in.',
      'Now and then a leaf drifts down from the trees you can see.',
      'Great old oaks stand in the heart of the thickest woods, and every tree stands in its own shade on the ground.',
      'The edge of a wood is ragged and natural, young trees in among the old, instead of a row of trunks.',
      'Anyone walking behind a tree is hidden behind it, and when the leaves cover most of them you still see their outline.',
      'Tap a treetop to send a villager to fell that tree, even where its crown hangs over the grass behind it.',
      'A forest fire burns every tree in its own flames and leaves a sparser field of charred trunks standing in the ash.',
    ],
  },
  {
    build: 248, date: '2026-12-03', title: 'The kraken rises whole',
    items: [
      'The kraken now rises as one whole beast out of the sea, rears every arm and brings them down on the water.',
      'When it strikes, every ship within its reach goes under, yours and anyone else\'s. No fleet can drive it off.',
      'It is foretold first: a rumour among the fishers, a vast shadow passing under the water, an arm breaking the surface by a boat, and a fishing boat that flees home or never comes back.',
      'Kraken\'s Call plays the giant kraken out of the real sea, and each beast takes every one of their ships around it.',
    ],
  },
  {
    build: 247, date: '2026-12-03', title: 'A new card: Black Ships',
    items: [
      'A new Iron card, Black Ships, raises a level 2 Dock on the open water nearest your town and brings two Fire Warships to its quay, even before your hall is level 2.',
      'You can win it like any Iron card, or buy and sell it at the Marketplace.',
    ],
  },
  {
    build: 246, date: '2026-11-29', title: 'Three bridges, three clearances',
    items: [
      'Every bridge is newly drawn, from a timber deck on piles to a stone arch to a drawbridge on stone piers and chains, and each one is raised plank by plank and stone by stone and shows its damage as it is hit.',
      'A timber bridge sits low on the water, and boats can no longer pass under it. Reinforce it to a stone arch and boats sail through.',
      'The third level is a drawbridge. Haul it up and nobody crosses, your own people included, while boats still pass beneath.',
      'A drawbridge bridge just outside a drawbridge gate is joined to it: the gate\'s lever raises and lowers both at once.',
    ],
  },
  {
    build: 242, date: '2026-11-29', title: 'Thirty wonders of a lost age',
    items: [
      'The wild country now hides thirty ruins of a vanished people, up from ten, and every one is newly drawn at its true size: an aqueduct towers four people high, two stone kings stand like towers, a whole lost city spreads across the land.',
      'They come in three sizes. A large world hides one great monument and one small find, a small world one ruin of middling size.',
      'A find can give more than goods now: warriors who kept watch there, families who come home with you, a herd, a boat, a view of the land around, a glimpse of your rival\'s hall, or a blessing for your fields, your builders or your hands.',
      'People walking behind a tall ruin are hidden by it, and seen through its arches.',
    ],
  },
  {
    build: 240, date: '2026-11-29', title: 'A line for your builders',
    items: [
      'When nobody is free and you tap Send builder or Repair, the job now joins a line instead of being refused, and its button glows to say it is waiting.',
      'A villager who finishes building, upgrading or repairing walks straight to the next job in the line. Villagers out gathering keep gathering.',
      'A soft bell rings once every job in the line is done. Tap the glowing button again to take a job out of the line.',
    ],
  },
  {
    build: 236, date: '2026-11-28', title: 'Cards say what kind they are',
    items: [
      'Every card wears a clear emblem in its top corner for its kind: Army, Goods, Blessing, Scouting, Curse, Strike or Wonder.',
      'Wherever a card is big enough to read, its kind is written beside the emblem, and the back of every card names it too.',
      'The emblems are drawn sharp at any size, where the old corner mark was a blurry little picture.',
    ],
  },
  {
    build: 235, date: '2026-11-28', title: 'A tidier build menu',
    items: [
      'Every card in the build menu is now the same size, and every name and price sits inside its frame.',
      'Prices are a touch smaller, in the same numerals as your stores at the top of the screen, and a long price steps down a size to fit.',
      'The Wonder has a wide card at the end of the row, as tall as the rest, so there is no longer an empty band under the other cards.',
      'On iPhones where the game was added to the Home Screen a while ago, the build menu and the unit and building panels now sit right at the foot of the screen, with every button in view.',
    ],
  },
  {
    build: 233, date: '2026-11-28', title: 'The Marketplace',
    items: [
      'The Trader and your Cards are now one place: the Marketplace, a timber trading hall on the main menu where the trader stands behind his counter and greets you.',
      'Choose Buy, Sell or Your Deck. Your cards are laid out in a case on his counter, and the tier buttons jump straight to Stone, Bronze, Iron, Imperial or Mythic.',
      'Tap a card and he holds it up: you see its face, then it turns over so you can read what it does. Buy it, sell it, or put it back.',
      'New: sell cards you no longer need. The trader pays four fifths of his own price, and asks twice before you sell your last copy of a card.',
      'He has something to say about every card you pick up.',
      'A fire flickers in the hearth behind him, and his counter holds a heap of gold coins and his big wooden tankard with its antler handle.',
    ],
  },
  {
    build: 224, date: '2026-11-27', title: 'Gold and the Trader',
    items: [
      'Every game that earns a card now pays gold too: one gold for every 200 points, at least 10 and at most 150. Coins burst from the pedestal on the end screen and pour into your purse.',
      'The journey pays its own gold: 40, 50 and 60 for its three games, so a new player finishes it with 150.',
      'Spend it at the Trader, a new store on the main menu beside your Cards. Every card is for sale, sorted by tier from Stone to Mythic, as many as your gold can buy, and a card you cannot afford yet wears its price in red.',
      'Tap a card to hold it up and turn it over, then Buy. Dear cards ask you to tap twice, and the card flies straight into your deck.',
      'Your purse shows on the main menu and in Settings. Gold is kept safe in the cloud with your cards.',
      'Load has moved into Settings, under its own Load and Save tab, and the main menu is a little shorter for it. The Leaderboard is blue again, and the Store and your Cards are gold.',
      'Mythic cards are rarer as rewards, and a great victory gives a second card less often. Stone and Bronze come up a little more.',
    ],
  },
  {
    build: 222, date: '2026-11-27', title: 'Heal a whole army at once',
    items: [
      'Select a group of soldiers or ships with anyone hurt, and a red heart appears beside the info button. One tap heals everyone standing where they can be mended, by your hall, a war camp or a dock.',
      'Short of food? The heart heals your most valuable soldiers first, as many as you can pay for.',
      'Hurt soldiers too far away walk home, are healed when they arrive and stay there, so you can win a fight in the woods and send the wounded back in one tap. They still come back veterans.',
      'The map, your cards and the menu now show at the top right of the screen in Firefox and Safari on a laptop.',
    ],
  },
  {
    build: 219, date: '2026-11-23', title: 'A bigger, clearer look',
    items: [
      'The bar across the top is one carved walnut panel in aged bronze, with no boxes in it. Every good wears its own drawn picture beside a larger total: meat for food, logs for wood, stone blocks, gold nuggets and a pair of villagers for your people.',
      'The day has its own sun, and a moon by night, and the map, your cards and the menu are drawn pictures of their own.',
      'Your saved armies and running cards sit in the middle of the bar, between the day and the buttons, so nothing else in the bar moves when they come and go.',
      'Build is one bronze medallion with two crossed gold hammers at the bottom left of the map. It opens a framed build menu where every building has its own painted picture, and every card shows its price in the same pictures as the bar at the top, in red where you are short.',
      'Your cards open in the same carved frame, with a tab for each tier across the top that names it and jumps straight to its cards. The rarest tier is now called Mythic.',
      'The pause menu and the settings are one menu now. The gear at the top right pauses the game and opens on a Game tab with Resume, Save, Load, the Guide, the main menu and Resign, beside your settings.',
      'Every button and box has clean, unbroken corners, and the boxes are a little quieter so the map comes first.',
      'Sound now lives on the General tab, and a saved army shows a helmet, a bow, a horse or a ship for what it mostly is.',
      'The gold sparkle when you select one of your people or train a new one is half as busy, outside the journey.',
      'Villagers standing on picked-bare soil stand on top of it again, instead of sinking into it up to the waist.',
    ],
  },
  {
    build: 213, date: '2026-11-22', title: 'Select a group with the mouse',
    items: [
      'On a computer, drag a box on the map with the mouse to select a group. Soldiers come first: with none in the box it takes your villagers, then sappers, then fishing boats.',
      'Hold Shift while you drag or click to add to the group or take one out, and double click a villager to select the villagers nearby.',
      'A group of villagers shares the work out. Tap trees, rock or berries and each takes a spot of their own. Tap a camp and it takes the two it holds, while the rest go to the next camp or gather beside it. Tap a building site and they all build it.',
      'Villagers in a group leave your selection once they are at work, and anyone who found no room stays selected, ready for another order.',
      'Select a group of villagers and press Build, and every one of them raises the next building you place.',
      'On a computer the right mouse button, the arrow keys or WASD move the map. If you would rather the left drag move it, switch off Drag to select in the settings.',
    ],
  },
  {
    build: 212, date: '2026-11-21', title: 'Thoughtful details',
    items: [
      'Every order shows where it lands: a walk lays a gold ring and a pin on the spot, work rings the tree, rock or building, and an attack rings its target in red.',
      'Select a building to see the people working it ringed in gold, or select a worker or a soldier to see what they are working on or fighting.',
      'When something is hit, the health it just lost stays pale on its bar for a moment, then drains away.',
      'A rally point is a little flag on a pole now, waving in the wind.',
      'Gold seams catch the light and glint now and then.',
      'On the darkest nights, fireflies drift over the meadows.',
      'If you could not afford a building, an upgrade or a soldier, the game tells you the moment you can, and its card or button glows gold.',
      'News from off the screen, like a finished building, a trained soldier or a villager whose trees ran out, has a button that takes you there.',
      'On a computer, press the question mark key to see every key, and the full stop key to find your idle villagers one by one. Escape now steps back from the menu pages too.',
      'While a world is prepared, the loading plaque shows a gold bar and a tip worth knowing.',
    ],
  },
  {
    build: 211, date: '2026-11-21', title: 'Small touches',
    items: [
      'Pause with the button or the Space bar and the world dims under a clear Paused sign. Resuming from the menu keeps your view where you left it.',
      'On a computer the keyboard plays too: arrows or WASD move the view, plus and minus zoom, Escape steps back, H takes you home, 1 to 9 call your saved armies, B opens the build menu and M the map.',
      'Drag across the map in the corner to sweep your view over the land, and its frame now follows your view smoothly.',
      'When a building is under attack, the map flashes where it is, and the warning has a button that takes you straight there.',
      'With a mouse, the pointer shows what a click will do: an axe over trees, a pick over stone, a sword over an enemy.',
      'Rest the mouse on the land to read it: how much wood or stone is left, or how hurt a soldier is.',
      'Hover a building card to read what it does and what it still needs. The farm, camps, quarry and house now say where they can really be built.',
      'When you cannot afford something, the goods you are short of flash in the top bar, and the message says how much more you need.',
      'Your villagers have names now, and when one dies, the news says who it was.',
      'Boats leave a foamy wake as they sail.',
    ],
  },
  {
    build: 210, date: '2026-11-21', title: 'A smoother first game',
    items: [
      'In the first game, the ground Mira keeps for the farm, the camps and the road stays free, so a house built in the wrong spot can no longer stall the lesson.',
      'Tapping a tree, bush or rock away from the one Mira showed sends your villager to hers, and a note says so.',
      'If you run short of wood or stone for the next step, the trees and rocks around her spot open up, so you are never stuck.',
      'A quick click that slides a little still counts as a click, so your villagers answer every quick order.',
      'Something very old lies hidden by the pond in the first valley. Go and find it.',
    ],
  },
  {
    build: 209, date: '2026-11-20', title: 'Veterans of the field',
    items: [
      'A soldier who is hurt in a fight and healed at your Town Center or a War Camp comes back a veteran, with a gold badge over their head.',
      'A veteran keeps their rank and has 15 percent more health and attack, still short of the next rank up. Siege engines throw their stones harder too.',
      'The Heal button tells you when healing will make a veteran. Upgrading a veteran to the next rank starts them fresh, and they can earn it again there.',
    ],
  },
  {
    build: 207, date: '2026-11-20', title: 'Smoother play, game after game',
    items: [
      'Playing several games in a row no longer slows the game down: the second and third games run as smoothly as the first.',
      'People and soldiers walk and fight smoothly from the first minute, with no frozen steps or stutters while the game loads its pictures.',
      'The first three games open on their own ground: the sweep over the valley no longer starts on blurry, blocky land.',
      'Fishing boats rest on the water while they fish, instead of rowing on the spot.',
      'When a game ends, everyone stands still instead of freezing in the middle of a step.',
      'On slower phones the water ripples more gently, so the rest of the game stays smooth.',
      'The golden glow round whatever Mira points at stays gold as it breathes, never fading to a muddy green.',
      'A miner working a stone pile from the side keeps his whole pick in view instead of losing its head behind the rock.',
    ],
  },
  {
    build: 206, date: '2026-11-20', title: 'A cleaner title menu',
    items: [
      'The title menu now matches the Settings page: dark plates with a fine gold line, easy to read at a glance.',
      'The main button is the one lit in gold: Begin on the journey, New game after it, so it is always easy to find. The name of your next game sits just under Begin.',
    ],
  },
  {
    build: 205, date: '2026-11-20', title: 'The tower guards the land bridge, and a calmer isle',
    items: [
      'In the second game the watchtower now goes up on the land bridge itself, as part of the wall.',
      'A tower or other building you put where a wall should go now counts as part of the wall, so the lesson always carries on.',
      'The small isle across the water is calmer and prettier: one gold seam, one stone, and open meadow with a few trees.',
      'The villages of the second and third games now start with a few roads already laid between their buildings.',
    ],
  },
  {
    build: 204, date: '2026-11-20', title: 'A softer guiding light',
    items: [
      'In the first three games, the golden glow around whatever Mira points at is gentler, while its sparkles, ring and rising gold leaf stay the same.',
    ],
  },
  {
    build: 203, date: '2026-11-19', title: 'The Reckoning ends with a story',
    items: [
      'When their hall falls, Mira thanks you by your chosen name, tells you the clan is free, and sends you on to the full game.',
      'Iron Legion is now played before the army is gathered: its champions march over to join the others, and then the whole army is grouped and saved as Army 1.',
      'Mira says more clearly that every military yard can be upgraded, just like your hall.',
    ],
  },
  {
    build: 202, date: '2026-11-19', title: 'Mira knows what you are short of',
    items: [
      'When something is waiting on resources, Mira now names the one you are actually short of. The bridge in The Reckoning used to ask for wood when it needed stone.',
      'She also says where to get it: the berries, the trees or the grey rocks, the trading post when there is nothing to gather nearby, and your hall or gold mine for gold.',
      'The Reckoning starts with more stone, so a chief who builds extra upgrades still has enough for the bridge and the war camp.',
    ],
  },
  {
    build: 201, date: '2026-11-19', title: 'You can see who is being trained',
    items: [
      'Tapping Train now flashes the button gold, and while someone is in training the button wears a gold rim, a count of how many of that kind are waiting, and a gold bar that fills as they are trained.',
      'Under the buttons, the queue line turns gold and names who is being trained, like Training Villager 1 of 3, and says when training is paused for an upgrade.',
      'This works the same at the Town Center, every military yard and the dock.',
    ],
  },
  {
    build: 200, date: '2026-11-19', title: 'Mira knows your name',
    items: [
      'The name you choose at the end of The First Fire is the name Mira calls you by in The Growing Clan and The Reckoning: she welcomes you back by it, and says it again at the big moments.',
      'Changing your chief name in Settings changes what she calls you too.',
    ],
  },
  {
    build: 199, date: '2026-11-19', title: 'A road that joins the village',
    items: [
      'In The First Fire, the road lesson now has you drag one road from the lumber camp, past the hall, to the farm, and the camp and the hall both work faster for it.',
      'Mira shows you how: a gold ring at each end, a gold line between them, and a hand that slides along it.',
      'Her tip to train more villagers now says where to send them: to the wood or stone the hall still needs.',
      'In The Growing Clan, she asks you to tap a spot in the water to send the fishing boat out, instead of looking for leaping fish.',
    ],
  },
  {
    build: 198, date: '2026-11-19', title: 'A touch of gold',
    items: [
      'In the journey, whatever Mira points at now shimmers in gold: a glow round its outline, a gleam running across it, and gold leaf drifting up into the sky.',
      'A villager or soldier she points at has two lights winding up round him, from his feet to over his head.',
      'Tapping one of your units or buildings gives a burst of gold at its base and a little bounce.',
      'A building that finishes or rises a level pops into place in a flash of gold, and so does a unit fresh from training or raised a rank.',
    ],
  },
  {
    build: 197, date: '2026-11-19', title: 'A farm for the growing clan',
    items: [
      'The Growing Clan now opens with a working farm beside a home, so your soldiers never go hungry while you learn the walls and the dock.',
      'Tapping the gold seam on the far isle always claims it now. A deer grazing there could turn the tap into a hunt.',
    ],
  },
  {
    build: 196, date: '2026-11-19', title: 'The Growing Clan and The Reckoning',
    items: [
      'The First Fire now opens in a cozy wooded glen, with forest closing in round the valley.',
      'The Growing Clan teaches the map: open it, tap the far isle to fly there, then come home.',
      'Mira shows how water, mountains, thick woods and berry bushes guard your isle, leaving only the land bridge open.',
      'She explains what a card is before you play your first one.',
      'A new dock lesson: build a dock, send a fishing boat to the leaping fish, then sail two villagers to the far isle to claim its gold and break its stone.',
      'The third game is now The Reckoning, a pitched battle against the clan that burned your home.',
      'Get ready by upgrading your barracks and range, raising soldiers a rank with the gold chevrons, and building a siege workshop and a stable. You also trade at the market, bridge the river with a sapper, and raise a war camp across it.',
      'Then gather your army, save it as Army 1, and send it marching by its banner: soldiers in front, archers in the middle, engines at the back.',
      'Win the battle with the three tactics: Chaos when their soldiers rush out, Siege to break their wall, and Strike for their tower, their barracks and finally their hall.',
      'Winning The Growing Clan now earns the Iron Legion card, and The Reckoning has you play it.',
      'Mira gives you more room to work things out yourself in the second game, and more again in the third.',
      'Hurt soldiers now heal on every tile touching a war camp, and the Heal button says where they can heal.',
    ],
  },
  {
    build: 195, date: '2026-11-18', title: 'Roads and the hunt come first',
    items: [
      'The bigger hall in The First Fire now costs 500 wood and 500 stone.',
      'While your camp and quarry gather for it, Mira shows you how to lay a road beside the lumber camp. A building on a road works a tenth faster, and your people walk faster on roads.',
      'Then she has you hunt a deer and build a hunter\'s lodge where it fell, for food that keeps coming.',
      'The Growing Clan no longer repeats the road and the hunt, so it gets to the soldiers sooner.',
    ],
  },
  {
    build: 194, date: '2026-11-18', title: 'More hands, faster',
    items: [
      'While you gather for the bigger hall in The First Fire, Mira tells you to train more villagers when you have food to spare: more hands gather faster.',
    ],
  },
  {
    build: 193, date: '2026-11-18', title: 'Camps that never run out',
    items: [
      'The First Fire is longer: after your first new villager, Mira has you build a lumber camp where the grove was felled and a quarry where the rock was broken.',
      'Mira shows you the hall\'s rally flag: set it on the lumber camp, train a villager, and they walk there and start chopping on their own. Then you move the flag to the quarry for the next one.',
      'Camps and quarries never run out, and in The First Fire they gather faster than a villager working by hand.',
      'The bigger hall now costs more, so your new camp and quarry earn it.',
      'Mira no longer pulls a worker off a camp to build the hall.',
    ],
  },
  {
    build: 192, date: '2026-11-18', title: 'A card you can read',
    items: [
      'The reward card on the pedestal stands bigger, as big as your screen has room for.',
      'Tap the reward card to hold it up close: it turns to its back, large enough to read every word. Tap it again to turn it over, or tap outside it to put it down.',
      'The same closer look in your card collection is larger too, so every card can be read on a phone.',
      'A journey win no longer prints extra lines under your score.',
    ],
  },
  {
    build: 191, date: '2026-11-18', title: 'No more grid lines',
    items: [
      'Faint grid lines no longer cross the map on a computer. The ground and the roads now meet without a seam at every zoom.',
      'The First Fire opens on the new land: Mira tells you the clan has arrived in an untamed world and needs food.',
      'Mira now says what a home beside a farm gives you: a tenth more food and room for one more villager.',
      'She explains why you train villagers, cheers when the first new villager joins the clan, and tells you how to raise the hall.',
      'The gold sparkle on the top bar is brighter and lasts longer, so you can see each harvest arrive.',
      'Winning the first game now always earns Master Builders, and the second game teaches you to play it before your barracks, range and tower go up.',
      'Before the barracks, Mira warns that wolves, raiders and the clan that burned your home may strike.',
      'After the scout falls, Mira shows you how to mend the damaged wall with a villager.',
      'Tapping a grey Upgrade button now tells you exactly what you are still missing, and the second game shows you how.',
      'Mira only sends your people to gather on your own side of the wall.',
      'The burned home is now her last word in the first game, a hint of who is still out there.',
    ],
  },
  {
    build: 190, date: '2026-11-18', title: 'A farm beside the home',
    items: [
      'In The First Fire, Mira has you build your first house right beside the berry bush, and once the bush is picked bare, a farm on the soil it leaves.',
      'A farm next to a house feeds the clan a little more and makes room for one more villager, and Mira tells you so when it happens.',
      'In the first game you gather and build only where Mira points, so the lesson never wanders off.',
      'When Mira asks for a worker, she now points to the villager standing nearest the job, so two villagers never end up on the same spot.',
    ],
  },
  {
    build: 189, date: '2026-11-18', title: 'Stone that matches',
    items: [
      'The small stone deposits between the big rock piles are redrawn to match them: the same grey granite, the same dark outline and the same light, with about twice the detail they had.',
      'Side by side, no two of them are the same rock.',
      'The loose chips scattered round a deposit are now small grey pebbles of the same stone instead of tan specks.',
    ],
  },
  {
    build: 188, date: '2026-11-18', title: 'A ring of gold underfoot',
    items: [
      'Whoever you select now stands in a ring of gold laid on the ground at their feet. It runs behind them where they stand, so it reads as part of the world rather than floating over it.',
      'Taking someone in hand throws up a small flurry of gold sparks, the ring lands from a little wider, and a glint runs round it while you hold a few.',
      'Select a whole army and their rings stay calm, so the field never fills with sparkle.',
      'A selected building stands in a gold ring round its foot, and an enemy you select wears a rust red one.',
      'On the journey, the ring that shows where to tap now lies on the ground too, round the person, tree or bush it means, breathing gently with gold motes rising off it, and it fades from one target to the next.',
      'With reduced motion turned on in your device, the rings stay still.',
    ],
  },
  {
    build: 187, date: '2026-11-18', title: 'A journey for your first three games',
    items: [
      'A new player now begins with a short journey of three games, each on a hand-made world, with Mira, the clan\'s young storyteller, at your side.',
      'You lead the few who escaped when another clan burned your old home, and you begin again somewhere new.',
      'Mira says one thing at a time, points at exactly where to tap, and answers the moment you act: the next step shows within a second.',
      'Her card stays in one place at the top of the screen, clear of the build menu, and never jumps to the bottom.',
      'The task at hand rides in her card where her name used to be, with the goods it still needs beside it, and her name sits on her portrait.',
      'Folded away, her card becomes a slim strip in the same corner that still shows the task. Tap it to open her card again.',
      'The NEW mark on a build card is no longer cut off at the top.',
      'Each journey game opens with the map folded away, so the land around you is all you see. The map button at the top brings it back.',
      'While you learn, the game keeps quiet. Only what truly needs you, like a famine or an attack, speaks over her, and laying a wall or a road no longer fills the screen with messages she already gives you.',
      'The First Fire teaches food, wood and stone, a house and a new villager.',
      'The first berries, wood and stone you bring home make their counters at the top flutter gold, so you can see where each one goes.',
      'Your people\'s counter flutters gold when your first house makes room for more, and again when your first new villager arrives.',
      'The Growing Clan, among islands and lakes, teaches the hunt and a hunter\'s lodge, roads, a barracks, archers on a watchtower, walls and a gate, and your first card.',
      'There you close the land bridge one wall section at a time, then watch your tower\'s archer shoot down a scout who comes to look.',
      'Then you cut a gate into the wall: it lets your own people through and keeps raiders out.',
      'The Two Roads adds the lumber camp, the quarry, the farm and a gold mine, then sets you against your first real rival.',
      'Each journey game won pays a card: Bronze, then Iron, then Imperial.',
      'After the first game the people ask what to call you.',
      'The next journey game is made ready while you look at your reward, so it opens the moment you tap Continue, and your clan keeps its colour through all three.',
      'New worlds paint their ground sooner after you press start.',
      'The how-to tips on a selected unit are now tucked away until you ask for them. The information button on its panel shows them, and the game remembers your choice.',
      'Played before? The journey stays out of your way, and anyone can skip it from the title.',
    ],
  },
  {
    build: 177, date: '2026-11-17', title: 'Learning where new players stop',
    items: [
      'The game now notes how far each visit gets in its first minute, so we can find and fix the places new players get stuck.',
    ],
  },
  {
    build: 176, date: '2026-11-17', title: 'A cleaner title screen',
    items: [
      'The vote for a free card banner is gone from the title screen and the reward screen.',
    ],
  },
  {
    build: 175, date: '2026-11-16', title: 'Trenches look like ditches',
    items: [
      'A trench dug without water in it now looks like a real ditch cut into the meadow: earth thrown up along its edges, a dark far bank in shadow, a damp floor with the odd puddle, and grass left standing around it.',
      'Raised earth banks now look heaped up, lit on one side and shaded on the other, with turf laid back over the top.',
    ],
  },
  {
    build: 174, date: '2026-11-15', title: 'Soldiers can rise a rank',
    items: [
      'A soldier from the Barracks, the Archery Range or the Horse Stable can now be upgraded on the spot to the next rank of his line: a Defender becomes an Axeman, an Axeman a Bronze Champion, an archer a longbow, a rider a horse archer, and so on.',
      'The gold chevrons beside the info button on his panel do it, for half of what training the new rank would cost. He keeps his place, his orders and his wounds.',
      'Archers on a tower can be upgraded where they stand, without coming down.',
      'The button stays greyed until the yard is built up to the rank: an Axeman needs a Barracks at level two. Tapping it then tells you what is missing.',
    ],
  },
  {
    build: 173, date: '2026-11-15', title: 'One dusk over the whole field',
    items: [
      'When a Town Center falls, the darkening dusk now covers the whole map down to the bottom bar, instead of stopping short and leaving a bright strip at the foot of the screen.',
    ],
  },
  {
    build: 172, date: '2026-11-14', title: 'Blows against buildings are seen',
    items: [
      'Soldiers attacking a building now swing at it: raiders battering your Town Center and your own troops pulling down a barbarian camp play their attack instead of standing frozen mid-stride beside the walls.',
      'Soldiers cutting down a bridge swing at it too.',
    ],
  },
  {
    build: 171, date: '2026-11-14', title: 'Harbours worth the name',
    items: [
      'Docks are redrawn in far finer detail, after real harbours of their age, and still reach onto the shore at every level.',
      'A first dock is a lakeside jetty of lashed poles on driven piles, with a dugout canoe tied alongside.',
      'A second dock is a Norse plank jetty on a stone footing, with a turf-roofed boathouse, racks of drying fish and a rowing boat at its side.',
      'A third dock is a Roman stone quay with mooring posts, a treadwheel crane, stacked amphorae, a tiled warehouse and a merchant ship moored alongside.',
    ],
  },
  {
    build: 170, date: '2026-11-14', title: 'Crews stay on, docks reach the shore',
    items: [
      'When two villagers raise a lumber camp, quarry, mine or lodge together, both now stay on and start working it the moment it is finished, not just the one who laid the last plank.',
      'Docks now stand on the shore at every level: the jetty reaches onto the bank with its footing on dry ground, and on a bit of coast that is land on one side only it sits against the land, so no strip of water shows between the boards and the bank.',
    ],
  },
  {
    build: 169, date: '2026-11-14', title: 'Working behind the stones',
    items: [
      'A villager working a stone pile, a wood, a berry bush or an orchard from its far side now stands behind it, with the stones, trees or bushes hiding them from the knees down, instead of looking as if they stood on top of it.',
    ],
  },
  {
    build: 168, date: '2026-11-12', title: 'Towers in front of the mountains',
    items: [
      'A tower built at the foot of a mountain now stands in front of the rock, and the archers on it are no longer hidden under the cliff.',
    ],
  },
  {
    build: 167, date: '2026-11-12', title: 'Ships of their age',
    items: [
      'The Fire Warship is now a low Bronze Age war galley: a black hull close to the water, a bird-head prow, a bronze ram and a row of oars, with no smoke rising from it while it sails.',
      'The Fire Warship can be built from a level 2 Dock and costs a little less.',
      'The Bombard Ship is now a Roman war galley with a stone-throwing engine on its foredeck, and it still needs a level 3 Dock.',
      'Both ships row, attack and burn in their own pictures: a badly damaged ship sails on in flames, and a sunken one breaks up and goes under.',
    ],
  },
  {
    build: 166, date: '2026-11-12', title: 'A smarter rival',
    items: [
      'The rival tribe reads the map before it plans: on islands it builds a dock early, sends a small party across the water to find you, and comes by sea when the sea is the only road.',
      'The rival no longer walls its own people in. A wall section that shuts its town becomes a gate, and it will not raise a building or dig a ditch across its last way out.',
      'Its soldiers stop standing about under orders they cannot carry out. A raid is only sent where feet can reach, and survivors of a landing go on fighting what they can get to.',
      'On Moderate and Hard the rival walks its wounded home to mend, and a crafty chief whose land raids keep failing will raid your coast by boat instead.',
      'The rival learns where its workers keep dying and stops sending builders there, so it is not bled dry by a barbarian camp it has never seen.',
    ],
  },
  {
    build: 165, date: '2026-11-11', title: 'Every building burns',
    items: [
      'Houses, farms, camps, workshops and every other building now burn in their own pictures when attacked: the doors and windows glow first, then the roof catches, and at the end only the blackened frame or the stone shell stands in the fire.',
      'A house that is burned down caves in where it stood and leaves its own ruin behind: the burnt roundhouse, the charred timber frame or the fallen stone walls.',
      'Smoke rises from every burning building and sparks drift off on the wind, and even a whole town on fire stays easy to read.',
      'A building on fire no longer puffs its peaceful chimney smoke, and no smoke drifts out past the edge of the map.',
    ],
  },
  {
    build: 164, date: '2026-11-11', title: 'The hall burns',
    items: [
      'A Town Center under attack now burns from the inside: the doorway and the windows glow first, then the flames break through the roof, and at the last only the charred frame or the stone shell stands over the fire.',
      'A thick column of smoke rises over a burning hall, lit from below by the flames, with sparks drifting away on the wind.',
      'When a hall falls, its roof caves in with a burst of sparks and a thud, the camera comes to it, and the words go up before the last screen, whether the hall was yours or the rival\'s.',
    ],
  },
  {
    build: 163, date: '2026-11-11', title: 'Houses that rise',
    items: [
      'A house being raised to a timber or a stone home now goes up in three real steps: the footing and its posts, the whole frame and its rafters, then the walls with half the roof thatched.',
      'Every step stands exactly where the finished house will, so the home grows in place instead of jumping.',
    ],
  },
  {
    build: 162, date: '2026-11-10', title: 'Archers on the towers',
    items: [
      'Archers on a tower now hit exactly as hard as they do on the ground. They still take a quarter less damage up there.',
      'Archers on a tower are drawn bigger, and between shots they keep watch facing outward, one to each side.',
    ],
  },
  {
    build: 161, date: '2026-11-10', title: 'Every win reaches the board',
    items: [
      'The world board now always shows all ten places, on every screen. On some laptops the tenth chief was left off to make the page fit.',
      'A win where you played cards now goes on the board as soon as the board answers, instead of sometimes being held back for good.',
      'If your win could not be posted, because you had no signal or closed the game on the reward screen, it is kept on your device and sent the next time the game opens.',
      'If a name is refused or a score cannot be sent, the reason now shows on the victory screen.',
      'Closing the game during the Wonder celebration no longer loses the victory.',
    ],
  },
  {
    build: 160, date: '2026-11-08', title: 'Battles you can watch',
    items: [
      'Every blow now lands on the frame where the weapon strikes, instead of somewhere in the middle of a swing.',
      'Defenders, axemen, champions, archers, longbows, marksmen and the Wolfskin raiders each have new ways to strike, and they change it up from blow to blow.',
      'The fallen now drop and lie on the field for a few seconds before they fade, with a little blood beneath them. A man cut down by arrows keeps them.',
      'A struck soldier flashes for an instant, and a heavy blow leaves a few dark specks on the ground.',
      'An arrow that misses sticks in the ground where it landed, or in the wall it hit.',
      'Catapult stones turn in the air and dig a small crater where they land. Fire shots trail flame and burst into a fireball, and bombard shells hiss on their way in.',
      'A stone that hits a building throws off chips of thatch, wood or stone and a puff of dust, and the building shudders.',
      'Riders at the charge kick up dust behind them.',
    ],
  },
  {
    build: 159, date: '2026-11-07', title: 'Homes that look lived in',
    items: [
      'Houses no longer wear the same hedge. Each yard is one of seven: a woodpile with an axe in the chopping block, a herb bed and a pail, the washing hung out, a bench by the wall, a hand cart, clay jars and a basket, or one left to grow wild.',
      'Neighbouring houses never get the same yard, and the bushes round them grow in three different ways.',
      'Workshops and yards come in three looks too, some with barrels, crates, a log pile or a heap of stone beside the door.',
      'Crossroads grow a little bush in one corner. Other junctions get a bush, a stone cairn or a patch of wildflowers, and fence posts, fallen branches and stones turn up along the roadside.',
    ],
  },
  {
    build: 158, date: '2026-11-07', title: 'Rally points put new units to work',
    items: [
      'Set a rally point on something and new units get straight to work there: archers climb a tower, soldiers board a transport, villagers gather, build or work a camp.',
      'Units keep stacking while there is room, two archers to a tower or two hands to a camp, and once it is full the rest wait beside it.',
      'A small gold ring blinks once on whatever you rallied to, and the message says what new units will do.',
    ],
  },
  {
    build: 157, date: '2026-11-07', title: 'Barbarians in proportion',
    items: [
      'Barbarian raiders are drawn a little smaller, so a brute now stands a head taller than the fighters around him.',
      'The quick light skirmishers are the smallest of all, so you can read a band at a glance.',
    ],
  },
  {
    build: 156, date: '2026-11-06', title: 'No two war bands alike',
    items: [
      'Barbarian brutes are now much harder to kill and hit much harder, but they walk and swing slowly. One brute is worth two or three of the small fighters.',
      'Every band is built from the same strength in a different way: five quick skirmishers one time, two brutes the next, or a brute with a few raiders around him.',
      'Each people fights its own way. The Wolfskins and the Woadkin strike and run, and go for your villagers first. The Broken and the Flintfolk keep coming, sending a fresh fighter for each one you cut down.',
      'The Wolfskins hunt with wolves at their side, and the Flintfolk bring a bear. Their camps keep their beasts too.',
      'The warning when a band is sighted now says what is coming, and how they fight.',
    ],
  },
  {
    build: 155, date: '2026-11-06', title: 'The wild peoples, drawn',
    items: [
      'Every barbarian is redrawn by hand at the same detail as your Bronze Champion: the Wolfskins in their wolf masks, the antlered Flintfolk, the Broken in their dented helms, the limed Woadkin and the plumed Sea Folk.',
      'Each people has its own raider, its own women warriors and its own brute, and every one of them walks, waits and fights in all eight directions.',
      'Brutes now stand a head taller than the raiders around them, so you can spot the dangerous ones at a glance.',
      'A destroyed building now leaves its own ruins: a burnt hut, a fallen stone house, a collapsed hall, a wrecked yard, charred stakes where a palisade stood and a heap of rubble where a stone wall or tower fell.',
      'The ground under a ruin is scorched and ragged instead of a plain brown square, and it is still walkable. The ruins fade as the grass grows back.',
    ],
  },
  {
    build: 154, date: '2026-11-05', title: 'A cleaner top bar',
    items: [
      'Your population now sits on the top row beside food, wood, stone and gold, and the five share the row evenly.',
      'The food, wood, stone, gold and population icons are redrawn sharp and clear: meat on the bone, a stack of logs, stone, gold coins and your people.',
      'The daily food change no longer sits beside your food. Tap your food to see it, with what comes in, what is eaten and, when it is falling, how many days it will last.',
      'Your food count turns red when your stores will run out soon, within ten days at the current rate, and during a famine.',
      'Big numbers stay short so they always fit: up to 9,999 they are shown in full, then with a k for thousands and an M for millions. Tap a resource to see the exact amount.',
      'Your saved armies now sit at the left of the second row of the top bar, out of the way of the map, each with its number on it.',
    ],
  },
  {
    build: 153, date: '2026-11-05', title: 'Roads that pay',
    items: [
      'A building with a road running up to one of its sides now works 10 percent better, and its panel says so in gold.',
      'Farms, lumber camps, quarries, hunting lodges and gold mines on a road bring in 10 percent more.',
      'A Barracks, Archery Range, Horse Stable, Siege Workshop, Sappers\' Camp, Dock or Town Center on a road trains 10 percent faster.',
      'A Trading Post on a road brings its caravans home 10 percent sooner.',
      'Walls, gates, watchtowers and War Camps on a road are 10 percent stronger: every blow takes a little less off them.',
      'A house on a road holds one more villager.',
      'A farm and a house that already share a homestead keep its bonus, and a road adds nothing more on top.',
      'A road only counts if it touches a side of the building, not just a corner. If the road is built over or dug away, the bonus goes with it.',
      'A small gold sparkle shows the moment a road starts helping a building, and placing a building beside a road tells you what it will get.',
    ],
  },
  {
    build: 152, date: '2026-11-05', title: 'Archers on the towers',
    items: [
      'The Archery Range is now ready from the start: you no longer need to upgrade your Town Center to build one.',
      'A new Barracks sends its first Defender the moment it is finished, and a new Archery Range sends its first archer, so you can defend yourself sooner.',
      'A new Watchtower tells you that it shoots only with archers on it, and its panel says where to train them.',
      'The tutorial now teaches you to build an Archery Range and send an archer up your Watchtower, and the Guide has a page on manning your towers.',
      'The watchtowers have lost their roofs: every tower now has an open lookout platform on top.',
      'Select archers and tap one of your towers to send up to two of them onto it. Climbing up or down the stairs takes a second, and they cannot be hit on the way.',
      'Archers you send up a tower are let go from your selection, so your next tap is a fresh one and never calls them back down.',
      'Archers up there stand inside the platform, behind its rail or its battlements, two side by side.',
      'Tap an archer on a tower, then tap an enemy soldier or building, and he shoots at it from up there.',
      'Selecting all the soldiers around a spot, grouping nearby soldiers or tapping an army banner leaves the archers on your towers at their posts. Only a tap on the archer himself selects him.',
      'An archer on a tower has no Defend button, since guarding is what he is up there for.',
      'An archer on a tower sees twice as far and shoots over walls. He shoots only enemies you can see, and no farther than the lit ground around his tower. Only archers and siege engines can hit them up there.',
      'Your towers no longer shoot on their own. A tower fights only when archers are on it, so send some up to defend it.',
      'Archers on a tower hit 25 percent harder and are 25 percent tougher than they are on the ground. Every kind of archer gets the same boost on every tower, so a better archer on the ground is a better archer up there.',
      'Upgrading a tower makes it harder to knock down, and a taller tower sees a little farther, so its archers can shoot a little farther. It does not change how hard they hit.',
      'The Watchfires card now makes the archers on your towers, and your War Camps, hit harder and shoot farther.',
      'If a tower falls, the archers on it fall with it.',
      'Walls now block sight. Soldiers on either side of an unbroken wall can no longer shoot or strike each other through it, until a breach or an open gate lets them see through.',
      'A lowered drawbridge now reaches all the way across the ditch in front of its gate and rests on the far bank.',
      'Soldiers crossing a drawbridge walk on top of it, and pass under the arch of the gate as they go through.',
    ],
  },
  {
    build: 144, date: '2026-11-04', title: 'A new look for Load and the Guide',
    items: [
      'The Load page has been rebuilt to match Settings: each save shows its map, its day, the land and how long you have played, with a clear Load button.',
      'Renaming and deleting a save are small buttons beside it, and deleting asks you once more before it goes.',
      'The Guide now turns like a book: a picture for each page, Back and Next, and a dot for every page you can jump to.',
      'Both pages stand on the night sky when opened from the title screen.',
    ],
  },
  {
    build: 143, date: '2026-11-04', title: 'The board on one page',
    items: [
      'The leaderboard now shows the top ten chiefs on a single page, with nothing to scroll.',
      'Each place now shows just the name, the score and the difficulty.',
      'The difficulty and week filters are gone for now, so there is one board to climb.',
      'On a phone turned on its side, the podium stands beside the rankings.',
    ],
  },
  {
    build: 142, date: '2026-11-04', title: 'A new world board',
    items: [
      'The leaderboard has been rebuilt: the three best chiefs stand on a podium under gold, silver and bronze medals, with everyone else ranked beneath them.',
      'Each chief now appears once, at their best victory, with how many victories they have won.',
      'Every place shows the difficulty, the day of the win and the origin card the clan was founded with.',
      'Look at the board for one difficulty at a time, or for this week alone.',
      'Your own place is marked in gold, and if you are not on the list your best victory waits at the bottom.',
      'Finish in the top ten and your reward card may rise a tier. Finish in the top three and it always does.',
      'Wins that used cards now go on the board too, marked with a small card and how many were played.',
      'Wins from test builds no longer go on the board.',
    ],
  },
  {
    build: 141, date: '2026-11-04', title: 'Build your own roads',
    items: [
      'A new Road sits beside the House in the build menu: drag across the ground and a villager lays it, quickly, for 10 wood and 5 stone a stretch.',
      'Your villagers and soldiers walk faster on a road and keep to the roads when they can.',
      'Roads grow with your Town Center, at no cost: a worn track at first, then a packed earth road, then a paved stone road with kerbs and milestones.',
      'Roads turn, meet and cross, and lie worn into the land with ruts, stones and grass along their edges.',
      'The paths your villagers used to wear by themselves are gone. You build the roads now.',
      'A builder shows Build and Cancel side by side, so the panel takes less room.',
      'While something is being built or upgraded, its Upgrade button turns into Cancel and shows how far along the work is. That goes for every building, the wall works and bridge works too, and calling it off gives back everything you paid.',
      'Every panel now lays its buttons out two to a row, with no long buttons, so a Barracks fits Upgrade and its three soldiers in two rows.',
      'Every gate now has a road running through it and a little way out either side, so a road you lay up to a gate carries on through it. It is always your own road, worn track, earth road or paved, whatever level your Town Center has reached.',
      'The bar of earth across the foot of the wooden gateway is gone, so villagers walking through a gate no longer look cut off at the knees.',
    ],
  },
  {
    build: 135, date: '2026-11-03', title: 'Buildings settle into the land',
    items: [
      'Every building now casts a soft shadow across the grass, so it sits on the ground instead of floating over it.',
      'The hall and the workplaces stand in a yard of worn earth, wider at the door where the comings and goings are.',
      'Houses and watchtowers are wrapped in bushes, ferns and long grass, with the doorway always left clear.',
    ],
  },
  {
    build: 134, date: '2026-11-03', title: 'Vote and get a free card',
    items: [
      'A new gold banner under the title menu: tap it, vote for Clanfire on Vibe Top List, and a free card joins your deck. Your first vote earns Swift Raiders, and every vote after that earns a random Stone card.',
      'You can vote once every 12 hours. The banner rests while you wait and comes back when you can vote again.',
      'After you claim a card at the end of a game, the reward screen offers another the same way. The vote link has moved off the Cards screen.',
    ],
  },
  {
    build: 133, date: '2026-11-03', title: 'Vote for a card',
    items: [
      'Vote for Clanfire on Vibe Top List from the Cards screen and a Swift Raiders card joins your deck. You can earn one every 12 hours.',
    ],
  },
  {
    build: 132, date: '2026-11-03', title: 'The village opens looking right',
    items: [
      'When a game opens, the ground around your village is now painted before you see it, instead of starting as flat colour and filling in. The loading screen can stay up a few seconds longer while this happens. Ground hidden in the dark still fills in once you are playing.',
    ],
  },
  {
    build: 131, date: '2026-11-02', title: 'Quieter red buttons',
    items: [
      'The small Demolish, Banish and Scuttle buttons are toned down so they no longer draw the eye. They only turn bright red once you tap them to confirm.',
    ],
  },
  {
    build: 130, date: '2026-11-02', title: 'Tidier panels',
    items: [
      'Demolish, Banish and Scuttle are now a small red button beside the close button, so they no longer take up a big space in every panel. Tap it once and a warning shows what you lose and what comes back. Tap again to confirm.',
    ],
  },
  {
    build: 129, date: '2026-11-02', title: 'Fewer animals near home',
    items: [
      'Far fewer deer and cattle wander near your town and your rival’s, so food is scarcer at the start and the herds no longer crowd your village. The wild country further out is as full of game as before.',
    ],
  },
  {
    build: 128, date: '2026-11-02', title: 'A game that answers you',
    items: [
      'A message that explains why something can’t be done now stays up long enough to read, and tapping again brings it back with a small shake.',
      'Tap any number in the top bar to see where it comes from: what your workers, farms, mines and hall bring in, what is eaten, how much room your town has and how long a day lasts. The number beside your food now shows what your larder really gains or loses each day.',
      'When a villager’s tree, rock, field or fishing spot runs out, a note tells you, so idle hands don’t go unnoticed.',
      'Rally, a villager’s Build button, army tactics, sapper tools, saving an army and laying a wall now tell you what to tap next. A farm, lumber camp, quarry or lodge you can’t place yet says in one short line what to do first.',
      'When you choose a building to place, a cancel button and a short how-to show straight away.',
      '“Under attack!” now shows on the first blow, and a short note tells you when a building finishes, a unit is trained or a building rises a level where you can’t see it.',
      'Two fingers now pan the map, a pinch keeps the ground under your fingers, and panning no longer lags behind your finger. A slow, deliberate tap now selects, and a tap made while the game is busy is no longer lost.',
      'On a computer, trackpad scrolling and pinching zoom smoothly, and right-clicking the map no longer opens the browser’s menu.',
      'A quick double-tap on Demolish, Banish, Scuttle or Cancel no longer confirms it by accident: tap once to arm it, then again a moment later.',
      'On phones, the Build tab, the Pause and Menu buttons and the small arrow under the minimap catch a tap that lands a little short of them.',
      'The tutorial moves the view so the tree, bush or rock it asks you to tap is never hidden, its tips can be dismissed, its messages appear below its card, and news about your rival waits until you can read it.',
      'Continue opens your game on the first tap and greets you with the day you left off on. When a saved game can’t be opened, or the cloud doesn’t answer, the menu now says why and every button keeps working. Saving, importing a file and restoring your identity now say whether they worked.',
      'A save you asked to load and then left by going back to your game no longer opens over it later, Load tells you when a game is already opening, and cloud problems, the world board’s included, are explained in plain words.',
      'With a phone held sideways, a message on the title screen no longer covers the Load and Cards buttons.',
      'The loading bar moves steadily while the world is prepared, and the loading screen can no longer get stuck.',
      'New games and Continue open sooner, phones most of all: the game no longer waits to download soldiers and boats you don’t have yet.',
      'The ground of a new game is prepared while you choose your card, so it is usually ready the moment the world opens.',
      'If your connection drops for a moment while a game is loading, your villagers get their proper look back as soon as it returns.',
      'Leaving the game for another app or tab silences it even with the music off, and a tune that fades out really stops.',
      'The Guide’s page on food, the music line in Settings and a war party’s title now say what is true.',
    ],
  },
  {
    build: 127, date: '2026-11-02', title: 'Your games, kept safe',
    items: [
      'Continue now always opens the game you saved. Before, it could sometimes open a random world with no controls instead, most often on a phone right after the page loaded.',
      'The title screen no longer freezes when you open the game without a connection.',
      'Starting a new game and leaving before you play it no longer replaces the unfinished game that Continue was keeping for you.',
      'A second game in the same visit is now kept safe from its first days, just like the first.',
    ],
  },
  {
    build: 126, date: '2026-11-01', title: 'Every land its own country',
    items: [
      'Each world now has the character of a real countryside, chosen by its landform: rolling Tuscan fields of wheat and green, grey limestone karst with red earth in its hollows, a pale steppe with salt flats, Mediterranean garrigue on the islands, and meadow foothills under the high peaks.',
      'Gentle hills rise and fall across the land, lit by the sun, and the colours of dry and lush ground blend gradually into each other.',
      'Dry country is drawn with care: tufts of grass thin out over dusty soil, pebbles and small stones lie about, clay and salt crust crack, and bare rock breaks through as weathered outcrops.',
      'Mountains rise out of their own fallen stone instead of sitting on top of the land.',
      'Berry bushes and orchards always grow in lush green ground.',
      'A few low plants that belong to each dry land grow in small patches: thyme and lavender, creeping juniper, feather grass and broom.',
      'The water shimmers more gently, so it no longer pulls the eye.',
    ],
  },
  {
    build: 125, date: '2026-11-01', title: 'A new look for the land',
    items: [
      'Water is brighter and clearer. You can see sand and stones through the shallows, small waves drift across open water, and sunlight sparkles on it.',
      'Every pond has its own character: some are ringed with reeds and lilies, some are rocky, some are clear over pale sand, and some are deep.',
      'Grass is crisper, with drier and lusher patches that blend into each other.',
      'Mountains are drawn as one continuous mass of weathered stone with grassy ledges and foothills, and their edges no longer end in straight cuts.',
      'Beaches narrow and fade into the grass instead of ending in square blocks of sand.',
      'Orchards mix big and small trees and no longer stand in neat rows.',
    ],
  },
  {
    build: 124, date: '2026-10-30', title: 'The stone gate and its drawbridge',
    items: [
      'A stone gate in a wall running north to south no longer looks like another tower. The wall ends in its round towers on either side, a cobbled road runs between them, and the wall walk crosses over the road on an arch.',
      'Where that walk reaches the round tower beside the gate, it goes in through a doorway half way up the tower instead of stopping at its foot.',
      'The drawbridge stays. Lowered, it lies along the road. Raised, it stands upright beside the arch with its chain running up to the walk.',
    ],
  },
  {
    build: 123, date: '2026-10-30', title: 'Gates that look like gates',
    items: [
      'A gate in a wall running north to south no longer looks like another tower. The wall now ends on either side of it, a road runs through the gap, and two gateposts hold the doors.',
      'Closing one of these gates swings its doors across the road. Opening it swings them aside, so you can see at a glance that the way is clear.',
      'A timber gate in a north to south wall now hangs two heavy iron-strapped doors instead of a portcullis, and its button says Open or Close the gates.',
    ],
  },
  {
    build: 122, date: '2026-10-30', title: 'Timber and stone walls',
    items: [
      'A wall that is still being built now joins the sections beside it, so a new line goes up as one wall instead of a row of separate stumps and towers.',
      'The round towers at the ends and corners of stone walls are round all the way up, with no dark slab standing beside them.',
      'Stone wall footings no longer leave a short trench of stones running out past the end of the line.',
      'The log blocks on timber walls have whole corners again.',
      'On a timber gatehouse seen from the side, the portcullis hangs against the gatehouse and climbs its wall when raised, instead of floating in the grass.',
    ],
  },
  {
    build: 121, date: '2026-10-29', title: 'More music',
    items: [
      'Three new pieces of music join the theme. Every five minutes or so the music fades into the next one, and round it goes, so a long game no longer plays the same tune over and over.',
    ],
  },
  {
    build: 120, date: '2026-10-29', title: 'Tighter walls',
    items: [
      'Towers no longer slip underneath mountains, and a mountain behind a wall stays behind it.',
      'Walls and towers in a long north to south line no longer flicker over and under each other as people walk past.',
      'A wall running north to south now climbs halfway up each tower and goes in by a doorway, so the line reads as one wall.',
      'Walls stop at the edge of the map instead of hanging over the black.',
      'Walls no longer reach out into water or up into a mountain. A line that meets them ends neatly instead.',
      'The ends of earthen walls are tidy rounded mounds with no cut off fence, and the log blocks on timber walls are as wide as the walkway they cap.',
    ],
  },
  {
    build: 119, date: '2026-10-29', title: 'Quieter sounds',
    items: [
      'Every sound effect is about 40 percent quieter.',
      'The click when you tap or select is much softer, since you hear it so often.',
    ],
  },
  {
    build: 118, date: '2026-10-29', title: 'The sound of the valley',
    items: [
      'A new theme plays over the title and your town.',
      'Battle music builds as your army marches on the rival town and beats through the fight, then fades back to the theme when it is over.',
      'New sounds for the work and the wars of your people: axes, picks, rakes and hammers, blades, bows, siege engines and hooves.',
      'You hear what you are looking at. Sounds off screen are silent, those at the edges are soft, and your own soldiers lead the battle sound.',
    ],
  },
  {
    build: 117, date: '2026-10-29', title: 'A higher top bar',
    items: [
      'On an iPhone home-screen app, the top bar sits higher, so your food, wood, stone and gold are closer to the clock and the map has a little more room.',
      'The thin gold line where the top and bottom bars meet the map now runs straight across, a shade quieter.',
    ],
  },
  {
    build: 116, date: '2026-10-29', title: 'A calmer Town Center',
    items: [
      'The Town Center keeps only what you need. Raise the levy and Sound the horn now appear when your town is in danger: something of yours is under attack, or an enemy you can see comes close to the hall.',
      'Set rally and Call idle are small buttons on one line beside the training queue, so the panel is shorter, especially on a phone.',
    ],
  },
  {
    build: 115, date: '2026-10-29', title: 'A finer frame',
    items: [
      'The top and bottom bars are now dark walnut with a fine gold inlay, sharp on every screen, in place of the old blocky planks.',
      'The building cards along the bottom are smooth raised plates, so the row reads clean.',
    ],
  },
  {
    build: 114, date: '2026-10-29', title: 'A tidier top bar',
    items: [
      'The map button now sits in the top bar beside your cards. Tap it to open or fold the minimap, which still opens in its corner with the arrow beneath it.',
    ],
  },
  {
    build: 113, date: '2026-10-29', title: 'Cards worth keeping',
    items: [
      'The difficulty and origin cards are redrawn with carved gold frames, glowing pictures and sharper art on every screen.',
      'Each difficulty has its own painted picture: an olive branch for Calm, a spear and shield for Moderate, a horned skull for Hard.',
      'The origin cards you pass over now truly burn up: they catch at one corner, char, and go up in flames, sparks and ash.',
      'The cards are made ready while you are on the title screen, so New Game opens on finished cards straight away.',
      'The new game and origin screens stand on the night valley instead of a black screen while your world loads.',
    ],
  },
  {
    build: 111, date: '2026-10-29', title: 'A quicker start',
    items: [
      'Starting a new game is much smoother: the origin cards deal and turn over straight away instead of stalling while the game loads its people.',
      'The game opens a little faster, especially on older phones.',
    ],
  },
  {
    build: 110, date: '2026-10-29', title: 'Roomier end screens',
    items: [
      'On a phone, the victory and defeat screens show your final score on one line and drop the day and difficulty, so the buttons fit on the screen.',
    ],
  },
  {
    build: 109, date: '2026-10-29', title: 'Clearer prices',
    items: [
      'When you are short of something you want to build, the note now shows a whole number and the right resource. Gold no longer looks like stone.',
    ],
  },
  {
    build: 108, date: '2026-10-28', title: 'Gold mines change hands',
    items: [
      'Drive the rival\'s miners off a gold mine and it is yours to take: send a villager and they start work, with no building to tear down first.',
    ],
  },
  {
    build: 107, date: '2026-10-28', title: 'A fairer endgame',
    items: [
      'Wonders now rise only in Calm worlds. The rival can no longer win by raising one on Moderate or Hard, and one already rising in a saved game is called off when you load it.',
      'The countdown for a rival Wonder is shorter and fits on every screen, above your messages instead of on top of them.',
      'A defeat that scores 20,000 points or more now earns a Bronze or Iron card, never a Stone one.',
      'Bugs, crash reports and ideas you send from the Feedback tab now land in a proper inbox, where each one is tracked until it is fixed.',
      'When something goes wrong during a game, the game quietly notes it, so crashes nobody reported can be found and fixed too. Nothing personal is sent.',
    ],
  },
  {
    build: 106, date: '2026-10-28', title: 'Cards for everyone',
    items: [
      'Cards are here for every player: win a game to earn a card, and play it in a later game for a one-time boost.',
      'A hard-fought defeat can earn a card too, and every new player starts with three cards to try.',
      'A short guide on the title shows how to earn cards, how to play them and the legends worth chasing. You can open it again from your collection.',
      'The title screen is now the valley at night, with a burning campfire and a falling star over the hall.',
      'Settings is a new carved page with tabs, and these patch notes live there. A red dot tells you when there is something new to read.',
      'You can send a bug, an idea or a crash report straight to the developer from the Feedback tab in Settings.',
    ],
  },
  {
    build: 105, date: '2026-10-28', title: 'A livelier night, in testing',
    items: [
      'How to Play in the card guide shows two cards now, so nothing runs over the frame on a computer or a phone.',
      'A hard-fought defeat is shown as a torn war banner, burnt through and full of arrows.',
      'The night painting behind the title and the card guide has finer pixels, so it sits better beside the cards.',
      'The campfire on the title really burns now, with flickering flames, sparks and smoke, and the comet streaks with light down its tail.',
    ],
  },
  {
    build: 104, date: '2026-10-28', title: 'A tidier card guide, in testing',
    items: [
      'The guide that introduces cards is smaller on a computer screen, so it no longer fills the window.',
      'How to Earn is simpler: a good win earns one card, a hard-fought win two, and a hard-fought defeat still earns one.',
      'The defeat box shows a broken shield now, with blood splattered behind it.',
      'The five card tiers have a page of their own, with one short line on what each tier brings.',
      'The Prizes page is just the two legendary cards and one line: the harder the fight, the rarer the card.',
    ],
  },
  {
    build: 103, date: '2026-10-28', title: 'A calmer victory screen, in testing',
    items: [
      'On a phone the victory and defeat screens are calmer: the list of cards you played and the cards in your deck box are gone, and the deck count stays in the corner.',
      'The title, the card, your score and the Claim button now sit evenly spaced inside the frame, with Claim no longer pushed to the bottom edge.',
      'On a phone the Leaderboard is the small podium button beside Claim, so it is always on screen.',
      'A wide screen keeps the cards you played and your deck count beside the card.',
    ],
  },
  {
    build: 102, date: '2026-10-28', title: 'Cards up close, in testing',
    items: [
      'A card you tap for a closer look is smaller now, so its painting stays crisp instead of blocky.',
      'Turn it over and the words on the back stay about the size they were, only a little smaller on the wordiest cards.',
      'For now the cards show on the card test link only.',
    ],
  },
  {
    build: 101, date: '2026-10-28', title: 'A new title screen, in testing',
    items: [
      'The title screen has a new painting: the valley at night, the village lit, a campfire, and a falling star over the hall.',
      'The menu buttons are carved wood with gold trim, sharp on every screen, with New Game in gold.',
      'Phones get a tall painting and wide screens a wide one.',
      'Feedback you send now simply says Sent. It only says it will wait if you are offline.',
      'For now the new title shows on the card test link only.',
    ],
  },
  {
    build: 100, date: '2026-10-28', title: 'A new settings page, in testing',
    items: [
      'Settings has been rebuilt as one carved page with tabs for General, Audio, Saves, Feedback and Patch Notes.',
      'The autosave choice is now one small bar instead of four big buttons.',
      'You can send a bug, an idea or a crash report straight to the developer from the Feedback tab, with your email so we can write back.',
      'These notes now live in Settings, and every update adds one. A red dot tells you when there is something new to read.',
      'For now the new page shows on the card test link only.',
    ],
  },
  {
    build: 99, date: '2026-10-28', title: 'Cards, announced',
    items: [
      'The first time you open the game with cards on, a short four-page introduction shows how to earn them, how to play them and the legends worth chasing.',
      'You can open it again any time from your collection with How cards work.',
      'Soldiers summoned by a card now land in soft rolling dust.',
      'The ancestors called by a card look like spirits on a phone screen instead of checkered blocks.',
    ],
  },
  {
    build: 98, date: '2026-10-28', title: 'Sharper card effects and a grander victory',
    items: [
      'Every card effect is now drawn at your screen\'s full sharpness: the Golden Age sun, the beams as soldiers arrive, the dragon\'s fire, the kraken\'s splashes and the rest.',
      'The healing ring around a hurt unit and the range rings shown while you place a tower or war camp are now a slow gold orbit.',
      'The timers for running cards in the top bar are crisp on every screen.',
      'The victory and defeat screens have new painted valleys, a carved stone pedestal for your card and more room under the title.',
    ],
  },
  {
    build: 97, date: '2026-10-27', title: 'Cards: the playtest build',
    items: [
      'All 36 cards can be tried on the card test link, no earning needed.',
      'Every card\'s effect has been reworked so you can see exactly what it did, where it did it.',
      'Cards that work over an area now mark it with a slow gold orbit instead of a plain circle.',
      'The timers for running cards are smaller and sharper, so they no longer cover the map.',
      'The stone card frame lost a few stray pixels.',
    ],
  },
  {
    build: 96, date: '2026-10-27', title: 'Every card has its painting',
    items: [
      'All 36 cards now carry their own hand-made illustration.',
      'The dragon and the kraken have been redrawn as real beasts: the dragon flies high over the fire it breathes, and the kraken rises out of open water.',
      'Both monsters now roar, breathe and splash with their own sounds.',
    ],
  },
  {
    build: 95, date: '2026-10-27', title: 'The card deck arrives, in testing',
    items: [
      'Win a game and you earn a card to keep. Lose after a real fight and you can earn one too.',
      'Play a card in any later game for a one-time boost: goods, soldiers, a blessing, or a blow against your rival.',
      'A new reward screen shows the card you earned on its pedestal, and the collection shows every card you hold.',
      'Cards are being tested before everyone gets them, so for now they only appear on the test link.',
    ],
  },
  {
    build: 94, date: '2026-10-25', title: 'Builders face their work',
    items: [
      'Villagers raising or working a building now face it, instead of hammering at the open meadow with their backs to it.',
      'The two hands at a lumber camp, quarry or mine face each other across the work.',
    ],
  },
  {
    build: 93, date: '2026-10-22', title: 'A clearer top bar on iPhone',
    items: [
      'On iPhone, the food, wood, stone and gold counters now sit clear of the blurred strip under the clock.',
      'The game added to your home screen now keeps a solid black band behind the clock, so nothing in the game sits under it.',
    ],
  },
  {
    build: 92, date: '2026-10-18', title: 'Forts that go up and come down',
    items: [
      'Walls, gates and towers are now built in three drawn stages, and show two drawn levels of damage as they are battered.',
      'A broken gatehouse hangs a broken door, and a wrecked watchtower topples as a ruin.',
      'Bears now have true side views, and turn to face the way they are really walking.',
    ],
  },
  {
    build: 90, date: '2026-10-06', title: 'A new wall kit',
    items: [
      'Walls, wall towers and gatehouses are newly drawn at all three tiers: a turf rampart with a wattle fence, an oak palisade, and a stone curtain.',
      'Wall towers are roofed and seen from the same high angle as the rest of the town.',
      'Walls and gates are a quarter smaller, and nothing in the wall stands taller than a watchtower.',
      'Open gates are see-through, and units no longer pop in front of a gatehouse as they walk through it.',
    ],
  },
  {
    build: 86, date: '2026-10-04', title: 'Buildings rise as they are built',
    items: [
      'Lumber camps, quarries, mines, lodges and farms now go up through their own construction stages instead of a generic building site.',
      'The barracks, archery range, stable, siege workshop, sappers\' camp, trading post and war camp are redrawn, each with its own stages.',
      'The watchtower is redrawn bigger, on a turf mound, at the same scale as your villagers.',
    ],
  },
];
window.PATCH_NOTES = PATCH_NOTES;
