// Headless arena smoke: AI-vs-AI duel sweeps, 0 crashes (AGENTS.md protocol)
// Run: node tools/verify_arena.js
'use strict';
const path = require('path');
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
const SND_PROXY = new Proxy({}, { get: () => () => {} });
globalThis.GM = { SND: SND_PROXY,
  A: { playBuf: () => true, SND: SND_PROXY, playVictoryDitty: () => {} } };
GM.FX = { init: () => {}, addShake: () => {}, update: () => {}, float: () => {}, shake: 0 };
GM.SND = { ui: () => {} };
const mkCanvas = () => ({ getContext: () => ({}), width: 8, height: 8 });
globalThis.document = {
  createElement: () => mkCanvas(),
  querySelector: () => mkCanvas(),
  getElementById: () => mkCanvas(),
};
class FakeImage {
  constructor() { this.complete = true; this.naturalWidth = 8; this.naturalHeight = 8; }
  get src() { return this._s; }
  set src(v) { this._s = v; }
}
globalThis.Image = FakeImage;

const root = path.join(__dirname, '..');
for (const f of ['util.js', 'config.js', 'content.js', 'stars.js', 'particles.js',
  'ship.js', 'ai.js', 'game.js']) {
  (0, eval)(require('fs').readFileSync(path.join(root, 'js', f), 'utf8'));
}

let fail = 0;
const nDuels = [
  GM.MODES[0],   // 1v1
  GM.MODES[1],   // 2v2
  GM.MODES[2],   // 3v3
];
for (let duel = 0; duel < 12; duel++) {
  const mode = nDuels[duel % 3];
  const w = new GM.World(mode, { demo: false });
  let steps = 0;
  const maxSteps = 60 * 90;   // 90 sim-seconds
  while (w.winner === null && steps < maxSteps) {
    w.step(1 / 60);
    steps++;
  }
  const okEnd = w.winner !== null || steps >= maxSteps;
  if (!okEnd) { console.log('  FAIL  duel ' + duel + ' (' + mode.label + ') crashed'); fail++; continue; }
  console.log('  PASS  duel ' + duel + ' (' + mode.label + ') finished: winner=' +
    w.winner + ' after ' + (steps / 60).toFixed(1) + 's');
}
console.log(fail ? '\n' + fail + ' FAILURES' : '\nARENA SMOKE PASSED — 0 crashes across 12 AI duels');
process.exit(fail ? 1 : 0);
