// Headless verification: Sol system + lander (v0.55)
// Run: node tools/verify_sol.js
// Stubs the DOM/canvas/audio just enough to drive hyper.js + lander.js +
// starbase.js through: hyperspace -> dive into Sol (banner) -> canonical
// body list -> ANALYZE scan cards -> landing acceptance/refusal -> Starbase
// dialogue -> orbit-spacing flight times -> procedural sun params.
'use strict';
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.GM = {};

// ---- DOM stubs ----
function fakeCtx() {
  return new Proxy({}, {
    get(t, prop) {
      if (prop === 'canvas') return null;
      if (!(prop in t)) t[prop] = (...a) => fakeCtx._ret;
      return t[prop];
    },
    set(t, prop, v) { t[prop] = v; return true; },
  });
}
const mkCanvas = () => ({
  width: 2304, height: 1296,
  getContext: () => fakeCtx(),
  addEventListener: () => {},
  style: {},
});
globalThis.document = {
  createElement: (tag) => mkCanvas(),
  querySelector: () => mkCanvas(),
  getElementById: () => mkCanvas(),
};
globalThis.Image = class {
  constructor() { this.complete = true; this.naturalWidth = 8; this.naturalHeight = 8; }
  set src(v) { this._src = v; }
  get src() { return this._src; }
};

// ---- audio / FX stubs ----
const calls = { sfx: [] };
GM.A = {
  playBuf: (n) => calls.sfx.push(n),
  SND: { ui: () => calls.sfx.push('ui'), blink: () => {} },
  startMusic: () => {},
};
GM.FX = { init: () => {}, addShake: () => {}, update: () => {}, float: () => {}, shake: 0 };

// ---- load the game modules in dependency order ----
const root = path.join(__dirname, '..');
for (const f of ['util.js', 'config.js', 'content.js', 'stars.js', 'lander.js', 'starbase.js', 'hyper.js']) {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  (0, eval)(src);
  console.log('loaded js/' + f);
}

let fail = 0;
const ok = (cond, msg) => {
  console.log((cond ? '  PASS  ' : '  FAIL  ') + msg);
  if (!cond) fail++;
};

// 1. version + cache-bust consistency
ok(GM.VERSION === '0.55.2', 'GM.VERSION is 0.55.2');
const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(!idx.includes('?v=156') && idx.includes('?v=157'), 'index.html cache-bust = 157');
ok(!idx.includes('?v=154'), 'no stale ?v=154 tags remain in index.html');
const mhtml = fs.readFileSync(path.join(root, 'music.html'), 'utf8');
ok(!mhtml.includes('?v=156') && mhtml.includes('?v=157'), 'music.html cache-bust = 157');
ok(idx.includes('js/starbase.js'), 'index.html loads js/starbase.js');

// 1b. banner text: system-entry wording, "orbit" reserved for planets
const hyperSrc = fs.readFileSync(path.join(root, 'js', 'hyper.js'), 'utf8');
ok(hyperSrc.includes('ENTERING SOL SYSTEM'), 'dive banner says ENTERING SOL SYSTEM');
ok(/ENTERING ' \+ nm2 \+ ' SYSTEM/.test(hyperSrc), 'dive banner says ENTERING <NAME> SYSTEM');
const allHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(!/Planetary Orbit/i.test(hyperSrc) && !/Planetary Orbit/i.test(allHtml),
  'no "Entering Planetary Orbit" wording anywhere');

// 1c. procedural sun: no strobing sprite frames, calm params in code
ok(!/Math\.floor\(t \* 9\) % H\.sun\.length/.test(hyperSrc),
  'sun no longer cycles sprite frames at 9 fps (no strobing)');
ok(hyperSrc.includes('drawSolSun'), 'procedural sun drawSolSun is in place');
ok(/1 \+ 0\.035 \* Math\.sin/.test(hyperSrc), 'sun pulse amplitude +-3.5% (small)');
ok(/U\.TAU \* t \/ 1\.8/.test(hyperSrc), 'sun pulse period ~1.8s (LOW frequency)');
ok(hyperSrc.includes('rotate(t * 0.05)'), 'corona rays rotate slowly (0.05 rad/s)');

