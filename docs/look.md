# Look: how Bob: Total Debug appears and sounds

Written 28 December 2026. The picture and the sound are built from this file. [`architecture.md`](architecture.md) wins where the two differ. The
fight document (`docs/fight.md`, not written yet when this was) decides when
something happens and how long it lasts; this file decides how it appears inside
that time. A number here is a starting value, turned by playing. A number marked
`target` has not been measured. Desktop Chrome only; there is no mobile
behaviour.

## The look in one paragraph

A moving print in black ink. The ground near Bob is pale paper, and it darkens
with distance into solid ink through pen hatching. Ants, wasps and beetles are
black shapes with a thin paper edge and white eyes. In the middle stands Bob, a
green pixel frog with a sword, the one coloured thing on the picture apart from
the pink of his tongue for a blink. Light is white, there is very little glow,
kills leave ink splashes that soon fade, and the sound is made by our own code.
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

The camera does not pull back in the proof. That comes with bosses, later; the
distance is one number, so it must stay a number that can change while playing.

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
white (what glows) live in the one palette file, `src/web/palette.blood`. Bob's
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
| White (the bugs' eyes, lights) | the only grey above paper |

Rules:

- **Green is Bob's alone.** Nothing else uses it. His pink tongue, only while it
  is out, and the three ranks of finds are the only other colours.
- **An enemy about to strike** shows it by shape and by light, never by colour
  alone: it takes its warning pose, its paper edge widens and flashes white, and
  a mark appears on the ground (a ring, or a wedge along a charge).
- **A find's rank is told by colour, by shape and by word.** Finds are the only
  other colour in the world, three of them, never green, and never the only sign:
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
- **The backpack panel** stands at the left, a dark plate with pale words, at
  most 36 in 100 of the picture's width, so that the fight and Bob stay in view.
  A row has the rank's bar and mark, the name, the rank word, the place and what
  it does; the chosen row is framed. Its rows and Drop buttons take no focus.
- **Ink splashes fade** out within 4 s, so the ground around Bob stays pale.
- **Above 100 enemies on the picture,** effects thin out first, in the
  architecture's order: marks and sparks (splashes included), then small lights,
  then glow, then the lamp's shadow. Enemies, warnings, finds and Bob never give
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
- **One white lamp stays near Bob,** above and slightly to one side, and casts
  real shadows, which are hatched like any other dark.
- **Dark spots** lie under bodies, and under a wasp in the air, so you see where
  it is over the ground.
- **A fade to ink by distance** takes the place of mist.
- **Kills are ink splashes** on the ground.
- **Small white lights** (cast by sparks of a heavy hit and by finds) are at
  most 16.
- **Very little glow,** only above paper, worked out at half and quarter size.
- **Hatching is fixed to the ground and to the bodies,** never to the window, so
  it does not flicker when the picture moves. A calmer setting is planned for
  tired eyes: less contrast between ink and paper, wider and softer lines.
- **No wet stone and no coloured light.**

**How Bob's colour reaches the screen.** The final pass reads three amounts, one
each for red, green and blue. The world writes the same number three times, so it
is drawn in greys; in the world only the inside and mark of a find on the ground
write the colour of its rank. Bob, his tongue and what he wears write, for each
channel, the amount that gives their own colour (worn pieces in ink, two greys,
steel, and their find's rank colour): from 0 (ink) to 1 (paper), and from 1 to 2 for the
part above paper, which the final pass mixes toward white. Two of his colours
need that part: the green of his eyes (0.93 against paper's 0.88) and the red of
his tongue (0.91). So that they do not glow, the glow's first pass keeps only what
the smallest of the three channels has above 1. The world's glow is grey, so it
passes whole. Each colour of Bob's has at least one channel at or below paper, so
none glows. This needs no drawing target of its own and keeps smooth edges.

## What each part costs

The graphics chip has 6.5 ms for one picture (`architecture.md`, "The game loop
and the time budget"). This divides it. Step 03 drew bodies, ground, one light,
glow and the final picture together and finished 170 to 381 whole pictures a
second at 3,200 by 2,000 pixels, but the chip's own time was not read, so every
number below is a target.

`First to go` is the order of cutting when it gets slow: 1 goes first.

| Part | Milliseconds | How known | First to go |
|---|---|---|---|
| Bodies, Bob's outline through them included | 2.2 | target, measured in step 10; drawn by step 03, time not read | never: enemies and Bob do not give way |
| Ground | 0.6 | target, measured in step 10; drawn by step 03, time not read | 7: no hatching on the far ground |
| Lamp shadow | 1.0 | target, measured in step 10 | 4: dark spots only |
| Small lights | 0.5 | target, measured in step 10 | 2: fewer of the 16 |
| Mist (the fade to ink) | 0.1 | target, measured in step 10 | 5: a plain fade with no hatching in it |
| Marks and sparks | 0.5 | target, measured in step 10 | 1: fewer marks |
| Glow | 0.4 | target, measured in step 10; drawn by step 03, time not read | 3: off |
| Final colours (paper, hatching and ink, smooth edges) | 0.5 | target, measured in step 10; drawn by step 03, time not read | never |
| On-picture text | 0.2 | target, measured in step 10 | 6: damage numbers off, find names stay |

The sum is 6.0 ms, which leaves 0.5 ms spare.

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
| Stone | a low cluster of rough lumps | 3 | 200 |
| Wall | a row of rough blocks 1.4 m high, a little lower than Bob, with an ink gap between them | 1 block, repeated | 60 a block |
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
bugs' lines are as thick as his outline, about a third of one of his pixels.

Built so: he turns at most 45 degrees toward where he goes, changes side only
when at least a fifth of his way leads up or down the picture, and leans back
0.6 radians. A new way swings him round, covering 0.42 of what is left each tick
and never more than 57 degrees, so that he is round in about a tenth of a second.

**His sword** is drawn by us, in paper, ink and grey: beside him or over the shoulder
at rest, and otherwise in his hand: trailing past his side while he moves, and
in an attack's movement, from which it swings back to where the next movement
wants it. From behind it stays over his shoulder. It is one sword, so it goes
from each place to the next without a jump. In the hand it is a blade of its own, with the green edge on all four
sides and two thin streaks behind it (no streaks when the Mac asks for less
motion). Its length is the sword's own, 1.35 to 2.1 m, and it ends within 2.4 m
of him, within 3.1 m for Long Reed; the arc on the ground, not the blade, tells
the reach.

### What he wears

Each find he puts on shows on him at once, in the game and beside the open
backpack, standing, running, dashing and striking. His body is always bare Bob.
The swords are our own drawings in his grid (`src/web/gear.blood`); armor, gloves,
shoes and the charm are things of their own laid over him
(`src/web/wear.blood`), so that they stand out from him and lean, squash, fold and
turn with him. They are paper, ink, two greys (0.30 and 0.62) and the colour of
the find's rank, never green.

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
| Charm | a framed stone in the rank's colour, about one and a half of his pixels, low on his chest in front of any armor, with no cord; the same for all four, from the front only |

**How a piece is drawn.** A piece is a box that stands at least 0.08 m in front
of his body and reaches past his outline. It has a line of ink round it, a third
of one of his pixels wide and half a pixel below, which reads as its shadow; small
marks on it have none. Its front and sides take the same light and pen lines as
his green, and in shade it is half as bright. His green edge goes round body and
pieces together, outside their ink and thinner beside a piece, so it never runs
across what he wears: it goes round each piece as the camera sees it, its top and
underside with it. That holds seen head on. When he turns, a side of a piece can
reach past the edge, and a thin green strip of it can lie across that side, as
happens with a side of his own body. From behind, the sword over his shoulder lies over whatever
he wears under it, armor or glove, and its green edge comes forward with it.

**Limits**, held by `src/web/wear_tests.blood` in every outfit: nothing is above
line 8 of his picture and green stays under his pupils; nothing reaches below his
feet; at most three inked shapes a side for each find, besides its one coloured
mark; green worth at least 8 of his pixels stays uncovered below his eyes, ink
counting as covering; body and edge together are at most 11,016 corners from the
front and 11,376 from behind. To pay for the shapes, the sides between two pixels
of his body of one depth are not drawn, nor the ink behind a pixel with
neighbours on every side.

His own meshes are made again when what he wears changes, and only then.

**How it trails him.** The loose parts follow him a moment late
(`src/web/sway.blood`). A small spring, fed once a tick after his steps and
attack movements, is pushed by the change of his speed, not by his speed: a
start leaves the parts behind, a stop or a landing carries them on, and a turn
or a squash in a strike or a spin pushes them too. A part is held at its top line
and loose toward its lower one; ink, small marks and his green edge at a height
take the same share, so no line stays behind.

| Part | Share of the swing at its lowest line |
|---|---|
| The charm's stone, Reed Wraps' loose end, Ebb Mail's hem tabs | 1 |
| Old Hide's flaps (the closed back from behind), Wasp Hands' sting, Reed Cord's strap and its ends | 0.7 |
| Beetle Back's shoulder plates and wing cases, Spring Leg's boot top, Stone Fists, Ink Wake's toe | 0.4 |
| Belts, the breastplate and its scale, Old Hide's shoulder pads, Ebb Mail's shirt and sleeves, bands round a wrist, Wasp Hands' cuff and hand, soles | 0 |

Nothing of his own body, face, legs or sword trails, and soles stay on the
ground. The swing is at most 0.1 m, two thirds of one of his pixels, comes to
rest (under 0.005 m) within 30 ticks of the last push and crosses the middle at
most twice; running straight it keeps only a little of the hop. Height pushes
less than movement along the ground, so that a run does not wobble. A fall, a
new run, a jump of more than a metre in a tick and the open backpack start it
anew at rest; a pause after a blow holds it. With less motion asked for the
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
so that he stands clear of the list whichever way he ran, and his eyes are open.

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
| Many kills at once (5 or more in a tick) | one larger splash and shake, with a short hold | kill, lower and louder | 1 hold of 0.05 s in any 0.25 s |
| Enemy warns | warning pose, edge flash and ground mark | a short click | 3 warning sounds within 0.5 s; every mark is shown |
| Dash | trailing shapes of Bob and a thump of ink on landing | dash | 3 trailing shapes |
| Flare | two rings and a white flash around Bob | croak | 2 rings alive |
| Hero hurt | Bob flashes, the picture's rim darkens, a small shake | hurt | 1 in 0.4 s |
| Hero down | the dizzy sway with stars, the rim closes to ink | down | 1 at a time |
| Drop by rank | the find's outline, light column and ground mark | one note, two notes or three notes | 6 finds on the ground, each with its column |
| Pick-up | his pink tongue snatches the find | pick-up | 1 tongue out, 0.15 s |
| Stand up | the lamp brightens and Bob hops up | rising croak | 1 at a time |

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

## From source to game

| Part | Made by | Where it will live | Origin and licence |
|---|---|---|---|
| Bob's body and moves | the person's pixels, turned into shapes by our code | `src/web/bob/` (pictures and a note of where they came from), `src/web/bob.blood` | the person's own pictures, given 28 December 2026; on 29 December 2026 the person allowed them to be public |
| Bob's back | our own code | `src/web/bob.blood` | our own, in his grid |
| Sword and tongue | our own code | `src/web/bob.blood` | our own, in his grid |
| Ant, wasp, beetle | our own code | `src/web/shapes.blood` | our own |
| Stone, wall, lamp | our own code | `src/web/shapes.blood` | our own |
| Finds | our own code | `src/web/shapes.blood` | our own |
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
| Nothing but Bob is green | every palette value is grey but the three ranks, none with a hue from 60 to 190 degrees; only Bob's own file holds a green | 07 |
| Bob's back exists and the right side is shown (weak spot: his back) | for each running direction, ask which side is drawn; standing gives the face | 08 |
| Less of a sticker (weak spot) | Bob goes through the same light, shadow and outline passes; his darkest shaded green still meets the contrast relation | 08 |
| Bob's legs stay readable (weak spot) | draw a frozen picture with 100 bugs around him and count the share of his outline still visible: at least 95% | 09 |
| Move lengths | compare the table above with the fight's ticks | 08 for the hero, 09 for enemies |
| Limits on marks, voices, numbers, holds and shake | run a crowd through the picture code and read the counts | 10 |
| Effects stay out of the rules | a replay gives the same fingerprints with effects on and off | 10 |
| Pictures a second | step 03's measuring tool at 100 and at 300 enemies, at least 60, aim 120 | 10 |
| Time on the graphics chip | read the chip's time for each part against the cost table | 10 |
| His feet do not slide, each press shows in the next picture, and nothing jumps | `node tools/check-steps.mjs feet`, `quick`, `flow`, `stand`, `replay` and `wall` press the real buttons and keys, measure his feet and save picture strips | added later |
| He blinks in everything he does, clearly at the game's own distance, and his eyes are shut while he is down | `node tools/check-steps.mjs blink` counts the blinks, measures the pale of his eyes open and shut in each movement and saves pictures | added later |
| Every movement shows, at once, at random and never twice in a row | `node tools/check-moves.mjs show`, `keys`, `cut`, `fight` and `replay` press the real buttons and keys, count what showed and save pictures | added later |
| Finds readable without colour (weak spot) | each rank has its own outline, column height, ground mark and mark before the words | 11 |
| What he wears | `node tools/check-gear.mjs looks`, `compare`, `swap`, `open` and `replay`: each find alone and four outfits in every pose, a sheet of each in `build/gear-check/`; any two finds of a place differ in at least 60 of his pixels, in colour and grey | gear |
| What he wears is felt | `node tools/check-gear.mjs move` and `press`: in bare, each sword, armor, gloves and shoes and four outfits, the hop, brake and dash heights stand in the order of the tables, his feet keep their spot, nothing jumps, the swings are the sword's and each press shows in its first picture | felt |
| The ranks' colours | three in the palette, contrast at least 3 to paper and to ink, hues at least 45 degrees apart; `node tools/check-loot.mjs ranks` sees them in Chrome and saves a picture with and without colour | finds |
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
