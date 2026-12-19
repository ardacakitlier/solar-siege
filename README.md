# Solar Siege

A pixel-art strategy game about conquering the solar system, playable in the browser. Place your base on any of 28 real worlds, grow your army, push your borders across the planet and send dropships to the others. The first to hold 80% of the worlds wins.

The game is playable in English and Turkish. You play solo against bots.

> Work in progress. Current version: **0.2.1** (step 1 of the new game, with new art)

## How to play

Nothing to install. Download the files and double-click `index.html`.

1. Click any unclaimed land to place your base. Empires leave you alone for a short while.
2. Your troops grow on their own, but more slowly as they near the cap. Use them.
3. Pick an attack percentage at the bottom, then click a neighbour, or unclaimed land to expand.
4. Hold land on a planet's edge and click another world to send a dropship there.

| Input | Action |
|---|---|
| Left click | Attack, expand or send a dropship |
| Right click | Attack, dropship, focus and info |
| Drag / wheel | Move the map / zoom |
| W A S D, arrows | Move the map |
| Space | Pause |
| H | Back to your base |
| Esc | Menu |

## Roadmap

- [x] 0.1.1: first prototype, a pixel-by-pixel war for territory on Earth
- [x] 0.1.2: seven powers, resources and trade (set aside: too complicated)
- [x] 0.2.0: the solar system, bases, expansion, dropships, bots and the 80% goal
- [x] 0.2.1: planets made from real maps, new icons, ships and menus
- [ ] Structures, ships and missiles
- [ ] The Arsenal: shields, black holes, a Dyson sphere, a planet destroyer and more, bought with credits during a match
- [ ] Alliances
- [ ] A second map: a nearby star system

## Under the hood

Plain JavaScript, HTML and CSS. No libraries and no build step.

| File | What it holds |
|---|---|
| `js/worlds.js` | The worlds and their tile grids |
| `js/game.js` | Troops, attacks, dropships and the bots |
| `js/render.js` | Drawing space, planets and territories |
| `js/ui.js`, `js/main.js` | Screens, panels and input |
| `js/lang.js` | English and Turkish text |
| `js/icons.js` | Icons as SVG paths |
| `img/` | Planets, the sun, rings and asteroids |
| `tools/bake-art.js` | Turns flat planet maps into the pixel art in `img/` (not needed to play) |

The troop and territory rules follow the open-source browser game [OpenFront](https://github.com/openfrontio/OpenFrontIO). The code here is our own.

## Credits

- **Planet maps:** [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources). They were projected onto discs, recoloured, shaded and reduced to pixel art. Where a world has no complete map, such as Titan, Triton, Titania, Miranda and Vesta, another world's map stands in for all or part of it.
- **Icons:** [game-icons.net](https://game-icons.net) by Lorc, Delapouite, Skoll and sbed, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Their backgrounds were removed.
- **Font:** [Rubik](https://github.com/googlefonts/rubik), SIL Open Font License (see `css/fonts/OFL.txt`).
