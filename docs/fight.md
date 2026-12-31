# Fight: how Bob: Total Debug plays

Written 29 December 2026. The fight was built and tuned from this file.
[`architecture.md`](architecture.md) wins where the two differ. This file decides
when something happens and how long it lasts; [`look.md`](look.md) decides how it
appears inside that time. Built so far: running, the dash, the sweep, the flare,
the three bugs, falls and coming back, and the arena they are played in (step 09),
and the champions that lead some packs. All four figures of ours are measured
(step 13, below). Desktop Chrome first, and phones by touch ("By touch" under
Steering).

Time is counted in ticks, 60 a second. Places and distances are whole numbers in
1/1024 m. "Number" of an enemy means the number it gets when it appears; it is
never used twice in one run. The hero is Bob.

## Faster than Diablo 2, in numbers

"Clearly faster" means at least 1.5 times for `Move speed` and at least 2 times
for the other three. For `Move speed`, `Times faster` is ours over Diablo 2; for
the three times it is Diablo 2 over ours. A target may be made faster; a factor is
never lowered.

| Measure | Unit | Diablo 2 | Ours | Measured, before and after tuning | Times faster | Source |
|---|---|---|---|---|---|---|
| Move speed | metres a second | 5.49 | 9.0 | 9.02, 9.02 | 1.64 | https://tommigustafsson.narod.ru/movementspeed.html |
| Time between attacks | seconds | 0.60 | 0.25 | 0.25, 0.25 | 2.40 | https://maxroll.gg/d2/resources/attack-speed |
| Time to clear a pack | seconds | 6.6 | 3.0 | 2.30, 2.30 | 2.20 | https://www.purediablo.com/items/hand-axe |
| Death back to play | seconds | 2.22 | 1.0 | 1.00, 1.00 | 2.22 | https://tommigustafsson.narod.ru/movementspeed.html |

The last two Diablo 2 figures are worked out, not published. The link in their row
holds published parts of the sum; all parts and the sums are in the next section.

How ours are measured: `bash tools/pace.sh` plays the rules with a scripted
player that decides at most once every 150 ms of game time, carries no finds and
presses only what a person can (`src/rules/pace_tests.blood`). It takes five fixed
seeds, the first five dungeon numbers with a pack of twelve outside the hall (1,
2, 3, 5 and 6), and reports the slowest of the five. Never from the numbers in a
table:

- **`Move speed`**, scene `run`: Bob runs straight, no dash, no strike. Read: the
  distance covered from tick 60 to tick 180, divided by 2 seconds.
- **`Time between attacks`**, scene `swing`: the sweep is held for 5 seconds.
  Read: the mean ticks between the starts of two sweeps, divided by 60.
- **`Time to clear a pack`**, a dungeon's own pack of twelve, alone in the
  dungeon, Bob walking to it from the start lamp and using the sweep, the flare
  and the dash. Read: from the first hit on one of them to the last fall. The
  flare is ready when he arrives, and one flare fells every ant it reaches. The
  five took 0 to 2.30 s. Champions are switched on, as in a run that is played.
  None of the five packs has one; with a champion of each kind put first in each,
  the longest was 2.30 s.
- **`Death back to play`**, a dungeon: Bob's life reaches 0 and the left button is
  held. Read: from that tick to the first tick he moves again.

No number of the game was changed: all four targets were met as built on
29 December 2026, so before and after are the same. In Chrome on this Mac the
same day, `bash tools/pace.sh --chrome` read 8.99 m a second on the real clock
and 1.00 s from the last blow to the first movement.

**Trial scenes.** A recording names its scene in a key, `scene`. A scene is the
40 m square with no walls, no arriving packs, no champions, no finds, the tide
empty, and only what is listed here. Places are in metres, east then south.

| Scene | Bob starts | What else is placed | What the recording holds |
|---|---|---|---|
| `run` | 5, 20 | nothing | left held on the spot 35, 20 |
| `swing` | 20, 20 | nothing | Shift and left held, pointer to the east |
| `pack` | 17.75, 20 | twelve awake ants, at every pairing of east 25.75, 27.25, 28.75, 30.25 with south 18.5, 20, 21.5 | left held on the ant at 25.75, 20; the pointer stays at that place |
| `fall` | 20, 20 | a lit lamp at 10, 20; at tick 30 the scene sets Bob's life to 0 | left held on the spot 30, 20 |

In `pack` every ant gets its turn: when the held one falls Bob takes the next
and faces it. By the numbers below, not measured: the first hit comes near tick
20, all twelve are within reach by about tick 70, and at most six more sweeps
(90 ticks) fell the rest, about 140 ticks from the first hit, under the 180 that
`Time to clear a pack` allows.

A fall in a scene goes as in a dungeon: Bob stands up at the scene's lamp.

## How each figure was found

All pages were read on 29 December 2026. One Diablo 2 yard is taken as 0.9144 m.
The sums are our own arithmetic.

### Move speed

- **Situation:** any character (basic speeds are the same for all), running, level
  1, no speed gear, no armour penalty.
