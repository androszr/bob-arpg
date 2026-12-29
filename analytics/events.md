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
