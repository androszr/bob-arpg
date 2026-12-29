# Look: how Bob: Total Debug appears and sounds

Written 28 December 2026. The later steps build the picture and the sound from
this file. [`architecture.md`](architecture.md) wins where the two differ. The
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

- **Green is Bob's alone.** Nothing else uses it. His pink tongue is the only
  other colour, and only while it is out.
- **An enemy about to strike** shows it by shape and by light, never by colour
  alone: it takes its warning pose, its paper edge widens and flashes white, and
  a mark appears on the ground (a ring, or a wedge along a charge).
- **A find is told without any colour.** The three ranks (names and contents are
  the fight document's) differ like this:

  | Rank | Outline | Light column | Mark on the ground |
  |---|---|---|---|
  | lowest | a small diamond | 1 m | one ring |
  | middle | a tall diamond with a crossbar | 2.5 m | two rings |
  | highest | a star with four points | 5 m | two rings and four spikes |

  The light column is drawn as a shape of its own and every find shows it. Only
  the light it casts on things around counts against the 16 small lights.
  Its name shows when Bob is within 4 m, and only for the two nearest finds.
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

**How Bob's colour reaches the screen.** Today's final pass reads one grey
amount. It will read three amounts, one each for red, green and blue. The world
writes the same number three times, so it looks as now. Bob and his tongue write,
for each channel, the amount that gives their own colour: from 0 (ink) to 1
(paper), and from 1 to 2 for the part above paper, which the final pass already
mixes toward white. Two of his colours need that part: the green of his eyes
(0.93 against paper's 0.88) and the red of his tongue (0.91). So that they do not
glow, the glow's first pass changes: today it keeps whatever each channel has
above 1, and it will keep only what the smallest of the three has above 1. The
world's glow is grey, so it stays the same. Each colour of Bob's has at least one
channel at or below paper, so none glows; the white glint in his eyes is held to
that too, with its red at paper. This needs no new drawing target and keeps
smooth edges.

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
| Wall | a row of rough blocks, taller than Bob, with an ink gap between them | 1 block, repeated | 60 a block |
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
0.6 radians.

**His sword** is always in his hand, drawn by us in the same grid, in paper and
ink: over the shoulder at rest, trailing behind in a hop, level and wide in a
sweep.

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
| Hero | run | 0.25 | small hops with a little squash on landing | yes, at once |
| Hero | sweep | 0.22 | his sword swings in a wide arc; the drawn arc lingers to 0.24 s | yes, by dash or flare |
| Hero | dash | 0.17 | one big hop over the crowd, landing with a thump of ink | no; the next press waits in line |
| Hero | flare | 0.35 | his croak: he puffs up and two rings run out (0.45 s and 0.32 s) | yes, by dash; the rings stay |
| Hero | hit | 0.10 | a short dizzy sway and a flash | yes, at once; he keeps control |
| Hero | fall | 0.60 | the dizzy sway with stars, then he sinks | no |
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

## Effects and feedback

Effects read the events of a tick and the state. They never change either, and
never draw from the rules' chance numbers, so replays stay the same.

| Event | Picture | Sound | At most |
|---|---|---|---|
| Sweep | the ink arc of the blade | sweep | 1 arc alive |
| Hit | only the struck body flashes, from ink to paper; 2 sparks | hit | 40 flashes and 80 sparks in a picture |
| Heavy hit | the flash, 6 sparks, a number, a short hold | heavy hit | 12 numbers at once; 1 hold of 0.05 s in any 0.25 s |
| Kill | an ink splash and flying bits | kill | 150 splashes alive, each gone within 4 s |
| Many kills at once (5 or more in a tick) | one larger splash and shake, with a short hold | kill, lower and louder | 1 hold of 0.05 s in any 0.25 s |
| Enemy warns | warning pose, edge flash and ground mark | a short click | 3 warning sounds within 0.5 s; every mark is shown |
| Dash | trailing shapes of Bob and a thump of ink on landing | dash | 3 trailing shapes |
| Flare | two rings and a white flash around Bob | croak | 2 rings alive |
| Hero hurt | Bob flashes, the picture's rim darkens, a small shake | hurt | 1 in 0.4 s |
| Hero down | the dizzy sway with stars, the rim closes to ink | down | 1 at a time |
| Drop by rank | the find's outline, light column and ground mark | one note, two notes or three notes | 64 finds on the ground, each with its column; 16 cast light |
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
| Bob's body and moves | the person's pixels, turned into shapes by our code | `src/web/bob/` (pictures and a note of where they came from), `src/web/bob.blood` | the person's own pictures, given 28 December 2026; before the game is shown in public the person checks that Bob may be used |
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
| Nothing but Bob is green | every palette value is grey; only Bob's own file holds a green | 07 |
| Bob's back exists and the right side is shown (weak spot: his back) | for each running direction, ask which side is drawn; standing gives the face | 08 |
| Less of a sticker (weak spot) | Bob goes through the same light, shadow and outline passes; his darkest shaded green still meets the contrast relation | 08 |
| Bob's legs stay readable (weak spot) | draw a frozen picture with 100 bugs around him and count the share of his outline still visible: at least 95% | 09 |
| Move lengths | compare the table above with the fight's ticks | 08 for the hero, 09 for enemies |
| Limits on marks, voices, numbers, holds and shake | run a crowd through the picture code and read the counts | 10 |
| Effects stay out of the rules | a replay gives the same fingerprints with effects on and off | 10 |
| Pictures a second | step 03's measuring tool at 100 and at 300 enemies, at least 60, aim 120 | 10 |
| Time on the graphics chip | read the chip's time for each part against the cost table | 10 |
| Finds readable without colour (weak spot) | each rank has its own outline, column height and ground mark, all greys | 11 |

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

- Camera: the sketch's tilt, turn and field of view, from a little farther away
  (24 m, not 22.5 m); a net lead of 1.2 m and smoothing of
  about 0.2 s with its trail cancelled. The sketch itself trails slightly
  behind; this leads.
- Sizes: Bob 1.5 m, pale ground to 7 m, fade to ink by 14 m.
- Legs in a crowd: pale ring plus outline drawn through; see-through bugs turned
  down.
- Bob's colour: the final pass reads three amounts instead of one.
- Bob shows his back when running toward the top of the picture.
- Splashes fade within 4 s; shake at most 0.2 m; a hold at most once in 0.25 s.
- The cost shares, all targets.
- Move lengths, where the sketch gave none.
- Sound is our own code, not Blood's `audio` package.

Wishes for other documents and later steps (nothing there was changed here):

- The fight document: confirm run speed, sweep interval, dash wait, warning
  times and the number of find ranks. Its timings replace the ones here.
- The architecture: today's camera (tilt 0.96, distance 30, field of view 0.60, no fixed
  turn) gives way to the one above, in the step that first takes input, so that clicks match.
- The person, if wanted: approve fetching Blood's own `audio`, `math`, `noise`
  and `materials` packages. Their names are listed in the installed Blood, their
  code is not, so none is used.
