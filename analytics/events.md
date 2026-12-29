# Events

- **App id:** `arpg-blood`
- **Wrapper:** `web/analytics.js`, `track(event, props)`
- **Where it goes:** counted on this Mac only, nothing is sent. The totals are on
  `counts.html` beside the game.
- **Platform:** `web`
- **On every event:** `app`, `app_version`, `platform`, `build`

| Event | When it fires | Properties | Question | Status |
|---|---|---|---|---|
| `game_opened` | the first picture of a page is drawn | `load_ms`: milliseconds since the page was opened | does the game open, and how often does the person come back | live |
| `game_load_failed` | the game cannot start | `reason`: `no_webgl`, `module_failed` or `start_failed` | does the game open every time | live |
| `run_started` | Bob first stands in the arena or a dungeon; again when he stands up after a fall, and when the page comes back from the back/forward cache | `place`: `arena` or `dungeon` | does the person use the dash as a normal way to move, and how long do they stay in a run | live |
| `run_ended` | Bob falls, a dungeon is finished, or the page goes away during a run; each stretch a `run_started` opened gets its own | `reason`: `died`, `finished` or `closed` (`restarted` is kept for a restart by hand, which the game does not have, so it is not sent); `duration_ms`: time played; `move_orders`, `dashes`, `kills`, `sweeps`, `flares`: counts | do both skills get used (`flares` at 0 in most runs means the second is not worth its key); under 5 dashes a minute means the dash is not worth pressing | live |
| `frame_rate_sampled` | a fight ends: Bob falls, a dungeon is finished, or the page goes away during a run | `average_fps`: pictures a second over the fight; `slow_frames`: pictures more than 18 ms after the one before; `enemies_in_view_max`; `duration_ms`: the time those pictures cover, a hidden tab left out | does real play stay as smooth as the measured run: `average_fps` at 60 or more in nine of ten fights | live |
| `sound_toggled` | the sound key `M` is pressed | `on`: true or false | does the sound stay on | live |
| `hero_revived` | Bob stands again after a fall: the arena starts again, or in a dungeon he is back at the last lit lamp | `wait_ms`: from the fall to control | does a fall lead to another try: divided by `run_ended` with reason `died`, above three in four means the fight makes the person press on | live |
| `find_dropped` | a find lands on the ground | `find_id`: its number in `docs/fight.md`; `rarity`: `pebble`, `shell` or `pearl`; `run_ms`: time played in the run | do finds turn up early enough | live |
| `find_collected` | Bob's tongue takes a find | `find_id`, `rarity`, `run_ms` as above; `changes_move`: true or false; `held_count`: places filled after it | are the finds that change a move picked up: in most runs the first one with `changes_move` true comes before `run_ms` 150000 | live |
| `dungeon_started` | a dungeon run begins: the page opens one, or `N` or `R` after finishing one | `dungeon_number`; `started_by`: `opened`, `next` or `again` | do people go on to the next dungeon: `next` or `again` follows most finishes | live |
| `hero_fell` | Bob's life reaches 0 in a dungeon | `dungeon_number`; `room_index`: 0 the start, rising along the way to the hall, the side room last; `run_ms`: time played; `enemies_near`: enemies within 5 m | where do people fall | live |
| `hero_returned` | Bob has control again after a fall in a dungeon | `return_ms`: from the last blow to the first moment he can move | is the return quick: never above 2000 | live |
| `dungeon_finished` | the last lamp is lit | `dungeon_number`; `duration_ms`: time played; `falls`; `kills`; `finds`: finds taken | do people finish a dungeon: more than half of the started ones | live |
