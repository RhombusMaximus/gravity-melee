// gravity-melee :: main loop, input, game states, camera
(function (GM) {
  const { U } = GM;

  const cv = document.getElementById('cv');
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const hud = document.getElementById('hud');
  const hg = hud.getContext('2d');
  hud.imageSmoothingEnabled = false;   // wait: text/HUD want crispness but the
  // 640x360 canvas is CSS-stretched; keep smoothing off for the pixel look

  GM.paused = false;
  GM.speed = 1;
  GM.debugAI = false;
  GM.humanShip = null;
  GM.humanTarget = null;     // tab-target lock
  GM.state = 'title';        // 'title' | 'play' | 'victory'
  GM.world = null;

  const keys = {};

  // ---------- input ----------
  window.addEventListener('keydown', (e) => {
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    GM.A.ensure(); GM.A.resume();

    // render + play music on the first user interaction (any key — this
    // must come before any early-return key handling so the title theme
    // starts regardless of which key wakes the page)
    if (!GM._musicInit) {
      GM._musicInit = true;
      GM.A.renderMusic().then(function () {
        if (GM.state === 'title') GM.A.startMusic('hyper');
      });
    }

    // Music keepalive: on EVERY keydown, fix suspended contexts and
    // restart dead sources. Each keydown IS a user gesture, so resume()
    // always works here. The key: STOP the dead source FIRST, then
    // resume, then start a fresh source — a source started on a
    // suspended context produces silence forever.
    if (GM.A.ctx && GM.A.ctx.state === 'suspended') {
      GM.A.stopMusic();   // clear the dead source so startMusic can retry
      GM.A.ctx.resume();
    }
    if (GM.A.musicReady && GM.A.musicOn && !GM.A.musicSrc && (GM.state === 'title' || GM.state === 'select')) {
      GM.A.startMusic('hyper');
    } else if (GM.A.musicReady && GM.A.musicOn && !GM.A.musicSrc && GM.state === 'play') {
      GM.A.startMusic('battle');
    }

    if (keys[e.code]) return;      // ignore autorepeat
    keys[e.code] = true;

    const c = e.code;

    // global keys
    if (c === 'KeyM') { GM.A.toggleMute(); return; }
    if (c === 'KeyN') { GM.A.toggleMusic(); return; }
    if (c === 'BracketLeft' || c === 'BracketRight') {
      if (c === 'BracketLeft') GM.A.volDown();
      else GM.A.volUp();
      GM.A.SND.ui();
      return;
    }
    if (c === 'Semicolon' || c === 'Quote') {
      if (c === 'Semicolon') GM.A.sfxDown();
      else GM.A.sfxUp();
      GM.A.SND.ui();
      return;
    }
    if (c === 'KeyP' && GM.state === 'play') { GM.paused = !GM.paused; GM.A.SND.ui(); return; }
    if (c === 'KeyG') { GM.debugAI = !GM.debugAI; return; }
    if (c === 'Minus' || c === 'Equal') {
      if (c === 'Minus') GM.speed = Math.max(0.25, +(GM.speed / 2).toFixed(2));
      else GM.speed = Math.min(4, +(GM.speed * 2).toFixed(2));
      GM.A.SND.ui();
      return;
    }

    if (window.GM.INTRO && GM.state === 'intro') {
      if (c === 'Escape' || c === 'Space' || c === 'Enter') GM.INTRO.skip();
      return;
    }

    if (GM.state === 'title') {
      if (c === 'Digit1') enterSelect(GM.MODES[0]);
      else if (c === 'Digit2') enterSelect(GM.MODES[1]);
      else if (c === 'Digit3') enterSelect(GM.MODES[2]);
      else if (c === 'Digit5') enterSelect(GM.MODES[3]);
      else if (c === 'Digit4' && GM.HYPER) {
        GM.HYPER.init();
        GM.state = 'hyper';
        GM.A.startMusic('hyper');
      }
      else if (c === 'KeyO') { window.location.href = 'music.html'; }
      else if (c === 'KeyC') { GM.credT0 = GM.clockT || 0; GM.state = 'credits'; }
      else if (c === 'KeyW' && window.GM.INTRO) { GM.A.stopMusic(); GM.INTRO.begin(); GM.state = 'intro'; }
      return;
    }

    if (GM.state === 'credits') {
      if (c === 'Escape' || c === 'KeyC') GM.state = 'title';
      return;
    }

    if (GM.state === 'select' && GM.sel) {
      const sel = GM.sel;
      if (c === 'Escape') { GM.state = 'title'; GM.sel = null; }
      else if (c === 'KeyA' || c === 'ArrowLeft') cycleSlot(sel, -1);
      else if (c === 'KeyD' || c === 'ArrowRight') cycleSlot(sel, 1);
      else if (c === 'KeyW' || c === 'ArrowUp') { sel.cur = (sel.cur + sel.idx.length - 1) % sel.idx.length; GM.A.SND.ui(); }
      else if (c === 'KeyS' || c === 'ArrowDown') { sel.cur = (sel.cur + 1) % sel.idx.length; GM.A.SND.ui(); }
      else if (c === 'KeyR') { randomLoadout(sel); GM.A.SND.ui(); }
      else if (c === 'Enter' || c === 'KeyF') deploySelection();
      return;
    }

    if (GM.state === 'victory') {
      if (c === 'KeyR') startGame(GM.world.mode, GM.lastPicks);
      else if (c === 'Escape') { GM.state = 'title'; GM.A.startMusic('hyper'); }
      return;
    }

    // play state
    if (GM.state === 'play') {
      if (c === 'KeyF') possessNext();
      else if (c === 'KeyX') releaseShip();
      else if (c === 'Tab') cycleTarget();
      else if (c === 'KeyC') orderFocusFire();
      else if (c === 'Escape') { GM.state = 'title'; GM.world = null; GM.humanShip = null; GM.humanTarget = null; GM.playerTeam = null; GM.A.startMusic('hyper'); }
    }
  });

  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  // click/tap anywhere skips the intro (or dismisses the end card)
  window.addEventListener('pointerdown', () => {
    if (window.GM.INTRO && GM.INTRO.phase !== 'off') GM.INTRO.skip();
  });


  // ---------- possession ----------
  // Squadron control: you are P1's team (first ship of first team) from match
  // start. F cycles only your living ships; the unheld ones fly as AI wingmen.
  // When your ship dies the helm auto-jumps to a living teammate.
  function possessNext() {
    const mine = GM.world.ships.filter((s) => !s.dead && s.team === GM.playerTeam);
    if (!mine.length) return;

    let idx = GM.humanShip ? mine.indexOf(GM.humanShip) : -1;
    // first press: take P1 if unheld, else next living ship
    idx = (idx + 1) % mine.length;
    const target = mine[idx];
    if (GM.humanShip && GM.humanShip !== target) releaseShip(false);
    GM.humanShip = target;
    target.human = true;
    target.ctrl = { thrust: 0, turn: 0, fire: false, special: false, brake: false };  // kill stale AI controls
    target.aiBrain = target.aiBrain || GM.AI.mkBrain();
    GM.A.SND.possess();
    GM.FX.float(target.x, target.y - 18, 'HELM: ' + target.name, '#fff');
    autoAcquireTarget();
  }

  // when the player's ship dies, hop to a living teammate instead of going
  // to spectate (called from the step loop)
  function onPlayerShipDeath() {
    if (!GM.humanShip) return;
    releaseShip(false);
    const mine = GM.world.ships.filter((s) => !s.dead && s.team === GM.playerTeam);
    // prefer P1 if still alive, else the first living teammate
    const next = (GM.world.p1 && !GM.world.p1.dead) ? GM.world.p1 : mine[0];
    if (!next && GM.world.survival) return;   // survival: no teammates to hop to
    if (next) {
      GM.humanShip = next;
      next.human = true;
      next.ctrl = { thrust: 0, turn: 0, fire: false, special: false, brake: false };
      next.aiBrain = next.aiBrain || GM.AI.mkBrain();
      GM.A.SND.possess();
      GM.FX.float(next.x, next.y - 18, 'HELM: ' + next.name, '#fff');
      autoAcquireTarget();
    }
  }

  // ---------- squadron orders ----------
  // C = focus fire: all AI wingmen on your team lock your current target
  // for the next 12 seconds.
  function orderFocusFire() {
    const me = GM.humanShip;
    const tgt = GM.humanTarget;
    if (!me || !tgt || tgt.dead) return;
    let n = 0;
    for (const s of GM.world.ships) {
      if (s.dead || s.team !== me.team || s === me) continue;
      if (s.aiBrain) {
        s.aiBrain.tgt = tgt;
        s.aiBrain.orderT = 12;         // seconds of forced lock
        s.aiBrain.retargetT = 12;      // suppress normal retargeting while ordered
        n++;
      }
    }
    if (n) {
      GM.A.SND.ui();
      GM.FX.float(me.x, me.y - 30, n + 'x FOCUS: ' + tgt.name, GM.TEAMS[me.team].glow);
    }
  }

  function releaseShip(playSound = true) {
    if (!GM.humanShip) return;
    const s = GM.humanShip;
    s.human = false;
    s.humanInput = null;
    s.ctrl = { thrust: 0, turn: 0, fire: false, special: false, brake: false };
    GM.humanShip = null;
    GM.humanTarget = null;
    // NOTE: playerTeam is intentionally NOT cleared — X releases the helm but
    // keeps your squadron; the camera stays on your team via spectate
    if (playSound) GM.A.SND.ui();
  }

  // ---------- tab targeting ----------
  function hostiles() {
    const me = GM.humanShip;
    if (!me) return [];
    return GM.world.ships.filter((s) => !s.dead && s.team !== me.team);
  }

  function autoAcquireTarget() {
    const foes = hostiles();
    if (!foes.length) { GM.humanTarget = null; return; }
    // nearest hostile, or keep current lock if still alive
    if (GM.humanTarget && !GM.humanTarget.dead && foes.includes(GM.humanTarget)) return;
    let best = foes[0], bd = Infinity;
    for (const f of foes) {
      const w = U.wrapDelta(GM.humanShip.x, GM.humanShip.y, f.x, f.y);
      const d = U.len(w.x, w.y);
      if (d < bd) { bd = d; best = f; }
    }
    GM.humanTarget = best;
    GM.A.SND.ui();
  }

  function cycleTarget() {
    const foes = hostiles();
    if (!foes.length) { GM.humanTarget = null; return; }
    let idx = foes.indexOf(GM.humanTarget);
    idx = (idx + 1) % foes.length;
    GM.humanTarget = foes[idx];
    GM.A.SND.ui();
    GM.FX.float(GM.humanTarget.x, GM.humanTarget.y - 18, 'TGT: ' + GM.humanTarget.name, GM.TEAMS[GM.humanTarget.team].P);
  }

  // ---------- fleet assembly (ship select) ----------
  // Super Melee style: every ship has a point cost; your team must fit the
  // mode's budget. Unpicked slots (and enemy teams) auto-fill under it.
  function affordable(sel, slotIdx, shipIdx) {
    // v0.53: in survival the budget governs the ENEMY waves, not the
    // player — the player's single pick is free (including the 66-pt
    // Precursor Vessel)
    if (sel.mode.key === '5') return true;
    let sum = 0;
    sel.idx.forEach((j, k) => { if (k !== slotIdx && j >= 0) sum += GM.SHIPS[j].cost; });
    return sum + GM.SHIPS[shipIdx].cost <= sel.mode.budget;
  }

  function cycleSlot(sel, dir) {
    const n = GM.SHIPS.length;
    let j = sel.idx[sel.cur] < 0 ? 0 : sel.idx[sel.cur];
    for (let step = 0; step < n; step++) {
      j = (j + dir + n) % n;
      if (affordable(sel, sel.cur, j)) {
        sel.idx[sel.cur] = j;
        // v0.49: a full-budget ship (the 66-pt Precursor) clears the other
        // slots — it flies alone
        if (GM.SHIPS[j].cost >= sel.mode.budget) {
          sel.idx.forEach((_, k) => { if (k !== sel.cur) sel.idx[k] = -1; });
        }
        GM.A.SND.ui();
        return;
      }
    }
  }

  function randomLoadout(sel) {
    for (let k = 0; k < sel.idx.length; k++) {
      const afford = [];
      GM.SHIPS.forEach((s, j) => {
        if (affordable(sel, k, j)) afford.push(j);
      });
      if (afford.length) sel.idx[k] = U.pick(afford);
      else sel.idx[k] = -1;   // budget exhausted (e.g. a Precursor took it all)
    }
  }

  function enterSelect(mode) {
    const sel = { mode, cur: 0, idx: [] };
    for (let i = 0; i < mode.teams[0]; i++) sel.idx.push(0);
    randomLoadout(sel);
    GM.sel = sel;
    GM.state = 'select';
    GM.A.SND.ui();
    // try to start the hyperspace theme right now — the user just
    // pressed a key (this IS a user gesture), so the AudioContext
    // should be running and startMusic should succeed
    GM.A.startMusic('hyper');
  }

  function deploySelection() {
    const sel = GM.sel;
    const picks = [sel.idx.filter((j) => j >= 0).map((j) => GM.SHIPS[j].key)];
    startGame(sel.mode, picks);
    GM.sel = null;
  }

  // ---------- game flow ----------
  function startGame(mode, picks) {
    GM.world = new GM.World(mode, picks ? { picks, survival: mode.key === '5' } : { survival: mode.key === '5' });
    // capture the actual deployed ships for rematch (same fleet matchup)
    GM.lastPicks = GM.world.teams.map(function (team) {
      return team.map(function (s) { return s.spec.key; });
    });
    GM.state = 'play';
    GM.paused = false;
    GM.humanShip = null;
    GM.humanTarget = null;
    GM.playerTeam = 0;         // P1 = first ship of first team; camera anchors here
    GM.FX.init();
    GM.R.init();
    GM.A.renderMusic().then(function () { GM.A.startMusic('battle'); });
    GM.A.SND.ui();
  }

  // ---------- human input mapping ----------
  function humanInput() {
    if (!GM.humanShip) return null;
    return {
      thrust: keys['KeyW'] ? 1 : 0,
      turn: (keys['KeyA'] ? -1 : 0) + (keys['KeyD'] ? 1 : 0),
      strafe: (keys['KeyQ'] ? -1 : 0) + (keys['KeyE'] ? 1 : 0),
      fire: !!keys['Space'],
      special: !!keys['ShiftLeft'] || !!keys['ShiftRight'],
      brake: !!keys['KeyS'],
    };
  }

  // ---------- camera ----------
  // camera always tracks ONE ship, never a fuzzy centroid:
  // your held ship -> P1 (if alive) -> P1's first living teammate -> any survivor
  function cameraAnchor() {
    if (GM.humanShip && !GM.humanShip.dead) return GM.humanShip;
    const w = GM.world;
    if (!w) return null;
    if (w.p1 && !w.p1.dead) return w.p1;
    if (GM.playerTeam !== null && GM.playerTeam !== undefined) {
      const mate = w.ships.find((s) => !s.dead && s.team === GM.playerTeam);
      if (mate) return mate;
    }
    return w.ships.find((s) => !s.dead) || null;
  }

  function updateCamera(dt) {
    const me = cameraAnchor();
    let fx, fy;
    if (me) {
      fx = me.x + me.vx * 0.35;      // lead the ship slightly with its velocity
      fy = me.y + me.vy * 0.35;
    } else {
      fx = GM.CAM.x; fy = GM.CAM.y;
    }

    // ----- dynamic zoom: close to target = zoomed in -----
    const tgt = GM.humanTarget;
    let zoomWant = GM.ZOOM.min;
    if (me && tgt && !tgt.dead && GM.humanShip) {
      const w = U.wrapDelta(me.x, me.y, tgt.x, tgt.y);
      const dist = U.len(w.x, w.y);
      const z = GM.ZOOM;
      // dist close->far maps to zoom max->min (smoothstep: gradual at mid-range,
      // steeper near close — keeps the target inside the viewport)
      const t = U.clamp((dist - z.close) / (z.far - z.close), 0, 1);
      const tt = t * t * (3 - 2 * t);   // smoothstep: 0→1 with ease-in/out
      zoomWant = z.max - (z.max - z.min) * tt;
      // frame the duel: bias the camera midpoint toward the target —
      // stronger pull when zoomed in, so the target stays on-screen
      const bias = 0.30 * (1 - tt);   // up to 30% pull when at max zoom
      fx = U.wrapX(fx + w.x * bias);
      fy = U.wrapY(fy + w.y * bias);
    }
    GM.CAM.focus = { x: fx, y: fy };
    // smooth zoom chase (slower than the pan so it doesn't feel twitchy)
    const zk = 1 - Math.pow(0.05, dt);
    GM.zoomCur += (zoomWant - GM.zoomCur) * zk;

    // smooth pan
    const w = U.wrapDelta(GM.CAM.x, GM.CAM.y, fx, fy);
    const k = 1 - Math.pow(0.001, dt);        // ~fast catch-up
    GM.CAM.x = U.wrapX(GM.CAM.x + w.x * k);
    GM.CAM.y = U.wrapY(GM.CAM.y + w.y * k);
  }

  // ---------- loop ----------
  let last = performance.now();
  let acc = 0;
  const STEP = GM.PHYS.dt;

  function frame(now) {
    requestAnimationFrame(frame);
    let real = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (GM.state === 'hyper' && !GM.paused) {
      const hdt = Math.min(0.05, real * GM.speed);
      // FX.update decays screenshake/particles — without it, a quake from a
      // landing keeps shaking the hyperspace view forever
      GM.FX.update(hdt);
      if (GM.HYPER.land && GM.LANDER) GM.LANDER.update(hdt);
      else GM.HYPER.update(hdt);
    }

    if (window.GM.INTRO && GM.state === 'intro') GM.INTRO.update(real, now);

    const simming = (GM.state === 'play' && !GM.paused) || GM.state === 'victory';
    if (simming) {
      GM.humanShip && (GM.humanShip.humanInput = humanInput());
      acc += real * GM.speed;
      let steps = 0;
      let winnerJustSet = false;
      while (acc >= STEP && steps < 8) {
        GM.world.step(STEP);
        // death mid-step: hop the helm to a living teammate (squadron)
        if (GM.humanShip && GM.humanShip.dead) { onPlayerShipDeath(); }
        if (GM.world.winner !== null && GM.state === 'play') {
          GM.state = 'victory';
          // play the winning ship's original SC2 victory ditty
          if (GM.world.survival) {
            // survival: the player fell — play their ship's ditty as a sting
            const p1s = GM.world.teams[0][0];
            if (p1s && p1s.spec.key) GM.A.playVictoryDitty(p1s.spec.key);
            else GM.A.SND.victory();
          } else if (GM.world.winner >= 0) {
            const ws = GM.world.teams[GM.world.winner];
            if (ws && ws[0] && ws[0].spec.key) GM.A.playVictoryDitty(ws[0].spec.key);
            else GM.A.SND.victory();
          } else {
            GM.A.SND.victory();   // draw
          }
          winnerJustSet = true;
          break;
        }
        acc -= STEP;
        steps++;
      }
      if (steps >= 8) acc = 0;
      updateCamera(real * GM.speed);
    }

    draw(now / 1000);
  }

  function draw(t) {
    GM.clockT = t;
    // intro cutscene owns both layers
    if (window.GM.INTRO && (GM.state === 'intro' || (GM.INTRO.phase !== 'off' && GM.state === 'title'))) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, GM.WV, GM.WH);
      g.restore();
      hg.clearRect(0, 0, GM.VW, GM.VH);
      GM.INTRO.draw(hg, t * 1000);
      return;
    }
    // screenshake (never in victory) — applied to the world layer only
    const sh = GM.state === 'victory' ? 0 : GM.FX.shake;
    g.save();
    if (sh > 0.1) g.translate(U.rand(-sh, sh) | 0, U.rand(-sh, sh) | 0);

    // ===== WORLD LAYER (#cv, 2304x1296) =====
    if (GM.state === 'credits') {
      GM.R.drawCredits(g, t);
      g.restore();
      hg.clearRect(0, 0, GM.VW, GM.VH);
      return;
    }
    if (GM.state === 'hyper') {
      if (GM.HYPER.land && GM.LANDER) {
        GM.LANDER.drawWorld(g, t);
        g.restore();
        hg.clearRect(0, 0, GM.VW, GM.VH);
        GM.LANDER.drawHUD(hg, t);
        return;
      }
      GM.HYPER.drawWorld(g, t);
      g.restore();
      hg.clearRect(0, 0, GM.VW, GM.VH);
      GM.HYPER.drawHUD(hg, t);
      return;
    }
    g.fillStyle = '#04060c';
    g.fillRect(-30, -30, GM.WV + 60, GM.WH + 60);

    if (GM.world && (GM.state === 'play' || GM.state === 'victory')) {
      GM.R.drawWorld(g, GM.world, t);
    } else {
      // title background: idle demo world (silent, recreated when it ends)
      if (!GM.demoWorld || GM.demoWorld.winner !== null) {
        GM.demoWorld = new GM.World(GM.MODES[1], { demo: true });
        GM.FX.init();
        GM.R.init();
      }
      GM.SILENT = true;
      GM.demoWorld.step(1 / 60);
      GM.SILENT = false;
      // camera follows the demo's P1 anchor (handled by cameraAnchor)
      const savedHuman = GM.humanShip;
      const savedWorld = GM.world;
      const savedTeam = GM.playerTeam;
      GM.humanShip = null;
      GM.world = GM.demoWorld;
      GM.playerTeam = 0;
      updateCamera(1 / 60);
      GM.humanShip = savedHuman;
      GM.world = savedWorld;
      GM.playerTeam = savedTeam;
      GM.R.drawWorld(g, GM.demoWorld, t);
    }
    g.restore();

    // ===== HUD LAYER (#hud, 640x360) =====
    hg.clearRect(0, 0, GM.VW, GM.VH);
    if (GM.world && (GM.state === 'play' || GM.state === 'victory')) {
      GM.R.drawTargeting(hg, GM.world, t);
      GM.R.drawHUD(hg, GM.world);
      if (GM.debugAI) GM.R.drawDebug(hg, GM.world);
      if (GM.state === 'play') {
        if (GM.paused) GM.R.pausedOverlay(hg);
      } else {
        GM.R.victory(hg, GM.world);
      }
    } else if (GM.state === 'select' && GM.sel) {
      GM.R.select(hg, t, GM.sel);
    } else {
      GM.R.title(hg, t);
    }
  }

  // boot
  GM.FX.init();
  GM.R.init();
  if (GM.A.loadContent) GM.A.loadContent();
  if (GM.preloadSprites) GM.preloadSprites();   // decode SC2 sprites early
  // first-time visitors: play the SC2 intro once (skip anytime)
  let seen = null;
  try { seen = localStorage.getItem('gm_intro_seen'); } catch (e) {}
  if (!seen && window.GM.INTRO) {
    GM.state = 'intro';
    GM.INTRO.begin();
  }
  requestAnimationFrame(frame);
})(window.GM);