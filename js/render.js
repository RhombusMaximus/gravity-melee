// gravity-melee :: rendering — baked pixel planet/moon, camera-space HUD, menus
(function (GM) {
  const { U } = GM;
  const R = { planetCv: null, moonCv: null, planetImg: null, planetFrames: null, planetKey: null };

  const WS_IMG = {};
  // weapon sprites that should NOT cycle animation frames — elongated
  // projectiles (shells, missiles) look like they're spinning when
  // frame cycling stacks on the velocity rotation; show frame 0 only
  const STATIC_WEAPON = { orz: true, human: true, druuge: true, urquan: true };
  // FACING sheets (v0.52): rotational pre-rotated frame sets like the blazer
  // sheet — the frame is picked by travel direction and the canvas is NOT
  // rotated. The Umgah cone (48 facings, ~7.5°/frame CCW from north) and
  // the Supox glob (6 facings at 60°) were previously time-cycled AND
  // rotated = a double-rotation that read as a spinning graphic.
  const FACING_WEAPON = { umgah: 48, supox: 6 };
  R.preloadWeapons = () => {
    const C = GM.CONTENT && GM.CONTENT.weaponsprites;
    if (!C) return;
    for (const sp of Object.keys(C)) {
      if (WS_IMG[sp]) continue;
      WS_IMG[sp] = C[sp].f.map((uri) => { const i = new Image(); i.src = uri; return i; });
    }
    if (GM.CONTENT.boomsprites && !R.boomImgs) {
      R.boomImgs = GM.CONTENT.boomsprites.f.map((uri) => { const i = new Image(); i.src = uri; return i; });
    }
    if (C['chmmr_sat'] && !R.satImgs) {
      R.satImgs = C['chmmr_sat'].f.map((uri) => { const i = new Image(); i.src = uri; return i; });
    }
    if (C['shofixti_destruct'] && !R.destructImgs) {
      R.destructImgs = C['shofixti_destruct'].f.map((uri) => { const i = new Image(); i.src = uri; return i; });
    }
  };
  R.init = () => {
    R.preloadWeapons();
    R.planetCv = bakePlanet(GM.PHYS.planet.r, [
      '#3d2418', '#5a3a26', '#7a4a30', '#96653d', '#b07a48', '#c9975e',
    ]);
    R.moonCv = bakePlanet(GM.PHYS.moon.r, [
      '#2a2d36', '#3c414e', '#565d6e', '#6e778a', '#8b95ab',
    ]);
    R.pickPlanet();
    R.preloadCaptains();
  };

  // ---- Star Control II planet discs (js/content.js, CC BY-NC-SA 2.5) ----
  // Each match picks a random SC2 world for the planet AND a different one
  // for the moon. Gas giants, magma, the Rainbow Worlds and radioactive
  // worlds get palette-cycled "flowing" frames, the classic SC2
  // color-table animation trick.
  R.moonImg = null;
  R.moonFrames = null;
  R.moonKey = null;

  R.pickPlanet = () => {
    R.planetImg = null;
    R.planetFrames = null;
    R.moonImg = null;
    R.moonFrames = null;
    const C = GM.CONTENT;
    const keys = C && C.planets ? Object.keys(C.planets) : [];
    if (!keys.length) return;
    const key = U.pick(keys);
    R.planetKey = key;
    const img = new Image();
    img.onload = () => {
      if (R.planetKey !== key) return;   // a new match re-picked meanwhile
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      R.planetImg = cv;
      if (C.cycle.includes(key)) R.bakeCycle(cv);
    };
    img.src = C.planets[key];

    // moon: a DIFFERENT planet type, so the pair looks intentional
    const moonKeys = keys.filter((k) => k !== key);
    const mkey = moonKeys.length ? U.pick(moonKeys) : key;
    R.moonKey = mkey;
    const mimg = new Image();
    mimg.onload = () => {
      if (R.moonKey !== mkey) return;
      const cv = document.createElement('canvas');
      cv.width = mimg.width; cv.height = mimg.height;
      cv.getContext('2d').drawImage(mimg, 0, 0);
      R.moonImg = cv;
      if (C.cycle.includes(mkey)) R.moonFrames = R.bakeCycleFrames(cv);
    };
    mimg.src = C.planets[mkey];
  };

  // bake N palette-rotation frames from a disc canvas; returns the frame list.
  // v0.51: REFLECTION at the ramp ends, not clamping — clamping collapsed
  // all colors past the ramp's top onto ONE color, so the peak-shift frames
  // showed the gas bands flattened into a single hue ("no weather" glitch).
  // Reflection mirrors back down the ramp, so every pixel keeps its own
  // color and the bands stay distinct at every shift. Wrap-around is still
  // forbidden (that was the black-blob bug: bright pixels landing on the
  // dark ramp end).
  R.bakeCycleFrames = (src) => {
    const w = src.width, h = src.height;
    const d = src.getContext('2d').getImageData(0, 0, w, h).data;
    const seen = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 16) continue;
      seen.set((d[i] << 16) | (d[i + 1] << 8) | d[i + 2], 0);
    }
    if (seen.size < 2) return null;
    const lum = (c) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.6 + (c & 255) * 0.1;
    const ramp = [...seen.keys()].sort((a, b) => lum(a) - lum(b));
    const idx = new Map(ramp.map((c, i) => [c, i]));
    const top = ramp.length - 1;
    const N = 10;
    // v0.51: clean triangle 0,1,2,3,4,5,4,3,2,1 — the old 12-frame
    // formula duplicated the extreme frames (5&6, 11&0 were identical
    // pairs), which read as a stutter/hitch twice per cycle — the
    // "glitchy" flicker. This sequence has NO consecutive duplicates.
    const frames = [];
    for (let f = 0; f < N; f++) {
      let shift = f < 5 ? f : 10 - f;
      const fd = new Uint8ClampedArray(d.length);
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a < 16) continue;
        let j = idx.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) + shift;
        if (j > top) j = top - (j - top);   // reflect back down the ramp
        if (j < 0) j = -j;
        const k = ramp[j];
        fd[i] = k >> 16; fd[i + 1] = (k >> 8) & 255; fd[i + 2] = k & 255; fd[i + 3] = a;
      }
      const fcv = document.createElement('canvas');
      fcv.width = w; fcv.height = h;
      fcv.getContext('2d').putImageData(new ImageData(fd, w, h), 0, 0);
      frames.push(fcv);
    }
    return frames;
  };

  // pre-bake N palette-rotation frames: every pixel's color advances along
  // the luminance-sorted palette ramp, one step per frame
  R.bakeCycle = (src) => {
    R.planetFrames = R.bakeCycleFrames(src);
  };

  // the planet canvas to draw this frame: cycled frame, plain SC2 disc, or
  // the baked procedural fallback while the image loads
  R.planetFrame = (t) => {
    if (!R.planetImg) return R.planetCv;
    if (R.planetFrames && R.planetFrames.length) {
      return R.planetFrames[Math.floor((t || 0) * 2.5) % R.planetFrames.length];   // v0.51: 9fps read as flicker — 2.5fps ≈ the SC2 color-cycle feel
    }
    return R.planetImg;
  };

  function bakePlanet(r, ramp) {
    const d = r * 2;
    const cv = document.createElement('canvas');
    cv.width = d; cv.height = d;
    const g = cv.getContext('2d');
    const craters = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 5; i++) {
      const a = rnd() * U.TAU, rr = rnd() * (r - 6);
      craters.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, r: 1.5 + rnd() * 3.5 });
    }
    for (let py = 0; py < d; py++) {
      for (let px = 0; px < d; px++) {
        const dx = px - r + 0.5, dy = py - r + 0.5;
        const dist = U.len(dx, dy);
        if (dist > r) continue;
        let v = Math.sin(px * 0.55 + 1.7) + Math.sin(py * 0.62 + 0.4)
              + Math.sin((px + py) * 0.33 + 3.1) + Math.sin(py * 0.3) * 0.9;
        for (const c of craters) {
          const cd = U.len(px - r + 0.5 - c.x, py - r + 0.5 - c.y);
          if (cd < c.r) v -= (c.r - cd) * 0.9;
          else if (cd < c.r + 1) v += 0.6;
        }
        const light = (dx * -0.5 + dy * -0.7) / (r || 1);
        v += light * 1.4 + (dist / r - 0.5) * 1.8;
        const idx = U.clamp(Math.round((v + 4) / 8 * (ramp.length - 1)), 0, ramp.length - 1);
        g.fillStyle = ramp[idx];
        g.fillRect(px, py, 1, 1);
      }
    }
    return cv;
  }

  // ---------- world drawing (camera-space via U.eff) ----------
  R.drawWorld = (g, world, t) => {
    const P = GM.PHYS.planet;
    const M = GM.PHYS.moon;
    const mp = world.moonPos();
    const e2 = U.eff(P.x, P.y);    // planet on screen

    GM.FX.drawStars(g, t);

    const zs = GM.zoomCur;   // world->canvas zoom factor

    // gravity field rings
    g.strokeStyle = '#1c2a44';
    g.globalAlpha = 0.5;
    g.setLineDash([2, 5]);
    for (const rr of [P.knee, P.rInf]) {
      g.beginPath(); g.arc(e2.x, e2.y, rr * zs, 0, U.TAU); g.stroke();
    }
    g.setLineDash([]);
    // danger ring
    g.strokeStyle = world.surgeMult > 1.05 ? '#a03028' : '#4a2430';
    g.beginPath(); g.arc(e2.x, e2.y, (P.r + 40) * zs, 0, U.TAU); g.stroke();
    g.globalAlpha = 1;

    // moon orbit path
    g.strokeStyle = '#1a2233';
    g.globalAlpha = 0.6;
    g.beginPath(); g.arc(e2.x, e2.y, M.orbitR * zs, 0, U.TAU); g.stroke();
    g.globalAlpha = 1;

    // arena boundary: the circular containment field edge
    const AP = GM.PHYS;
    g.strokeStyle = '#2a3550';
    g.globalAlpha = 0.35;
    g.setLineDash([6, 8]);
    g.beginPath(); g.arc(e2.x, e2.y, AP.arenaR * zs, 0, U.TAU); g.stroke();
    g.setLineDash([]);
    // soft boundary glow ring
    g.globalAlpha = 0.08;
    g.strokeStyle = '#3fc8ff';
    g.lineWidth = 3;
    g.beginPath(); g.arc(e2.x, e2.y, AP.arenaSoft * zs, 0, U.TAU); g.stroke();
    g.lineWidth = 1;
    g.globalAlpha = 1;

    // planet glow (stronger with surge)
    const surgeGlow = world.surgeMult > 1.05;
    const glowR = (P.r + 6 + Math.sin(t * 2) * 1.5 + (world.surgeMult - 1) * 4) * zs;
    const grd = g.createRadialGradient(e2.x, e2.y, P.r * 0.6 * zs, e2.x, e2.y, glowR + 10 * zs);
    grd.addColorStop(0, surgeGlow ? 'rgba(255,120,60,0.28)' : 'rgba(255,150,90,0.16)');
    grd.addColorStop(1, 'rgba(255,150,90,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(e2.x, e2.y, glowR + 10 * zs, 0, U.TAU); g.fill();

    // planet body: the picked Star Control II disc (palette-cycled for gas/
    // rainbow worlds), positioned by its .ani anchor point; procedural
    // baked disc as fallback
    const pcv = R.planetFrame(t);
    const ph = Math.max(2, Math.round(P.r * 2 * zs));
    const pw = Math.max(2, Math.round(ph * pcv.width / pcv.height));
    const an = (GM.CONTENT.anchors && GM.CONTENT.anchors[R.planetKey]) || [pcv.width / 2, pcv.height / 2];
    g.drawImage(pcv, (e2.x - pw * an[0] / pcv.width) | 0, (e2.y - ph * an[1] / pcv.height) | 0, pw, ph);

    // surge pulses
    if (surgeGlow) {
      const k = (t * 0.8) % 1;
      g.strokeStyle = '#ff6a3a';
      g.globalAlpha = (1 - k) * 0.5;
      g.beginPath(); g.arc(e2.x, e2.y, (P.r + k * 90) * zs, 0, U.TAU); g.stroke();
      g.globalAlpha = 1;
    }

    // moon: SC2 disc (palette-cycled for cycle types), baked fallback
    const em = U.eff(mp.x, mp.y);
    let mcv = R.moonImg;
    if (mcv && R.moonFrames && R.moonFrames.length) {
      mcv = R.moonFrames[Math.floor((t || 0) * 2.5) % R.moonFrames.length];
    }
    if (mcv) {
      const mh = Math.max(2, Math.round(M.r * 2 * zs));
      const mw = Math.max(2, Math.round(mh * mcv.width / mcv.height));
      const man = (GM.CONTENT.anchors && GM.CONTENT.anchors[R.moonKey]) || [mcv.width / 2, mcv.height / 2];
      g.drawImage(mcv, (em.x - mw * man[0] / mcv.width) | 0, (em.y - mh * man[1] / mcv.height) | 0, mw, mh);
    } else {
      const md = Math.max(2, Math.round(M.r * 2 * zs));
      g.drawImage(R.moonCv, (em.x - md / 2) | 0, (em.y - md / 2) | 0, md, md);
    }

    // mines
    for (const s of world.ships) {
      for (const m of s.mines) {
        const e = U.eff(m.x, m.y);
        if (e.x < -4 || e.x > GM.WV + 4 || e.y < -4 || e.y > GM.WH + 4) continue;
        const ms = Math.max(2, Math.round(3 * zs));
        g.fillStyle = GM.TEAMS[s.team].P;
        g.fillRect((e.x - ms / 2) | 0, (e.y - ms / 2) | 0, ms, ms);
        if (m.armed && Math.sin(m.t * 8) > 0) {
          g.fillStyle = '#fff';
          g.fillRect(e.x | 0, e.y | 0, 1, 1);
        }
      }
    }

    // shots: original SC2 weapon sprites where available
    for (const sh of world.shots) {
      const e = U.eff(sh.x, sh.y);
      if (e.x < -20 || e.x > GM.WV + 20 || e.y < -20 || e.y > GM.WH + 20) continue;
      const ws = sh.wspr && WS_IMG[sh.wspr];
      if (ws && ws.length && ws[0].complete && ws[0].naturalWidth > 0) {
        const ang = Math.atan2(sh.vy, sh.vx);
        let fi, noRot = false;
        if (FACING_WEAPON[sh.wspr]) {
          // facing sheet: pick the pre-rotated frame for this direction
          // (CCW from north: facing_angle(f) = -PI/2 - f * TAU/count)
          const cnt = FACING_WEAPON[sh.wspr];
          fi = Math.round(((U.TAU - Math.PI / 2 - ang) % U.TAU) / (U.TAU / cnt)) % cnt;
          fi = ((fi % cnt) + cnt) % cnt;
          noRot = true;
        } else {
          fi = STATIC_WEAPON[sh.wspr] ? 0 : Math.floor(t * 14) % ws.length;
        }
        const img = ws[fi];
        if (img && img.complete && img.naturalWidth > 0) {
          const psc = Math.max(2, Math.round(2.25 * zs));
          const sw = img.naturalWidth * psc;
          const shh = img.naturalHeight * psc;
          g.save();
          g.translate(e.x, e.y);
          if (!noRot) g.rotate(ang + Math.PI / 2);
          g.imageSmoothingEnabled = false;
          g.drawImage(img, -sw / 2, -shh / 2, sw, shh);
          g.restore();
          continue;
        }
      }
      const sp = U.norm(sh.vx, sh.vy);
      const sz = sh.size * zs;
      const tl = Math.min(4, sh.size + 2) * zs;
      g.fillStyle = sh.col;
      g.fillRect((e.x - sp.x * tl / 2 - sz / 2) | 0, (e.y - sp.y * tl / 2 - sz / 2) | 0, sz | 0 || 1, sz | 0 || 1);
      g.fillRect((e.x + sp.x * tl / 2 - sz / 2) | 0, (e.y + sp.y * tl / 2 - sz / 2) | 0, sz | 0 || 1, sz | 0 || 1);
    }

    // missiles
    for (const ms of world.missiles) {
      const e = U.eff(ms.x, ms.y);
      if (e.x < -8 || e.x > GM.WV + 8 || e.y < -8 || e.y > GM.WH + 8) continue;
      g.save();
      g.translate(e.x, e.y);
      g.rotate(ms.ang + Math.PI / 2);
      const mz = Math.max(1, zs);
      g.fillStyle = '#e8e8f4';
      g.fillRect(-1 * mz, -3 * mz, 2 * mz, 5 * mz);
      g.fillStyle = GM.TEAMS[ms.team].P;
      g.fillRect(-1 * mz, -3 * mz, 2 * mz, 1 * mz);
      if (U.chance(0.6)) {
        g.fillStyle = '#ffb04a';
        g.fillRect(-1 * mz, 2 * mz, 2 * mz, (1 + (Math.random() * 2 | 0)) * mz);
      }
      g.restore();
      GM.FX.emit(ms.x, ms.y, 1, { spd: 6, life: 0.4, col: '#6a7080', size: 1 });
    }

    // fighters (Kzer-Za interceptors): tiny team darts + laser beams
    for (const f of world.fighters) {
      if (f.dead) continue;
      const e = U.eff(f.x, f.y);
      if (e.x < -8 || e.x > GM.WV + 8 || e.y < -8 || e.y > GM.WH + 8) continue;
      const fz = Math.max(1, zs);
      if (f.beamT > 0) {
        g.strokeStyle = '#ffe98a';
        g.globalAlpha = Math.min(1, f.beamT / 0.12);
        g.lineWidth = Math.max(1, fz * 0.8);
        g.beginPath();
        g.moveTo(e.x, e.y);
        g.lineTo(e.x + Math.cos(f.beamAng) * f.beamLen * zs,
                 e.y + Math.sin(f.beamAng) * f.beamLen * zs);
        g.stroke();
        g.globalAlpha = 1;
        g.lineWidth = 1;
      }
      // Orz-style marine: wobbly tentacle blob with an eye
      g.save();
      g.translate(e.x, e.y);
      const wob = Math.sin(t * 12 + (f.orbitA || 0)) * 0.8;
      g.rotate(f.ang + Math.PI / 2 + wob * 0.3);
      const bodyR = 2.5 * fz;
      g.fillStyle = GM.TEAMS[f.team].P;
      g.beginPath(); g.arc(0, 0, bodyR, 0, U.TAU); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(0, -bodyR * 0.4, bodyR * 0.35, 0, U.TAU); g.fill();
      g.fillStyle = '#000';
      g.beginPath(); g.arc(0, -bodyR * 0.4, bodyR * 0.15, 0, U.TAU); g.fill();
      g.strokeStyle = GM.TEAMS[f.team].P;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-bodyR * 0.5, bodyR);
      g.quadraticCurveTo(-bodyR, bodyR * 1.8 + wob, -bodyR * 0.3, bodyR * 2.5);
      g.moveTo(bodyR * 0.5, bodyR);
      g.quadraticCurveTo(bodyR, bodyR * 1.8 - wob, bodyR * 0.3, bodyR * 2.5);
      g.stroke();
      g.restore();
    }

    // Chmmr Avatar zap satellites: original orbiting sprite
    if (world.sats && R.satImgs) {
      for (const sat of world.sats) {
        if (sat.hp <= 0 || !sat.by || sat.by.dead) continue;
        const e = U.eff(sat.x, sat.y);
        if (e.x < -10 || e.x > GM.WV + 10 || e.y < -10 || e.y > GM.WH + 10) continue;
        const img = R.satImgs[Math.floor(t * 10) % R.satImgs.length];
        if (img && img.complete && img.naturalWidth > 0) {
          const sc = Math.max(3, Math.round(3 * zs));
          const sw = img.naturalWidth * sc, shh = img.naturalHeight * sc;
          g.imageSmoothingEnabled = false;
          g.drawImage(img, e.x - sw / 2, e.y - shh / 2, sw, shh);
        } else {
          g.fillStyle = '#8ef2ff';
          g.beginPath(); g.arc(e.x, e.y, 3 * zs, 0, U.TAU); g.fill();
        }
      }
    }

    // Pkunk rebirth: rainbow ship-ghosts spiral back into the hull
    if (world.rebirths) {
      const RB_COLORS = ['#ff5648', '#ffab3d', '#ffd85e', '#7cff5e', '#3fc8ff', '#b48eff'];
      for (const rb of world.rebirths) {
        const p = rb.t / rb.dur;
        for (let ci = 0; ci < RB_COLORS.length; ci++) {
          const ang = (ci / RB_COLORS.length) * U.TAU + rb.t * 4;
          const dist = (1 - p) * 120;
          const x = rb.x + Math.cos(ang) * dist;
          const y = rb.y + Math.sin(ang) * dist;
          const e = U.eff(x, y);
          if (e.x < -10 || e.x > GM.WV + 10 || e.y < -10 || e.y > GM.WH + 10) continue;
          const sz = (3 + p * 4) * zs;
          g.fillStyle = RB_COLORS[ci];
          g.globalAlpha = 0.7 * (1 - p) + 0.3;
          g.beginPath();
          g.ellipse(e.x, e.y, sz * 0.6, sz, ang, 0, U.TAU);
          g.fill();
        }
        // bright core flash as they converge
        if (p > 0.6) {
          const ce = U.eff(rb.x, rb.y);
          g.fillStyle = '#fff';
          g.globalAlpha = (p - 0.6) * 2;
          g.beginPath(); g.arc(ce.x, ce.y, 8 * zs, 0, U.TAU); g.fill();
        }
        g.globalAlpha = 1;
      }
    }

    // point-defense laser beams (Human Cruiser): cyan lines to zapped targets
    if (world.pdBeams) {
      g.strokeStyle = '#ffe98a';
      g.lineWidth = 1.5;
      for (const b of world.pdBeams) {
        const e1 = U.eff(b.x1, b.y1);
        const e2 = U.eff(b.x2, b.y2);
        g.globalAlpha = Math.min(1, b.t / 0.1);
        g.beginPath();
        g.moveTo(e1.x, e1.y);
        g.lineTo(e2.x, e2.y);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.lineWidth = 1;
    }

    // explosion animations: original SC2 boom sprites
    // asteroids: procedural rocks, seeded polygon + crater dots
    if (world.rocks && world.rocks.length) {
      for (const rock of world.rocks) {
        const e = U.eff(rock.x, rock.y);
        if (e.x < -60 || e.x > GM.WV + 60 || e.y < -60 || e.y > GM.WH + 60) continue;
        const zs = GM.zoomCur;
        const rr = rock.r * zs;
        // deterministic 9-gon from the seed
        const rnd = (() => { let s = rock.seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
        g.save();
        g.translate(e.x, e.y);
        g.rotate(rock.ang);
        g.beginPath();
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * U.TAU;
          const rad = rr * (0.72 + rnd() * 0.4);
          const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.fillStyle = '#5e594e';
        g.fill();
        g.strokeStyle = '#3a362e';
        g.lineWidth = 1;
        g.stroke();
        // craters
        g.fillStyle = '#48443a';
        for (let k = 0; k < 3; k++) {
          const cx = (rnd() - 0.5) * rr * 0.7, cy = (rnd() - 0.5) * rr * 0.7;
          g.beginPath();
          g.arc(cx, cy, rr * (0.1 + rnd() * 0.14), 0, U.TAU);
          g.fill();
        }
        // sunlit edge
        g.globalAlpha = 0.25;
        g.fillStyle = '#9a9282';
        g.beginPath();
        g.arc(-rr * 0.3, -rr * 0.3, rr * 0.45, 0, U.TAU);
        g.fill();
        g.globalAlpha = 1;
        g.restore();
      }
    }

    // shockwave rings
    if (world.rings && world.rings.length) {
      for (const ring of world.rings) {
        const e = U.eff(ring.x, ring.y);
        const k = ring.t / ring.dur;
        const r = (ring.r0 + (ring.r1 - ring.r0) * Math.sqrt(k)) * GM.zoomCur;
        g.globalAlpha = (1 - k) * 0.8;
        g.strokeStyle = ring.col;
        g.lineWidth = ring.w * Math.max(1, GM.zoomCur);
        g.beginPath();
        g.arc(e.x, e.y, r, 0, U.TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.lineWidth = 1;
    }

    if (world.explosions) {
      for (const ex of world.explosions) {
        const e = U.eff(ex.x, ex.y);
        const imgSet = ex.sprite === 'shofixti_destruct' && R.destructImgs ? R.destructImgs : R.boomImgs;
        if (!imgSet) continue;
        const n = imgSet.length;
        const fi = Math.min(n - 1, Math.floor(ex.t / ex.dur * n));
        const img = imgSet[fi];
        if (img && img.complete && img.naturalWidth > 0) {
          const sz = (ex.big ? 90 : 45) * zs;
          const alpha = U.clamp(1 - ex.t / ex.dur, 0, 1);
          g.globalAlpha = alpha;
          g.imageSmoothingEnabled = false;
          g.drawImage(img, e.x - sz / 2, e.y - sz / 2, sz, sz);
          g.globalAlpha = 1;
        }
      }
    }

    // ships
    for (const s of world.ships) s.draw(g, t);

    GM.FX.draw(g);

    // screen flash (never during victory)
    if (GM.FX.flash > 0.01 && GM.state !== 'victory') {
      g.globalAlpha = GM.FX.flash;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, GM.WV, GM.WH);
      g.globalAlpha = 1;
    }
  };

  // ---------- targeting visuals (HUD overlay, 640x360 space) ----------
  R.drawTargeting = (g, world, t) => {
    const tgt = GM.humanTarget;
    if (!tgt || tgt.dead) return;
    const e = U.effH(tgt.x, tgt.y);
    const r = (tgt.r + 6) * GM.zoomCur * GM.VW / GM.WV;      // world radius scaled to HUD space
    const col = GM.TEAMS[tgt.team].P;
    const onscreen = e.x > 4 && e.x < GM.VW - 4 && e.y > 4 && e.y < GM.VH - 4;
    if (onscreen) {
      g.strokeStyle = col;
      g.globalAlpha = 0.9;
      const bl = 4;
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (const [sx, sy] of corners) {
        g.beginPath();
        g.moveTo(e.x + sx * r, e.y + sy * (r - bl));
        g.lineTo(e.x + sx * r, e.y + sy * r);
        g.lineTo(e.x + sx * (r - bl), e.y + sy * r);
        g.stroke();
      }
      g.globalAlpha = 1;
    } else {
      // offscreen direction arrow at the viewport edge
      const dx = e.x - GM.VW / 2, dy = e.y - GM.VH / 2;
      const a = U.ang(dx, dy);
      const m = 14;
      const hx = GM.VW / 2 - m, hy = GM.VH / 2 - m;
      const ca = Math.abs(Math.cos(a)) < 1e-9 ? 1e-9 : Math.abs(Math.cos(a));
      const sa = Math.abs(Math.sin(a)) < 1e-9 ? 1e-9 : Math.abs(Math.sin(a));
      const tx = Math.min(hx / ca, hy / sa);
      const px = GM.VW / 2 + Math.cos(a) * tx;
      const py = GM.VH / 2 + Math.sin(a) * tx;
      g.save();
      g.translate(px, py);
      g.rotate(a);
      g.fillStyle = col;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.moveTo(5, 0); g.lineTo(-3, -3); g.lineTo(-3, 3);
      g.closePath();
      g.fill();
      g.restore();
      g.globalAlpha = 1;
    }
  };

  // ---------- AI debug (HUD overlay space) ----------
  R.drawDebug = (g, world) => {
    g.font = '7px monospace';
    for (const s of world.ships) {
      if (s.dead || !s.aiBrain) continue;
      const b = s.aiBrain;
      const e = U.effH(s.x, s.y);
      if (e.x < -20 || e.x > GM.VW + 20 || e.y < -20 || e.y > GM.VH + 20) continue;
      if (b.tgt && !b.tgt.dead) {
        const te = U.effH(b.tgt.x, b.tgt.y);
        g.strokeStyle = GM.TEAMS[s.team].P;
        g.globalAlpha = 0.35;
        g.beginPath();
        g.moveTo(e.x, e.y);
        g.lineTo(te.x, te.y);
        g.stroke();
        g.globalAlpha = 1;
      }
      g.fillStyle = '#cfe0ff';
      g.textAlign = 'left';
      g.fillText(b.mode + (b.los ? '' : ' !LOS'), e.x + 8, e.y - 6);
    }
  };

  // ---------- SC2 status panel: captain window + crew/battery dot gauges ----------
  // Faithful to the original melee HUD (sc2/src/uqm/status.c + shipstat.c):
  // crew drawn as 2x1 green blocks (RGB15 (0,0x14,0) -> #00a500) in two
  // staggered columns growing upward from the gauge bottom, battery the same
  // in red (RGB15 (0x14,0,0) -> #a50000); panel chrome in the original greys;
  // and the captain window reacting to the helm: frames 1-5 turn, 6-8
  // thrust, 9-11 weapon, 12-14 special, 0 the idle window (overlay patches
  // are stamped at window origin minus their .ani anchor).
  const CAPT = {};
  const IMGC = {};
  function mkImg(uri) {
    if (IMGC[uri]) return IMGC[uri];
    const img = new Image();
    img.src = uri;
    IMGC[uri] = img;
    return img;
  }
  R.preloadCaptains = () => {
    const C = GM.CONTENT && GM.CONTENT.captains;
    if (!C) return;
    for (const sp of Object.keys(C)) {
      if (CAPT[sp]) continue;
      const d = C[sp];
      const e = { img: [], ax: [], ay: [], icon: null };
      for (let i = 0; i < d.f.length; i++) {
        e.img.push(mkImg(d.f[i]));
        e.ax.push(d.a[i][0]);
        e.ay.push(d.a[i][1]);
      }
      if (d.i) e.icon = mkImg(d.i);
      CAPT[sp] = e;
    }
  };

  const CREW_GREEN = '#00a500';
  const FUEL_RED = '#a50000';
  const LOW_FUEL = '#ffff52';
  const PANEL_FILL = '#525252';
  const PANEL_HI = '#848484';
  const PANEL_LO = '#424242';

  // per-ship captain animation state (frame picking mirrors CaptainsWindow)
  const capAnim = new Map();
  function captainPatches(s) {
    let st = capAnim.get(s);
    if (!st) {
      st = { turn: 0, T: false, shots: 0, scd: 0, burn: 0, sh: 0,
             tTurn: -9, tThrust: -9, tWeap: -9, tSpec: -9 };
      capAnim.set(s, st);
    }
    const t = GM.clockT || 0;
    const ctrl = (s.human && s.humanInput) ? s.humanInput : (s.ctrl || {});
    const turn = (ctrl.turn || 0) < -0.05 ? -1 : (ctrl.turn || 0) > 0.05 ? 1 : 0;
    const T = !!s.thrusting;
    if (turn !== st.turn) { st.tTurn = t; st.turn = turn; }
    if (T !== st.T) { st.tThrust = t; st.T = T; }
    if (s.totalShots > st.shots) { st.tWeap = t; st.shots = s.totalShots; }
    if (s.scd - st.scd > 0.2 || (!st.burn && s.burnActive) || (!st.sh && s.shield > 0)) st.tSpec = t;
    st.scd = s.scd; st.burn = s.burnActive ? 1 : 0; st.sh = s.shield > 0 ? 1 : 0;

    const out = [];
    if (st.turn === -1) out.push(t - st.tTurn < 0.09 ? 4 : 5);
    else if (st.turn === 1) out.push(t - st.tTurn < 0.09 ? 2 : 1);
    else if (t - st.tTurn < 0.12) out.push(3);
    if (st.T) out.push(t - st.tThrust < 0.09 ? 7 : 8);
    else if (t - st.tThrust < 0.09) out.push(7);
    if (t - st.tWeap < 0.12) out.push(10);
    else if (ctrl.fire) out.push(11);
    if (t - st.tSpec < 0.15) out.push(13);
    else if (s.burnActive || s.shield > 0) out.push(14);
    return out;
  }

  // two staggered columns of 2x1 blocks, bottom up (DeltaStatistics layout)
  function drawGaugeDots(g, x, yBottom, count, max, colr) {
    // v0.50: big ships (the 200-crew Precursor) scale their dots — each
    // dot = `per` units so the gauge fits the original 64x102 panel
    const per = max > 60 ? Math.ceil(max / 40) : 1;
    const dmax = Math.ceil(max / per);
    count = Math.ceil(count / per);
    const rows = Math.max(1, Math.ceil(dmax / 2));
    const H = rows * 2 + 1;
    const top = yBottom - H;
    g.fillStyle = '#000';
    g.fillRect(x, top, 9, H);
    g.fillStyle = PANEL_HI;
    g.fillRect(x, top, 9, 1);
    g.fillRect(x, top, 1, H);
    g.fillStyle = PANEL_LO;
    g.fillRect(x, top + H - 1, 9, 1);
    g.fillRect(x + 8, top, 1, H);
    const n = Math.max(0, Math.min(max, count));
    g.fillStyle = colr;
    for (let i = 0; i < n; i++) {
      const row = i >> 1;
      const cx = x + 2 + ((i & 1) === 0 ? 3 : 0);
      g.fillRect(cx, yBottom - 2 - row * 2, 2, 1);
    }
  }

  function drawStatusPanel(g, s, px, py) {
    const spec = s.spec;
    const cap = CAPT[spec.cap];
    // panel body + bevels (OutlineShipStatus / ClearShipStatus greys)
    g.fillStyle = PANEL_FILL;
    g.fillRect(px + 1, py + 1, 62, 100);
    g.fillStyle = '#000';
    g.fillRect(px, py, 64, 1);
    g.fillStyle = PANEL_LO;
    g.fillRect(px, py + 1, 64, 1);
    g.fillRect(px, py + 2, 63, 1);
    g.fillRect(px, py + 2, 1, 100);
    g.fillRect(px + 1, py + 2, 1, 100);
    g.fillStyle = PANEL_HI;
    g.fillRect(px + 63, py + 1, 1, 101);
    g.fillRect(px + 62, py + 3, 1, 99);
    // ship name, black over a light drop shadow (DrawShipNameString)
    g.textAlign = 'center';
    g.font = 'bold 6px monospace';
    g.fillStyle = PANEL_HI;
    g.fillText(spec.name, px + 32, py + 11);
    g.fillStyle = '#000';
    g.fillText(spec.name, px + 32, py + 10);
    // ship icon: the original panel stamp when the lineage has one
    if (spec.icon && cap && cap.icon && cap.icon.complete && cap.icon.naturalWidth > 0) {
      g.imageSmoothingEnabled = false;
      g.drawImage(cap.icon, px + 32 - (cap.icon.naturalWidth >> 1), py + 31 - (cap.icon.naturalHeight >> 1));
    } else {
      drawSprite(g, spec, px + 32, py + 31, 2, s.team);
    }
    // crew + battery dot gauges, bottom-aligned as in the original
    drawGaugeDots(g, px + 3, py + 56, Math.ceil(s.crew), s.crewMax, CREW_GREEN);
    drawGaugeDots(g, px + 51, py + 56, Math.ceil(s.batt), s.battMax, FUEL_RED);
    // captain name between the gauges, CREW/BATT labels under them
    g.font = '6px monospace';
    g.fillStyle = '#000';
    g.fillText(s.name, px + 32, py + 58);
    // v0.50: scaled gauges (the 200-crew Precursor) show live numbers
    g.fillText(s.crewMax > 60 ? 'CREW ' + Math.ceil(s.crew) : 'CREW', px + 13, py + 63);
    g.fillStyle = s.batt / s.battMax < 0.2 ? LOW_FUEL : '#000';
    g.fillText('BATT', px + 50, py + 63);
    // captain window: idle frame + input-reactive overlays (CaptainsWindow)
    const wy = py + 68;
    g.fillStyle = PANEL_HI;
    g.fillRect(px + 3, wy - 1, 57, 1);
    g.fillRect(px + 3, wy - 1, 1, 32);
    g.fillStyle = PANEL_LO;
    g.fillRect(px + 3, wy + 30, 57, 1);
    g.fillRect(px + 59, wy - 1, 1, 32);
    if (cap && cap.img[0] && cap.img[0].complete && cap.img[0].naturalWidth > 0) {
      g.imageSmoothingEnabled = false;
      g.drawImage(cap.img[0], px + 4, wy);
      for (const i of captainPatches(s)) {
        const im = cap.img[i];
        if (!im || !im.complete || im.naturalWidth === 0) continue;
        g.drawImage(im, px + 4 - cap.ax[i], wy - cap.ay[i]);
      }
    } else {
      g.fillStyle = '#000';
      g.fillRect(px + 4, wy, 55, 30);
    }
    g.textAlign = 'left';
  }

  // ---------- HUD ----------
  R.drawHUD = (g, world) => {
    if (capAnim._w !== world) { capAnim.clear(); capAnim._w = world; }
    const held = GM.humanShip;
    const me = (held && !held.dead) ? held : ((world.p1 && !world.p1.dead) ? world.p1 : null);
    const lockedBy = (held && !held.dead) ? world.lockedOnMe(held) : [];

    // ===== PILOT CARDS — team 0 stacked on the LEFT (up to 3) =====
    const CARD_H = 112;
    const t0 = world.teams[0] || [];
    t0.forEach((s, i) => {
      const cy = 6 + i * CARD_H;
      if (s.dead) g.globalAlpha = 0.45;
      drawStatusPanel(g, s, 6, cy);
      g.globalAlpha = 1;
      if (s === held && !s.dead) {
        g.strokeStyle = '#7fd4ff';
        g.lineWidth = 1.5;
        g.strokeRect(4, cy - 2, 68, 106);
        g.lineWidth = 1;
      }
    });
    if (me) {
      // special readiness + warnings under the left stack
      const sp = me.spec.special;
      let ready = me.scd <= 0 && me.batt >= Math.max(1, sp.cost);
      let why = '';
      if (sp.type === 'fighters') {
        const airborne = world.fighters.filter((f) => f.by === me).length;
        if (airborne > 0) { ready = false; why = ' [DECK BUSY ×' + airborne + ']'; }
        else if (me.crew <= 1) { ready = false; why = ' [NO SPARE CREW]'; }
      }
      g.font = 'bold 8px monospace';
      g.textAlign = 'left';
      g.fillStyle = ready ? '#8ef2ff' : '#5a6478';
      g.fillText('SP ' + sp.label + (ready ? ' [READY]' : why), 8, 6 + t0.length * CARD_H + 10);
      if (lockedBy.length) {
        const pulse = 0.65 + 0.35 * Math.sin((GM.clockT || 0) * 5);
        g.globalAlpha = pulse;
        g.fillStyle = '#ffb04a';
        g.fillText('⚠ LOCKED ×' + lockedBy.length, 8, 6 + t0.length * CARD_H + 22);
        g.globalAlpha = 1;
      }
    }
    if (!held) {
      g.font = 'bold 8px monospace';
      g.textAlign = 'left';
      g.fillStyle = '#7fd4ff';
      g.fillText('[F] take the helm', 8, GM.VH - 8);
    }

    // ===== PILOT CARDS — team 1 stacked on the RIGHT (up to 3) =====
    const t1 = world.teams[1] || [];
    let tgt = GM.humanTarget;
    if ((!tgt || tgt.dead) && world.ships) {
      // no manual target: auto-acquire the first living hostile so the
      // enemy captain windows + crew dots are always visible on the right
      const meTeam = me ? me.team : 0;
      for (const s of world.ships) {
        if (s.dead || s.team === meTeam) continue;
        tgt = s;
        break;
      }
    }
    t1.forEach((s, i) => {
      const cy = 6 + i * CARD_H;
      if (s.dead) g.globalAlpha = 0.45;
      drawStatusPanel(g, s, GM.VW - 70, cy);
      g.globalAlpha = 1;
      if (s === tgt && !s.dead) {
        g.strokeStyle = '#ffb04a';
        g.lineWidth = 1.5;
        g.strokeRect(GM.VW - 72, cy - 2, 68, 106);
        g.lineWidth = 1;
      }
    });
    if (tgt && !tgt.dead && tgt !== me && me) {
      const w = U.wrapDelta(me.x, me.y, tgt.x, tgt.y);
      const dist = U.len(w.x, w.y);
      const closing = -(w.x * tgt.vx + w.y * tgt.vy) / (dist || 1);
      g.font = 'bold 8px monospace';
      g.textAlign = 'right';
      g.fillStyle = '#8fa2c0';
      g.fillText('RNG ' + Math.round(dist) + '  CLOSING ' + closing.toFixed(1), GM.VW - 8, 6 + t1.length * CARD_H + 10);
    }

    // ===== MINIMAP (bottom center — the roster list retired in v0.43;
    // the pilot cards on the left/right edges carry that information) =====
    R.drawMinimap(g, world);

    // ===== TOP CENTER: timer / surge / mode =====
    const tm = Math.floor(world.time);
    const mm = String(Math.floor(tm / 60)).padStart(1, '0');
    const ss = String(tm % 60).padStart(2, '0');
    g.textAlign = 'center';
    g.font = 'bold 10px monospace';
    g.fillStyle = world.surgeMult > 1.05 ? '#ff7a4a' : '#8fa2c0';
    g.fillText(mm + ':' + ss + (world.surgeMult > 1.05 ? '  SURGE ×' + world.surgeMult.toFixed(1) : ''), GM.VW / 2, 14);
    g.font = '8px monospace';
    g.fillStyle = '#55688a';
    g.fillText(world.mode.label, GM.VW / 2, 24);

    // ===== BOTTOM status =====
    g.textAlign = 'right';
    g.fillStyle = '#55688a';
    const volPct = Math.round(GM.A.vol * 100 / 0.6);
    g.fillText('SPD ×' + GM.speed + (GM.paused ? '  [PAUSED]' : '') + (GM.debugAI ? '  [AI]' : '') + '  VOL ' + (GM.A.muted ? 'OFF' : volPct + '%') + ' [ ]', GM.VW - 6, GM.VH - 6);
    if (me && !me.dead) {
      g.textAlign = 'left';
      g.fillStyle = '#7488a8';
      g.fillText('[X] release helm  ·  [TAB] cycle target  ·  [C] wingmen: focus fire', 8, GM.VH - 6);
    }
    g.textAlign = 'left';
  };

  // ---------- minimap ----------
  R.drawMinimap = (g, world) => {
    // v0.48: ROUND radar — the arena is a containment disc, so the radar is
    // one too. Center = the planet, rim = the containment boundary; ships
    // beyond the rim clamp to the edge (a blip pinned to the ring).
    const RAD = 40;
    const cx = GM.VW / 2, cy = GM.VH - RAD - 12;
    const P = GM.PHYS.planet;
    const M = GM.PHYS.moon;
    const k = RAD / GM.PHYS.arenaR;

    // clip everything to the disc
    g.save();
    g.beginPath();
    g.arc(cx, cy, RAD, 0, U.TAU);
    g.clip();

    // background: subtle radial gradient (scan-glass feel)
    const grd = g.createRadialGradient(cx, cy, 2, cx, cy, RAD);
    grd.addColorStop(0, 'rgba(10,16,30,0.82)');
    grd.addColorStop(1, 'rgba(4,6,12,0.82)');
    g.fillStyle = grd;
    g.fillRect(cx - RAD, cy - RAD, RAD * 2, RAD * 2);

    // range rings: spawn ring + moon orbit, faint
    g.strokeStyle = '#22304a';
    g.lineWidth = 0.5;
    g.globalAlpha = 0.7;
    g.beginPath(); g.arc(cx, cy, GM.PHYS.spawnR * k, 0, U.TAU); g.stroke();
    g.beginPath(); g.arc(cx, cy, M.orbitR * k, 0, U.TAU); g.stroke();
    // crosshair ticks
    g.globalAlpha = 0.35;
    g.beginPath();
    g.moveTo(cx - RAD, cy); g.lineTo(cx - RAD + 6, cy);
    g.moveTo(cx + RAD - 6, cy); g.lineTo(cx + RAD, cy);
    g.moveTo(cx, cy - RAD); g.lineTo(cx, cy - RAD + 6);
    g.moveTo(cx, cy + RAD - 6); g.lineTo(cx, cy + RAD);
    g.stroke();
    g.globalAlpha = 1;
    g.lineWidth = 1;

    // the planet (center dot)
    g.fillStyle = '#b07a48';
    g.beginPath(); g.arc(cx, cy, 2.2, 0, U.TAU); g.fill();
    // the moon
    const mp = world.moonPos();
    const mdx = U.wrapDelta(P.x, P.y, mp.x, mp.y);
    g.fillStyle = '#8b95ab';
    g.beginPath(); g.arc(cx + mdx.x * k, cy + mdx.y * k, 1.2, 0, U.TAU); g.fill();

    // camera view box (what the world canvas shows)
    const me = GM.humanShip;
    if (me && !me.dead) {
      g.strokeStyle = '#3fc8ff';
      g.globalAlpha = 0.35;
      const zs = GM.zoomCur;
      const vw = GM.WV / zs * k, vh = GM.WH / zs * k;
      const vx = U.wrapDelta(P.x, P.y, me.x, me.y);
      g.strokeRect(cx + vx.x * k - vw / 2, cy + vx.y * k - vh / 2, vw, vh);
      g.globalAlpha = 1;
    }

    // ships + fighters: clamp to the rim when outside the disc
    const blip = (wx, wy) => {
      const w = U.wrapDelta(P.x, P.y, wx, wy);
      let d = U.len(w.x, w.y);
      if (d > GM.PHYS.arenaR) {
        const n = U.norm(w.x, w.y);
        return { x: cx + n.x * (RAD - 2), y: cy + n.y * (RAD - 2), rim: true };
      }
      return { x: cx + w.x * k, y: cy + w.y * k, rim: false };
    };
    for (const s of world.ships) {
      if (s.dead) continue;
      const b = blip(s.x, s.y);
      g.fillStyle = s.human ? '#fff' : GM.TEAMS[s.team].P;
      const r = s.human ? 1.6 : 1.2;
      g.beginPath(); g.arc(b.x, b.y, r, 0, U.TAU); g.fill();
    }
    for (const f of world.fighters) {
      if (f.dead) continue;
      const b = blip(f.x, f.y);
      g.fillStyle = GM.TEAMS[f.team].P;
      g.fillRect(b.x - 0.5, b.y - 0.5, 1, 1);
    }
    const tgt = GM.humanTarget;
    if (tgt && !tgt.dead) {
      const b = blip(tgt.x, tgt.y);
      g.strokeStyle = GM.TEAMS[tgt.team].P;
      g.globalAlpha = 0.75;
      g.beginPath(); g.arc(b.x, b.y, 3.5, 0, U.TAU); g.stroke();
      g.globalAlpha = 1;
    }

    g.restore();   // end clip

    // rim ring (the containment boundary) + faint outer glow
    g.strokeStyle = '#2a3a5c';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, RAD, 0, U.TAU); g.stroke();
    g.globalAlpha = 0.25;
    g.lineWidth = 3.5;
    g.beginPath(); g.arc(cx, cy, RAD + 1.5, 0, U.TAU); g.stroke();
    g.globalAlpha = 1;
    g.lineWidth = 1;
  };

  // ---------- screens ----------
  R.dim = (g, a) => {
    g.fillStyle = 'rgba(4,6,12,' + a + ')';
    g.fillRect(0, 0, GM.VW, GM.VH);
  };

  // standalone ship preview renderer for the select screen;
  // handles both string-map art and SC2 sprite images
  const PREVIEW_CACHE = {};
  function drawSprite(g, spec, x, y, px, team) {
    if (spec.sprite) {
      // SC2 sprite: use a cached image (creating a new Image from a
      // 280KB data URI every frame would never finish loading)
      let img = PREVIEW_CACHE[spec.key];
      if (!img) {
        img = new Image();
        img.src = spec.sprite;
        PREVIEW_CACHE[spec.key] = img;
      }
      if (img.complete && img.naturalWidth > 0) {
        const sw = img.naturalWidth * px;
        const sh = img.naturalHeight * px;
        g.imageSmoothingEnabled = false;
        g.drawImage(img, Math.round(x - sw / 2), Math.round(y - sh / 2), sw, sh);
        // Orz Nemesis: the howitzer turret rides on top of the ship —
        // draw it in the preview too (pointing forward, like the ship)
        if (spec.turret && GM.CONTENT.shipsprites.orz_turret) {
          let timg = PREVIEW_CACHE['orz_turret'];
          if (!timg) {
            timg = new Image();
            timg.src = GM.CONTENT.shipsprites.orz_turret;
            PREVIEW_CACHE['orz_turret'] = timg;
          }
          if (timg.complete && timg.naturalWidth > 0) {
            const tpx = px;
            const tw = timg.naturalWidth * tpx;
            const th = timg.naturalHeight * tpx;
            // anchor (6,11) from turret-big.ani: position the turret's
            // rotation point on the ship's centre, facing north
            g.drawImage(timg, Math.round(x - 6 * tpx), Math.round(y - 11 * tpx), tw, th);
          }
        }
      } else {
        img.onload = () => { /* next frame will pick it up */ };
        g.strokeStyle = '#2a3450';
        g.strokeRect(x - 15, y - 12, 30, 24);
        g.fillStyle = '#55688a';
        g.font = '7px monospace';
        g.textAlign = 'center';
        g.fillText('...', x, y);
      }
      return;
    }
    const art = spec.art;
    const w = art[0].length, h = art.length;
    const T = team !== null && team !== undefined ? GM.TEAMS[team] : { P: '#3fc8ff', S: '#155a9e' };
    g.save();
    g.translate(x, y);
    for (let r = 0; r < h; r++) {
      const row = art[r];
      for (let c = 0; c < w; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        let col = GM.CHARS[ch];
        if (ch === 'P') col = T.P;
        else if (ch === 'S') col = T.S;
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(Math.round((c - w / 2) * px), Math.round((r - h / 2) * px), px, px);
      }
    }
    g.restore();
  }
  R.drawSprite = drawSprite;

  R.title = (g, t) => {
    R.dim(g, 0.55);
    g.textAlign = 'center';
    g.font = 'bold 34px monospace';
    g.fillStyle = '#0a0e18';
    g.fillText('GRAVITY MELEE', GM.VW / 2 + 2, 86);
    g.fillStyle = '#7fd4ff';
    g.fillText('GRAVITY MELEE', GM.VW / 2, 84);
    g.font = '9px monospace';
    g.fillStyle = '#8fa2c0';
    g.fillText('gravity-well space skirmishes — AI pilots duel, you take the helm when you dare', GM.VW / 2, 100);
    const blink = Math.sin(t * 3) > -0.3;
    if (blink) {
      g.font = 'bold 11px monospace';
      g.fillStyle = '#fff';
      g.fillText('PRESS  1 · 2  TO ASSEMBLE A FLEET', GM.VW / 2, 150);
    }
    g.font = '8px monospace';
    g.fillStyle = '#55688a';
    g.fillText('[1] 1v1 · 30 pts    [2] 2v2 · 50 pts    [3] 3v3 · 66 pts', GM.VW / 2, 168);
    g.fillText('[4] HYPERSPACE — the star map    [5] SURVIVAL    [W] WATCH INTRO    [O] SOUNDTRACK    [C] CREDITS', GM.VW / 2, 182);
    g.fillText('F take helm (your team) · WASD fly · Q/E strafe · SPACE fire · SHIFT special', GM.VW / 2, 196);
    g.fillText('TAB cycle targets · X release helm · C wingmen focus fire · G minds · P pause · M mute · [ ] volume', GM.VW / 2, 210);
    g.fillStyle = '#3c4a66';
    g.fillText('an homage to STAR CONTROL II — created by Fred Ford & Paul Reiche III, Toys for Bob (1992)', GM.VW / 2, GM.VH - 26);
    g.fillText('all content via The Ur-Quan Masters open-source port — (c) Toys for Bob · CC BY-NC-SA 2.5', GM.VW / 2, GM.VH - 14);
    g.textAlign = 'left';
  };

  // ---------- credits roll (title: [C]) ----------
  R.drawCredits = (g, t) => {
    const C = GM.CONTENT && GM.CONTENT.credits;
    g.fillStyle = '#04060c';
    g.fillRect(0, 0, GM.WV, GM.WH);
    if (!C) {
      g.fillStyle = '#8fa2c0';
      g.font = '20px monospace';
      g.textAlign = 'center';
      g.fillText('credits content missing', GM.WV / 2, GM.WH / 2);
      g.textAlign = 'left';
      return;
    }
    if (!R.creditRoll) {
      const roll = [];
      const push = (text, kind) => roll.push({ text, kind });
      push('GRAVITY MELEE', 'title');
      push('a fan homage — every ship, sprite, sound and song in this game is theirs', 'sub');
      push('', 'gap');
      push('THE ORIGINAL GAME — STAR CONTROL II (1992) · TOYS FOR BOB', 'section');
      for (const ln of C.original) push(ln, ln.endsWith(':') ? 'hdr' : 'name');
      push('', 'gap');
      push('THE UR-QUAN MASTERS — THE OPEN-SOURCE PORT (2002)', 'section');
      for (const ln of C.opener) push(ln, ln.startsWith('We worship') ? 'sub' : 'name');
      for (const ln of C.port) push(ln, ln.endsWith(':') ? 'hdr' : 'name');
      push('', 'gap');
      push('All Star Control II content (c) Toys for Bob, distributed via', 'sub');
      push('The Ur-Quan Masters under CC BY-NC-SA 2.5. This is a free,', 'sub');
      push('noncommercial fan project — thank you all for keeping the', 'sub');
      push('galaxy alive for the rest of us.', 'sub');
      push('', 'gap');
      push('Thank you, Fred and Paul.', 'title');
      R.creditRoll = roll;
    }
    const roll = R.creditRoll;
    const LH = { title: 84, section: 70, hdr: 52, name: 42, sub: 42, gap: 34 };
    const FONT = { title: 'bold 60px monospace', section: 'bold 38px monospace',
      hdr: 'bold 27px monospace', name: '25px monospace', sub: '25px monospace' };
    const COL = { title: '#f4f8ff', section: '#e8b84b', hdr: '#cfe0ff', name: '#9aa7bd', sub: '#8fa2c0' };
    const offs = [];
    let acc = 0;
    for (const e of roll) { offs.push(acc); acc += LH[e.kind]; }
    const total = acc + GM.WH + 400;
    const speed = 95;
    const el = (((t - (GM.credT0 || t)) * speed) % total + total) % total;
    g.textAlign = 'center';
    for (let i = 0; i < roll.length; i++) {
      const y = GM.WH + 80 - el + offs[i];
      if (y < -80 || y > GM.WH + 100) continue;
      const e = roll[i];
      g.font = FONT[e.kind];
      g.fillStyle = COL[e.kind];
      g.fillText(e.text, GM.WV / 2, y);
    }
    g.fillStyle = '#55688a';
    g.font = '20px monospace';
    g.fillText('v' + GM.VERSION + '  ·  [ESC] back', GM.WV / 2, GM.WH - 24);
    g.textAlign = 'left';
  };

  // ---------- fleet assembly (ship select) ----------
  R.select = (g, t, sel) => {
    R.dim(g, 0.72);
    const mode = sel.mode;
    const budget = mode.budget;
    const spent = sel.idx.reduce((a, j) => a + (j >= 0 ? GM.SHIPS[j].cost : 0), 0);

    g.textAlign = 'center';
    g.font = 'bold 16px monospace';
    g.fillStyle = '#7fd4ff';
    g.fillText('FLEET ASSEMBLY', GM.VW / 2, 32);
    g.font = '9px monospace';
    g.fillStyle = '#8fa2c0';
    g.fillText(mode.label + (mode.key === '5' ? ' — one ship, endless waves · enemies ramp up' : '  ·  AZURE squadron  ·  every team flies under the same point budget'), GM.VW / 2, 46);

    // budget bar
    const bw = 220, bx = GM.VW / 2 - bw / 2, by = 56;
    g.fillStyle = '#1a2030';
    g.fillRect(bx, by, bw, 5);
    g.fillStyle = spent > budget ? '#ff5648' : '#ffd85e';
    g.fillRect(bx, by, Math.round(bw * Math.min(1, spent / budget)), 5);
    g.font = '8px monospace';
    g.fillStyle = spent > budget ? '#ff5648' : '#8fa2c0';
    g.fillText('BUDGET  ' + spent + ' / ' + budget + ' PTS', GM.VW / 2, by + 14);

    // slots
    for (let i = 0; i < sel.idx.length; i++) {
      const y = 94 + i * 58;
      const cur = i === sel.cur;
      const empty = sel.idx[i] < 0;
      const spec = empty ? null : GM.SHIPS[sel.idx[i]];
      if (cur) {
        g.strokeStyle = '#7fd4ff';
        g.globalAlpha = 0.55 + 0.35 * Math.sin(t * 6);
      } else {
        g.strokeStyle = '#2a3450';
        g.globalAlpha = 1;
      }
      g.strokeRect(56, y - 16, GM.VW - 112, 52);
      g.globalAlpha = 1;

      if (empty) {
        g.textAlign = 'left';
        g.font = 'bold 9px monospace';
        g.fillStyle = '#445068';
        g.fillText('— EMPTY SLOT —', 122, y - 2);
        g.font = '8px monospace';
        g.fillText('A/D to pick a ship', 122, y + 10);
        g.textAlign = 'center';
        continue;
      }

      drawSprite(g, spec, 92, y + 10, 2, 0);

      g.textAlign = 'left';
      g.font = 'bold 9px monospace';
      g.fillStyle = cur ? '#fff' : '#aebdd6';
      g.fillText(spec.name + '  ·  ' + spec.role.toUpperCase(), 122, y - 2);
      g.font = '8px monospace';
      g.fillStyle = '#6f81a0';
      g.fillText(spec.weapon.label + ' / ' + spec.special.label +
        '  ·  crew ' + spec.crew + ' · batt ' + spec.batt, 122, y + 10);
      g.textAlign = 'right';
      g.font = 'bold 11px monospace';
      let others = 0;
      sel.idx.forEach((j, k) => { if (k !== i && j >= 0) others += GM.SHIPS[j].cost; });
      g.fillStyle = (others + spec.cost > budget) ? '#ff5648' : '#ffd85e';
      g.fillText(spec.cost + ' PTS', GM.VW - 68, y + 8);
      g.textAlign = 'center';
    }

    // roster reference line
    g.font = '8px monospace';
    g.fillStyle = '#55688a';
    g.fillText(GM.SHIPS.length + ' SC2 SHIPS + PRECURSOR · 5–66 PTS · ' + (mode.key === '5' ? 'PICK YOUR FIGHTER' : 'FULL ROSTER'), GM.VW / 2, GM.VH - 40);

    const blink = Math.sin(t * 3) > -0.3;
    if (blink) {
      g.font = 'bold 11px monospace';
      g.fillStyle = '#fff';
      g.fillText('[ENTER] DEPLOY', GM.VW / 2, GM.VH - 22);
    }
    g.font = '8px monospace';
    g.fillStyle = '#55688a';
    g.fillText(mode.key === '5' ? 'A/D cycle ship · ENTER deploy · ESC back' : 'A/D cycle ship · W/S pick slot · R random loadout · ESC back', GM.VW / 2, GM.VH - 10);
    g.textAlign = 'left';
  };

  R.victory = (g, world) => {
    R.dim(g, 0.62);
    g.textAlign = 'center';
    const y0 = 70;
    if (world.winner === -1) {
      g.font = 'bold 26px monospace';
      g.fillStyle = '#ff9a5a';
      g.fillText('MUTUAL DESTRUCTION', GM.VW / 2, y0 + 10);
      g.font = '9px monospace';
      g.fillStyle = '#8fa2c0';
      g.fillText('no survivors — the planet keeps its secrets', GM.VW / 2, y0 + 28);
    } else {
      const T = GM.TEAMS[world.winner];
      g.font = 'bold 26px monospace';
      g.fillStyle = T.P;
      g.fillText(T.name + ' DOMINATES', GM.VW / 2, y0 + 10);
      g.font = '9px monospace';
      const surv = world.ships.filter((s) => !s.dead);
      g.fillStyle = '#cfe0ff';
      g.fillText('victory lap' + (surv.length > 1 ? 's' : '') + ' in progress — ' + surv.map((s) => s.name).join('  ·  '), GM.VW / 2, y0 + 28);
    }
    g.font = '8px monospace';
    let yy = y0 + 56;
    if (world.survival) {
      g.textAlign = 'center';
      g.font = 'bold 12px monospace';
      g.fillStyle = '#ff9a5a';
      g.fillText('WAVES CLEARED: ' + world.survivalKills, GM.VW / 2, yy);
      yy += 16;
      g.font = '10px monospace';
      g.fillStyle = '#cfe0ff';
      const t = world.survivalTime || world.time;
      g.fillText('TIME SURVIVED: ' + Math.floor(t / 60) + ':' + ('0' + Math.floor(t % 60)).slice(-2), GM.VW / 2, yy);
      yy += 16;
      g.fillStyle = '#8fa2c0';
      g.fillText('ENEMY BUDGET REACHED: ' + world.survivalCost + ' pts', GM.VW / 2, yy);
      yy += 20;
      const p1 = world.teams[0][0];
      if (p1) {
        g.fillText(p1.name + ' aboard the ' + p1.spec.name, GM.VW / 2, yy);
        yy += 12;
        g.fillStyle = '#4a5468';
        g.fillText('hits taken: ' + (p1.spec.crew - Math.max(0, p1.crew) >= 0 ? Math.round(p1.spec.crew - p1.crew) : '?'), GM.VW / 2, yy);
      }
      g.textAlign = 'left';
    } else {
      world.teams.forEach((teamShips, ti) => {
        const T = GM.TEAMS[ti];
        g.fillStyle = T.P;
        g.fillText(T.name, GM.VW / 2 - 120, yy);
        yy += 11;
        for (const s of teamShips) {
          g.fillStyle = s.dead ? '#4a5468' : '#aebdd6';
          g.fillText((s.dead ? '  ✝ ' : '  ★ ') + s.name.padEnd(8) + ' — ' + s.spec.name + ' — kills ' + s.kills, GM.VW / 2 - 120, yy);
          yy += 11;
        }
        yy += 6;
      });
    }
    const blink = Math.sin((GM.clockT || 0) * 3) > -0.3;
    if (blink) {
      g.font = 'bold 11px monospace';
      g.fillStyle = '#fff';
      g.fillText('[R]EMATCH   ·   [ESC] MENU', GM.VW / 2, GM.VH - 40);
    }
    g.textAlign = 'left';
  };

  R.pausedOverlay = (g) => {
    R.dim(g, 0.5);
    g.textAlign = 'center';
    g.font = 'bold 22px monospace';
    g.fillStyle = '#fff';
    g.fillText('PAUSED', GM.VW / 2, GM.VH / 2);
    g.font = '8px monospace';
    g.fillStyle = '#8fa2c0';
    g.fillText('P to resume', GM.VW / 2, GM.VH / 2 + 16);
    g.textAlign = 'left';
  };

  GM.R = R;
})(window.GM);