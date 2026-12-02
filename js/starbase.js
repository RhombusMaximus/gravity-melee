// gravity-melee :: the Earth Starbase commander dialogue — SC2's comm
// screen. Lines quoted/adapted from Star Control II (The Ur-Quan Masters:
// content/base/comm/starbase/starbase.txt, src/uqm/comm/starbas) —
// content is CC BY-NC-SA 2.5 and Gravity Melee is a noncommercial homage.
// A small dialogue state machine: opening lines, then a player-topic list
// (arrow keys / click, ENTER to speak), UQM comm-window presentation with a
// procedural commander portrait. Vanilla canvas, no build step.
(function (GM) {
  const { U } = GM;
  const C = {};   // GM.STARBASE
  GM.STARBASE = C;

  // ---- dialogue data (UQM starbase.txt phrases, condensed) ----
  const S = {
    opening: [
      'I have good news to report, Captain.',
      'We have successfully integrated the Precursor technology',
      'from your ship into our fabricator system and have begun',
      'minor repairs -- patching up the micro-meteorite holes.',
      'If you have any questions -- how this Starbase works,',
      "what resources we need or some background information on",
      'the galaxy -- don\'t hesitate to ask.',
    ],
    goodbyes: [
      ['Goodbye, Captain.', null],
      ['Try to avoid getting gruesomely killed, Captain.', null],
      ['Bring back lots of minerals, Captain.', null],
      ['Blow up an Ur-Quan for me, Captain.', null],
      ['Return soon, Captain.', null],
      ['Farewell, Captain.', null],
      ['We shall await your return, Captain.', null],
      ['Be careful out there, Captain.', null],
    ],
    topics: [
      { label: 'How do you do, Commander',
        lines: ['Hello Captain. I am at your disposal.',
                'You know, I once flew as an observer aboard a Shofixti',
                'ship -- I could never stop thinking about the Glory',
                'Device strapped under its hull.'] },
      { label: 'What is this place?',
        lines: ['This Starbase is a Hierarchy repair dock, captured and',
                'converted by the surviving Earthling staff.',
                'Our shipyard facilities are sophisticated and fully',
                'automated, permitting a handful of personnel to do the',
                'same job as five-hundred vac-suited construction',
                'workers. We can refine starship fuel, build additional',
                'combat ships and train new crew from your mineral',
                "resources -- Resource Units, or 'RU' as we call them."] },
      { label: 'Where are the humans?',
        lines: ['Below the slave shield, Captain. Earth was conquered,',
                'and we -- the officers and crew of this base -- have',
                'remained free, but barely a thousand of us on a station',
                'built for tens of thousands.',
                'Even though the Ur-Quan destroyed every Earthling',
                'Cruiser in the fleet nearly 20 years ago, one of my',
                'maintenance engineers secretly copied the blueprint',
                'disks before the shipyards were shut down. With your',
                'minerals we can build Earthling Cruisers again.'] },
      { label: 'What are your orders?',
        lines: ["Captain, I wish I had an easy answer, but I don't.",
                'The only way I can see of liberating Earth, as well as',
                'the Alliance allies, is to destroy the Ur-Quan and',
                'their armada of battle thralls entirely.',
                'You cannot win the fight alone, Captain. You need',
                'allies. You will need to explore this region of space,',
                'gathering resources and information wherever you go.',
                "To accumulate RU, bring minerals back -- 'clean-out'",
                'one star system at a time to minimize HyperSpace',
                'travel costs.'] },
      { label: 'Tell me about the Ur-Quan',
        lines: ['At first, your ship will be far too vulnerable to',
                'permit frontal assaults on the Ur-Quan.',
                'Even at full power, we face the reality that the',
                'Hierarchy has THOUSANDS of ships.',
                'Towards the end of the War we heard rumors the Ur-Quan',
                'had unleashed some kind of super-weapon, unstoppable',
                'by normal means. You need to find out if that rumor',
                'was true, Captain.'] },
      { label: 'What is the slave shield?',
        lines: ["Yes, there is. Aside from the Precursor relics we have",
                'found on Earth -- often in museums, mislabeled as',
                "'modern art' -- we have discovered disturbing evidence",
                'of much more recent visitations.',
                'In the legitimate `encounters\'' + " the aliens had white",
                'skin, minimal facial features and huge, almond-shaped',
                'eyes. Ariloulaleelay, almost certainly. We never got',
                'the chance to confront them about what they did to us',
                'and why. I wonder if we ever will?'] },
      // ---- v0.56: more real starbase.txt topics ----
      { label: 'What of the Ur-Quan?',
        lines: ['Our enemy is cunning, relentless and possesses technology',
                'superior to all but perhaps that found aboard your ship.',
                'The Ur-Quan are born, live and die for one purpose only:',
                'the subjugation of all other intelligent life in the galaxy.',
                "They'd probably have an easier time just destroying",
                'intelligence -- but they are very careful not to use more',
                "force than is necessary. I'd sure like to know what made",
                'those wormy bastards as twisted as they are, Captain.'] },
      { label: 'Who are the Syreen?',
        lines: ['Most raw recruits saw the Syreen as nothing more than warm,',
                'breathing pin-ups. Warm they are, and yes, they do breathe',
                'most magnificently -- but Captain, they are far more than',
                'simple joy units. Their history shows that the Syreen',
                'established and maintained a peaceful culture from their',
                'Bronze Age through their discovery of starflight. Before',
                'their planet was destroyed in a horrible cataclysm, their',
                'world was an Eden.'] },
      { label: 'How was the War lost?',
        lines: ['Over the following ten years there were many great battles',
                'between the combined Alliance starfleet and the Ur-Quan',
                'and their Hierarchy of Battle Thralls. Then, in 2134, a',
                'dramatic shift in the balance of power took place --',
                'our fleets were pushed back from the Indi-Mira line to',
                'beyond Raynet. When Ceres Station fell to the Hierarchy',
                'we knew we were beaten, but we fought on anyway. Three',
                'days later the Ur-Quan vaporized our last remaining',
                "laser-forts on the moon. We'd lost the War, Captain,",
                "and we knew it -- and that's why if you check any of our",
                "most recent maps, you won't find Buenos Aires."] },
      { label: 'After the surrender?',
        lines: ['After the UN submitted their formal surrender, we were',
                'given a week to decide the nature of our servitude.',
                'When all the votes were tallied, Earth had chosen not to',
                'fight for the Ur-Quan -- we had become a fallow slave',
                'world. Then the Ur-Quan broadcast an odd message: all',
                'objects of human construction more than 500 years old',
                'were `to be abandoned\'. The flaming rain lasted 40',
                'hellish hours. In those two days, we lost most of the',
                'history of Mankind.'] },
      { label: 'What of the Precursors?',
        lines: ['Hell, you probably know more about them than I do, but',
                'here goes... about 200,000 years ago, when our great-to-',
                'the-nth-grandparents were just starting to play with',
                'stone knives and bearskins, a starfaring species suddenly',
                'appeared on the galactic scene and spread like wildfire.',
                "We've found evidence of their presence just about",
                'everywhere -- from an orbital platform in Alpha Centauri',
                'to a stack of DataPlates in a cave on Pluto. They were',
                'giants, say 5 to 8 meters tall. About three thousand',
                'years after they made their dramatic appearance, they',
                'vanished, poof! It took less than a decade to happen.'] },
      { label: 'Any word on other aliens?',
        lines: ["That all depends on whom you meet, doesn't it, Captain?",
                'Well, in all seriousness, if you encounter the Ilwrath,',
                'VUX, Androsynth, or other Hierarchy battle thralls, I',
                "wouldn't hold out much hope for a peaceful encounter.",
                'So if you feel you have the advantage, attack! The',
                "resources you will scavenge from the enemies' wreckage",
                'are well worth the effort. If you can find Alliance races',
                'who are in a position to help us then you MUST convince',
                'them to join with us! Their assistance may be crucial',
                'to our success.'] },
      { label: 'How does the battle fare?',
        lines: ['I hope the battle fares well, Captain. So far, the',
                "Ur-Quan have been content to garrison Earth and its",
                'neighbors -- but the moment you flew that Precursor',
                'factory ship out of the Vela system, the war began',
                'again. Every ship you burn in melee weakens the',
                "Hierarchy's hold on this sector. Keep it up."] },
    ],
    attribution: 'Star Control II \u2014 Fred Ford & Paul Reiche III / Toys for Bob',
  };

  // ---- state ----
  C.active = null;    // { t, sel, lastTopic, lastLines }
  C.intro = true;
  C.topics = S.topics;   // exposed for tooling/tests

  C.open = () => {
    C.active = { t: 0, sel: -1, lines: S.opening.slice(), mode: 'intro' };
    // v0.56: the Commander Hayes comm theme (comm-commander.mod) replaces
    // the orbit theme while we talk; orbit resumes on close.
    if (GM.A && GM.A.stopExternal) GM.A.stopExternal();
    if (GM.A && GM.A.playMod) GM.A.playMod('comm-commander.mod', { loop: true });
    if (GM.A && GM.A.SND && GM.A.SND.ui) GM.A.SND.ui();
  };

  C.close = () => {
    C.active = null;
    if (GM.A && GM.A.stopExternal) GM.A.stopExternal();
    if (GM.A && GM.A.startMusic) GM.A.startMusic('orbit');
  };

  C.pick = (n) => {
    const a = C.active;
    if (!a) return;
    const t = S.topics[n];
    if (!t) return;
    a.mode = 'topic';
    a.lines = t.lines.slice();
    a.lastTopic = n;
    a.sel = -1;
    if (GM.A && GM.A.SND && GM.A.SND.ui) GM.A.SND.ui();
  };

  C.update = (dt) => { if (C.active) C.active.t += dt; };

  // ---- input: starbase.js owns keys while the dialogue is open ----
  window.addEventListener('keydown', (e) => {
    if (!C.active || GM.state !== 'hyper') return;
    if (e.code === 'Escape') { C.close(); return; }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (C.active.sel < 0) C.active.sel = S.topics.length - 1;
      else C.active.sel = (C.active.sel + S.topics.length - 1) % S.topics.length;
      if (GM.A && GM.A.SND) GM.A.SND.ui();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      C.active.sel = (C.active.sel + 1) % S.topics.length;
      if (GM.A && GM.A.SND) GM.A.SND.ui();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      if (C.active.sel >= 0) C.pick(C.active.sel);
    }
  });

  // click a topic row (HUD canvas space)
  let topicRows = [];
  window.addEventListener('pointerdown', (e) => {
    if (!C.active || GM.state !== 'hyper') return;
    const hud = document.getElementById('hud');
    if (!hud || !hud.getBoundingClientRect) return;
    const r = hud.getBoundingClientRect();
    const hx = (e.clientX - r.left) * GM.VW / r.width;
    const hy = (e.clientY - r.top) * GM.VH / r.height;
    if (window.__GmStarbaseRows) {
      for (const [n, x0, y0, x1, y1] of window.__GmStarbaseRows) {
        if (hx >= x0 && hx <= x1 && hy >= y0 && hy <= y1) { C.active.sel = n; C.pick(n); return; }
      }
    }
    for (const [n, x0, y0, x1, y1] of topicRows) {
      if (hx >= x0 && hx <= x1 && hy >= y0 && hy <= y1) { C.active.sel = n; C.pick(n); return; }
    }
  });

  // ---- procedural commander portrait: a grey-blue uniformed officer with
  // the starbase glyph behind him (self-contained, baked once) ----
  C.portrait = null;
  function bakePortrait() {
    const cv = document.createElement('canvas');
    cv.width = 180; cv.height = 200;
    const g = cv.getContext('2d');
    // backdrop: starbase wall panel
    g.fillStyle = '#0b1322'; g.fillRect(0, 0, 180, 200);
    g.strokeStyle = '#1f2d44';
    for (let i = 0; i < 6; i++) { g.strokeRect(8 + i * 28, 8, 22, 56); }
    // the starbase glyph
    g.strokeStyle = '#3fc8ff'; g.lineWidth = 3;
    g.beginPath(); g.arc(140, 30, 14, 0, U.TAU); g.stroke();
    g.beginPath();
    g.moveTo(126, 30); g.lineTo(154, 30);
    g.moveTo(140, 16); g.lineTo(140, 44);
    g.stroke();
    // bust silhouette
    g.fillStyle = '#d8b58c';
    g.beginPath(); g.ellipse(90, 92, 34, 40, 0, 0, U.TAU); g.fill();  // head
    g.beginPath(); g.moveTo(40, 200);
    g.bezierCurveTo(45, 140, 70, 128, 90, 128);
    g.bezierCurveTo(110, 128, 135, 140, 140, 200);
    g.closePath(); g.fill();
    // hair
    g.fillStyle = '#8f939e';
    g.beginPath(); g.ellipse(90, 68, 34, 16, 0, Math.PI, 0); g.fill();
    g.beginPath(); g.ellipse(90, 74, 36, 20, 0, 0, U.TAU); g.fill();
    // eyes + mouth
    g.fillStyle = '#25313f';
    g.beginPath(); g.ellipse(76, 92, 5, 3, 0, 0, U.TAU); g.fill();
    g.beginPath(); g.ellipse(104, 92, 5, 3, 0, 0, U.TAU); g.fill();
    g.strokeStyle = '#8a5f43'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(82, 112); g.quadraticCurveTo(90, 116, 98, 112); g.stroke();
    // uniform
    g.fillStyle = '#2e4a74';
    g.beginPath(); g.moveTo(42, 200);
    g.bezierCurveTo(48, 146, 72, 134, 90, 134);
    g.bezierCurveTo(108, 134, 132, 146, 138, 200);
    g.closePath(); g.fill();
    g.fillStyle = '#8fa2c0';
    g.fillRect(74, 150, 32, 4);
    for (let i = 0; i < 3; i++) g.fillRect(74 + i * 10, 158, 6, 6);
    C.portrait = cv;
  }

  C.drawHUD = (g, t) => {
    const a = C.active;
    if (!a) return;
    if (!C.portrait) bakePortrait();
    // layout: portrait left, alien-text window right, topics bottom
    const PX = 24, PY = 64, PW = 180, PH = 200;
    const TX = PX + PW + 16, TY = 48, TW = GM.VW - TX - 24, TH = 160;
    const LY = TY + TH + 10;

    // comm frame (UQM comm screen feel)
    g.textAlign = 'left';
    g.fillStyle = 'rgba(4,10,20,0.88)';
    g.fillRect(PX - 8, PY - 8, PW + 16, PH + 16);
    g.strokeStyle = '#3fc8ff'; g.lineWidth = 2;
    g.strokeRect(PX - 8, PY - 8, PW + 16, PH + 16);
    g.font = 'bold 10px monospace';
    g.fillStyle = '#cfe0ff';
    g.fillText('COMMANDER -- EARTH STARBASE', PX - 4, PY - 15);
    if (C.portrait) g.drawImage(C.portrait, PX, PY, PW, PH);

    // alien (commander) text window
    g.fillStyle = 'rgba(6,14,26,0.92)';
    g.fillRect(TX, TY, TW, TH);
    g.strokeStyle = '#1b2438'; g.lineWidth = 1;
    g.strokeRect(TX, TY, TW, TH);
    g.font = '11px monospace';
    a.lines.forEach((ln, i) => {
      // slow reveal, one line per 0.25s
      if (a.t < i * 0.25) return;
      g.fillStyle = i === 0 ? '#d4f2ff' : '#9fd8e8';
      g.fillText(ln, TX + 14, TY + 24 + i * 17);
    });

    // topic list — two columns now that the roster is 13 deep
    g.font = 'bold 11px monospace';
    topicRows = [];
    const rowsPerCol = Math.ceil(S.topics.length / 2);
    S.topics.forEach((tp, i) => {
      const col = Math.floor(i / rowsPerCol);
      const row = i % rowsPerCol;
      const cx = TX + 8 + col * TW * 0.46;
      const y = LY + row * 15;
      // register a click/keyboard row for this topic
      window.__GmStarbaseRows = topicRows;
      topicRows.push([i, cx - 10, y - 12, cx + TW * 0.44, y + 5]);
      g.fillStyle = i === a.sel ? (GM.TEAMS[0].P) : '#55688a';
      g.fillText((i === a.sel ? '>' : ' ') + ' ' + tp.label.slice(0, 24), cx, y);
    });
    g.font = '8px monospace';
    g.fillStyle = '#55688a';
    g.textAlign = 'center';
    g.fillText('UP/DOWN choose topic \u00B7 ENTER speak \u00B7 ESC leave  \u00B7  ' + S.attribution, GM.VW / 2, GM.VH - 20);
    g.textAlign = 'left';
  };
})(window.GM);
