# Look: how Bob: Total Debug appears and sounds

Written 28 December 2026. The picture and the sound are built from this file. [`architecture.md`](architecture.md) wins where the two differ. The
fight document (`docs/fight.md`, not written yet when this was) decides when
something happens and how long it lasts; this file decides how it appears inside
that time. A number here is a starting value, turned by playing. A number marked
`target` has not been measured. Desktop Chrome first, and phones by touch ("On a
phone").

## The look in one paragraph

A moving print in ink. Each dungeon level has one main colour of its own, sand,
cold blue or dark red, in its ground, walls and light. The ground near Bob is
pale and it darkens with distance into the level's ink through pen hatching.
Ants, wasps and beetles are black in every level, with a thin paper edge and
white eyes. In the middle stands Bob, a green pixel frog with a sword, the one
green thing on the picture. There is very little glow, kills leave ink splashes
that soon fade, and the sound is made by our own code.
Fast to read comes before pretty: where the two disagree, you must still find
Bob, the danger and the finds.

## Camera and size

| Option | What you see | What it costs |
|---|---|---|
| Fixed slanted view | the ground at a slant from one side that never changes; directions are learned once | what stands behind a tall thing is hidden |
| A view that turns | the player or the game swings the view round walls | click places move under the finger, and Bob's flat pixels need more than a front and a back |
| A closer view | Bob about a third larger on the picture, his pixels clear | a quarter less path ahead, and bugs arrive with less warning |

**Chosen:** the fixed slanted view, which never turns and leads a little toward where Bob moves.

| Camera number | Value |
|---|---|
| Distance from the point it looks at | 24 m |
| Tilt down | 0.90 radians |
| Fixed turn about the upright axis | 0.70 radians, set once and never changed in play |
| Field of view, top to bottom | 0.50 radians |
| Point it looks at | 0.75 m above Bob's place, moved toward where he runs |
| Lead at full run speed | 1.2 m net and steady, so Bob sits that far behind the middle |
| Lag | smoothed over about 0.2 s; the point aimed at is set a further speed × 0.2 s ahead to cancel the trail (2.7 m ahead in all at 7.4 m a second); standing still, Bob is in the middle |

The camera follows Bob's place on the ground, never the height of his hop. The
same camera turns a pointer position into a place on the ground, so a click lands
where it is seen.

Sizes, as a share of the picture's height, from the numbers above:

| Who | Size in the world | Share of the picture's height |
|---|---|---|
| Bob, feet to eye tops | 1.5 m high (0.15 m a pixel), about 2.25 m across with his arms; collision radius 0.42 m | about 12% |
| Ant | about 1.1 m long, 0.55 m high | 7 to 10% |
| Wasp | about 1.1 m long, flying about 1 m up | 7 to 10%, plus its shadow below |
| Beetle | about 1.3 m long, 0.9 m high, 1.0 m wide | 11 to 13% |

Bob's picture is 1.2 times the basic body. It leans back toward the camera, so
his pixels read square and not squashed. His picture is wider than the circle
the rules give him; the rules' circle is what counts.

- The pale ground around Bob is fully pale out to 7 m from him and has faded to
  ink by 14 m. That is wider than the sweep's reach of 3.35 m and the flare's
  6.2 m.
- At full run speed on a 16 to 10 picture, the path visible ahead of Bob is about
  12 m running up the picture, 11 m running sideways and 7 m running down it. At
  the sketch's 7.4 m a second (the fight document decides) that is 1.6 s, 1.5 s
  and 1.0 s of warning.
- A wider window shows more at the sides. The height shown stays the same.

A picture narrower than 11 m at Bob's distance, as a phone held upright, opens
the field of view until 11 m fit from side to side. A picture at least as wide as
high is not changed.

### On a phone

By touch the buttons stand in the thumbs' corners, words on dark rounded plates
with a pale edge: Strike 84 px at the bottom right, Dash and Flare 60 px beside
and above it (Flare dim until ready), Backpack 48 px high at the top right with
Take and the find's name beside it, Next dungeon and Again 52 px high under the
closing words. The stick is a pale ring 112 px across with a knob, where the left
thumb lands. Life and tide move to the top left, in squares of 8 px, life in rows
of 15 with the tide under them; the Flare button stands in for the diamond. No
word on the screen names a key. The open backpack is a sheet ("The backpack's
sheet" below), and its closing cross takes the Backpack button's work. The sound starts as the first finger lifts, which is when Chrome allows it.

The camera does not pull back in the proof. That comes with bosses, later; the
distance is one number, so it must stay a number that can change while playing.

### Champions

A champion (`docs/fight.md`, "Enemies") is its kind drawn 1.25 times as large,
with a shape on its back that says what it does. Size and shape alone tell it
from a common bug and the three from each other: ink and paper only, no colour
and no glow. The shape rises, lunges, warns and flashes with its bug, and a
fallen champion keeps its size and its shape while it tumbles.

| Champion | On its back | How high: ant, beetle, wasp |
|---|---|---|
| Hard shell | a second shell, a dome 1.0 m long and 0.9 m wide with two pale bands | 0.30 m, 0.86 m, 0.10 m above its own height |
| Quick | two long blades from the shoulders, swept back, up and apart, each with a pale upper edge | the same |
| Bursting | a ball with eight spikes, their tips pale | the same |

Where a Bursting one falls, its mark lies until it bursts: a ring at exactly
2.0 m, a second that grows from the middle and meets it at the burst, and eight
spikes across the outer one, so that no other ring looks like it. There is no
filled disc, so that black bugs stay readable on it. No splash covers it.

## Staying readable in a crowd

What must stand out, strongest first. In black ink this is contrast against the
ground, not brightness alone.

1. **Bob.** Green, with an outline that is never covered.
2. **Danger about to strike.** A changed shape and a flash of paper on its edge,
   plus a mark on the ground.
3. **Finds.** Their own outline, a light column and a ground mark.
4. **Enemies.** Black bodies, a thin paper edge, white eyes.
5. **Ground.** Pale paper near Bob, hatched and then ink farther out.

The colours are named by role. Paper, ink, hatching (ink lines on paper) and
white (what glows) live in the one palette file, `src/web/palette.blood`, and
with them one named set of colours for each level. Bob's
greens (body, belly, cheeks, eyes), his pupils and his tongue come from his own
pictures (architecture rule R14). How they must relate, worked out from the
colour values as a contrast ratio (lighter brightness plus 0.05 over darker plus
0.05):

| Pair | Relation |
|---|---|
| Paper near Bob against ink | at least 8 to 1 |
| Bob's body green against paper, and against ink | at least 3 to 1 each |
| A bug's ink body against the paper ground | at least 8 to 1 |
| A bug's paper edge against ink | at least 8 to 1, so black bugs stay visible on black ground |
| White (the bugs' eyes, lights) | above paper, as are a level's own small lights |

Rules:

- **Green is Bob's alone.** Nothing else uses it. His pink tongue, only while it
  is out, the three ranks of finds and the level's one main colour are the only
  other colours. A find drawn in ink in the backpack is the exception: it may
  have the quiet colours of what it is made of, leather, steel, bone and straw
  (the `MATTER_*` set in `src/web/palette.blood`), never green.
- **An enemy about to strike** shows it by shape and by light, never by colour
  alone: it takes its warning pose, its paper edge widens and flashes white, and
  a mark appears on the ground (a ring, or a wedge along a charge).
- **A find's rank is told by colour, by shape and by word.** Finds have three
  colours of their own, never green, and never the only sign:
  without colour the three still differ. The names and contents are the fight
  document's.

| Rank | Colour (red, green, blue) | Contrast to paper, to ink | Outline | Light column | Mark on the ground | Mark before the words |
|---|---|---|---|---|---|---|
| Pebble, the lowest | slate blue: 91, 120, 150 | 3.5, 4.3 | a small diamond | 1 m | one ring | an open diamond |
| Shell, the middle | amber: 184, 96, 10 | 3.4, 4.5 | a tall diamond with a crossbar | 2.5 m | two rings | a diamond with a core |
| Pearl, the highest | violet: 138, 79, 216 | 3.8, 4.0 | a star with four points | 5 m | two rings and four spikes | a four-pointed star |

  The outline is filled flat with the colour and keeps its ink edge; the rings and
  spikes on the ground take it too; nothing of it glows. The light column is
  drawn as a shape of its own, stays white, and every find shows it. Only the
  light it casts on things around counts against the 16 small lights. Words stay
  pale on dark, with a bar in the rank's colour and its mark before them. The
  colours are set in `src/web/palette.blood`; `web/page.css` mirrors them.
  A name shows when Bob is within 6 m, for no more than two finds; the one E
  would take is always one of them, with a framed E before it.
- **The backpack panel** stands at the right, a dark plate with pale words, 400
  by 616 units of one scale: at most 36 in 100 of the picture's width, never
  scrolling. His picture and every filled slot lie on pale paper, because dark
  finds would vanish on a dark plate; empty slots are dark with a broken line.
  A filled slot has a frame in the rank's colour and the rank's mark in the
  corner, and the rank's word stands in the details, so the three ranks are told
  apart without colour. Nothing in it takes focus. The chosen filled slot has a
  dark square with an X in its top left corner, 17 units and never under 14 px,
  which drops; a click anywhere else on the slot wears. By touch, as in the
  sheet, it is hidden.
- **The frames** say the rank by shape: Pebble one line 2.6 units wide; Shell
  the same and a second line 0.7 wide, 1 inside it; Pearl both lines and pointed
  corners 9 long at the three corners without the mark (7 where a slot of the
  sheet is 44 high). Every find has its rank's frame, drawn or not. They lie
  inside the slot; the rings of the chosen slot and of a question stay outside.
- **The backpack's sheet** (by touch, or a window under 760 wide or 480 high)
  is the same dark plate with the same pictures, without words under them: at
  the bottom upright, about 430 px high; at the right on its side, 52 in 100 of
  the width. Places 5 across and 2 down, slots 6 and 2; upright the slots are 50
  px or more, on its side every slot and button 44 px or more. Wear is pale and
  takes two thirds, Drop a third. A 44 px cross closes it, on the top edge
  upright, inside at the top right on its side. Nothing scrolls.
- **The pictures** of the finds and of dressed Bob come from one source
  (`src/web/pictures.blood`), made from the drawings Bob is made of: swords from
  their rows with a grip, leaning 36 degrees; armor, gloves, shoes, helmets and
  belts from the pieces he wears (one glove and one shoe of the pair, large;
  armor and belts stretched upward); charms, necklaces and rings from small
  drawings of our own (`small_rows` in `src/web/gear.blood`). Each part has an
  ink edge, since paper on paper vanishes. The four charms differ in the panel
  only; on Bob a charm stays one framed stone. Rings show in the panel only.
- **Finds drawn in ink** ("Forged and inked", chosen on 30 December 2026). In
  the slots a find is no longer drawn in Bob's pixels but as the thing itself:
  shaped, lit and then drawn in ink, on pale paper that darkens to the edge,
  whole in its slot with 9 in 100 free on each side. Ten are so: Whetstone, Reed
  Wraps, Reed Cord, Snail Brow, Beetle Back, Snap Belt, Spark Ring, Twin Cut,
  Heron Brow and Ink Wake. The other twenty, and the faint pictures in empty
  worn slots, keep the old drawings until the next card. Stones, shells, feathers
  and claws are in the rank's colour. The ink: an outline 0.018 of the side
  wide, a line where depth jumps or the material changes, brightness pressed to
  steps and slanted pen lines in the dark. The game makes each picture itself,
  256 by 256, on the processor (`src/web/forge.blood`, `items.blood`,
  `solids.blood`), a slice after each picture of play: a quarter of the gap, 2 to
  4 ms, 8 ms with the backpack open. Until one is ready, the old one stands.
- **Ink splashes fade** out within 4 s, so the ground around Bob stays pale.
- **Above 100 enemies on the picture,** effects thin out first, in the
  architecture's order: marks and sparks (splashes included), then small lights,
  then glow, then the level's shadow. Enemies, warnings, finds and Bob never give
  way.

**Bob's legs in a crowd.** Chosen from the three ways: a pale ring of ground
stays under him, and his outline is drawn through whatever stands between him and
the camera, feet and sword included. His whole outline therefore stays readable
with bugs in front of him. The bugs keep their solid bodies: turning them into
thin outlines was turned down, because a see-through bug reads as harmless. The
ring is bare paper 1.2 m across with no splashes and no hatching. All of this is
drawing only; the rules of the crowd do not change.

**Walls never cover a fight.** Bob, his sword, his sweep and its trailing shapes
are always drawn over walls and lamps. A wall is where he fights, and his picture
leans back into the wall behind him, so he counts as nearer to the eye than he is
and does not move on the screen. What is within 4 m of him counts the same, so
bugs, finds, sparks, warnings and flying bodies beside him are seen and still
cover each other and him in their right order: 4 m is his sweep's 3.35 m and a
body. From 4 m it fades, and from 5 m walls hide bugs as before. A beetle's charge
warns from up to 9 m, so each part of its line counts by where that part lies.
Splashes and a wasp's dark spot lie on the ground and walls cover them, since ink
running up a wall would look wrong. A lit lamp is 6 m high and is seen over walls
without this. Walls still sink before him, to keep the ground there readable.

## Light and mood

- **Light becomes paper, hatching or solid ink.** Full light is bare paper, less
  light is pen lines, then crossed lines, then ink.
- **One light from the side,** a fixed way in each level, casts real shadows,
  hatched like any other dark. A white lamp near Bob shades him and the bugs.
- **Bugs' cast shadows fade as a crowd gathers near Bob:** whole with up to 8
  bugs within 6 m of him, then weaker, and from 30 bugs on only 0.15 of their
  weight, so that a crowd does not darken the floor it stands on.
- **The floor near Bob never goes near black,** in shadow, at a wall's foot or
  under the pen: within 6 m of him it stands at least 3 to 1 against ink, so a
  warning's ring or wedge shows on it (fading out by 8 m).
- **While the Mac asks for calm,** no lamp flickers and no specks float.
- **Dark spots** lie under bodies, and under a wasp in the air, so you see where
  it is over the ground.
- **A fade to the level's darkest ink** by distance.
- **Kills are ink splashes** on the ground.
- **Small lights** have the level's colour: lit lamps, and what a level itself
  has. Those that never move are worked out once, when the dungeon starts.
- **Very little glow,** only above paper, worked out at half and quarter size.
- **Hatching is fixed to the ground and to the bodies,** never to the window, so
  it does not flicker when the picture moves. A calmer setting is planned for
  tired eyes: less contrast between ink and paper, wider and softer lines.
- **One main colour for each level, never green.** Its ground, walls and light
  share it, so no level is many-coloured. This replaced the grey world on 30
  December 2026, by the person's choice.

**How Bob's colour reaches the screen.** The final pass reads three amounts, one
each for red, green and blue. A level writes the amounts that give its colours;
the arena, the bugs and the marks write the same number three times. A find's
inside and mark write the colour of its rank. Bob, his tongue and what he wears write, for each
channel, the amount that gives their own colour (worn pieces in ink, two greys,
steel, and their find's rank colour): from 0 (ink) to 1 (paper), and from 1 to 2 for the
part above paper, which the final pass mixes toward white. Two of his colours
need that part: the green of his eyes (0.93 against paper's 0.88) and the red of
his tongue (0.91). So that they do not glow, the glow's first pass keeps only what
the smallest of the three channels has above 1. The world's grey glow passes
whole. A level says its glow in the fourth number of a pixel. Each colour of Bob's has at least one channel at or below paper, so
none glows. This needs no drawing target of its own and keeps smooth edges.

## What each part costs

The graphics chip has 6.5 ms for one picture (`architecture.md`, "The game loop
and the time budget"). This divides it. Step 03 drew bodies, ground, one light,
glow and the final picture together and finished 170 to 381 whole pictures a
second at 3,200 by 2,000 pixels. The time of a whole picture is measured (below);
the share of each part is not, so every number in this table is a target.

`First to go` is the order of cutting when it gets slow: 1 goes first.

| Part | Milliseconds | How known | First to go |
|---|---|---|---|
| Bodies, Bob's outline through them included | 2.2 | target, measured in step 10; drawn by step 03, time not read | never: enemies and Bob do not give way |
| Walls and floor of a level | 1.0 | target; whole pictures measured, hidden (`context.md`) | 7: no hatching on the far ground |
| Level shadow | 1.0 | target; whole pictures measured, hidden | 4: bugs get dark spots only, then the shadow is half as wide |
| Small lights | 0.1 | target; those that never move are worked out once | never |
| Mist and floating specks | 0.1 | target | 1, with the marks |
| Drawn edges | 0.2 | target | 5 |
| Marks and sparks | 0.5 | target, measured in step 10 | 1: fewer marks |
| Glow | 0.4 | target, measured in step 10; drawn by step 03, time not read | 3: off |
| Final colours (paper, hatching and ink, smooth edges) | 0.5 | target, measured in step 10; drawn by step 03, time not read | never |
| On-picture text | 0.2 | target, measured in step 10 | 6: damage numbers off, find names stay |

The sum is 6.2 ms, which leaves 0.3 ms spare.

### Measured: the room left

`node tools/chip-time.mjs`, 31 December 2026, commit `580c1d7`, Apple M5 Max,
mains power, 3,200 by 2,000 pixels, hidden, load 20 at the start and 32 at the
end (other programs busy). One picture of the whole game, the middle of three
runs:

| Scene | Bugs in view | Milliseconds a picture |
|---|---|---|
| Arena | 275 | 0.95 |
| Old Cellars | 202 | 5.06 |
| Drowned Roots | 202 | 5.10 |
| Burning Comb, the chip busy (quietest tenth 3.38) | 202 | 4.08 |

The glow's cost does not show: the Roots without it took 5.16 ms (the chip busy,
quietest tenth 4.89), no less than with it. Beside the slowest look 1.4 ms of the
6.5 are left, but the chip was busy with other work in part of the run, so what
fits is not settled. The finds on the floor need 0.2 ms, the first three monsters
0.1 more and the other three 0.1 more.

| What | Fits |
|---|---|
| Finds on the floor | not settled |
| New monsters, first three | not settled |
| New monsters, other three | not settled |

The monsters' figures are sketch figures, without shots and rings. Each later
card that draws more runs `node tools/chip-time.mjs` again, on a quiet Mac, and
writes its answer here. The chip's own clock is not used: on this Mac it counts
overlapping work.

Bob's green outline draws him nine times more. Run again with it on 31 December
2026 (same Mac, the chip busy with other work for most of the run, load 8 to 13
at the end): arena 1.40, Cellars 3.57, Roots 7.08 and Comb 1.79 ms a picture.
Under such a load the figures say nothing about the outline, and what fits stays
not settled. By turns with `7d4f8cd`, the version just before it, three times
each in the full great hall, hidden (`node tools/check-dungeon.mjs smooth`), the
two could not be told apart: pictures finished a second in the Roots 224, 195
and 103 before and 244, 118 and 104 with it, in the Comb 315, 274 and 118 before
and 301, 130 and 147 with it. Both missed the 99% within 18 ms in some runs.

## Bodies and places

Four ways to get a body. Licences and prices were read on 28 December 2026 from
the maker's own pages, for reading only; nothing was downloaded, installed or
signed up for. Quality and speed are our judgement, not measured, except for our
own ant.

| Way | Example | Licence | Price | Quality | A crowd of them | Verdict |
|---|---|---|---|---|---|---|
| Free libraries | [Kenney](https://kenney.nl/support), [Quaternius](https://quaternius.com/faq.html) | Kenney: CC0 on its asset pages. Quaternius: CC0 or its own QAL, which forbids reselling | free | tidy, general purpose; an ink-drawn insect is unlikely to be there | needs a model reader and moving skeletons that Blood lacks; cost not checked | turned down |
| Paid libraries | [CGTrader](https://www.cgtrader.com/pages/terms-and-conditions), [Synty](https://syntystore.com/pages/end-user-licence-agreement) | each seller's own terms, royalty free where none are given; Synty's own one-time licence | CGTrader: a subscription from 9.99 US dollars a month for 25 models. Synty: not checked, its shop page did not open | high detail, made for shaded colour, not for ink | heavier bodies that need cutting down first; the same reader and skeletons | turned down |
| Generated models | [Meshy](https://help.meshy.ai/en/articles/9992001-can-i-use-my-generated-assets-for-commercial-projects), [its credit costs](https://docs.meshy.ai/en/pricing) | free plan: CC BY 4.0 with credit to Meshy; paid plans: private ownership | free plan with 100 credits a month; paid plan prices not checked | uneven; legs and wings need cleaning by hand | needs thinning, a reader and skeletons | turned down |
| Our own code | simple shapes built in Blood (`src/web/shapes.blood`) | our own; Blood is MIT | nothing | plain, but drawn for ink and readable small | measured: 300 ants of 264 triangles at 120 pictures a second | taken |

**Chosen:** our own code: bodies built from simple shapes in Blood, one shared shape for each kind drawn many times in one order, with few parts moved by a small number of values.

The values for one body are its place, its facing, its step in the move, its
pose and its flash. Real insects come first; joke bugs are not in the proof.

| Kind | Silhouette in one sentence | Parts | Triangles at most | Told apart by outline | Told apart by movement |
|---|---|---|---|---|---|
| Ant | three beads in a row on six thin bent legs, with two feelers | 11 | 300 | narrow, pinched twice, legs spread wide | a swarm that darts and stops |
| Wasp | a pointed striped tail with a sting, a round head and four pale wings held wide | 8 | 400 | wings make it wider than long, and it floats above its shadow | flies above the rest and swings from side to side; the wings never rest |
| Beetle | a broad domed shell with spots and one upward horn at the front | 9 | 600 | a solid mass, wider than an ant is across its spread legs (1.0 m against 0.8 m) and about three times as wide as its body, with a horn | heavy and slow; lowers its horn, then charges in a straight line |

If time runs short, the wasps are dropped first.

Places and things:

| Thing | Silhouette | Parts | Triangles at most |
|---|---|---|---|
| Stone | a low cluster of rough lumps (the arena's posts). In the Old Cellars, a tile of wall that stands alone is a round pillar on two square foot stones with two more on top; about one in three is broken off low and narrows. In the Drowned Roots it is three pointed stones, the tallest 1.7 m, standing in the rock. In the Burning Comb it is three wax columns of different heights, 0.7 to 1.6 m, which cover the low dark block under them; the block shows only in the thin gaps between them | 1 pillar of 5 to 7 pieces | about 250 a pillar |
| Wall | a row of rough blocks 1.4 m high, a little lower than Bob, with an ink gap between them. In the Old Cellars: three rows of separate laid stones over a lower core, worn cap stones on top (one in ten missing, some fallen), dark cloth banners with two pale stripes on long walls, and barrels, jars, rubble and candles along the foot, which Bob walks through; the floor is uneven cracked flagstones with dirt by the walls and barred window light away from him. In the Drowned Roots: rounded rock that rises in ledges to about 1.6 m, with no straight line, drawn from a picture of heights worked out once for a dungeon (8 spots a metre); roots as thick as an arm over the ledges and out on the floor, and mushrooms (most glow and light the floor), reeds and pebbles at the foot, which Bob walks through; the floor is packed mud with fine height lines and still pools along some walls. Water is at most 0.2 strong within 2.5 m of Bob, so he never stands dark on dark, and a low mist lies only from 3.6 m away, never over a bug (both stand still when the Mac asks for calm). Feet may dip into rock: it slopes up to 0.6 m out at floor height. In the Burning Comb: six-sided wax columns of 0.37 m radius on one grid, 0.65 to about 2 m high in steps of 0.13 m, rising away from the floor, over a low dark core; a column stands where its middle is 0.15 m inside a wall, so its corner is at most 0.18 m out. Within 1.1 m of the floor 42% are open cells, some with eggs and 16% glowing and lighting the floor, and thin spikes stand on some; eggs, wax run down the wall and small stumps lie at the foot, which Bob walks through. The floor is worn comb, pale and nearly plain where one walks; within 0.9 m of a wall some cells are dark or glow and thin cracks (0.03 m) burn, never within 1.0 m of a lamp, the start or the finish, and never in a ring or a long straight line, which are the warnings' shapes. Within 2.5 m of Bob that glow falls to a third; the cells' pulse and the embers stop when the Mac asks for calm. Picture only: nothing hot hurts | 1 block, repeated; the Cellars about 2,300 pieces of 6 shapes; the Roots about 3,000 to 4,000 pieces of 4 shapes; the Comb about 3,600 pieces of 4 shapes | 60 a block; a barrel or jar about 110 |
| Lamp (the place to stand up again) | a bent post with a hanging white light | 4 | 200 |
| Finds | the three outlines in the table above | 2 | 40 |

There is no boss body in this goal. A body several times Bob's height fits the
camera: one 6 m tall standing near the middle takes about a third of the
picture's height.

### Bob

Bob is the one body not chosen from the four ways: his own pixels, on a grid 15
wide and 16 high, given a little depth so that light and shadow can work on them.

**From behind.** He turns to where he runs. Running toward the top of the
picture he shows his back; running toward the bottom he shows his face, turned
at most a quarter toward where he goes; a small margin keeps him from flickering
between the two when he runs sideways. Standing still he turns his face to the
player. The back is drawn by us in his own grid: the same outline, no face, a
line down his back, and the sword over the shoulder. As a starting drawing,
where `g` is body green, `s` is cheek green used for the back line, `P` is paper,
`K` is ink and `.` is empty:

```
     front                 back
..............P       .............P.
..............P       ............KPK
..............P       ...........KPK.
..............P       ..........KPK..
..............P       .........KPK...
..ggggg..gggggP       ..ggggg.KPKggg.
.geeeegggeeeegP       .ggggggKPKgggg.
.geeKKgggKKeegP       .gggggKPKggggg.
.geeKKgggKKeegK       .ggggKPKgggggg.
ggggbbbbbbbgggg       gggPKPKsggggggg
ggsgbbbbbbbgsgg       ggKKgggsggggggg
..ggbbbbbbbgg..       ..gggggsggggg..
..ggggggggggg..       ..gggggsggggg..
...g.g...g.g...       ...g.g...g.g...
...g.g...g.g...       ...g.g...g.g...
...............       ...............
```

In the front picture `b` is belly, `e` eye and `s` cheek. The grid shows the
idea; the step that builds it may move single pixels.

**Less of a sticker.** The same light, hatching, shadow and ink outline as
everything else run over him. His greens stay clear: shading, hatch lines included, never takes a
green below 0.75 of its own luminance (the brightness the contrast ratios
measure), and hatching lines do not cross his eyes. At that floor his body green
still stands 3.2 to 1 against ink and 4.8 to 1 against paper. The
bugs' lines are as thick as his ink outline, about a third of one of his pixels.

Built so: he turns at most 45 degrees toward where he goes, changes side only
when at least a fifth of his way leads up or down the picture, and leans back
0.6 radians. A new way swings him round, covering 0.42 of what is left each tick
and never more than 57 degrees, so that he is round in about a tenth of a second.

**His sword** is drawn by us, in paper, ink and grey: beside him or over the shoulder
at rest, and otherwise in his hand: trailing past his side while he moves, and
in an attack's movement, from which it swings back to where the next movement
wants it. From behind it stays over his shoulder. It is one sword, so it goes
from each place to the next without a jump. In the hand it is a blade of its own, with his green outline round it
and two thin streaks behind it (no streaks when the Mac asks for less
motion). Its length is the sword's own, 1.35 to 2.1 m, and it ends within 2.4 m
of him, within 3.1 m for Long Reed; the arc on the ground, not the blade, tells
the reach.

### What he wears

Each find he puts on shows on him at once, in the game and on his picture in the
backpack's panel, standing, running, dashing and striking. His body is always bare Bob.
The swords are our own drawings in his grid (`src/web/gear.blood`); helmet, armor,
necklace, belt, gloves, shoes and the charm are things of their own laid over him
(`src/web/wear.blood`), so that they stand out from him and lean, squash, fold and
turn with him. They are paper, ink, two greys (0.30 and 0.62) and the colour of
the find's rank, never green. Rings do not show on him: one would be smaller than
a single pixel of his and would lie under most gloves. They show in their slots.

| Place | What is seen |
|---|---|
| Sword | its own blade in his hand, at rest and over the shoulder: Whetstone broad with a grey ridge, Nicked Edge notched, Twin Cut two thin blades, Long Reed long with joints |
| Old Hide | an open hide coat: two flaps with his belly green between them, a thick belt with the coloured buckle, a pad on each shoulder; closed with a seam from behind |
| Beetle Back | a breastplate with a pale rim and rivets, domed shoulder plates past his arms, the coloured core on it; from behind two wing cases in two heights with the seam between |
| Ebb Mail | a shirt of links with short sleeves and a coloured clasp, the hem in two separate tabs with green between |
| Reed Wraps | two bands round each wrist and one loose end |
| Stone Fists | heavy blocks clearly larger than his hands, the coloured mark on the knuckle |
| Wasp Hands | a flared cuff, one stripe, a coloured sting pointing down |
| Reed Cord | a sole wider than his foot and one strap over it |
| Spring Leg | a coloured boot top, a pale coil, a dark sole |
| Ink Wake | a dark boot with a pale top and a coloured toe that sticks out |
| Acorn Cap | a cap with its stem, two dark spots and a coloured band on the brim |
| Snail Brow | a dark brow with cheek guards beside his eyes and the coloured shell on top |
| Heron Brow | a pale brim and a crest of three feathers, the middle one coloured |
| Fly String | four pale beads and a coloured one between them |
| Rain Beads | two pale beads, two coloured drops and a pale one hanging between |
| Still Pond | a bare dark cord and one large coloured stone |
| Root Belt | a plain pale band with a stripe and one coloured loose end |
| Snap Belt | a dark band with two coloured clasps |
| Breakwater | a wide pale band with waves and a coloured clasp |
| Charm | a framed stone in the rank's colour, about one and a half of his pixels, low on his chest in front of any armor, with no cord; the same for all four, from the front only |

A helmet stays above his eyes; the ink under it ends at line 4.8, so that it
never lies on their white. From behind a helmet is the same outline without marks
or rank colour, a belt is its band alone and a necklace is not seen. Under a worn
belt Old Hide has no belt of its own. Bare or over Old Hide a belt goes right
round him. Over Ebb Mail and Beetle Back it is shorter and thinner and lies on
the armor alone, on the foot of the shirt or on the rim, so that it takes none of
his green.

**How a piece is drawn.** A piece is a box that stands at least 0.08 m in front
of his body and reaches past his outline. It has a line of ink round it, a third
of one of his pixels wide and half a pixel below, which reads as its shadow; small
marks on it have none. Its front and sides take the same light and pen lines as
his green, and in shade it is half as bright. His green outline is his own
drawing, stepped 0.03 m eight ways across the picture behind a mask of himself,
so that it goes round body, pieces and sword at rest as the camera sees them, at
any turn, and never runs across him. Both lie nearer to the eye than anything in
the world, so it shows through bugs and walls. Gaps narrower than 0.06 m, as
between Twin Cut's blades, fill with green. From behind, the sword over his
shoulder still lies over whatever he wears under it, armor, glove, helmet or
belt. A flat green edge remains only as the shape he leaves behind in a dash.

**Limits**, held by `src/web/wear_tests.blood`: nothing but a helmet is above
line 8 of his picture and green stays under his pupils; a helmet lies between
lines 0.2 and 4.8 (from behind, one line lower), but for Snail Brow's guards,
which stay outside column 1.5 and whose ink ends by line 8; nothing reaches below his feet; a necklace ends by
line 10.1 and a belt's clasps lie beside the middle, clear of the charm; at most
three inked shapes a side for each find, besides its one coloured mark; green
worth at least 8 of his pixels stays uncovered below his eyes, ink counting as
covering; body and the shape behind a dash together are at most 11,016 corners from the front and
11,376 from behind. Measured on 30 December 2026, the dearest outfit with all the
drawn places filled (the sword, drawn apart, left out) has 5,574 corners from the
front and 4,968 from behind; bare Bob has more, 5,808 and 5,604, so the limits
did not rise. To pay for the shapes, the sides between two pixels
of his body of one depth are not drawn, nor the ink behind a pixel with
neighbours on every side.

His own meshes are made again when what he wears changes, and only then.

**How it trails him.** The loose parts follow him a moment late
(`src/web/sway.blood`). A small spring, fed once a tick after his steps and
attack movements, is pushed by the change of his speed, not by his speed: a
start leaves the parts behind, a stop or a landing carries them on, and a turn
or a squash in a strike or a spin pushes them too. A part is held at its top line
and loose toward its lower one; ink and small marks at a height take the same
share, as does the shape behind a dash, and the green outline is his own drawing,
so no line stays behind.

| Part | Share of the swing at its lowest line |
|---|---|
| The charm's stone, Reed Wraps' loose end, Ebb Mail's hem tabs, Root Belt's loose end | 1 |
| Old Hide's flaps (the closed back from behind), Wasp Hands' sting, Reed Cord's strap and its ends, Rain Beads' drops, Still Pond's stone | 0.7 |
| Beetle Back's shoulder plates and wing cases, Spring Leg's boot top, Stone Fists, Ink Wake's toe, Heron Brow's feathers (held at their feet) | 0.4 |
| Belt bands and clasps, helmets but the feathers, Fly String, the breastplate and its scale, Old Hide's shoulder pads, Ebb Mail's shirt and sleeves, bands round a wrist, Wasp Hands' cuff and hand, soles | 0 |

Nothing of his own body, face, legs or sword trails, and soles stay on the
ground. The swing is at most 0.1 m, two thirds of one of his pixels, comes to
rest (under 0.005 m) within 30 ticks of the last push and crosses the middle at
most twice; running straight it keeps only a little of the hop. Height pushes
less than movement along the ground, so that a run does not wobble. A fall, a
new run and a jump of more than a metre in a tick start it anew at rest; a pause
after a blow and the open backpack hold it. With less motion asked for the
parts stay with him.

**How it moves him.** Shoes and armor change how he moves (`Gait` in
`src/web/gear.blood`). Each number multiplies bare Bob's; with nothing on he
moves as described below. None of it changes a length in ticks or where he truly
is.

| Piece | Hop height | Hop length | Brake depth | Lean | Dash height |
|---|---|---|---|---|---|
| Reed Cord | 0.7 | 1.2 | 1 | 1.2 | 0.8 |
| Spring Leg | 1.6 | 1 | 0.9 | 0.9 | 1 |
| Ink Wake | 0.45 | 1 | 1 | 1.3 | 0.45 |
| Old Hide | 0.9 | 1 | 1.1 | 1.1 | 1 |
| Beetle Back | 0.7 | 1 | 1.35 | 1.4 | 0.85 |
| Ebb Mail | 1.15 | 1 | 0.8 | 0.85 | 1 |

Brake depth is how far he squashes and folds in stopping, landing and at each
contact. Spring Leg also curls him up in the middle of a dash. In no outfit does
he dash higher than bare, a hop still lasts at most 20 ticks, he leans at most
0.45 and never squashes below 0.6. A swap shows from the next contact, or the
next dash.

Sword and gloves change what follows a blow (`Grip`): from tick 5, so never
before it has landed, Whetstone or Stone Fists carry his turn, squash and blade
1.4 times as far (both together 1.6), and Twin Cut 0.8 times as far. With Reed
Wraps or Wasp Hands his hand leads from tick 8 to where a next swing may begin.

While the backpack is open the camera looks straight at him, without its lead,
so that he stands clear of the panel whichever way he ran; he keeps the pose he
was in, and his eyes are open. Under the backpack's sheet the picture moves by
half the covered part, so that he is in the middle of what is left; the camera
stays, and closing jumps nowhere.

Nothing to approve: nothing is bought or downloaded.

## Movement

All moves are worked out by code from the state and the tick, with no stored
movement files, and drawn between ticks. The rules never wait for a movement to
finish. The first visible answer to an input comes in the next picture. The
height of a hop is picture only: Bob's place on the ground is the rules' place.
Seconds are what the picture takes; `run` is one hop or one step cycle and
repeats. The fight document decides the timings, and these stand until it does.

| Who | Move | Seconds | What is seen | Input can cut it |
|---|---|---|---|---|
| Hero | run | 0.22 to 0.33 | hops with his feet planted at each landing (Movement of Bob) | yes, at once |
| Hero | stand | - | he breathes, and now and then glances aside or shifts his sword; he blinks, as in everything he does | yes, at once |
| Hero | sweep | 0.22 | one of his sword's own movements (Attack movements); the drawn arc lingers to 0.24 s | yes, by dash or flare |
| Hero | dash | 0.17 | one stretched leap over the crowd onto bent legs, with a thump of ink | no; the next press waits in line |
| Hero | flare | 0.35 | his croak: one of three movements (Attack movements), and two rings run out (0.45 s and 0.32 s) | yes, by dash; the rings stay |
| Hero | hit | 0.10 | a short dizzy sway and a flash | yes, at once; he keeps control |
| Hero | fall | 0.60 | the dizzy sway with stars, then he sinks; his eyes are shut until he can move again | no |
| Hero | stand up | 0.60 | he wakes and hops up at the last lamp | yes, in its last third |
| Ant | run | 0.20 | legs ripple; darts, then stops | - |
| Ant | warn | 0.30 | rears up, feelers forward, edge flashes | a kill ends it |
| Ant | strike | 0.15 | a short lunge and a snap | a kill ends it |
| Ant | hit | 0.08 | flashes to paper and jolts back | - |
| Ant | death | 0.35 | flies back, tumbles and bursts into an ink splash | a dead body never blocks |
| Wasp | run | 0.08 | one wing beat while it swings from side to side | - |
| Wasp | warn | 0.35 | rises a little and curls its sting forward, edge flashes | a kill ends it |
| Wasp | strike | 0.18 | dives sting first | a kill ends it |
| Wasp | hit | 0.08 | flashes to paper and wobbles | - |
| Wasp | death | 0.40 | spins down to its shadow and splashes | a dead body never blocks |
| Beetle | run | 0.40 | a slow heavy step, shell rocking | - |
| Beetle | warn | 0.60 | lowers its horn and scrapes; a wedge on the ground shows the line | a kill ends it |
| Beetle | strike | 0.70 | charges in a straight line, trailing ink | a kill ends it |
| Beetle | hit | 0.10 | the struck shell flashes to paper | - |
| Beetle | death | 0.45 | rolls onto its back and bursts into a large splash | a dead body never blocks |

Falling and standing up, with the wait between them, fit in 2 s.

### Movement of Bob

How he moves and stands is picture only (`src/web/steps.blood`): a small memory
fed once a tick, so a recording shows the same again. The rules' place, way and
dash are read and nothing is written. Times are in ticks, 60 a second.

| Movement | Ticks | What is seen |
|---|---|---|
| Start | 10 | crouched and leaning in the first picture, with his feet where he stood; off the ground within 2 ticks |
| Run | 13 to 20 a hop | a hop covers 2.25 m at full speed and 1.5 m at half; for its first fifth his feet keep one spot and his body passes over them; 0.3 m high |
| Turn | 10 | the way changes by more than 60 degrees: he leans into the new way at once and the hop goes on |
| Stop | 14 | his feet come under him through the air within 4 ticks; he leans back, sinks on bent legs and comes up a little past his height |
| Dash | 10 | crouched in the first picture, then one stretched leap 1.3 m high, legs tucked at the top and forward at the end |
| Landing | 10 | from a dash into a run: the deepest crouch, then straight on; standing, he ends it as a stop |
| Breath | 192 | standing, his legs give a fifth and he sinks a little, facing the player |
| Blink | 12 | in everything he does: a lid of his cheek's green goes round each eye, with a bold ink line along its bottom |
| Double blink | 32 | shut 12, open 8, shut 12 |
| Glance | 60 | he looks aside, to the left or to the right, at most 22 degrees, and back |
| Sword shift | 36 | he lifts the sword up and back and sets it down |

A blink comes 2 to 5 seconds after the one before, and about one in five is a
double one. It has a clock of its own (`src/web/eyes.blood`), picked from the
run's seed, so it changes nothing else and no press waits for it. Seen from
behind nothing shows. While he is down his eyes are shut, and the wait starts
anew, so he never wakes into a blink.

While he stands, a glance to the left, a glance to the right or a sword shift
comes 4 to 10 seconds after the one before, never the same one twice in a row.
With less motion asked for he neither blinks nor breathes and makes no touches;
his eyes still shut when he falls, and what answers a press stays. A fall or a dash wins over
everything, then an attack, then a start, a turn, a run, a stop and standing.
In an attack his feet, his lean from them and part of his hop stay, and his
body, his turn and the sword are the attack's. A push into a wall that does not
move him shows him standing.

### Attack movements

Each attack shows one of these, picked from the run's seed and the number of the
attack, never the one before it, so a recording shows the same ones again. The
rules do not change: reach, timing and damage are the same in every movement.
Times are in ticks, 60 a second; the blow of a sweep falls on ticks 3 and 4 and a
flare's ring starts at tick 6.

| Movement | What is seen | Length | Peak |
|---|---|---|---|
| Wide swing | a flat swing from his right to his left; he leans into it | 13 | 4 |
| Backhand | from low on his left across to his right and straight up over his head, out of a crouch to his full height | 13 | 4 |
| Overhead chop | the sword over his head in a hop, then straight down before him; he lands squashed | 13 | 5 |
| Spin | he turns once all round with the blade held out, showing his back in the middle | 13 | 5 |
| Big croak | he goes low, then blows up like a ball; the sword rests | 21 | 6 |
| Ground stab | he hops with the sword high and drives it into the ground beside him | 21 | 6 |
| Leaping cry | he crouches low, then leaps up with the sword to the sky | 21 | 6 |

Those four sweeps are a bare sword's. A find's sword has its own, three of them
new:

| Movement | What is seen | Length | Peak |
|---|---|---|---|
| Thrust | the blade drawn back, then straight ahead to its full length | 13 | 3 to 5 |
| Low mow | level, near the ground, from his right to his left | 13 | 4 |
| Upward cut | from low in front to over his head | 13 | 8 |

| Sword | Its swings |
|---|---|
| none | Wide swing, Backhand, Overhead chop, Spin |
| Whetstone | Wide swing, Overhead chop, Low mow |
| Nicked Edge | Backhand, Overhead chop, Upward cut |
| Long Reed | Overhead chop, Thrust, Upward cut |
| Twin Cut | Wide swing, Backhand, Low mow; a strike that goes all round is always the Spin |

The arc on the ground of Twin Cut is 240 degrees wide from set 2. The flares are
the same in every outfit.

A dash, a fall or a flare ends a sweep's movement in the next picture. The
movements are code in `src/web/moves.blood`.

## Effects and feedback

Effects read the events of a tick and the state. They never change either, and
never draw from the rules' chance numbers, so replays stay the same.

| Event | Picture | Sound | At most |
|---|---|---|---|
| Sweep | the ink arc of the blade, the sword in his hand and its two streaks | sweep | 1 arc alive, 2 streaks |
| Hit | only the struck body flashes, from ink to paper; 2 sparks | hit | 40 flashes and 80 sparks in a picture |
| Heavy hit | the flash, 6 sparks, a number, a short hold | heavy hit | 12 numbers at once; 1 hold of 0.05 s in any 0.25 s |
| Kill | an ink splash and flying bits | kill | 150 splashes alive, each gone within 4 s |
| Champion's fall | a splash of 0.9 as well | kill | among the 150 splashes |
| Burst | 12 sparks, a splash of 1.1 and a shake as for a dash | the kill's splat, lower, ahead of the other bugs' sounds | among the sparks, splashes and voices above |
| Many kills at once (5 or more in a tick) | one larger splash and shake, with a short hold | kill, lower and louder | 1 hold of 0.05 s in any 0.25 s |
| Enemy warns | warning pose, edge flash and ground mark | a short click | 3 warning sounds within 0.5 s; every mark is shown |
| Dash | trailing shapes of Bob and a thump of ink on landing | dash | 3 trailing shapes |
| Flare | two rings and a white flash around Bob | croak | 2 rings alive |
| Hero hurt | Bob flashes, the picture's rim darkens, a small shake | hurt | 1 in 0.4 s |
| Hero down | the dizzy sway with stars, the rim closes to ink | down | 1 at a time |
| Drop by rank | the find's outline, light column and ground mark | one note, two notes or three notes | 6 finds on the ground, each with its column |
| Pick-up | his pink tongue snatches the find | pick-up | 1 tongue out, 0.15 s |
| Stand up | the lamp brightens and Bob hops up | rising croak | 1 at a time |

Starting values of the number and the flare's flash:

- A heavy hit's number shows for 0.6 s: pale digits with a dark edge, 20 pixels
  tall and bold, full for the first half and then fading. It starts 0.9 m above
  the struck place and moves 0.5 m away from Bob. One that would start on
  his body stands beside where he was at the hit; a wide swing, his weapon or a
  step over the spot can still bring him under a number.
- The white flash is a disc on the ground, 2 m from Bob each way, a little past
  paper white, for 0.12 s. It lies under the bugs and every warning.
- With the Mac's setting for less motion the flash lasts half as long and the
  numbers stand still.
- With the backpack open neither shows.

Ceilings for every effect together:

- Marks alive (sparks, splashes, bits, arcs): 2,000. The oldest goes first.
- A short hold is at most 0.05 s, and only on a heavy hit or a kill of five or
  more. It is made by delaying ticks in real time, never by changing what a tick
  computes, so replays stay the same.
- Shake moves the camera at most 0.2 m, does not add up past that, and fades
  within 0.3 s.
- Numbers show for heavy hits only, at most 12 at once.
- No whole-picture flash more than 3 times a second.
- Shake, flashes and holds can be turned down, or off, in the settings.

## Sound

Every sound is made by our own code in Blood from tones, noise and loudness
curves. There are no sound files. Blood has its own `audio` package, but only its
list of names is in the installed Blood 0.0.26; using it needs a download that is
not approved, so we write the small part we need. A few lines in `web/` hand the
finished samples to Chrome's sound output, which makes no game decision.

Chrome allows no sound before a click, so sound starts after the first click.
The samples are made when the game or a place loads, never inside a picture that
is being drawn; a picture only says which to play, how loud and where.

| Sound | What it is like |
|---|---|
| sweep | a short airy swish |
| hit | a dry tick |
| heavy hit | a low knock |
| kill | a wet splat |
| dash | a rising whoosh and a thump on landing |
| flare | a croak, deep and long |
| hurt | a short falling squeak |
| down | a slow falling croak |
| drop by rank | one, two or three bright notes |
| pick-up | a quick snap and pluck |
| warning | a short click |
| stand up | a rising croak |
| quiet background | a low hum with rare drips, well under everything else |

Limits: at most 24 voices at once. The same sound plays at most 4 times within
0.05 s, each with a slight change of pitch taken from the picture's own count,
not from the rules' chance. When voices run out, hero sounds come first, then
warnings, then finds, then enemies, then the background.

Starting values, the loudness as a part of full scale (the other sounds are
between 0.3 and 0.55):

- The warning click: 0.03 s, falling from 2,400 to 1,700 a second, loudness 0.4.
  At most 3 within 0.5 s, and it takes none of the 16 voices of the enemies.
- The hum: 4 s, looped without a join, loudness 0.05. It comes up over 2 s from
  the first press, keeps one of the 24 voices and is silenced by the sound key
  and a hidden tab.
- The drip: 0.18 s, rising, loudness 0.07, every 6 to 14 s.

## From source to game

| Part | Made by | Where it will live | Origin and licence |
|---|---|---|---|
| Bob's body and moves | the person's pixels, turned into shapes by our code | `src/web/bob/` (pictures and a note of where they came from), `src/web/bob.blood` | the person's own pictures, given 28 December 2026; on 29 December 2026 the person allowed them to be public |
| Bob's back | our own code | `src/web/bob.blood` | our own, in his grid |
| Sword and tongue | our own code | `src/web/bob.blood` | our own, in his grid |
| Ant, wasp, beetle | our own code | `src/web/shapes.blood` | our own |
| Stone, wall, lamp | our own code | `src/web/shapes.blood` | our own |
| The Old Cellars' walls, pillars, banners, barrels, jars, rubble, candles and floor | our own code | `src/web/cellars.blood`, `src/web/pieces.blood`, `src/web/level_shaders.blood` | our own |
| The Drowned Roots' rock, pointed stones, roots, mushrooms, reeds, pebbles, mud, water and mist | our own code | `src/web/roots.blood`, `src/web/pieces.blood`, `src/web/level_shaders.blood` | our own |
| The Burning Comb's columns, cells, spikes, eggs, wax, stumps, lights and floor | our own code | `src/web/comb.blood`, `src/web/pieces.blood`, `src/web/level_shaders.blood` | our own |
| Finds | our own code | `src/web/shapes.blood` | our own |
| The inked pictures of finds | our own code: the game makes them as it plays | `src/web/items.blood`, `src/web/solids.blood`, `src/web/forge.blood` | our own |
| Ground, hatching, paper and ink | our own code | `src/web/shaders.blood`, `src/web/palette.blood` | our own |
| Shadows, lights and glow | our own code | `src/web/shaders.blood` | our own |
| Movement | our own code | `src/web/` | our own |
| Splashes, sparks, rings and marks | our own code | `src/web/` | our own |
| Words and numbers on the picture | our own code | `src/web/` | our own words; Chrome draws the letters with a font already on this Mac, and no font file is copied |
| Sounds and background | our own code | `src/web/` | our own |

A file from outside, should one ever be wanted:

1. The person approves it by name.
2. Its licence text is stored next to it.
3. It is added to the list of outside packages that step 07 writes.
4. A check fails if a file has no licence note.
5. It can be removed without breaking the rules.

All names, shapes and sounds are our own. Nothing comes from Diablo or another
game.

## How the look is checked

| Rule | Check without looking | Step that adds it |
|---|---|---|
| Order of brightness and the contrast relations | work the ratios out from the palette and Bob's colours | 07 |
| Nothing but Bob is green | every palette value is grey but the three ranks, the levels' sets and what finds are made of (`MATTER_*`, `ITEM_INK`); none has a hue from 60 to 190 degrees, and a level's colours lie within 30 degrees of its main one; only Bob's own file holds a green; `bash tools/test.sh` finds no green spot in any made picture | 07 |
| Each level reads | for each level's set the floor stands at least 8 to 1 against ink, a wall's side is darker than its top and the top no lighter than the floor; `node tools/check-dungeon.mjs looks` measures the floor in Chrome against Bob, the ranks and ink | levels |
| Bob's back exists and the right side is shown (weak spot: his back) | for each running direction, ask which side is drawn; standing gives the face | 08 |
| Less of a sticker (weak spot) | Bob goes through the same light, shadow and outline passes; his darkest shaded green still meets the contrast relation | 08 |
| Bob's legs stay readable (weak spot) | draw a frozen picture with 100 bugs around him and count the share of his outline still visible: at least 95% | 09 |
| Move lengths | compare the table above with the fight's ticks | 08 for the hero, 09 for enemies |
| Limits on marks, voices, numbers, holds and shake | run a crowd through the picture code and read the counts | 10 |
| Effects stay out of the rules | a replay gives the same fingerprints with effects on and off | 10 |
| Pictures a second | step 03's measuring tool at 100 and at 300 enemies, at least 60, aim 120 | 10 |
| Time on the graphics chip | `node tools/chip-time.mjs`, by hand and hidden: one picture drawn 1, 2, 4 and 8 times, the slope of the line | 10 |
| Finds drawn in ink, in the frame of their rank | `node tools/check-bag.mjs items` and `node tools/check-touch.mjs items`, with pictures in `build/bag-check/` and `build/touch-check/` | inked items |
| His feet do not slide, each press shows in the next picture, and nothing jumps | `node tools/check-steps.mjs feet`, `quick`, `flow`, `stand`, `replay` and `wall` press the real buttons and keys, measure his feet and save picture strips | added later |
| He blinks in everything he does, clearly at the game's own distance, and his eyes are shut while he is down | `node tools/check-steps.mjs blink` counts the blinks, measures the pale of his eyes open and shut in each movement and saves pictures | added later |
| His green outline goes all the way round him in every direction, and shows through bugs and walls | `node tools/check-steps.mjs edge` runs him standing and eight ways, bare and dressed, with the sword at rest and in his hand, and measures the outer contour without outline (at most 1%), outline pixels more than 5 px from him (none) and the outline still green with bugs or a wall in front (at least 90%) | added later |
| Every movement shows, at once, at random and never twice in a row | `node tools/check-moves.mjs show`, `keys`, `cut`, `fight` and `replay` press the real buttons and keys, count what showed and save pictures | added later |
| Champions told by shape, and the mark of a burst | `node tools/check-champions.mjs look` and `burst`: the common bug and the three champions of each kind on one sheet, each two of a kind differing in at least 8 in 100 of their squares' pixels; the outer ring read at 24 places in every picture of the mark | champions |
| Finds readable without colour (weak spot) | each rank has its own outline, column height, ground mark and mark before the words | 11 |
| What he wears | `node tools/check-gear.mjs looks`, `compare`, `swap`, `open` and `replay`: each find alone, four outfits and two of ten in every pose, a sheet of each in `build/gear-check/`; any two finds of a place differ in at least 60 of his pixels, in colour and grey | gear |
| What he wears is felt | `node tools/check-gear.mjs move` and `press`: in bare, each sword, armor, gloves and shoes and four outfits, the hop, brake and dash heights stand in the order of the tables, his feet keep their spot, nothing jumps, the swings are the sword's and each press shows in its first picture | felt |
| The ranks' colours | three in the palette, contrast at least 3 to paper and to ink, hues at least 45 degrees apart; `node tools/check-loot.mjs ranks` sees them in Chrome and saves a picture with and without colour | finds |
| A heavy hit's number, the warning click, the hum and the flare's flash | `node tools/check-feel.mjs effects` counts the numbers, the clicks in any half second, the hum before and after the first press and the sound key, and the white pixels of a flare in the arena and on the floors of the three looks, with pictures in `build/feel-effects/` | added later |
| Nothing near Bob is hidden by a wall | `node tools/check-walls.mjs` draws the same moment with and without walls and counts what they hide of Bob, of bugs beside him and of charge warnings | added later |

Only an eye can judge these, in step 10 and again in step 15: whether you find
Bob at once in a full crowd; whether his back still reads as Bob; whether he
still looks like a sticker; whether a warning is seen in time; whether shake,
holds and sounds feel good and not noisy; whether an evening of hatching tires
the eyes.

## Every question answered

| No | Question | Section |
|---|---|---|
| 1 | Camera, scale and a readable fight (also "Staying readable in a crowd") | Camera and size |
| 2 | Light, mood and cost (also "What each part costs") | Light and mood |
| 3 | Where do characters come from, with licence, price, quality and speed? | Bodies and places |
| 4 | Which animations make play quick? | Movement |
| 5 | Effects, feedback and sound (also "Sound") | Effects and feedback |
| 6 | What is the path of a file, and its licence? | From source to game |

## Decisions and wishes

Decisions made without the person, each cheap to change:

- Walls: what is within 4 m of Bob is drawn over them, fading out by 5 m; walls
  are not removed or lowered further and the camera stays.
- Camera: the sketch's tilt, turn and field of view, from a little farther away
  (24 m, not 22.5 m); a net lead of 1.2 m and smoothing of
  about 0.2 s with its trail cancelled. The sketch itself trails slightly
  behind; this leads.
- Sizes: Bob 1.5 m, pale ground to 7 m, fade to ink by 14 m.
- Legs in a crowd: pale ring plus outline drawn through; see-through bugs turned
  down.
- Bob's colour: the final pass reads three amounts instead of one.
- Bob shows his back when running toward the top of the picture.
- The ranks of finds have three colours, slate blue, amber and violet; their
  light columns stay white.
- Splashes fade within 4 s; shake at most 0.2 m; a hold at most once in 0.25 s.
- The cost shares, all targets.
- Inked finds: made in Blood on the processor, not on the graphics chip, at 256
  by 256; every find has its rank's frame; empty worn slots keep the old faint
  pictures for now.
- Move lengths, where the sketch gave none.
- Sound is our own code, not Blood's `audio` package.
- The first-run words stand low in the middle, 110 px up, light on a dark plate
  like the line about a find.

Wishes for other documents and later steps (nothing there was changed here):

- The fight document: confirm run speed, sweep interval, dash wait, warning
  times and the number of find ranks. Its timings replace the ones here.
- The architecture: today's camera (tilt 0.96, distance 30, field of view 0.60, no fixed
  turn) gives way to the one above, in the step that first takes input, so that clicks match.
- The person, if wanted: approve fetching Blood's own `audio`, `math`, `noise`
  and `materials` packages. Their names are listed in the installed Blood, their
  code is not, so none is used.
