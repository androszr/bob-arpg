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
| `run_started` | Bob first stands in the arena; again when he stands up after a fall, and when the page comes back from the back/forward cache | `place`: `arena` | does the person use the dash as a normal way to move, and how long do they stay in a run | live |
| `run_ended` | Bob falls, or the page goes away during a run; each stretch a `run_started` opened gets its own | `reason`: `died` or `closed` (`restarted` is kept for a restart by hand, which the game does not have, so it is not sent); `duration_ms`: time played; `move_orders`, `dashes`, `kills`, `sweeps`, `flares`: counts | do both skills get used (`flares` at 0 in most runs means the second is not worth its key); under 5 dashes a minute means the dash is not worth pressing | live |
| `hero_revived` | the arena starts again after a fall | `wait_ms`: from the fall to control | does a fall lead to another try: divided by `run_ended` with reason `died`, above three in four means the fight makes the person press on | live |
