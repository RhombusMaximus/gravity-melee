// gravity-melee :: the playable STAR CONTROL II intro cutscene.
// Slides + music + subtitles — replayed from the verbatim PC intro script
// (GM.INTRO_SCRIPT, embedded below) through a tiny parser for just the
// command language intro.txt uses (SYNC/TFI/FTC/WAIT/...). The intro
// script's timing IS the music synchronization, so the module
// cutscene-introx.mod starts on the wall-clock beat the script expects.
//
// Content provenance (all CC BY-NC-SA 2.5, (c) Toys for Bob, distributed
// via The Ur-Quan Masters, https://sc2.sourceforge.net/) — see
// assets/LICENSE-content.md: the intro/title slides under assets/cutscene/,
// the INTROx.MOD module, and this script text (verbatim). Gravity Melee is
// a free, noncommercial homage: never monetized.
(function (GM) {
  const IMG = {
    title0: 'assets/cutscene/title-001.png',
    intro0: 'assets/cutscene/intro-001.png',
    intro1: 'assets/cutscene/intro-002.png',
    intro2: 'assets/cutscene/intro-003.png',
    intro3: 'assets/cutscene/intro-004.png',
    intro4: 'assets/cutscene/intro-005.png',
  };
  // ANI path -> slide keys, per the intro.ani / title.ani listings
  const ANI = { 'base/cutscene/intro/title.ani': ['title0'],
                'base/cutscene/intro/intro.ani': ['intro0', 'intro1', 'intro2', 'intro3', 'intro4'] };

  // ---- tiny parser for the intro.txt command language ----
  // Supported: DIMS CLS TC TBC TE FONT ANI TFC TVA DRAW FTC WAIT FTB
  // MUSIC RESYNC SYNC TFI TFO (everything else is parsed and ignored).
  const CMD_RE = /^([A-Z]{2,7})(?:[ \t]+(.*))?$/;
  function parseScript(src) {
    const cmds = [];
    let open = false;
    for (const raw of src.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (/^\s*$/.test(line) || /^\s*#/.test(line)) { open = false; continue; }
      const t = line.trim();
      const m = CMD_RE.exec(t);
      if (open) {   // continuation lines of the previous TFI block
        const prev = cmds[cmds.length - 1];
        prev.arg = (prev.arg === '' ? t : prev.arg + '\n' + t);
        continue;
      }
      if (m) {
        cmds.push({ cmd: m[1], arg: (m[2] || '').trim() });
        open = (m[1] === 'TFI');
      }
    }
    return buildTimeline(cmds);
  }

  function buildTimeline(cmds) {
    let t = 0;                 // music-relative clock (s)
    let musicStart = 0;        // absolute offset of the music timeline
    let ani = null, prevAbs = 0, sub = null;
    const events = [], subs = [];
    const abs = () => musicStart + t;
    const push = (a) => {
      const at = Math.max(abs(), prevAbs);   // SYNC can never rewind below
      prevAbs = at;
      events.push(Object.assign({ t: at }, a));
      return at;
    };
    for (const c of cmds) {
      const n = c.arg ? parseFloat(c.arg) : NaN;
      switch (c.cmd) {
        case 'MUSIC': push({ kind: 'music' }); musicStart += t; t = 0; break;
        case 'RESYNC': t = 0; break;
        case 'SYNC': t = n / 1000; break;
        case 'ANI': ani = c.arg; break;
        case 'TFC': push({ kind: 'tfc', color: c.arg }); break;
        case 'TVA': push({ kind: 'tva', valign: c.arg }); break;
        case 'DRAW': {
          const idx = n | 0;
          const key = ANI[ani] && ANI[ani][idx] ? ANI[ani][idx] : null;
          push({ kind: 'draw', idx, key });
          break;
        }
        case 'FTC': push({ kind: 'ftc', dur: n / 1000 }); t += n / 1000; break;
        case 'FTB': push({ kind: 'ftb', dur: n === 0 ? 0.02 : n / 1000 }); t += n === 0 ? 0 : n / 1000; break;
        case 'WAIT': t += n / 1000; break;
        case 'TFI':
          sub = { t0: abs(), t1: null, text: c.arg };
          subs.push(sub);
          break;
        case 'TFO': if (sub) { sub.t1 = abs(); sub = null; } break;
      }
    }
    // close still-open captions (like the final TFO-less texts)
    let endAbs = abs();
    events.forEach((e) => { endAbs = Math.max(endAbs, e.t); });
    for (const s of subs) { s.t1 = (s.t1 === null || s.t1 > endAbs) ? endAbs : s.t1; }
    subs.sort((a, b) => a.t0 - b.t0);
    events.sort((a, b) => a.t - b.t);
    // subtitles must not overlap; end each where the next begins otherwise
    for (let i = 0; i < subs.length - 1; i++) {
      if (subs[i].t1 > subs[i + 1].t0) subs[i].t1 = subs[i + 1].t0 - 0.05;
    }
    const dur = endAbs + 2.0;
    let musicAt = null;
    for (const e of events) { if (e.kind === 'music') { musicAt = e.t; break; } }
    return { events, subs, dur, musicAt };
  }

  // ---- playback state ----
  // 'preload' = slides still decoding before the first frame renders
  const P = { phase: 'off' };   // 'off' | 'preload' | 'play' | 'card'
  GM.INTRO = P;

  P.init = () => {
    if (!P.timeline) {
      P.timeline = parseScript(GM.INTRO_SCRIPT);
      P.imgs = {};
      P.loaded = 0;
      for (const k of Object.keys(IMG)) {
        const im = new Image();
        P.imgs[k] = im;
        im.onload = () => { P.loaded++; };
        im.onerror = () => { P.loaded++; };
        im.src = IMG[k];
      }
    }
    return P.timeline;
  };

  P.begin = (now) => {
    P.init();
    P.phase = 'preload';
    P.musicKicked = false;
    try { localStorage.setItem('gm_intro_seen', '1'); } catch (e) {}
    if (GM.A && GM.A.stopMusic) GM.A.stopMusic();     // silence the title theme
    P.tryAudio();
    // v0.57: PRE-DECODE every slide before playback starts — no mid-scene
    // decode stalls, no "image not ready" frames on a transition
    const ims = Object.values(P.imgs);
    Promise.all(ims.map((im) => (im.decode ? im.decode() : Promise.resolve()).catch(() => {})))
      .then(() => {
        if (P.phase !== 'preload') return;
        P.phase = 'play';
        P.wallT0 = now || performance.now();
      });
  };

  P.tryAudio = () => {
    if (P.musicKicked) return;
    const A = GM.A;
    if (!A || !window.ProTracker) return;
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
    A.playMod('cutscene-introx.mod', { loop: true }).then((ok) => { P.musicKicked = ok; });
  };

  P.clock = (now) => Math.max(0, ((now || performance.now()) - P.wallT0) / 1000);

  P.skip = () => {
    if (P.phase === 'play' || P.phase === 'preload') {
      if (GM.A && GM.A.extSrc) GM.A.stopExternal();
      P.phase = 'card';
      P.cardAt = performance.now();
    } else P.finish();
  };

  P.update = (dt, now) => {
    now = now || performance.now();
    if (P.phase === 'play') {
      const c = P.clock(now);
      if (c >= (P.timeline.musicAt - 0.6)) P.tryAudio();
      if (c >= P.timeline.dur) {
        if (GM.A && GM.A.extSrc) GM.A.stopExternal();
        P.phase = 'card';
        P.cardAt = now;
      }
    } else if (P.phase === 'card' && now - P.cardAt > 6000) {
      P.finish();
    }
  };

  P.finish = () => {
    P.phase = 'off';
    GM.state = 'title';
    if (GM.A && GM.A.startMusic) GM.A.startMusic('hyper');
  };

  // ---- render ----
  function visAt(evs, t) {
    let cur = { key: null, a: 0 };
    for (const e of evs) {
      if (e.t > t) break;
      if (e.kind === 'draw') {
        // v0.57: a repeated DRAW of the SAME slide (the script restates it
        // before every subtitle) must NOT restart the fade — resetting the
        // alpha blacked the slide out for the rest of the section
        if (e.key && cur.key !== e.key) { cur.key = e.key; cur.a = 0; }
      }
      else if (e.kind === 'ftc') cur.a = Math.min(1, (t - e.t) / (e.dur || 0.001));
      else if (e.kind === 'ftb') {
        const k = e.dur ? (t - e.t) / e.dur : 1;
        cur.a = Math.max(0, 1 - k);
      }
    }
    return cur;
  }

  // v0.57: DOUBLE-BUFFERED render — the scene (bg + slide + subtitles +
  // hint) composes fully into an offscreen canvas, then blits in ONE
  // operation. Never an intermediate cleared/blank frame on screen, even
  // mid-fade on a slide transition.
  P.buf = null; P.bufCtx = null;
  function bufCtx() {
    if (!P.buf || P.buf.width !== GM.VW || P.buf.height !== GM.VH) {
      P.buf = document.createElement('canvas');
      P.buf.width = GM.VW; P.buf.height = GM.VH;
      P.bufCtx = P.buf.getContext('2d');
    }
    return P.bufCtx;
  }

  P.draw = (g, now) => {
    const b = bufCtx();
    drawScene(b, now);
    g.clearRect(0, 0, GM.VW, GM.VH);
    g.drawImage(P.buf, 0, 0);
  };

  function drawScene(g, now) {
    const tl = P.timeline, VW = GM.VW, VH = GM.VH;
    g.fillStyle = '#000'; g.fillRect(0, 0, VW, VH);
    if (P.phase === 'card') { drawCard(g, now - P.cardAt); return; }
    const t = P.clock(now);
    const vis = visAt(tl.events, t);
    if (vis.key && P.imgs[vis.key] && P.imgs[vis.key].complete && vis.a > 0.02) {
      const im = P.imgs[vis.key];
      const sc = Math.min(VW / im.width, VH / im.height);
      const w = im.width * sc, h = im.height * sc;
      g.globalAlpha = vis.a;
      g.drawImage(im, (VW - w) / 2, (VH - h) / 2, w, h);
      g.globalAlpha = 1;
    }
    for (const s of tl.subs) {
      if (t < s.t0 || t > s.t1) continue;
      const a = Math.min(1, (t - s.t0) / 0.4);
      if (a <= 0.02) continue;
      g.globalAlpha = a;
      const fs = Math.round(VH / 32);
      g.font = 'bold ' + fs + 'px monospace';
      g.textAlign = 'center';
      const lines = s.text.split('\n');
      const blockH = lines.length * fs * 1.4;
      let topY;
      if (t < (tl.musicAt || 0)) topY = VH - blockH - fs;          // title 1: bottom
      else topY = fs * 1.2;                                        // slides: top (TVA T)
      g.fillStyle = '#000';
      lines.forEach((ln, i) => g.fillText(ln, VW / 2 + 2, topY + (i + 1) * fs * 1.4 + 2));
      g.fillStyle = '#e8f4ff';
      lines.forEach((ln, i) => g.fillText(ln, VW / 2, topY + (i + 1) * fs * 1.4));
      g.globalAlpha = 1;
    }
    g.font = '9px monospace';
    g.fillStyle = 'rgba(150,170,200,0.55)';
    g.textAlign = 'right';
    g.fillText('ESC / SPACE / click — skip anytime', VW - 8, VH - 6);
    g.textAlign = 'left';
  }

  function drawCard(g, age) {
    g.globalAlpha = Math.min(1, age / 800);
    g.textAlign = 'center';
    const c = GM.VW / 2, m = GM.VH / 2;
    g.fillStyle = '#f4f8ff';
    g.font = 'bold 14px monospace';
    g.fillText('an homage to STAR CONTROL II', c, m - 30);
    g.font = '11px monospace';
    g.fillStyle = '#9aa7bd';
    g.fillText('created by Fred Ford & Paul Reiche III, Toys for Bob (1992)', c, m - 8);
    g.fillStyle = '#7fd4ff';
    g.fillText('story content from The Ur-Quan Masters (CC BY-NC-SA 2.5)', c, m + 16);
    g.fillStyle = '#55688a';
    g.font = '9px monospace';
    g.fillText('press any key to continue', c, m + 52);
    g.globalAlpha = 1;
    g.textAlign = 'left';
  }
  GM.INTRO_SCRIPT = `#(=========== This is the PC intro script =========================)

#( !!!WARNING!!! Do not mess with the timing of this script starting )
#( from SYNC in Slide 1. The music is synchronized to the slides. If )
#( you MUST change timing of a subtitle, make sure this change is    )
#( balanced off by another subtitle within the same slide!           )

#(Clear entire screen first; set size...)
DIMS 320 240

#(... and clear)
CLS

#(Set sequence dimensions; param1=width; param2=height)
DIMS 320 200
#(Everything is drawn within the clipping rect defined by DIMS, from 0, 0)

#(Fade all to black; param1=fade time)
FTB 0

#(Set text fore color; 0xRRGGBB)
TC FFFFFF
#(Set text back color; 0xRRGGBB)
TBC 000000
#(Set text effect; Traced, None, others when added)
TE TRACED

#(Load font to use later)
FONT 0 base/fonts/starcon.fon
#(Load font to use later)
FONT 1 base/fonts/slides.fon

#(************ Title Screen ******************************************)

#(+++++++++++ Title 1 +++++++++++++++++++++++++++++++++)

#(Set font to use)
FONT 0

#(Set ANIM to draw slides from)
ANI base/cutscene/intro/title.ani

#(Set text fade in/out color; 0xRRGGBB)
TFC 000000

#(Set text vertical position; can be T=top, B=bottom, M=middle)
TVA B

#(Draw slide; param1=ANI index)
DRAW 0
#(Fade-in a slide; param1=fade time)
FTC 1500
#(Wait)
WAIT 2000
#(Fade slide to black; param1=fade time)
FTB 2000
#(Wait)
WAIT 500

#(++++++++++++ Title 2 +++++++++++++++++++++++++++++++++++)

#(Play music)
MUSIC base/cutscene/intro/introx.mod

#(Move sync point to current time index)
RESYNC

#(Draw slide; param1=ANI index)
DRAW 1
#(Fade-in a slide; param1=fade time)
FTC 3000
#(Synchronize)
SYNC 5000
#(Text fade-in)
TFI Based on the source code of STAR CONTROL II
(All trademarks belong to their respective owners)
#(Synchronize)
SYNC 8000
#(Text fade-out)
TFO
#(Wait)
WAIT 200
#(Text fade-in)
TFI Originally Created by
Fred Ford and Paul Reiche III
in 1992
#(Synchronize)
SYNC 12000
#(Text fade-out)
TFO
#(Wait)
WAIT 200
#(Text fade-in)
TFI Set free into the Open Source community
in 2002

#(Synchronize)
SYNC 16000

#(Fade slide to black; param1=fade time)
FTB 3000

#(************* Slides *********************************************)

#(Set font to use)
FONT 1

#(Set ANIM to draw slides from)
ANI base/cutscene/intro/intro.ani

#(Set text vertical position; can be T=top, B=bottom, M=middle)
TVA T

#(++++++++++++++++++++ Slide 1 ++++++++++++++++++++++++)

#(Set text fade in/out color; 0xRRGGBB)
TFC 1018BC

#(!!! Milestone Sync 1 !!!)
SYNC 20000

#(Draw slide; param1=ANI index)
DRAW 0
#(Fade-in a slide; param1=fade time)
FTC 700
#(Text fade-in)
TFI There were many great battles...
#(Wait)
WAIT 2500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 0
#(Wait)
WAIT 500

#(Text fade-in)
TFI Earth and her partners in the
Alliance of Free Stars...
#(Wait)
WAIT 3000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 0
#(Wait)
WAIT 500

#(Text fade-in)
TFI Against the evil Ur-Quan and its
Hierarchy of Battle Thralls.
#(!!! Milestone Sync 2 !!!)
SYNC 35000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 0
#(Wait)
WAIT 500

#(Text fade-in)
TFI ...and the Ur-Quan were winning...
#(Wait)
WAIT 2000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 0
#(Wait)
WAIT 500

#(Text fade-in)
TFI Meanwhile, on the edge of the
known frontier, an amazing
discovery was made...
#(!!! Milestone Sync 3 !!!)
SYNC 41000
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 0
#(Wait)
WAIT 500

#(Text fade-in)
TFI far beneath the surface of an
unexplored, alien world...
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 0

#(Wait)
WAIT 700

#(Fade slide to black; param1=fade time)
FTB 700

#(+++++++++++++++++++++ Slide 2 ++++++++++++++++++++++)

#(Set text fade in/out color; 0xRRGGBB)
TFC 707070

#(Draw slide; param1=ANI index)
DRAW 1
#(Fade-in a slide; param1=fade time)
FTC 700

#(Text fade-in)
TFI A huge underground city...
#(Wait)
WAIT 3500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1
#(Wait)
WAIT 500

#(Text fade-in)
TFI Filled with the technological
wonders of an advanced alien
race, the Precursors...
#(Wait)
WAIT 6000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1
#(Wait)
WAIT 500

#(Text fade-in)
TFI Who vanished a thousand
centuries ago.
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1
#(Wait)
WAIT 500

#(Text fade-in)
TFI But then the main Ur-Quan fleet
broke through the Alliance's
defensive line...
#(Wait)
WAIT 6500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1
#(Wait)
WAIT 500

#(Text fade-in)
TFI Isolating the planet, stranding
the scientists a hundred light
years away from Earth.
#(Wait)
WAIT 6500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1
#(Wait)
WAIT 500

#(Text fade-in)
TFI They waited hopefully for a
rescue vessel...
#(Wait)
WAIT 3500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1
#(Wait)
WAIT 500

#(Text fade-in)
TFI which never came.
#(Wait)
WAIT 3000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 1

#(Wait)
WAIT 700

#(Fade slide to black; param1=fade time)
FTB 700

#(+++++++++++++++++++++++ Slide 3 +++++++++++++++++++++++++++)

#(Set text fade in/out color; 0xRRGGBB)
TFC FCA030

#(Draw slide; param1=ANI index)
DRAW 2
#(Fade-in a slide; param1=fade time)
FTC 700

#(Text fade-in)
TFI 20 years have passed...
#(Wait)
WAIT 3000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 2
#(Wait)
WAIT 500

#(Text fade-in)
TFI We, the survivors of the research
mission have colonized this world.
#(Wait)
WAIT 4500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 2
#(Wait)
WAIT 500

#(Text fade-in)
TFI We continued our investigation of
the underground city...
#(Wait)
WAIT 4500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 2
#(Wait)
WAIT 500

#(Text fade-in)
TFI And we have discovered its
purpose...
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 2
#(Wait)
WAIT 500

#(Text fade-in)
TFI It is a factory. 
#(Wait)
WAIT 3000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 2

#(Wait)
WAIT 700

#(Fade slide to black; param1=fade time)
FTB 700

#(+++++++++++++++++++++++ Slide 4 +++++++++++++++++++++++++++)

#(Set text fade in/out color; 0xRRGGBB)
TFC FC480C

#(Draw slide; param1=ANI index)
DRAW 3
#(Fade-in a slide; param1=fade time)
FTC 700

#(Text fade-in)
TFI A factory for building starships!
#(Wait)
WAIT 4500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 3
#(Wait)
WAIT 500

#(Text fade-in)
TFI But there aren't enough materials
to make a complete vessel.
#(Wait)
WAIT 5000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 3
#(Wait)
WAIT 500

#(Text fade-in)
TFI We can finish only the skeleton
of one starship.
#(Wait)
WAIT 5000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 3
#(Wait)
WAIT 500

#(Text fade-in)
TFI But that must be enough --
#(Wait)
WAIT 3500
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 3
#(Wait)
WAIT 500

#(Text fade-in)
TFI Because YOU must captain the
vessel...
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 3
#(Wait)
WAIT 500

#(Text fade-in)
TFI And return to Earth!
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 3

#(Wait)
WAIT 700

#(Fade slide to black; param1=fade time)
FTB 700

#(+++++++++++++++++++++++ Slide 5 +++++++++++++++++++++++++++)

#(Set text fade in/out color; 0xRRGGBB)
TFC 000000

#(Draw slide; param1=ANI index)
DRAW 4
#(Fade-in a slide; param1=fade time)
FTC 700

#(Text fade-in)
TFI To travel the great distance,
you must push through into
HyperSpace...
#(Wait)
WAIT 6000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 4
#(Wait)
WAIT 500

#(Text fade-in)
TFI Find out what has happened over
these many years...
#(Wait)
WAIT 5000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 4
#(Wait)
WAIT 500

#(Text fade-in)
TFI Tell Earth of our plight!
#(Wait)
WAIT 4000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 4
#(Wait)
WAIT 500

#(Text fade-in)
TFI And if the war with the Ur-Quan
still rages...
#(Wait)
WAIT 5000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 4
#(Wait)
WAIT 500

#(Text fade-in)
TFI Fight for Earth and the Alliance,
as well as you can...
#(Wait)
WAIT 6000
#(Text fade-out)
TFO
#(Draw slide; param1=ANI index)
DRAW 4

#(Wait)
WAIT 700

#(Fade slide to black; param1=fade time)
FTB 700

#(***************************** The End ********************************)
`;
})(window.GM);
