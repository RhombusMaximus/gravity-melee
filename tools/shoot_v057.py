# Playwright visual verification for v0.57 (intro + system entry + sun).
# Captures: mid-intro slide with music active, post-transition frame (flicker
# check), system entry at max zoom-out (flagship outside the orbits, dominant
# sun), and the sun at mid zoom. Asserts zero console errors.
# Serves the repo over http://localhost (file:// blocks the .mod fetch).
import asyncio, pathlib, subprocess, time
from playwright.async_api import async_playwright

PORT = 8123 + (int(time.time()) % 7)   # avoid stale port reuse
URL = f'http://127.0.0.1:{PORT}/index.html'
OUT = pathlib.Path('/home/hermes/gravity-melee/tools/shots')
OUT.mkdir(exist_ok=True)

async def main():
    errors = []
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)],
                           cwd='/home/hermes/gravity-melee',
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
            page = await b.new_page(viewport={'width': 970, 'height': 520})
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto(URL)
            await page.wait_for_timeout(1200)
            assert await page.evaluate('GM.state') == 'intro', await page.evaluate('GM.state')

            # preload phase drains into 'play' once the slides decode
            await page.wait_for_timeout(800)
            assert await page.evaluate("GM.INTRO.phase") == 'play', await page.evaluate('GM.INTRO.phase')

            # --- mid-intro with music active: time-travel to 30s (slide 1) ---
            await page.evaluate("GM.INTRO.wallT0 = performance.now() - 30000")
            await page.wait_for_timeout(900)
            music = await page.evaluate('({ src: !!GM.A.extSrc, st: GM.A.ctx && GM.A.ctx.state, phase: GM.INTRO.phase })')
            print('MUSIC', music)
            assert music['src'] and music['st'] == 'running', music
            # music-active at ~2:30 of playback: the source LOOPS until
            # stopped, so the same live extSrc must still be running there
            # (before the fix the 73s buffer had already ended by 2:30)
            await page.evaluate("GM.INTRO.wallT0 = performance.now() - 150000")
            await page.wait_for_timeout(400)
            late = await page.evaluate('({ src: !!GM.A.extSrc, st: GM.A.ctx.state, t: GM.INTRO.clock() })')
            print('MUSIC@150s', late)
            assert late['src'] and late['st'] == 'running' and not GM_INTRO_ENDED(late), late
            await page.wait_for_timeout(600)
            await page.screenshot(path=str(OUT / 'v057-intro-mid-slide-music.png'))

            # --- flicker check: sample frames mid-slide 1 (restated DRAW
            # section); no all-black frame may appear while a slide is visible
            data = await page.evaluate('''async () => {
              GM.INTRO.wallT0 = performance.now() - 30000;
              const hud = document.getElementById('hud');
              const g = hud.getContext('2d');
              const samples = [];
              await new Promise((res) => {
                let n = 0;
                const tick = () => {
                  const d = g.getImageData(0, 60, hud.width, 240).data;
                  let sum = 0;
                  for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i+1] + d[i+2]) / 3;
                  samples.push(sum / (d.length / 4));
                  if (++n >= 45) res(); else requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
              });
              return { min: Math.min.apply(null, samples), first: samples[0], n: samples.length, t: GM.INTRO.clock() };
            }''')
            print('MIDSIDE', data)
            assert data['min'] > 20, 'black frame mid-slide (flicker) — min luminance ' + str(data['min'])
            await page.screenshot(path=str(OUT / 'v057-intro-post-transition.png'))

            # --- skip to title -> hyper -> dive into Sol ---
            await page.keyboard.press('Escape')     # intro -> card
            await page.wait_for_timeout(300)
            await page.evaluate('GM.INTRO.finish()')
            state = await page.evaluate('GM.state')
            if state != 'hyper':
                await page.keyboard.press('Digit4')
                await page.wait_for_timeout(700)
            assert await page.evaluate('GM.state') == 'hyper'
            await page.evaluate('GM.HYPER.help = false')
            await page.evaluate('''() => {
              const H = GM.HYPER;
              H.sel = GM.SOL_INDEX;
              H.ship.x = GM.STARS[GM.SOL_INDEX][2] - 700;
              H.ship.y = GM.STARS[GM.SOL_INDEX][3] + 400;
              H.ship.spd = 0;
              H.activate();
            }''')
            await page.wait_for_timeout(3200)
            entry = await page.evaluate('''() => {
              const H = GM.HYPER;
              const st = GM.STARS[H.sys];
              const pl = H.sysPlanets(H.sys);
              const outer = Math.max.apply(null, pl.filter(b => b.parent < 0).map(b => b.oR));
              return { sys: H.sys, z2d: H.z2d,
                dist: Math.hypot(H.ship.x - st[2], H.ship.y - st[3]), outer: outer };
            }''')
            print('ENTRY', entry)
            assert entry['z2d'] == 0.06, entry
            assert entry['dist'] > entry['outer'], entry
            await page.wait_for_timeout(600)
            await page.screenshot(path=str(OUT / 'v057-system-entry-max-zoom-out.png'))

            # --- dominant sun at mid zoom: bring the flagship into the
            # inner system so the sun (with planets) is in frame ---
            await page.evaluate('''() => {
              const H = GM.HYPER;
              const st = GM.STARS[H.sys];
              const list = H.sysPlanets(H.sys);
              const jup = list.find(b => b.name === 'Jupiter');
              const [rx, ry] = H.bodyRel(list, jup, H.t);
              // 2200u out from the sun on Jupiter's flight path — the sun
              // lands ~570px from center at z2d 0.26 (in frame)
              const a = Math.hypot(rx, ry) < 1 ? 0 : Math.atan2(ry, rx);
              H.ship.x = st[2] + Math.cos(a) * 2200;
              H.ship.y = st[3] + Math.sin(a) * 2200;
              H.ship.spd = 0;
              H.z2d = 0.26;
            }''')
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(OUT / 'v057-sun-mid-zoom.png'))

            # --- dominant sun at entry zoom (max zoom-out): same position ---
            await page.evaluate('GM.HYPER.z2d = 0.06')
            await page.wait_for_timeout(400)
            await page.screenshot(path=str(OUT / 'v057-sun-entry-zoom.png'))

            v = await page.evaluate('GM.VERSION')
            print('VERSION', v)
    finally:
        srv.terminate()
    assert not errors, errors
    print('ZERO console errors — all screenshots captured')

def GM_INTRO_ENDED(late):
    return late.get('st') != 'running'

asyncio.run(main())
