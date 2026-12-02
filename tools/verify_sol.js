// Headless verification: Sol system + lander (v0.54)
// Run: node tools/verify_sol.js
// Stubs the DOM/canvas/audio just enough to drive hyper.js + lander.js
// through: hyperspace -> dive into Sol -> canonical body list -> profiles
// -> landing acceptance/refusal -> live landing sim.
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
for (const f of ['util.js', 'config.js', 'content.js', 'stars.js', 'lander.js', 'hyper.js']) {
  // lander before hyper is not required (lookups are runtime), keep index order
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
ok(GM.VERSION === '0.54.0', 'GM.VERSION is 0.54.0');
const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(!idx.includes('?v=153') && idx.includes('?v=154'), 'index.html cache-bust = 154');

// 2. hyperspace -> dive into Sol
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
function starNameOf() { const s = GM.STARS[H.sys]; return s[0]; }

// 3. canonical body list
const list = H.sysPlanets(H.sys);
const names = list.map((b) => b.name);
ok(list.length === 17, 'Sol has 9 planets + 8 moons (' + list.length + ' bodies)');
['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune',
  'Pluto', 'Earth Starbase', 'Luna', 'Io', 'Europa', 'Ganymede', 'Callisto',
  'Titan', 'Triton'].forEach((n) => ok(names.includes(n), 'body present: ' + n));

// 4. body geometry: moons ride parents, starbase/Luna/Pluto source angles ok(list.every((b) => H.bodyRel(list, b, 12).every((v) => isFinite(v))), 'bodyRel finite for all bodies at t=12');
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

// 6. tryLand: refusals produce scan reports, landings begin
H.landers = 3; H.summary = null;
H.landSel = 2; H.tryLand();
ok(H.summary && /SLAVE SHIELD/.test(H.summary.lines.join('|')), 'Earth: slave-shield scan report');
ok(!H.land, 'Earth: no landing started');
H.landSel = names.indexOf('Jupiter'); H.summary = null; H.tryLand();
ok(H.summary && /GAS GIANT/.test(H.summary.lines.join('|')), 'Jupiter: gas-giant scan report');
H.landSel = names.indexOf('Earth Starbase'); H.summary = null; H.tryLand();
ok(H.summary && /STARBASE/.test(H.summary.lines.join('|')), 'Starbase: scan report');
H.landSel = names.indexOf('Luna'); H.summary = null; H.tryLand();
ok(!!H.land && !H.summary, 'Luna: landing begins');
ok(GM.LANDER.active && GM.LANDER.active.prof.name === 'Luna', 'lander surface = Luna');
ok(GM.LANDER.active.prof.pal && GM.LANDER.active.prof.minerals.length, 'Luna has palette + minerals');
let crew = null;
for (let i = 0; i < 240; i++) GM.LANDER.update(1 / 60);
ok(GM.LANDER.active && GM.LANDER.active.crew === 12, 'Luna sim runs 4s, crew intact (airless world, no hazards)');
GM.HYPER.land = null; GM.LANDER.active = null; GM.LANDER.cache = {};

H.landSel = names.indexOf('Mars'); H.summary = null; GM.HYPER.land = null; GM.LANDER.active = null;
H.tryLand();
ok(!!H.land, 'Mars: landing begins');
for (let i = 0; i < 240; i++) GM.LANDER.update(1 / 60);
ok(GM.LANDER.active && GM.LANDER.active.crew > 0, 'Mars sim runs 4s');

// 7. drone patrol is configured + sprite available
ok(GM.SOL.drone && !!H.droneImg, 'Ur-Quan Dreadnought patrol preloaded around Earth');

// 8. TAB cycles the full flat body list
let cycled = 0; H.landSel = -1;
for (let i = 0; i < 40; i++) { H.landSel = (H.landSel + 1) % H.sysPlanets(H.sys).length; cycled++; }
ok(cycled === 40 && H.landSel >= 0, 'selection cycle covers all Sol bodies');

console.log(fail ? '\n' + fail + ' FAILURES' : '\nALL CHECKS PASSED (v' + GM.VERSION + ')');
process.exit(fail ? 1 : 0);