- **Sources:** [a movement page for patch 1.09d](https://tommigustafsson.narod.ru/movementspeed.html):
  walk 4, run 6 yards a second.
  [mannm.org](https://www.mannm.org/d2library/faqtoids/run_eng.html): the game's
  character file holds 6 walking and 9 running, and its formula counts in tile
  units of about 2/3 yard, which makes 4 and 6 yards a second.
- **Sum:** 6 x 0.9144 = 5.49 m a second. Ours 9.0 / 5.49 = 1.64.
- **How sure:** fairly. **One source disagrees.**
  [maxroll.gg](https://maxroll.gg/d2/resources/run-walk-mechanics) (updated
  10 February 2026) says walking is 6 and running 9 yards a second. We think it
  gives the file's tile units as yards, because its 6 and 9 are the file's two
  numbers; that is our reading, not something a page says. If maxroll is right,
  Diablo 2 runs at 8.23 m a second, ours is only 1.09 times faster, and our run
  speed would have to be 12.4 m a second.
- **The quick extreme:** maxroll gives the most faster-running gear on a
  Barbarian as 102 in effect. Both pages add that share of the walking speed to
  the running speed: 6 + 4 x 1.02 is about 10.1 yards, 9.2 m a second, so a late,
  geared character just outruns our plain Bob (on maxroll's 6 and 9 yards it is
  15.1 yards, 13.8 m a second). A Paladin's charge is
  9 yards a second on the first page (22.5 on maxroll).
- **In body heights:** Bob is 1.5 m high and covers 6.0 of his heights a second.
  No height in yards or pixels was found for a Diablo 2 character. As an
  **estimate**, taken short so that Diablo 2 looks faster, 1.6 m gives 3.4
  heights a second, so ours is about 1.75 times faster on the picture too.

### Time between attacks

- **Situation:** Barbarian, level 1, one-handed swing with the starting Hand Axe
  (weapon speed 0), no attack speed from gear or skills.
- **Sources:** [maxroll.gg](https://maxroll.gg/d2/resources/attack-speed): the
  game runs 25 frames a second, and gives the length formula.
  [mannm.org, the formula](https://www.mannm.org/d2library/faqtoids/ias_eng.html)
  and [its table](https://www.mannm.org/d2library/faqtoids/animspeed.html): the
  Barbarian's one-handed swing is 16 frames at animation speed 256.
  [Hand Axe](https://d2emu.com/db/base/hand-axe): weapon speed 0.
- **Sum:** 16 x 256 / (256 x 100 / 100) - 1 = 15 frames; 15 / 25 = 0.60 s. Ours
  0.60 / 0.25 = 2.40.
- **How sure:** high.
- **The quick extreme:** attack speed from gear and skills is a term of the same
  formula. If those terms added 100, a swing would take 7 frames, 0.28 s, and
  ours would be only 1.1 times quicker. That is an illustration of the formula; no
  highest value was read.

### Time to clear a pack (worked out)

- **Situation:** the same Barbarian against twelve Fallen of the first area
  (level 1, Normal).
- **Published parts:** Hand Axe damage 3 to 6
  ([purediablo](https://www.purediablo.com/items/hand-axe)); starting strength 30
  ([Barbarian](https://diablo2.wiki.fextralife.com/Barbarian)), each point adding
  1% damage ([Strength](https://diablo2.wiki.fextralife.com/Strength)); Fallen
  life 1 to 4 ([Fallen](https://diablo2.wiki.fextralife.com/Fallen)); chance to
  hit never above 95%
  ([hit chance](https://maxroll.gg/d2/resources/hit-chance-mechanics)); the swing
  above, 0.60 s.
- **Assumptions, each in Diablo 2's favour:** one hit is assumed to fell a Fallen,
  although the lowest roll would not fell the toughest (3 plus 30% is 3.9,
  against 4 life); every swing hits, above the 95% cap; no walking between them;
  none runs away; the twelfth hit lands the moment its swing starts. A normal
  swing strikes one enemy.
- **Sum:** from the first hit to the twelfth, 11 x 0.60 = 6.6 s. Ours 6.6 / 3.0 =
  2.20.
- **How sure:** fairly, as a lowest value: real play is slower. A Fallen group is
  [2 to 3](https://d2runewizard.com/monsters/Fallen), so twelve is our situation,
  not a group of that game.
- **The quick extreme:** later characters with area attacks clear a pack far
  quicker. No figure for that was read, so none is given.

### Death back to play (worked out)

- **Situation:** the same level 1 Barbarian falls, starts in town and runs back to
  the body.
- **Published parts:** you start in the act's town, stated only by
  [mein-mmo](https://mein-mmo.de/en/diablo-ii-resurrected-what-happens-when-you-die,763177)
  (a page in German); your body and gear stay at the place of death
  ([gamepressure](https://gamepressure.com/diablo-ii-resurrected/death-can-i-get-my-equipment-back/zeebeb),
  [maxroll](https://maxroll.gg/d2/resources/death)); run speed 6 yards a second
  and a visible area 13.3 yards wide by 18 high at 640 x 480
  ([movement page](https://tommigustafsson.narod.ru/movementspeed.html)).
- **Quit and start again:** gamepressure also says that after quitting and loading
  again the body lies in the camp of the town. That removes the walk and puts
  quitting and loading in its place, for which no time was found. The figure here
  covers only running back. If quit and reload took under 2.0 s, we would not be
  twice as fast as that way.
- **Assumptions, each in Diablo 2's favour:** dying and restarting take no time;
  no menu or click; the body lies only one screen from where he starts, the
  shorter side, 13.3 yards. The real distance and the length of the death movement
  were not found.
- **Sum:** 13.3 / 6 = 2.22 s. Ours 2.22 / 1.0 = 2.22.
- **How sure:** low for the true value. In our judgement ordinary play is slower,
  so it serves as a lowest value. With maxroll's 9 yards a second the figure would
  be 1.48 s and ours only 1.48 times quicker, which misses the factor of 2: the
  target would have to be 0.74 s (44 ticks) or less.

### Today's fast games

For orientation only; nothing is judged by it.

| Game | Running | Gap between attacks | A pack cleared | Fall to play | Dash | Opened |
|---|---|---|---|---|---|---|
| Path of Exile 2 | not found | not found | not found | not found | not found | no page with a figure could be read |
| Hades and Hades 2 | not found | not found | not found | not found | not found | [Zagreus](https://hades.wiki.fextralife.com/Zagreus) and [Hades 2 combat](https://hades2.wiki.fextralife.com/Combat): a dash exists, no figure |

## Steering

Click or hold to move, or push with W, A, S and D. Every input goes to the next
tick. Bob runs 154 a tick, 9.0 m a second.

| Press | What happens | Details |
|---|---|---|
| Left click on ground | Bob runs there | full speed at once; he stops when what is left is one tick of movement or less |
| Left held, begun on ground | Bob keeps running toward the pointer | the target follows the pointer; while an enemy is within sweep reach and in the arc toward the pointer, he sweeps toward it as he runs |
| Left click or hold on an enemy | Bob sweeps it | out of reach he runs into reach first, then stands and sweeps facing that enemy, wherever the pointer is; held, he keeps to it, then takes the nearest to the pointer, on any side of him |
| E | Bob takes the nearest find within 6 m that no wall hides | at once, where he is: running, sweeping, the flare, the dash and a chase go on; once a press |
| Left click on a find within 6 m | the same as E, for that find | the click does not take the steering from the keys; held for 0.2 s it steers like any held press; an enemy under it wins, and with Shift he strikes |
| Left click on a find farther off | Bob runs to it and takes it | swaps it with the worn find of that place, which lies down where the new one lay |
| Shift held with left | Bob sweeps toward the pointer where he stands | he does not walk |
| Right button | the flare | centred on Bob; he turns to the pointer; held, it goes again when ready |
| Space | dash the way the movement keys push, or with none, toward the pointer | always the full length; with the pointer on Bob, the way he faces |
| W, A, S, D | Bob runs up, left, down or right on the screen | two give a slant at the same speed; opposite keys cancel; he stops on the next tick after letting go; no way is found round a wall, he slides along it |
| 1 | the same as Shift with the left button | while a movement key is held he keeps running and sweeps toward the pointer |
| 2 | the same as the right button | the flare |

- **Keys or mouse:** the one used last to move him decides where he goes.
  Pressing a movement key takes over from the mouse; pressing the left button
  takes over from the keys. What was overruled stays so until pressed again.
  Space is the one exception: it dashes the way of the movement keys still down,
  and they steer again from there.
  Command, Control, Option, leaving the window and hiding the tab let go of every
  key.
- **Before the pointer was ever seen,** 1 and 2 aim 8 m ahead: the way the keys
  push, else the way he faces.
- **With the pointer on Bob** (within his radius), a sweep from held ground or
  Shift faces the way he last faced.
- **While sweeping** Bob runs at half speed for the first 10 ticks of each sweep
  and at full speed for the last 5, about 6 m a second on the whole. The same
  half speed holds during the flare.
- **Enemy bodies never block or move Bob.** An enemy that overlaps him is pushed
  out by the whole overlap, so he runs through a crowd at full speed and parts
  it. A dash passes through and pushes nothing. A charging beetle is not pushed.
- **A dash may cut** running, a sweep at any tick (a hit not yet dealt is lost,
  and the sweep's wait, counted from its first tick, is still spent) and a flare. A flare cut in its wind-up does not fire, and its wait and the tide
  are not spent. A dash itself cannot be cut. A flare may cut a sweep.
- **A press that is too early** is remembered for 6 ticks (0.10 s) and used as
  soon as it can be. Only the last such press is kept.
- **At a wall** Bob slides along it, running or dashing; a dash ends on time. A
  movement longer than 0.5 m in a tick is made in parts, so nothing passes through
  a wall. When a wall lies between him and the target, he takes the way through
  the passages. A click on a wall means the nearest floor.
- The browser's menu on the right button is switched off over the game.
- A controller comes after the proof.

### By touch

The first finger on the page brings the buttons; a key or a mouse press puts them
away. A finger on the picture never walks him to a spot.

| Touch | What happens |
|---|---|
| A finger in the left 55 in 100 | the stick: where it lands is the middle, 12 px round it is nothing, past that he runs that way at full speed. The way comes in 64 steps of a turn |
| Strike | toward the nearest living bug within 6 m that Bob sees, of two as near the lower number, else ahead; he keeps running while the thumb pushes; held, it goes on |
| Flare | the same aim |
| Dash | the way the thumb pushes, else the way he faces |
| A finger elsewhere on the picture | takes the find under it, within 6 m; else nothing |
| Take, Backpack, Skip, Next dungeon, Again | as E, B, H, N and R |
| A tap on a slot of the open backpack | chooses it and changes nothing; Wear, Drop and the cross are buttons ("On a phone" under "The backpack") |

A thumb lifted, a call coming in, lost focus or a hidden tab lets go of all.

## The arena of the proof

The arena is the 40 m square with five round
posts, radius 0.6 to 1.4 m, none within 8 m of the middle
(`src/rules/content.blood`). Bob starts in the middle. A pack arrives clear of
the posts.

Choices made while building step 09 (each cheap to change):

- An enemy keeps apart first from the neighbours deepest inside it, then from
  those that only touch, within each group by cell and number; without this, two
  on one spot stayed there.
- An enemy's step loses the part that pushes against its neighbours, so those
  behind do not crush those in front.
- A push stops at the first stone or edge it meets; it does not slide along it.
- The arena that starts again keeps the run's clock and goes on numbering
  enemies.
- The scenes `quiet` (the arena without packs, for the checks of running) and
  `run` hold no enemies.

## Skills

A skill is a row of data, not code. All lengths in time are ticks. The wait is
counted from the first tick of one use to the first tick of the next, so it holds
the recovery: wind-up, active and recovery together are never longer than the
wait of the sweep, and four sweeps a second really are four.

| Field | Unit | Range | Sweep | Flare | Dash |
|---|---|---|---|---|---|
| Shape | name | arc, circle, line | arc | circle | line |
| Reach, from Bob's middle to the enemy's edge | 1/1024 m | 0 to 20480 | 3430 (3.35 m) | 6349 (6.2 m) | 7480 (7.3 m, the way covered) |
| Width | degrees | 0 to 360 | 200 | 360 | 0 |
| Wind-up | ticks | 0 to 60 | 3 | 6 | 0 |
| Active | ticks | 1 to 60 | 2 | 1 | 10 |
| Recovery | ticks | 0 to 60 | 8 | 14 | 0 |
| Wait before the next use | ticks | 1 to 600 | 15 | 240 | 25 |
| Tide, gain or cost | of 1000 | -1000 to 1000 | +12 for each enemy it fells | -1000 when full, then +12 for each it fells | 0 |
| Lowest damage | life | 0 to 999 | 14 | 26 | 0 |
| Highest damage | life | 0 to 999 | 20 | 36 | 0 |
| Push | 1/1024 m | 0 to 5120 | 358 (0.35 m) | 2048 (2.0 m) | 0 |
| Which enemies | rule | in the shape, none | all in the arc | all in the circle | none |
| How often one is struck by one use | times | 0 or 1 | 1 | 1 | 0 |

- **Arc without angles.** The rules hold the width as the cosine of its half, in
  1/1024: -178 for 200 degrees. An enemy is in the arc when the dot product of
  Bob's facing and the way to it is at least that times the distance.
- **Sweep.** It hits on its active ticks. Its direction is fixed on its first
  tick.
- **Flare.** A ring of sound; it hits on its one active tick. With a full tide
  its reach is half as much again (9.3 m) and the tide is emptied. It can be used
  with any tide once its wait is over.
- **Dash.** It moves 748 a tick (about 44 m a second) for 10 ticks, 0.17 s. Bob passes
  through enemies and cannot be hurt. Its wait of 25 ticks starts with it, so
  held or mashed it goes about every half second. If the two are turned so that
  the wait is shorter than the dash, the next one starts when the dash ends.
- **Tide.** A store from 0 to 1000 that falls fill. It raises run speed by up to
  20% when full, does not drain, and is lost in a fall. Every fall of an enemy
  adds 12, whatever struck it. Run speed is 154 x (100 + percentages) / 100,
  rounded down; a full tide is 20 percentage points, a part of it its share.

## Hits and damage

Whole numbers only. The order is fixed:

1. **Base roll:** from the lowest to the highest damage, both included.
2. **Added amounts** (from finds) are added.
3. **Percentages** are summed once, then applied: amount x (100 + sum) / 100,
   rounded down.
4. **Heavy hit:** a chance of 15 in 100; the amount doubles.
5. **Armour** of the struck is taken off.
6. **At least 1.**

Each strike on each enemy draws two numbers from the fights stream, the base roll
and then the heavy roll, enemies taken by number, lowest first.

**Worked example, to become a test.** A sweep rolls 17. A find adds 3, making 20.
Two percentages, 20 and 15, sum to 35: 20 x 135 / 100 = 27. The hit is heavy:
54. A beetle's armour is 4: **50**.

**Order within a tick:** inputs; Bob's movement; Bob's skills and their hits,
enemies by number; falls; enemies move and strike, by number; finds. An enemy that
fell in this tick never strikes. One use of a skill has its own count, and an
enemy remembers the last one that struck it, so one swing strikes one enemy once.

**Push** moves the struck enemy straight away from Bob by the skill's push; a
beetle takes 40% of it. It stops at walls. **Stagger:** a struck ant or wasp does
not walk for 5 ticks. Stagger does not stop a warning or a strike that has begun;
only falling does. A beetle does not stagger.

**Bob** has 100 life and no armour, and his radius is 430 (0.42 m). Enemy damage is fixed, not rolled. He is hurt
at most once in 24 ticks (0.40 s), and never during a dash. Each enemy that falls
gives him back 1 life, up to his most; lighting a lamp fills it.

**Events** a tick gives to the picture and the sound, as a flat list of a kind and
whole numbers: hit (enemy, damage, heavy, place), fall of an enemy (enemy, kind,
place), warning (enemy, kind), sweep, flare (radius), dash, Bob hurt (damage,
life left), Bob down, Bob up, drop (find, rank, place), pick-up (find), champion
fall (enemy, place, what it did) after its fall, burst (enemy, place, whether it
cost Bob life). They are not part of the fingerprint and nothing in the rules
reads them. The bursts that are due come after the enemies have moved and struck,
before the finds.

## Enemies

A wasp moves on the ground plane like the rest; its height is picture only. If
time runs short, the wasps are dropped first.

| | Ant | Beetle | Wasp |
|---|---|---|---|
| Job | the swarm: surrounds | heavy: forces a dash aside | the flyer: keeps the pressure on |
| Life | 26 | 65 | 40 |
| Armour | 0 | 4 | 0 |
| Radius | 369 (0.36 m) | 512 (0.50 m) | 430 (0.42 m) |
| Speed, a tick | 102 (6.0 m/s) | 63 (3.7 m/s) | 85 (5.0 m/s) |
| Warning | 18 ticks (0.30 s) | charge 36 (0.60 s), butt 24 (0.40 s) | 21 ticks (0.35 s) |
| Strike | 9 ticks | charge 42, butt 9 | 11 ticks |
| Reach, from its middle to Bob's edge | 0.8 m | charge: touch; butt: 1.0 m | 1.0 m |
| Damage | 6 | charge 18, butt 10 | 8 |
| Rest after a strike | 60 ticks | charge 180, butt 90 | 72 ticks |

- **Ant:** walks at Bob. In reach it warns; when the warning ends the blow lands
  only if he is still in reach.
- **Wasp:** walks at Bob, swinging from side to side by the tick and its number.
  Strikes as the ant does.
- **Beetle:** walks at Bob. With him 3 to 9 m away, centre to centre, it warns,
  fixes the direction at the first tick of the warning, then charges at 171 a tick
  (10 m/s) for 42 ticks, 7.0 m. It hurts him once if their circles meet and stops
  at a wall. With Bob's edge within 1.0 m of its middle it butts instead, as the
  ant strikes. The two have rests of their own, so a resting charge does not stop a
  butt.
- **Walls:** an enemy with a wall between follows the way through the passages,
  from one search outward from Bob that all enemies share.
- **Packs** are 5 to 15, usually 10. A pack is all ants, ants with wasps (about 1
  in 3 are wasps) or ants with beetles (about 1 in 5). A sleeping pack does not
  move. It wakes, all of it, when Bob is within 10 m of one of them, centre to
  centre, or one is struck, and stays awake.
- **Champions:** 1 pack in 5 has one stronger enemy, its first, with one of three
  changes, equally likely: **Hard shell** (life x3, armour +4), **Quick** (speed
  x 130 / 100; warnings x 3 / 4, rounded down, never under 12 ticks) or
  **Bursting** (where it fell, a mark bursts 36 ticks later and does 20 to Bob
  within 2 m, unless he is dashing). In a dungeon the hall's enemies are one pack,
  so the hall has at most one.
  - **Hard shell** by kind: armour ant 4, wasp 4, beetle 8.
  - **Quick** by kind: walking speed ant 132, wasp 110, beetle 81 a tick;
    warnings ant 13, wasp 15, butt 18, charge 27 ticks. The charge itself keeps
    171 a tick for 42 ticks, so the line on the ground stays true. Rests are
    unchanged.
  - **Every champion** keeps its kind's radius, push, stagger, reach and damage.
    It is chosen once, as the pack is made. After a fall of Bob in a dungeon it
    goes home as the same champion with the hurt it took.
  - **Burst:** the mark lies where it fell, after the push, whatever felled it. In
    tick T + 36, after the enemies have moved and struck and before the finds, it
    takes 20 when Bob's middle is within 2,048 of it with no wall between; the
    arena's posts do not stop it. It harms no bug. It is a blow like any other:
    nothing in a dash, while he is down or unharmed after a fall, within 24 ticks
    of the last blow, or once the dungeon is finished, so several at once hurt
    him once, and Beetle Back takes its share off.
  - **None is left over.** A mark laid in the tick Bob falls bursts in the tick
    he stands up, before he does. The arena starts again with none, and its
    champions are drawn from the start of their stream, so its first pack is the
    same again.
  - **Who has them:** every run as played. The trial scenes and the measuring
    scenes have none.
- **The arena** (the trial ground with no walls): a pack arrives, awake, at
  least 14 m from Bob every 45 ticks while fewer than 150 are alive, so 100 are
  alive within 10 s if none fall. Never more than 300.
- **Boss:** the heron, an animal that eats frogs. After the proof; no rules are
  written now.

**Cheap enough for hundreds.** Neighbours are found through a grid. An enemy makes
a new decision only every sixth tick, spread by number (number and tick leave the
same remainder by 6). It keeps apart from at most 6 neighbours, those in the
lowest cells and numbers first. At most 8 enemies are warning or striking at once.
Of the rules' 2.0 ms a tick (architecture, a target), enemies may take 1.5 ms with
300 alive; Bob, hits and finds have the other 0.5 ms.

## The dungeon

A dungeon's place and packs are made from one number, 1 to 999,999, and nothing
else. A number outside that is clamped into it.

- **Ground:** the 40 m square of the architecture, as 4 x 4 cells of 10 m. Walls
  are 1 m, passages 3 m wide.
- **Rooms:** 5 to 7. One great hall of 2 x 2 cells at one of the four corners is
  the end. A walk that never crosses itself leads from it through 2 to 4 rooms to
  the start room, one cell each. One side room, richer, hangs off a middle room.
  The walk is tried at most 32 times, then a fixed one is used.
- **Pieces:** every one-cell room is one of eight hand-shaped pieces (open, four
  pillars, two stones, a bar, a ring of stones, a narrow waist, corner blocks, a
  scatter), turned one of four ways. The hall is one of two large pieces. No
  piece closes off a passage.
- **Packs by room:** one in each middle room, two in the side room, and in the
  hall as many as it takes to hold 100 enemies or more. None in the start room.
  Bob starts in the middle of the start room, and a pack stands in the part of
  its room at least 12 m from that spot. At most 300 alive.
- **Lamps:** each stands in the middle of its room. One at the start, lit. One in
  the last middle room, which lights when Bob comes within 2 m and no enemy of
  that room is alive. One in the hall under the same rule; lighting it finishes
  the dungeon.

**Separate chance streams**, so that a change in one does not move the others.
A **run** is one dungeon, or one arena, from its start until it is finished or
left; falls do not end it. When a run starts, the drawing and app part chooses
the run's seed (it may read a clock; the rules never do) and hands it to start.
The seed is written into the recording and the save.

The page takes the time as the seed, for a dungeon and for the arena, and
`&seed=<number>` in the address asks for one. The checks' scenes of the arena
(`?quiet=`, `?measure=`, `?worn=`, `?take=`, `?carried=`, `?dress=`, `?pack=`,
`?champions=`) and of the crowd (`?bodies=`, `?freeze=`) keep seed 1 unless one
is given.

| Stream | k | Seeded from, in a dungeon | Seeded from, in the arena |
|---|---|---|---|
| place | 0 | the dungeon number | not used |
| packs | 1 | the dungeon number | the run's seed |
| fights | 2 | the run's seed and the number | the run's seed |
| finds | 3 | the run's seed and the number | the run's seed |
| champions | 4 | the dungeon number | the run's seed |

With `mix` for `std.rand.splitmix_mix`, each stream is `std.rand.seeded` of:
`mix(number x 4 + k)` from the number; `mix(seed ^ mix(number x 4 + k))` from the
seed and the number; `mix(seed ^ mix(k))` from the seed alone. The champions'
stream is `mix(number ^ mix(4))` in a dungeon and `mix(seed ^ mix(4))` in the
arena: `number x 4 + 4` would be the next number's place stream. So the same number
is always the same place with the same packs, and its damage and finds differ
from run to run. An arena that starts again after a fall keeps its seed. In a
dungeon, place and packs are used only while it is made.

**Proved over the numbers 1 to 1,000:** the end is reachable from the start; the
same number gives the same fingerprint of the place; neighbouring numbers give
different places; no enemy starts within 12 m of the start spot; the room and
enemy counts are in range.

**Making one** happens between places, in one go, never inside a tick, with
bounded tries. It should take no more than the rules' share of a picture, 2.0 ms
(a target, to be timed in step 12).

Choices made while building step 12 (each cheap to change):

- The tiles are 1 m, and walls stand on the outer border and on the lines at 10,
  20 and 30 m.
- Packs are of 8 to 12. The hall's packs wake as one.
- Walls stop the sweep, the flare and Bob's tongue, as well as bodies and
  dashes. An enemy with a wall between it and Bob walks round and does not warn.
- Champions are drawn by a stream of their own, two numbers for each pack, so no
  other chance moves. Over the numbers 1 to 1,000, 1,181 of 5,983 packs have one
  (354 Hard shell, 419 Quick, 408 Bursting). Over the 207 packs of twelve outside
  the hall in numbers 1 to 199, a Hard shell in front raises the scripted
  player's mean from 1.2 to 1.9 s and the slowest from 3.7 to 6.1 s.
- In the picture a wall on the camera's side of Bob and within 6.5 m of him sinks
  to 0.2 m. Only walls within 22 m of where the camera looks are drawn. A lamp's
  post stands 1.2 m behind its spot, so it does not hide Bob.
- The page opens dungeon 1; `?dungeon=<number>` opens another and `?arena=1` the
  arena, a new fight each time unless `&seed=<number>` asks for one. After the finish, `N` goes to the next number and `R` plays the same one
  again. Both keep what he wears and carries ("From one dungeon to the next").

## Finds

Three ranks with our own names: **Pebble** (lowest), **Shell** (middle),
**Pearl** (highest). Bob has ten places to wear them: **Sword**, **Armor**,
**Gloves**, **Shoes**, **Charm**, **Helmet**, **Necklace**, **Belt** and two for
a **Ring**. Thirty finds, six of which change a move. A range is rolled once,
when the find drops. The Charm stays beside the Necklace: charms change the
flare and how the tide fills, necklaces the tongue and the rescue at low life.
All but the rings show on Bob (`docs/look.md`, "What he wears").

| No | Find | Rank | Place | What it does | Changes a move |
|---|---|---|---|---|---|
| 1 | Ink Wake | Pearl | Shoes | A dash leaves a line that strikes each enemy touching it in the next 30 ticks once for 10 to 14. From set 2 the next dash is ready after 20 ticks, not 25. | yes |
| 2 | Twin Cut | Pearl | Sword | Every third sweep strikes all the way round. From set 2 the others are 240 degrees wide, not 200. | yes |
| 3 | Long Reed | Shell | Sword | The sweep reaches 1.2 m farther and is 120 degrees wide. | yes |
| 4 | Echo Throat | Pearl | Charm | The flare sounds again 30 ticks later with half its damage. | yes |
| 5 | Spring Leg | Shell | Shoes | A dash that passes through 3 or more enemies is ready again as it ends, but not twice in a row. From set 2 its dash goes 15 in 100 farther (860 units a tick, not 748). | yes |
| 6 | Undertow | Pearl | Charm | The flare pulls enemies 2.0 m toward Bob instead of pushing them away. | yes |
| 7 | Whetstone | Pebble | Sword | Adds 2 to 4 to sweep damage. From set 2 a sweep pushes 0.7 m, not 0.35 m; a beetle takes 40 in 100 of it. | no |
| 8 | Nicked Edge | Shell | Sword | Adds 8 to 12 in 100 to the chance of a heavy hit. From set 2 a bug its sweep strikes stands for 10 ticks, not 5; its white flash stays 5. | no |
| 9 | Reed Cord | Pebble | Shoes | Adds 6 to 10% run speed. | no |
| 10 | Old Hide | Pebble | Armor | Adds 15 to 30 to most life. | no |
| 11 | Deep Breath | Pebble | Charm | Takes 10 to 20% off the flare's wait. | no |
| 12 | High Water | Shell | Charm | Adds 30 to 60% to the tide that falls give. | no |
| 13 | Beetle Back | Shell | Armor | Takes 2 to 3 off each blow; at least 1 stays. | no |
| 14 | Ebb Mail | Pearl | Armor | A fall gives back 3 life, not 1, up to the most. | no |
| 15 | Reed Wraps | Pebble | Gloves | 14 ticks from sweep to sweep, not 15. | no |
| 16 | Stone Fists | Shell | Gloves | A heavy hit counts 3 times, not 2. | no |
| 17 | Wasp Hands | Pearl | Gloves | 13 ticks from sweep to sweep, and no half speed during one. | no |
| 18 | Acorn Cap | Pebble | Helmet | Adds 8 to 15 to most life. | no |
| 19 | Snail Brow | Shell | Helmet | After a blow he is safe for 30 ticks, not 24. | no |
| 20 | Heron Brow | Pearl | Helmet | Every fifth blow that would land takes nothing; he is safe after it as after any blow, with sparks and no shake or hurt sound. | no |
| 21 | Fly String | Pebble | Necklace | His tongue takes finds from 4.5 m, not 3.0 m. | no |
| 22 | Rain Beads | Shell | Necklace | His flare and its echo hurt 10 to 20 in 100 more. | no |
| 23 | Still Pond | Pearl | Necklace | A blow that takes his life to a quarter of the most or less, from above it, makes the flare ready at once; not again for 1,200 ticks. | no |
| 24 | Root Belt | Pebble | Belt | Adds 3 to 5 in 100 run speed, with Reed Cord's. | no |
| 25 | Snap Belt | Shell | Belt | The dash is ready 3 ticks sooner, never under 18. | no |
| 26 | Breakwater | Pearl | Belt | A bug his dash passes is pushed 0.7 m off the dash's line and stands 10 ticks; a beetle takes 40 in 100 of the push and does not stand. | no |
| 27 | Grit Ring | Pebble | Ring | Adds 1 to every sweep. | no |
| 28 | Dew Ring | Pebble | Ring | Every fifth fall gives back 2 to 4 more life. | no |
| 29 | Spark Ring | Shell | Ring | Adds 4 to 6 in 100 to the chance of a heavy hit. | no |
| 30 | Splinter Ring | Pearl | Ring | After a sweep's strikes, each heavy one strikes the nearest other bug within 3.0 m of the struck, seen from it, for 8 before armour, never heavy; of two as near the lower number. It draws no chance and sets off nothing further. | no |

13 ticks is the least: a movement shows for 13. The blow of a sweep falls on
ticks 3 and 4 with every glove.

**Loot table**, in chances of 1,000 for each fall; each row adds up to 1,000.

| Who falls | Nothing | Pebble | Shell | Pearl |
|---|---|---|---|---|
| Ant | 970 | 24 | 5 | 1 |
| Wasp | 950 | 40 | 8 | 2 |
| Beetle | 850 | 110 | 32 | 8 |
| Champion | 0 | 500 | 350 | 150 |
| Last enemy of the side room | 0 | 0 | 700 | 300 |

Within a rank each find of the set is equally likely: 10 Pebbles, 10 Shells and
10 Pearls. The number of finds in a dungeon is as it was, so ten places fill over
more dungeons. One fall uses one row: the last
enemy of the side room uses that row even when it is a champion.

- **Promises**, each counted per run, the forced find picked from the finds
  stream, every find of the named set equally likely, one find at most per fall:
  - If the 30th fall comes with no find dropped yet and its table gives nothing,
    it drops a Pebble.
  - If neither of the first two finds dropped changes a move, the third dropped is
    one of the six that do, whatever rank its table rolled.
  - If no Shell or Pearl has dropped when the last enemy of the hall falls, that
    fall drops a Shell. If the previous promise applies to the
    same fall, it wins: all six moving finds are Shell or Pearl.
  - What Bob brought from the dungeon before counts for none of these.
- **Taking:** Bob's tongue takes, from 3.0 m and without a click, a find for an
  empty place, a find of a higher rank than the worn one, or the same find with a
  better roll. It is worn at once and the old one goes into the backpack (below).
  Another find of the same or a lower rank stays; its name shows.
- **Rings:** two different rings are worn at once, never the same one twice. A
  ring goes to the place that holds the same ring, else to a free ring place,
  else to the one of the lower rank, of two alike the first. The same ring with a
  better number takes its own place.
- **Asking:** E takes the nearest find within 6.0 m with no wall between, and so
  does a click on a find within that reach; a click farther off runs him there.
  A find asked for is worn when its place is empty or it is better, and else it
  is carried. Nothing Bob is doing is stopped by it, and a change of move holds
  from the next tick. E takes the nearest find, but one dropped from the
  backpack only when there is no other.
- **Ranks:** the word, a colour and a mark, shown on the find, its name, the line
  after a pick-up and the list of what he wears (`docs/look.md`). Pebble is slate
  blue, Shell amber, Pearl violet.
- **What makes the next one worth it:** a move changes in a way you feel at once;
  better or worse is clear at pick-up; and at most 6 finds lie on the ground. A
  seventh removes the oldest of the lowest rank.
- **In a recording with no backpack** (every one made before it), the older
  rule holds: a find asked for is worn at once, the one worn before lies down
  where the new one lay, and more most life is felt at once.
- **Stash:** 24 places to keep more finds than the backpack holds. After the
  proof.

**Sets of places.** A run says which places it has: set 0 is the older three
(Blade, Band, Charm) with finds 1 to 12, set 1 these five with all seventeen,
set 2 the same places and finds with what "From set 2" says in the table above,
set 3 the ten places and thirty finds. Every new run uses set 3, and finds 18 to
30 do nothing below it. A recording without the number plays as set 0, and one
with 1 as set 1, as they did when they were made. The third drop's promise stays
with the six finds that change a move.

**What set 2 reads, and when.** A strike's push, stand and width and a dash's
length and wait go by what is worn as they begin: a swap in the middle of one
changes the next. What a sword adds to damage and to the chance of a heavy hit
is read as the strike lands, as in every set. Nothing of set 2 holds with
every find on at once. Only gains are real: how heavy a thing looks never makes
Bob slower, and with nothing on he is at his slowest.

### Limits of an outfit

Held by tests over the outfits with their highest rolls
(`src/rules/gear_tests.blood`):

- the time to fell a bug is never under 65 in 100 of bare's, on the mean of ant,
  wasp and beetle (sword, gloves and two rings);
- he never lasts over 2.0 times as long as bare, counting blows of 6, 8 and 10
  until his life is gone, without healing (armor and helmet);
- the dash wait is never under 18 ticks;
- a sweep is never under 13 ticks.

The best outfit for lasting is Beetle Back 3 with Snail Brow or Heron Brow (2.0).
The best outfit for felling is Whetstone 4, Wasp Hands, Grit Ring and Spark
Ring 6: 68.8 in 100 of bare's time, as that test counts it. Spark Ring 6 with
Splinter Ring is next, at 69.8, the splinter counted as a second hit on the same
bug. The planning trial counted another way and had that pair best, at 67.

**As built (step 11).** The finds are data in `src/rules/finds.blood`, the
drops and the taking in `src/rules/loot.blood`, with their tests in
`loot_tests.blood`. Finds drop in the arena and in dungeons; a champion, the last
of the side room and the last of the hall use their own rows and promises. The counts behind the promises start again when the arena
does. Ink Wake's line is at most 12 at a time; neither it nor the echo sets off
another find.

**As built (worn things felt).** The five rules of set 2 are in
`src/rules/loot.blood` (`sweep_shape`, `sweep_push_of`, `stagger_of`,
`tune_of`), with their tests in `gear_tests.blood`. The world's own numbers are
never written to: `tune_of` gives a changed copy, the running dash keeps its step
and the running sweep its sword, and both are in the fingerprint from set 2 only.
The longer stand and the longer push are the sweep's alone; the flare and Ink
Wake's line are as before. How an outfit looks as it moves is in `docs/look.md`.

A find can drop more than once in one run, as the rules above say: the loot
card's plan asked that the same find never drop twice, and that was not built. A
find taken by a click or by E leaves the others then lying for the same place to
a click or E, so that none of them undoes the choice.
`node tools/check-loot.mjs play` shows it in Chrome.

All names and rules here are our own. That they are not taken from Diablo or
another game was checked from memory only, not by a search.

## The backpack

B opens it and closes it again, and Escape closes it. While it is open no tick
runs: nothing moves and nothing can hurt Bob, and he stands in the fight as he
was when B was pressed, at his normal size. The panel at the right shows him from
the front, dressed, with his ten places in slots round him (helmet, necklace,
charm and a ring on the left, sword, armor, gloves and a ring on the right, belt
and shoes below), a count of the filled places, and a backpack of **12** slots,
six across and two down, with a count such as "Backpack, 7 of 12". Every find
has its own picture. A filled slot has a frame in the rank's colour and the
rank's mark in its corner; an empty worn slot shows faintly what belongs there.

A strip at the bottom describes the chosen find: its mark, name, rank, place and
what it does with its own number. A carried find stands beside the one worn in
its place, as **You gain** and **You lose**; the same find with another number
says how many more or less, or "The same". There is no score and no green or
red. A ring with two other rings worn lists both.

| Press, while it is open | What happens |
|---|---|
| Pointing at a slot | chooses it; a mouse that lies still changes nothing |
| W, A, S, D or the arrows | move to the slot up, left, down or right |
| E, or a click on a carried find | wear it; the one worn takes its slot. A ring goes as "Rings" says |
| X, or the small X in the corner of the chosen slot | drop the chosen one, carried or worn |
| B or Escape | close |

- **A third ring** never replaces one without asking. With two other rings worn,
  wearing it asks "Which ring comes off?": click a ring, or choose with A and D
  and press E. Escape, or a click elsewhere in the panel, keeps both and leaves
  the panel open; B closes it and keeps both; X does nothing meanwhile. A ring
  that is worn already, or with a place free, goes to its place at once.
- After a drop, a chosen backpack slot past the last find moves to the last one,
  so that X pressed again goes on dropping.
- A change shows at once. It is made in the first tick after closing, in the
  order pressed, and is part of the recording; the pause itself is not.
- **Life:** with a backpack, wearing Old Hide raises the most Bob can have and
  gives none. A lamp or falls fill it. Taking it off takes what is above the new
  most.
- **Dropped** finds lie at his feet. The tongue never takes one back; a press or
  E does. A seventh find on the ground removes the oldest of the lowest rank,
  never the one just dropped, and a line names what went, or says how many.
- **Chosen places:** after he wears a carried find, or drops a worn one, the
  tongue leaves what already lies for that place; a press or E takes it.
- **Full:** with 12 carried, a find that needs a place (its place on Bob is taken)
  stays where it lies. Its name says "backpack full" in place of E, and asking for
  it says "Backpack full: press B to make room" (by touch only "Backpack full"). A find for an empty place is
  still taken.
- **The tongue** takes by itself only what is better, as before; the rest waits
  for E or a press.
- **After a fall** he keeps the backpack in a dungeon; the arena starts again
  with it empty.
- Presses made while it is open are only the backpack's. A key still held at
  closing counts again.

### On a phone

By touch, and in a window under 760 wide or 480 high, the backpack is a sheet:
at the bottom upright, the whole width; at the right on its side, 52 in 100 of
it. It holds the ten places (Helmet, Necklace, Charm, Ring, Ring, then Sword,
Armor, Gloves, Belt, Shoes), the twelve slots, a few short words and two large
buttons. There is no second picture of Bob, no words under the places, no count
and no keys: Bob stands above or beside the sheet, in the middle of what it
leaves, and changes as he is dressed.

- A tap chooses a slot and changes nothing. **Wear** puts the chosen find on and
  **Drop** lets it go. Wear reads "Worn" and is off on a worn find; both are off
  on an empty slot.
- The words are the find's mark and name, "▲" what you gain and "▼" what you
  lose. The rank's word is read out and not shown.
- A third ring gives the buttons "Off: name", "Off: name" and a close mark,
  which keeps both rings.
- The cross on the sheet's edge closes it.
- After Wear or Drop, and when the row of buttons changes, the buttons hear
  nothing for a moment, so a double tap acts once. The finger that turns an open
  full panel into the sheet changes nothing either.

## From one dungeon to the next

After the finish, `N` and `R` start the dungeon with a copy of what Bob has.

- **Comes along:** every worn and carried find, with its own number, in the same
  place and the same order. A change made in the backpack a moment before counts.
- **Stays behind:** finds lying on the ground, and a find dropped in the
  backpack. Everything else starts new.
- **Life:** he starts with the most his armor allows.
- **Promises:** each dungeon makes its own ("Finds"). The counting starts at
  nothing, and what he brought counts for none of them, so a promised find may be
  one he already has.
- **Not kept:** a reload or a closed page starts with nothing, and the arena
  starts empty after a fall.

**Later dungeons are easier.** In a trial by numbers with ten places, where
every bug falls and every find is taken (about 174 bugs and 8.3 finds a
dungeon; "lasts" counts blows without healing):

| Start of dungeon | Places | Pearls | All ten | Carried | Backpack full | One ant / wasp / beetle, in 100 of bare | Lasts |
|---|---|---|---|---|---|---|---|
| 2 | 5.7 | 1.0 | 0% | 2.6 | 0% | 96 / 90 / 88 | 1.25 |
| 3 | 8.1 | 1.8 | 11% | 8.2 | 16% | 94 / 87 / 85 | 1.39 |
| 4 | 9.2 | 2.4 | 41% | 11.6 | 84% | 93 / 87 / 84 | 1.48 |
| 6 | 9.8 | 3.4 | 84% | 12.0 | 100% | 92 / 86 / 83 | 1.57 |
| 10 | 10.0 | 4.7 | 99% | 12.0 | 100% | 91 / 85 / 82 | 1.61 |

With five places he lasted 1.2 to 1.3 times as long, so the new places make him
steadier more than quicker. It stays within bounds ("Limits of an outfit").
Accepted: no bug changes. From about the fourth dungeon the backpack is full for
someone who takes everything.

## Falling and coming back

From the fall to control again takes 60 ticks, 1.0 s.

| Ticks after life reaches 0 | What happens |
|---|---|
| 0 to 35 | Bob falls; inputs do nothing |
| 36 | he is at the last lit lamp with full life |
| 36 to 59 | he stands up |
| 60 | full control; a button still held counts at once |

- **Kept:** worn and carried finds, the dungeon and its number, fallen enemies (they stay
  fallen), finds on the ground, the run's clock.
- **Lost:** the tide.
- **Enemies:** at tick 36 every living enemy, awake or not, is put back asleep,
  keeping the damage it took. Each goes to its starting place; if that is within
  12 m of the lamp Bob stands at, it goes to the nearest floor of its own room
  that is at least 12 m from it. That is farther than the 10 m at which a pack
  wakes. Every other room has such floor, and the lamp's own room is empty, since
  a lamp lights only when it is. No new place is made, so making a dungeon is
  never blocked by this.
- **Unharmed** from tick 0 to tick 119: while he falls and stands up, and for 60
  ticks from tick 60. His own sweep or flare, from tick 60 on, ends it early.
- **In the arena** there are no lamps, and the list of what is kept does not hold:
  at tick 36 the arena starts again as new, built by the same function, with the
  same seed, as a first start. Worn finds, finds on the ground and the counts
  behind the promises are gone; only the turned numbers stay.

## What a save holds

The form belongs to the [architecture](architecture.md): our own versioned bytes;
unknown fields are ignored and missing ones get a default.

| Field | Meaning | Default when missing |
|---|---|---|
| version | of the save's form | 1 |
| seed | the run's seed, for fights and finds | 1 |
| dungeon number | where Bob is | 1 |
| hero | most life; later, more heroes | 100 |
| set of places | 0 the older three, 1 and 2 the five, 3 the ten | 0 |
| worn finds | for each place of the set: find number and its roll | nothing worn |
| stash | up to 24 finds, each a number and a roll | empty |
| best time | ticks of the quickest finished dungeon | none |

The proof keeps settings only, apart from the save; no save of a run is written.

## Every rule and its test

| Id | Rule | Test without a picture | Step |
|---|---|---|---|
| F1 | Run speed | replay `fight-run`: a straight run of 3 s in; 9.0 m a second within 1% out, from ticks 60 to 180 | 08 |
| F2 | Click and hold | an order to a spot in; Bob stops within one tick of movement of it; a moved held order changes the target on the next tick | 08 |
| F3 | Dash | Space with the pointer 1 m away in; 7480 covered in 10 ticks out, and a second dash does not start before tick 25; with length 16 and wait 10 it starts at tick 16 | 08 |
| F4 | Too-early press | a dash press 6 ticks before it is ready goes out when ready; 7 ticks before does nothing | 08 |
| F5 | Walls | 5,000 seeded dashes at walls in; Bob never inside a wall, and he slides along | 12 |
| F6 | Sweep pace | replay `fight-swing`: sweep held 5 s in; starts exactly 15 ticks apart, 0.25 s | 09 |
| F7 | One swing, one hit | an enemy standing in the arc for both active ticks in; one hit event out | 09 |
| F8 | Arc and reach | enemies at 99 and 101 degrees and just inside and outside 3430 plus their radius; only the inner ones struck | 09 |
| F9 | Dash cuts | a dash on tick 2 of a sweep and in a flare's wind-up in; no damage, the sweep's wait still spent, flare wait and tide unspent | 09 |
| F10 | Flare and tide | a flare with tide 1000 and with 999; radius 9.3 m and tide 0 for the first, 6.2 m and tide kept for the second | 09 |
| F11 | Damage order | roll 17, added 3, percentages 20 and 15, heavy, armour 4 in; 50 out; an amount under 1 gives 1 | 09 |
| F12 | Order in a tick | a lethal hit on an enemy whose strike lands this tick; Bob unhurt | 09 |
| F13 | Hurt limit | 8 blows in one tick and one on tick 23 and 24; hurt at ticks 0 and 24 only, never in a dash | 09 |
| F14 | Push and stagger | a struck ant and beetle; ant pushed 358 and still for 5 ticks, beetle pushed 40% and not staggered | 09 |
| F15 | Beetle charge | Bob steps aside after the warning starts; the beetle runs the fixed line 7.0 m and misses | 09 |
| F16 | Strike needs reach | Bob leaves reach during an ant's warning; no damage | 09 |
| F17 | Crowd limits | 300 enemies on one spot; at most 8 warning or striking, at most 6 neighbours used, decisions only on their sixth tick | 09 |
| F18 | Clearing a pack | replay `fight-pack`: twelve ants in; from first hit to twelfth fall at most 180 ticks, 3.0 s | 09 |
| F19 | Arena crowd | no input, Bob kept unhurt; at least 100 alive by tick 600, never over 300 | 09 |
| F20 | Loot table | every row of the table, and a champion that falls last in the side room uses the side room's; each adds to 1,000, and 1,000,000 seeded ant falls give each share within a tenth of itself | 11 |
| F21 | Find promises | 1,000 seeded runs; a find by fall 30, a move-changing one by the third drop, one Shell or Pearl per finished dungeon, counts starting again each run | 11 |
| F22 | Taking finds | a higher, equal and lower find at 3.0 m; only the higher is taken without a click; a seventh on the ground removes one | 11 |
| F23 | Finds change moves | each of the twelve worn in turn; the move differs exactly as its sentence says | 11 |
| F24 | A place from its number | numbers 1 to 1,000; end reachable, same number same fingerprint, neighbours differ, 5 to 7 rooms | 12 |
| F25 | Packs in a place | numbers 1 to 1,000; no enemy within 12 m of the start, 100 or more in the hall, at most 300 | 12 |
| F26 | Separate streams | one number with two seeds; same place and packs, different damage rolls and drops; same seed twice, the same | 12 |
| F27 | Coming back | replay `fight-fall`: life to 0 at tick 30 with the button held; Bob first moves again at tick 90, 60 ticks or 1.0 s later, from the lamp | 12 |
| F28 | What a fall keeps | numbers 1 to 1,000, a fall at each lamp; finds and fallen kept, tide 0, every living enemy asleep, 12 m or more from the lamp, in its own room; in the arena nothing worn and the same first pack as at the first start | 12 |
| F29 | Proof keeps settings | a finished run; the only thing written is the settings, and no save of the run | 12 |
| F30 | Turned numbers | a replay with a number turned at tick 300; same fingerprints in tests and browser, and different ones without the turn | 07 |
| F31 | Compared with Diablo 2 | the scripted player on five seeds in; each measure meets its target in the table at the top; he finishes the dungeon, and a player who gives no input dies | 13 |
| F32 | Beetle up close | Bob touching a beetle and standing still; a butt warning, then 10 damage 24 ticks later, also while the charge is resting | 09 |
| F33 | Pack waking | Bob 1 unit beyond 10 m, then at 10 m; asleep and still, then the whole pack awake; a hit on one wakes all | 09 |
| F34 | Champion changes | one champion of each change; life and armour, speed and warnings as written, a burst of 20 after 36 ticks within 2 m and none in a dash (`src/rules/champions_tests.blood`) | 09 |
| F35 | How many champions | 1,000 dungeon numbers; 18 to 22 in 100 packs have one, never more than one (`src/rules/champions_tests.blood`) | 12 |
| F36 | Half speed | left held through a sweep and a flare; 77 a tick for the sweep's first 10 ticks and the flare's 21, else 154 | 09 |
| F37 | Tide speed | tide 500 and 1000; 169 and 184 a tick; after a fall tide 0 and 154 | 09 |
| F38 | Healing | three falls with Bob at 50 life give 53; at full life none is added | 09 |
| F39 | Lamps and finishing | Bob at a lamp with an enemy of its room alive, then none; unlit, then lit and life full; the hall lamp finishes the run | 12 |
| F40 | Unharmed after standing | blows on ticks 20, 40, 119 and 120 after a fall; only the last hurts; after a sweep on tick 70 a blow on tick 71 hurts | 12 |
| F41 | Heavy chance | 100,000 seeded strikes; 15 in 100 heavy within half a point, 25 with a Nicked Edge of 10 | 09 |
| F42 | Bodies and Bob | Bob runs through 20 ants; 154 a tick throughout, and no ant left overlapping him | 09 |
| F43 | Keys move him | each of the eight ways, 152 to 154 a tick; on the next tick after letting go, still (`src/rules/keys_tests.blood`) | keys |
| F44 | Last used steers | a push ends a click's run, an attack and a wanted find; a click takes over from a push (`src/rules/keys_tests.blood`) | keys |
| F45 | 1 and 2 | 1 ends where Shift with the left button ends, 2 where the right button ends; a push goes on while sweeping (`src/web/keys_tests.blood`) | keys |
| F46 | Keys let go | focus lost, a hidden tab, Command, Control or Option: no push and no held key after (`src/web/keys_tests.blood`) | keys |
| F47 | Safe start | numbers 1 to 1,000 start with every enemy asleep 12 m or more off; pushing about within 2 m costs no life (`src/rules/keys_tests.blood`) | keys |
| F48 | Asking for a find | taken at 6 m and not beyond, not through a wall; of two as near the older; none while he is down (`src/rules/loot_tests.blood`) | finds |
| F49 | Asking stops nothing | pushing, striking, flaring, dashing and chasing, Bob's place, goal and target equal those of a run without it (`src/rules/loot_tests.blood`) | finds |
| F50 | The old find stays | it lies where the new one lay, the tongue leaves it, one more press takes it back, and no more than 6 lie (`src/rules/loot_tests.blood`) | finds |
| F51 | Rarer falls less | 1,000 seeded runs of 180 falls give more Pebbles than Shells and more Shells than Pearls (`src/rules/loot_tests.blood`) | finds |
| F52 | Carrying and wearing | wear, swap and both drops, a missing slot and two changes in one tick; worn, carried and lying stay the same finds (`src/rules/bag_tests.blood`) | bag |
| F53 | No room | twelve carried: a find that needs a place stays and asking says so; one for an empty place is taken (`src/rules/bag_tests.blood`) | bag |
| F54 | No free life | Old Hide swapped ten times gives none (`src/rules/bag_tests.blood`) | bag |
| F55 | Open, no time passes | 300 pictures open are no tick; keys held count again, presses are forgotten (`src/web/bag_tests.blood`) | bag |
| F56 | Changes are recorded | a golden run with wear, swap, drop and a full backpack (`replays/loot-4.json`) | bag |
| F57 | Five places | each find has one place, the older set stays as it was, a find the set does not hold never drops (`src/rules/gear_tests.blood`) | gear |
| F58 | The new finds | Beetle Back, Ebb Mail, Reed Wraps, Stone Fists and Wasp Hands do what the table says and no more (`src/rules/gear_tests.blood`) | gear |
| F59 | Sets in recordings | a golden run with swaps and five places (`replays/loot-5.json`); a set these rules do not know is refused (`src/rules/gear_tests.blood`) | gear |
| F60 | No outfit is slower | bare, each find alone and four full outfits meet the targets and run and strike no slower than bare (`bash tools/pace.sh --outfits`) | gear |
| F61 | What is worn is felt | each rule of set 2 exactly, and none of it in sets 0 and 1; a swap in a dash and in a strike; a golden run (`replays/loot-6.json`, `src/rules/gear_tests.blood`) | felt |
| F62 | No outfit dashes less or later | dash length and the time between dashes in no outfit worse than bare (`bash tools/pace.sh --outfits`) | felt |
| F63 | What comes along | every worn and carried find in its place and order with its number, nothing on the ground, full life; with nothing brought, a bare start (`src/rules/bag_tests.blood`, `src/web/bag_tests.blood`) | brought |
| F64 | Promises are each dungeon's own | 200 seeds with a Pearl in every place: the same falls drop the same finds as in a bare start, and each promise holds (`src/rules/bag_tests.blood`) | brought |
| F65 | A recording says what he had | finds no run can begin with are refused; a golden run that begins with six (`replays/loot-7.json`, `src/rules/bag_tests.blood`) | brought |
| F66 | Ten places | sets 0 to 2 keep their places, finds and drops; set 3 has ten places, ten finds of each rank, every one drops and each new one does what its line says (`src/rules/gear_tests.blood`) | ten |
| F67 | Two rings | a first, second and third ring, never the same one twice, orders 4 and 5, one free ring place with a full backpack; a golden run (`replays/loot-8.json`, `src/rules/gear_tests.blood`) | ten |
| F68 | Limits of an outfit | the four limits under "Limits of an outfit" (`src/rules/gear_tests.blood`) | ten |

## Numbers to turn while playing

Each turn is an input to a tick, recorded with the other inputs, so a replay stays
exact. A turned run speed or pack size can break a factor above; the four
measuring recordings always use the start values.

| Number | Start | Lowest | Highest | Changes at once |
|---|---|---|---|---|
| Run speed (metres a second) | 9.0 | 5.0 | 14.0 | yes |
| Dash length (ticks) | 10 | 6 | 16 | at the next dash |
| Dash wait (ticks) | 25 | 10 | 90 | at the next dash |
| Sweep wait (ticks) | 15 | 13 | 40 | at the next sweep |
| Sweep reach (metres) | 3.35 | 1.5 | 6.0 | at the next sweep |
| Flare radius (metres) | 6.2 | 3.0 | 10.0 | at the next flare |
| Enemy speed (percent) | 100 | 50 | 150 | yes |
| Pack size, usual (enemies) | 10 | 5 | 15 | for the next dungeon or arena pack |
| Enemy life (percent) | 100 | 50 | 300 | for enemies made afterwards |
| Hold on a heavy hit (milliseconds) | 40 | 0 | 50 | yes |

A turned number is recorded as a whole number. Run speed is recorded in 1/1024 m
a tick (9.0 m/s is 154, 5.0 is 85, 14.0 is 239); reach and radius in 1/1024 m
(3.35 m is 3430, 6.2 m is 6349); lengths and waits in ticks; percents, enemies
and milliseconds as they stand. The drawing and app part converts to the nearest
whole number, and the rules clamp it between lowest and highest.

The hold only delays ticks in real time and never changes what a tick computes.
A pack's size is drawn from the usual size minus 5 to plus 5, kept within 5 to 15.

## In the proof, and after it

**In the proof:**

- click or hold to move, W, A, S and D, the dash, the sweep and the flare, and
  four short lines on a first run;
- ants and beetles, then wasps; packs; champions;
- one dungeon by number, with lamps and walls;
- finds of three ranks, twelve of them;
- a quick return after a fall;
- settings kept, and the numbers above turned while playing.

**After the proof:**

- the heron and other bosses;
- the stash;
- saves between sessions;
- a controller;
- more heroes;
- a town.

## Every question answered

| No | Question | Section |
|---|---|---|
| 1 | What does much faster than Diablo 2 mean? (also "How each figure was found") | Faster than Diablo 2, in numbers |
| 2 | How is Bob controlled? | Steering |
| 3 | Skills as data, how damage is worked out and how a hit is told? (also "Hits and damage") | Skills |
| 4 | Which enemies, and how do they behave? | Enemies |
| 5 | How does one number give a dungeon? | The dungeon |
| 6 | What is found, and where is it kept? | Finds |
| 7 | What does a save hold? | What a save holds |
| 8 | Which tests need no picture, and which numbers can be turned? (also "Numbers to turn while playing") | Every rule and its test |

## Decisions and wishes

Decisions made without the person, each cheap to change:

- Diablo 2's run speed is taken as 6 yards a second, not maxroll's 9.
- Body height of a Diablo 2 character: an estimate of 1.6 m.
- Back in play in 1.0 s, not 2 s: the worked-out Diablo 2 figure is 2.22 s, so
  2 s would be hardly faster. The look's fall (0.60 s) and stand-up (0.60 s,
  input cuts its last third) give exactly 60 ticks.
- A great hall of 2 x 2 cells, so that 100 enemies fit in one room of a place
  that is otherwise small.
- Life comes back 1 for each fall and in full at a lamp.
- A better find is taken without a click; another of the same rank needs one.
- A wasp's life 40 and speed 5.0 m/s; beetle radius 0.50 m.
- Champion changes, find names, loot shares and what each promise forces.
- Fights and finds differ from run to run; a dungeon number fixes only the place
  and packs.
- A beetle butts up close. Enemy bodies never block Bob. A lamp stands in the
  middle of its room, and enemies are put back at least 12 m from it.

Wishes for other documents and later steps (nothing there was changed here):

- The look: run speed is 9.0 m a second, not 7.4, so the warning from the path
  ahead is about 1.3 s up the picture, 1.2 s sideways and 0.8 s down it. Check in
  play; pulling the camera back is one number. Dash 10 ticks, sweep wait 15, dash
  wait 25, the warning times and three ranks are confirmed.
- The look: the beetle's butt needs a warning of its own, such as a short dip of
  the horn and a ring on the ground.
- Step 07: recordings need the keys for the scene, the seed and turned numbers.
- The architecture: if the dungeon feels cramped in play, a square larger than
  40 m.
- Step 09: keeping apart from at most 6 neighbours changes the fingerprints of the
  recordings, which is a stated reason to rewrite their answers.
