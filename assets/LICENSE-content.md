# Content license — `assets/` and `js/content.js`

The Star Control II content embedded in `js/content.js` (same files,
unmodified, exported into `assets/` by `tools/build_content.py`) — planet
graphics, melee sound effects, ship sprites, ProTracker music, the
animated captain windows, the status panel ship icons, the hyperspace
nav art (flagship icon + animated sun), the official star definitions
from tools/map/stars.map, the playable intro cutscene in v0.56 (the
intro/title slide PNGs under `assets/cutscene/`, the INTROx.MOD module and
the verbatim `intro.txt` script replayed by `js/intro.js`), the Starbase
commander dialogue lines in `js/starbase.js`, and the full 63-module ProTracker
soundtrack (assets/music/) — is:

**Star Control II content — © Toys for Bob — distributed via
The Ur-Quan Masters** (https://sc2.sourceforge.net/), and licensed to the
public under **Creative Commons Attribution–NonCommercial–ShareAlike 2.5
(CC BY-NC-SA 2.5)**:

- **Attribution (BY)** — credit the original creators when sharing this
  content or adaptations of it.
- **NonCommercial (NC)** — no commercial use. Gravity Melee is a free,
  noncommercial fan project, so this repository satisfies the restriction.
- **ShareAlike (SA)** — adaptations of this content must be distributed
  under the same CC BY-NC-SA 2.5 license. They may not be relicensed —
  which is why this file exists and why the MIT license below does *not*
  cover them.

Everything else in this repository — all code, procedural art, and
synthesized audio — remains under the repository's MIT license (see
`LICENSE`). The CC BY-NC-SA 2.5 terms apply solely to the Star Control II
content named above.

Extraction provenance: `tools/build_content.py` pulls the files verbatim
from the Ur-Quan Masters source tree (`sc2/content/base/`, tag v0.7.0-2,
https://github.com/bugs-uqm/uqm — the upstream mirror). No modifications
are made to the content itself.