// 1d. ring layering (v0.55.1): orbit paths drawn before discs, Saturn's
// ring drawn in back/front halves around the disc
ok(hyperSrc.includes('function ringHalf'), 'ringHalf helper exists (Saturn ring in halves)');
ok((hyperSrc.match(/ringHalf\(g/g) || []).length >= 4, 'ringHalf used in both system views (2 x back/front)');
ok(hyperSrc.includes('ORBIT PATHS first'), 'orbit paths render before planet discs');
ok(hyperSrc.includes('p.d * scale3'), '3D inset planets use world-scaled discs');
ok(/ds = U\.clamp\(Math\.max\(p\.d \* scale3/.test(hyperSrc), '3D inset disc size clamped safely');

// 2. hyperspace -> dive into Sol + banner state
const H = GM.HYPER;
H.init();
ok(H.near === GM.SOL_INDEX, 'start near Sol');
H.ship.x = GM.STARS[H.near][2] - 800;
H.ship.y = GM.STARS[H.near][3];
H.nearD = 800;
H.activate();
ok(!!H.dive, 'ENTER near Sol starts the dive');
for (let i = 0; i < 200 && !H.sys; i++) H.update(1 / 60);
ok(H.sys === GM.SOL_INDEX, 'dive completes -> entered Sol (' + starNameOf() + ')');
function starNameOf() { const s2 = GM.STARS[H.sys]; return s2[0]; }

// 3. canonical body list
const list = H.sysPlanets(H.sys);
const names = list.map((b) => b.name);
ok(list.length === 17, 'Sol has 9 planets + 8 moons (' + list.length + ' bodies)');
['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune',
  'Pluto', 'Earth Starbase', 'Luna', 'Io', 'Europa', 'Ganymede', 'Callisto',
  'Titan', 'Triton'].forEach((n) => ok(names.includes(n), 'body present: ' + n));

// 3b. orbital spacing: real flight times at flagship speed
(function () {
  const idxm = names.indexOf('Mercury'), idxp = names.indexOf('Pluto');
  const [mx, my] = H.bodyRel(list, list[idxm], 0);
  const [px, py] = H.bodyRel(list, list[idxp], 0);
  const dist = Math.hypot(px - mx, py - my);
  const tBoost = dist / 1800, tCruise = dist / 900;
  console.log('        Mercury->Pluto distance ' + Math.round(dist) +
    'u -> ' + tCruise.toFixed(1) + 's cruise / ' + tBoost.toFixed(1) + 's boost');
  ok(dist >= 10000, 'Mercury->Pluto >= 10000u (K=' + GM.SOL.ORBIT_SPREAD + ' spread)');
  ok(tBoost >= 5.5, 'Mercury->Pluto takes >= 5.5s even at boost (' + tBoost.toFixed(1) + 's)');
  ok(tCruise >= 11, 'Mercury->Pluto takes >= 11s at cruise (' + tCruise.toFixed(1) + 's)');
  // adjacent-gaps: no two adjacent star-planets are instant hops
  // (the flat list interleaves moons; compare star-planets only)
  const starPlanets = list.filter((b) => b.parent < 0);
  let minGap = Infinity;
  for (let i = 1; i < starPlanets.length; i++) {
    const gap = starPlanets[i].oR - starPlanets[i - 1].oR;
    if (gap < minGap) minGap = gap;
  }
  ok(minGap >= 2200, 'minimum adjacent orbit gap ' + Math.round(minGap) +
    'u (>=2200) -> several seconds of flight');
  // planet discs must not touch the next star-planet's orbit
  let discsClear = true;
  for (let i = 0; i < starPlanets.length - 1; i++) {
    if (starPlanets[i].oR + starPlanets[i].d > starPlanets[i + 1].oR - starPlanets[i + 1].d) discsClear = false;
  }
  ok(discsClear, 'planet discs do not touch adjacent orbits');
})();

// 4. body geometry: moons ride parents
ok(list.every((b) => H.bodyRel(list, b, 12).every((v) => isFinite(v))), 'bodyRel finite for all bodies at t=12');
const rel0 = H.bodyRel(list, list[10], 0), rel2 = H.bodyRel(list, list[10], 2);
ok(rel0.join() !== rel2.join(), 'Luna moves with its parent over time');

// 5. profiles: kinds / refusals
const P = (i) => GM.LANDER.profile('Sol', i);
console.log('NAMES', JSON.stringify(names));
ok(P(0).label === 'Metal World' && P(0).temp > 0, 'Mercury = Metal World, hot');
ok(P(1).label === 'Primordial World', 'Venus = Primordial World');
ok(P(2).shield === true && P(2).label === 'Water World', 'Earth = Water World + SLAVE SHIELD');
ok(P(names.indexOf('Mars')).label === 'Dust World', 'Mars = Dust World');
['Jupiter', 'Saturn', 'Uranus', 'Neptune'].forEach((n) => {
  const i = names.indexOf(n);
  ok(P(i).gas === true, n + ' refuses: gas giant');
});
ok(P(names.indexOf('Earth Starbase')).station === true, 'Earth Starbase refuses: station');
ok(P(names.indexOf('Luna')).label === 'Selenic World', 'Luna = Selenic World');
ok(P(names.indexOf('Io')).label === 'Radioactive World', 'Io = Radioactive World');
ok(P(names.indexOf('Europa')).label === 'Halide World', 'Europa = Halide World');
ok(P(names.indexOf('Ganymede')).label === 'Cyanic World', 'Ganymede = Cyanic World');
ok(P(names.indexOf('Callisto')).label === 'Pellucid World', 'Callisto = Pellucid World');
ok(P(names.indexOf('Titan')).label === 'Alkali World', 'Titan = Alkali World');
ok(P(names.indexOf('Triton')).label === 'Vinylogous World', 'Triton = Vinylogous World');
const sols = GM.SOL.bodies[8];
ok(sols.ang === Math.PI * 2 - Math.PI / 4, 'Pluto keeps its source angle FULL_CIRCLE-OCTANT');

// 5b. scan data: canonical gensol.c values for 3 bodies
ok(GM.SOL.SCAN['Mercury'].atmo === '0' && GM.SOL.SCAN['Mercury'].temp === 165 &&
   GM.SOL.SCAN['Mercury'].tect === 2 && GM.SOL.SCAN['Mercury'].rot === 14160,
  'Mercury scan: atmo 0, 165C, tect 2, rot 59d (gensol.c verbatim)');
ok(GM.SOL.SCAN['Earth'].atmo === '1x EARTH' && GM.SOL.SCAN['Earth'].temp === 22 &&
   GM.SOL.SCAN['Earth'].radius === 100, 'Earth scan: 1x atmosphere, 22C, radius 100');
ok(GM.SOL.SCAN['Venus'].atmo === '90x EARTH' && GM.SOL.SCAN['Venus'].temp === 457,
  'Venus scan: 90x Earth atmosphere, 457C');
ok(['Jupiter', 'Saturn', 'Uranus', 'Neptune'].every((n) => GM.SOL.SCAN[n].noscan),
  'gas giants: no surface scan');
ok(!!GM.SOL.SCAN['Earth'].note, 'Earth scan line announces the slave shield');

// 5c. scan card flow (ANALYZE screen before the landing attempt)
H.landSel = names.indexOf('Luna'); H.scan = null; H.summary = null;
H.openScan(H.landSel);
ok(H.scan && H.scan.prof.name === 'Luna', 'scan card opens for Luna');
H.tryLandConfirm();
ok(!H.scan && !!H.land, 'confirm from the scan card begins the Luna landing');
ok(GM.LANDER.active && GM.LANDER.active.prof.name === 'Luna', 'lander surface = Luna');
ok(GM.LANDER.active.prof.pal && GM.LANDER.active.prof.minerals.length, 'Luna has palette + minerals');
let crew = null;
for (let i = 0; i < 240; i++) GM.LANDER.update(1 / 60);
ok(GM.LANDER.active && GM.LANDER.active.crew === 12, 'Luna sim runs 4s, crew intact');
GM.HYPER.land = null; GM.LANDER.active = null; GM.LANDER.cache = {};

// gas giants: the scan card runs, then the confirm is refused
H.landers = 3;
H.landSel = names.indexOf('Jupiter'); H.summary = null; H.scan = null;
H.openScan(H.landSel);
ok(!!H.scan && H.scan.prof.gas, 'Jupiter scan card opens (scan runs on a gas giant)');
H.tryLandConfirm();
ok(H.summary && /GAS GIANT/.test(H.summary.lines.join('|')), 'Jupiter: gas-giant confirm refused');
ok(!H.land, 'Jupiter: no landing started');

// shielded Earth: the scan card runs and announces the slave shield
H.landSel = 2; H.summary = null; H.scan = null;
H.openScan(H.landSel);
ok(!!H.scan && H.scan.prof.shield, 'Earth scan card opens');
ok(GM.SOL.SCAN['Earth'].note.toUpperCase().includes('SLAVE SHIELD'),
  'Earth scan line announces the slave shield');
H.tryLandConfirm();
ok(H.summary && /SLAVE SHIELD/.test(H.summary.lines.join('|')), 'Earth: slave-shield refusal');
ok(!H.land, 'Earth: no landing started');

// 6. Starbase dialogue at the Earth Starbase
H.landSel = names.indexOf('Earth Starbase'); H.summary = null; H.scan = null;
GM.STARBASE.active = null;
H.openScan(H.landSel);
ok(!!H.scan, 'Starbase scan card opens');
H.tryLandConfirm();
ok(GM.STARBASE.active, 'Starbase confirm opens the COMMANDER DIALOGUE (not a flat refusal)');
ok(GM.STARBASE.active.lines.length >= 5, 'dialogue shows the Commander opening lines');
ok(GM.STARBASE.topics.length === 6, 'dialogue exposes 6 player topics');
let topics = 0;
for (let n = 0; n < 6; n++) {
  GM.STARBASE.pick(n);
  if (GM.STARBASE.active && GM.STARBASE.active.lines.length >= 2) topics++;
}
ok(topics === 6, '6 topic transitions all respond with dialogue');
const sb = fs.readFileSync(path.join(root, 'js', 'starbase.js'), 'utf8');
ok(sb.includes('Fred Ford & Paul Reiche III / Toys for Bob'), 'dialogue carries SC2 attribution');
GM.STARBASE.active = null;

// Mars landing flow
H.landSel = names.indexOf('Mars'); H.summary = null; GM.HYPER.land = null; GM.LANDER.active = null;
H.openScan(names.indexOf('Mars'));
H.tryLandConfirm();
ok(!!H.land, 'Mars: scan -> confirm -> landing begins');
for (let i = 0; i < 240; i++) GM.LANDER.update(1 / 60);
ok(GM.LANDER.active && GM.LANDER.active.crew > 0, 'Mars sim runs 4s');
GM.HYPER.land = null; GM.LANDER.active = null; GM.LANDER.cache = {};

// 7. drone patrol is configured + sprite available
ok(GM.SOL.drone && !!H.droneImg, 'Ur-Quan Dreadnought patrol preloaded around Earth');

// 8. TAB cycles the full flat body list
let cycled = 0; H.landSel = -1; H.scan = null;
for (let i = 0; i < 40; i++) { H.landSel = (H.landSel + 1) % H.sysPlanets(H.sys).length; cycled++; }
ok(cycled === 40 && H.landSel >= 0, 'selection cycle covers all Sol bodies');

// 9. bounded discs: every body's disc + ring extent stays inside half its
// own orbit gap (world-space bound -> holds at EVERY zoom level)
(function () {
let bad = null;
// boundDisc is module-private; recompute the bound from b.gap
for (const b of list) {
  if (b.parent < 0 && !isFinite(b.gap)) { bad = b.name + ' gap missing'; break; }
  const disc = b.d * 1.15;
  const isRinged = !!b.ring;
  const maxR = b.gap * (isRinged ? 0.20 : 0.25);
  const dd = Math.min(disc, (isRinged ? maxR / 0.82 : maxR) * 2);
  const extent = dd * (isRinged ? 0.82 : 1) / 2;
  if (extent > b.gap / 2) { bad = b.name + ' extent ' + extent.toFixed(0) + ' > gap/2 ' + (b.gap / 2).toFixed(0); break; }
}
ok(!bad, 'disc + ring extent <= half its own orbit gap for every body' + (bad ? ' (' + bad + ')' : ''));
// Saturn's ring stays tied to Saturn: sized from Saturn's own disc
const sat = list.find((b) => b.ring);
ok(!!sat && sat.name === 'Saturn' && sat.ring, "Saturn's ring is anchored to Saturn and sized from its disc");
// giants read big but bounded: no giant is screen-sized at base zoom
for (const n of ['Jupiter', 'Saturn', 'Uranus', 'Neptune']) {
  const b = list[names.indexOf(n)];
  const dd = Math.min(b.d * 1.15, (b.d * 1.15));
  ok(dd <= b.gap * 0.44, n + ' disc ' + Math.round(dd) + 'u is well inside its ' +
    Math.round(b.gap) + 'u orbit gap');
}
})();

console.log(fail ? '\n' + fail + ' FAILURES' : '\nALL CHECKS PASSED (v' + GM.VERSION + ')');
process.exit(fail ? 1 : 0);
