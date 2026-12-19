# Solar Siege

A pixel-art strategy game about conquering the solar system, playable in the browser. Place your base on any of 28 real worlds, grow your army, push your borders across the planet and send dropships to the others. The first to hold 80% of the worlds wins.

The game is playable in English and Turkish. You play solo against bots.

> Work in progress. Current version: **0.2.0** (step 1 of the new game)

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
- [ ] Structures, ships and missiles
- [ ] The Arsenal: shields, black holes, a Dyson sphere, a planet destroyer and more, bought with credits during a match
- [ ] Alliances
- [ ] A second map: a nearby star system

## Under the hood

Plain JavaScript, HTML and CSS. No libraries and no build step.

| File | What it holds |
|---|---|
| `js/worlds.js` | The worlds, their tile grids and pixel textures |
| `js/game.js` | Troops, attacks, dropships and the bots |
| `js/render.js` | Drawing space, planets and territories |
| `js/ui.js`, `js/main.js` | Screens, panels and input |
| `js/lang.js` | English and Turkish text |
| `js/earth.js`, `js/earth-data.js` | The map of Earth |

The troop and territory rules follow the open-source browser game [OpenFront](https://github.com/openfrontio/OpenFrontIO). The code and art here are our own.
