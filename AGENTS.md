# AGENTS.md — Gravity Melee

Instructions for AI agents working in this repo (Codex, Claude Code, Hermes,
or any coding agent). Humans: see README.md.

## What this is

Vanilla JS + canvas space melee built from SC2 (Ur-Quan Masters) inspiration.
Zero build step — edit files, push, GitHub Pages serves it live at
https://rhombusmaximus.github.io/gravity-melee/. The `AGENTS.md` you are
reading rides with the repo so any agent inherits these rules.

Owner: RhombusMaximus (platform logins: therhomb@gmail.com).

## Non-negotiable rules

1. **Deploy discipline — the #1 way to break production.**
   Every deploy must bump `GM.VERSION` **and** every `?v=NNN` cache-bust tag
   on script tags **in the same commit**. Browsers will serve stale JS
   otherwise; users see frozen canvases from old versions.

2. **SC2 attribution everywhere.** Gravity Melee derives from concepts in
   Star Control II. Credit **Fred Ford & Paul Reiche III / Toys for Bob**
   wherever the game lives (title screen, README, repo description). Never
   remove or weaken this.

3. **Verify visually with COMPOSITE view.** Never trust pixel buffers /
   canvas dumps alone — screenshot the live page and inspect it, check HUD
   anchors, fonts, and sprite loading. Headless node harness verifies sim
   logic, not the render.

4. **Sprites/music attribution.** SC2-derived assets (sprites, ProTracker
   modules) come from ~/rea-targets/uqm-upstream REA work. Keep the original
   credits files alongside anything shipped from there.

## Architecture (for changes that survive)

- Single-file JS modules, no bundler. Dual-canvas: world layer + HUD layer.
- Fixed timestep: simulation via `world.step(1/60)` — never tie sim to rAF.
- Sim-before-render in the loop; camera-space rendering for the world layer.
- Headless verification: run matches by stepping `world.step(1/60)` directly;
  AI-vs-AI duel sweeps with 0 crashes / 0 stalemates is the smoke test.
- Minimap, camera, star density, asteroid placement, survival waves all
  derive from `GM.W`/`GM.H` or the `PHYS` block — change those, and the rest
  adapts. Prefer updating the constants.
- Music: miniprotracker vendored under assets/, jukebox at music.html
  (press O on title). ProTracker engine fixes belong upstream in
  RhombusMaximus/miniprotracker first, then get vendored here.

## Verification protocol

- Smoke: headless AI duel sweep + version string check on the live site
  after every deploy.
- Visual: screenshot render + COMPOSITE view (fonts, HUD, sprites).
- Performance: full arena is 8000×8000 with big asteroid fields — watch the
  frame budget when adding per-entity cost.

## Known-dead ends (don't rediscover them)

- Creating a new `Image()` from a large data URI per frame → sprite load
  race / render crash. Cache images once.
- Keyboard events without dispatching keydown+keyup **pairs** for synthetic
  input → stuck keys in the sim.
- Freezing the sim during screenshots is required; unfrozen sim changes
  what you capture mid-step.
- PAT renewal: if pushes fail auth, the token expired — rotate, never
  disable auth.
