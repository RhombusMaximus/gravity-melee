# Playwright visual verification for the Sol/hyperspace layer (v0.55).
# Captures: dive banner (system entry), in-system sun, ANALYZE scan card on
# Luna, and the Starbase Commander dialogue. Asserts zero console errors.
import asyncio, json, pathlib
from playwright.async_api import async_playwright

URL = 'file:///home/hermes/gravity-melee/index.html'
OUT = pathlib.Path('/home/hermes/gravity-melee/tools/shots')
OUT.mkdir(exist_ok=True)

async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={'width': 970, 'height': 520})
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto(URL)
        await page.wait_for_timeout(1200)
        # title -> hyper (Digit4)
        await page.keyboard.press('Digit4')
        await page.wait_for_timeout(800)
        state = await page.evaluate('GM.state')
        assert state == 'hyper', state
        # dismiss the help card: any key
        await page.keyboard.press('KeyH')
        await page.evaluate('GM.HYPER.help = false')
        await page.wait_for_timeout(300)

        # --- dive banner: position the ship in front of Sol and dive ---
        await page.evaluate('''() => {
          const H = GM.HYPER;
          H.sel = GM.SOL_INDEX;
          H.ship.x = GM.STARS[GM.SOL_INDEX][2] - 700;
          H.ship.y = GM.STARS[GM.SOL_INDEX][3] + 400;
          H.activate();
        }''')
        await page.wait_for_timeout(600)
        assert await page.evaluate('!!GM.HYPER.dive')
        await page.screenshot(path=str(OUT / 'v055-dive-banner-system-entry.png'))
        # let the dive finish (dive dur is 1.9s sim time)
        await page.wait_for_timeout(3000)
        assert await page.evaluate('GM.HYPER.sys !== null')
        # --- the new procedural sun (in-system view) ---
        await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / 'v055-procedural-sun-system.png'))

        # --- Saturn: ring wraps the disc (2D view + 3D inset bigger discs) ---
        await page.evaluate('''() => {
          const H = GM.HYPER;
          const st = GM.STARS[H.sys];
          const list = H.sysPlanets(H.sys);
          const i = list.map(b => b.name).indexOf('Saturn');
          const b = list[i];
          const [rx, ry] = H.bodyRel(list, b, H.t);
          H.landSel = i;
          H.ship.x = st[2] + rx - 60;
          H.ship.y = st[3] + ry - 60;
          H.ship.spd = 0;
        }''')
        await page.wait_for_timeout(700)
        # ring/bound must hold at every zoom level — capture three
        for zs, fn in [(0.12, 'v0552-saturn-z012.png'), (0.26, 'v0552-saturn-z026.png'), (0.9, 'v0552-saturn-z090.png')]:
            await page.evaluate('GM.HYPER.z2d = ' + str(zs))
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / fn))
        await page.evaluate('GM.HYPER.z2d = 0.26')

        # --- Earth: slave shield ring + Luna in the 3D inset ---
        await page.evaluate('''() => {
          const H = GM.HYPER;
          const st = GM.STARS[H.sys];
          const list = H.sysPlanets(H.sys);
          const i = list.map(b => b.name).indexOf('Earth');
          const b = list[i];
          const [rx, ry] = H.bodyRel(list, b, H.t);
          H.landSel = i;
          H.ship.x = st[2] + rx - 60;
          H.ship.y = st[3] + ry - 60;
          H.ship.spd = 0;
        }''')
        await page.wait_for_timeout(700)
        await page.screenshot(path=str(OUT / 'v055-earth-shield-3d.png'))

        # --- scan card on Luna ---
        await page.evaluate('''() => {
          const H = GM.HYPER;
          const names = H.sysPlanets(H.sys).map(b => b.name);
          H.landSel = names.indexOf('Luna');
          H.openScan(H.landSel);
        }''')
        await page.wait_for_timeout(500)
        assert await page.evaluate('!!GM.HYPER.scan')
        await page.screenshot(path=str(OUT / 'v055-scan-card-luna.png'))
        await page.evaluate('GM.HYPER.scan = null')

        # --- Starbase commander dialogue ---
        await page.evaluate('GM.STARBASE.open()')
        await page.wait_for_timeout(1600)
        assert await page.evaluate('!!GM.STARBASE.active')
        await page.evaluate('GM.STARBASE.active.sel = 2')
        await page.wait_for_timeout(200)
        await page.screenshot(path=str(OUT / 'v055-starbase-dialogue.png'))
        v = await page.evaluate('GM.VERSION')
        await b.close()
    print('VERSION', v)
    print('CONSOLE ERRORS', len(errors))
    for e in errors: print('  ', e)
    raise SystemExit(1 if errors else 0)

asyncio.run(main())
