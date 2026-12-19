# Solar Siege

A pixel-art strategy game about conquering the solar system, playable in the browser. Place your base on any of 28 real worlds, grow your army, build an economy, and take the rest with dropships, warships and missiles. The first to hold 80% of the worlds wins.

The game is playable in English and Turkish. You play solo against bots.

> Work in progress. Current version: **0.4.0** (late-game tools, disasters and sound)

## How to play

Nothing to install. Download the files and double-click `index.html`.

1. Click any unclaimed land to place your base. Empires leave you alone for a short while.
2. Your troops grow on their own, but more slowly as they near the cap. Use them.
3. Pick an attack percentage at the bottom, then click a neighbour, or unclaimed land to expand.
4. Hold land on a planet's edge and click another world to send a dropship there.
5. Build: a factory links colonies and space stations with lanes, and its convoys pay credits at every stop. Stations also send trade ships and build warships.
6. Guard your borders with defense posts, stop missiles with missile defense, and launch your own from a silo.
7. Grow: shields, lasers, a Dyson sphere, a super destroyer, black holes and the planet destroyer open one by one as you take more land.
8. Make alliances with empires, or break them. Building on an existing structure raises its level.

| Input | Action |
|---|---|
| Left click | Attack, expand or send a dropship |
| Right click on land | Attack, dropship, fleet, alliance, focus and info |
| Right click on open space | Send your ships there |
| 1 to 0 | Structures, ships and bombs (Shift keeps building) |
| Q E R T Y U I O P L | The tools that open later |
| F | Select all ships |
| Drag / wheel | Move the map / zoom |
| W A S D, arrows | Move the map |
| Space | Pause |
| H | Back to your base |
| Esc | Cancel, or menu |

## Roadmap

- [x] 0.1.1: first prototype, a pixel-by-pixel war for territory on Earth
- [x] 0.1.2: seven powers, resources and trade (set aside: too complicated)
- [x] 0.2.0: the solar system, bases, expansion, dropships, bots and the 80% goal
- [x] 0.2.1: planets made from real maps, new icons, ships and menus
- [x] 0.3.0: structures, convoys, trade ships, warships, missiles and alliances
- [x] 0.4.0: ten late-game tools that open as you grow, meteor showers, solar flares, sound and music
- [ ] A second map: a nearby star system

## Under the hood

Plain JavaScript, HTML and CSS. No libraries and no build step.

| File | What it holds |
|---|---|
| `js/worlds.js` | The worlds and their tile grids |
| `js/game.js` | Troops, attacks, dropships and the bots |
| `js/build.js` | Structures, convoys, trade and alliances |
| `js/fleet.js` | Warships and missiles |
| `js/arsenal.js` | The tools that open later, and disasters |
| `js/render.js` | Drawing space, planets and territories |
| `js/draw.js`, `js/drawarms.js` | Drawing buildings, ships, weapons and explosions |
| `js/sound.js` | Sounds and music |
| `js/ui.js`, `js/main.js` | Screens, panels and input |
| `js/lang.js` | English and Turkish text |
| `js/icons.js` | Icons as SVG paths |
| `img/` | Planets, the sun, rings and asteroids |
| `tools/bake-art.js` | Turns flat planet maps into the pixel art in `img/` (not needed to play) |

The troop and territory rules follow the open-source browser game [OpenFront](https://github.com/openfrontio/OpenFrontIO). The code here is our own.

## Credits

- **Planet maps:** [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources). They were projected onto discs, recoloured, shaded and reduced to pixel art. Where a world has no complete map, such as Titan, Triton, Titania, Miranda and Vesta, another world's map stands in for all or part of it.
- **Icons:** [game-icons.net](https://game-icons.net) by Lorc, Delapouite, Skoll and sbed, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Their backgrounds were removed.
- **Sounds:** [Kenney](https://kenney.nl) (Sci-Fi Sounds and Interface Sounds), CC0.
- **Music:** "Observing The Star" and "Galactic Temple" by yd, from [OpenGameArt](https://opengameart.org), CC0.
- **Font:** [Rubik](https://github.com/googlefonts/rubik), SIL Open Font License (see `css/fonts/OFL.txt`).
