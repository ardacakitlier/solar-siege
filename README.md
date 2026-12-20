# Solar Siege

A pixel-art strategy game about conquering the solar system, playable in the browser. Place your base on any of 28 real worlds, grow your army, build an economy, and take the rest with dropships, warships and missiles. The first to hold 80% of the worlds wins.

The game is playable in English and Turkish. You play solo against bots.

> Work in progress. Current version: **0.9.0** (Star Bases: your own base in open space that grows through five levels)

## How to play

Nothing to install. Download the files and double-click `index.html`.

1. Click any unclaimed land to place your base. Empires leave you alone for a short while.
2. Your troops grow on their own, but more slowly as they near the cap. Use them.
3. Pick an attack percentage at the bottom, then click a neighbour, or unclaimed land to expand.
4. Hold land on a planet's edge and click another world to send a dropship there.
5. Build: a factory links colonies and space stations with lanes, and its convoys pay credits at every stop. Stations also send freighters and build warships. Asteroid miners fetch rocks from the belt, golden ones and strays from deep space included.
6. Guard your borders with defense posts, stop missiles with missile defense, and launch your own from a silo.
7. A black hole can open on land or in open space, where it drags in every ship nearby, yours too.
8. Sunk warships leave a glittering wreck worth a fifth of their price. The first warship to pass takes it, and idle ships fetch wrecks nearby on their own.
9. Grow: shields, lasers, a Dyson sphere, a super destroyer, black holes and the planet destroyer open one by one as you take more land.
10. Make alliances with empires, or break them.
11. Click one of your buildings to see what it does, what the next level adds, and to upgrade or demolish it.
12. The worlds circle slowly. Neighbours drift closer and apart, which changes what is near and what a laser can reach.
13. Build a Star Base in open space. It grows through five levels: core, turrets, shipyard, shield and great gun. Dropships can start from it, and rivals build them too.

**Free mode** (chosen in the menu) is for trying things out: everything is open, credits never run out, nothing needs waiting and rivals leave you alone until you say otherwise. Take whole worlds with a click, call meteor showers and solar flares, and speed the match up to 4x.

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
- [x] 0.5.0: free mode, real asteroids to mine, freer building, cards that explain every level, new explosions, trails and camera
- [x] 0.5.1: black holes in open space, missiles that look and sound different, news strips for wars and alliances, battle music
- [x] 0.6.0: buildings, ships and missiles drawn as real structures; every level changes how a building looks; lasers charge up and sweep
- [x] 0.7.0: ship battles with shells that fly, ships that circle their foe, smoke and fire, wrecks and salvage
- [x] 0.8.0: planets and moons in slow orbits
- [x] 0.9.0: Star Bases, which unfold in open space and grow through five levels
- [ ] A fast replay of the whole match at the end
- [ ] A second map: a nearby star system

## Under the hood

Plain JavaScript, HTML and CSS. No libraries and no build step.

| File | What it holds |
|---|---|
| `js/worlds.js` | The worlds and their tile grids |
| `js/game.js` | Troops, attacks, dropships and the bots |
| `js/build.js` | Structures, convoys, trade and alliances |
| `js/fleet.js` | Warships and missiles |
| `js/orbit.js` | Slow orbits, and the camera that stays with a moving world |
| `js/battle.js` | Shells, how ships fight, wrecks and salvage |
| `js/arsenal.js` | The tools that open later, and disasters |
| `js/base.js` | Star Bases: founding, levels, shield, turrets and the great gun |
| `js/render.js` | Drawing space, planets and territories |
| `js/draw.js`, `js/drawarms.js` | Drawing roads, fleets and weapons |
| `js/drawbuild.js` | Buildings, ships and missiles, and the life in them: smoke, lamps, hatches, flames |
| `js/drawbattle.js` | How battles look: shells, hits, burning hulls, ships breaking apart |
| `js/drawbase.js` | How a Star Base looks: its ship, the unfolding, every level and its wreck |
| `js/laser.js` | Laser beams |
| `js/atlas.js` | Where each picture lies in `img/` (made by `tools/make.js`) |
| `js/fx.js` | Particles, explosions, trails and camera movement |
| `js/sound.js` | Sounds and music |
| `js/ui.js`, `js/main.js` | Screens, panels and input |
| `js/lang.js` | English and Turkish text |
| `js/icons.js` | Icons as SVG paths |
| `img/` | Planets, the sun, asteroids, buildings, ships and missiles |
| `tools/bake-art.js` | Turns flat planet maps into the pixel art in `img/` (not needed to play) |
| `tools/make.js` | Renders the buildings, ships and missiles (not needed to play) |
| `tools/scene.js` | The small 3D renderer behind it |
| `tools/buildings.js`, `tools/sites.js`, `tools/ships.js`, `tools/base.js` | The 3D models, written as code |

The troop and territory rules follow the open-source browser game [OpenFront](https://github.com/openfrontio/OpenFrontIO). The code here is our own.

To change how a building or ship looks, edit its model in `tools/` and run `node tools/make.js`, or only one picture file with `node tools/make.js factory`. It needs Node.js and nothing else.

## Credits

- **Buildings, ships and missiles:** our own models, rendered by the code in `tools/`.
- **Planet maps:** [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources). They were projected onto discs, recoloured, shaded and reduced to pixel art. Where a world has no complete map, such as Titan, Triton, Titania, Miranda and Vesta, another world's map stands in for all or part of it.
- **Icons:** [game-icons.net](https://game-icons.net) by Lorc, Delapouite, Skoll and sbed, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Their backgrounds were removed. The Star Base icon is our own.
- **Sounds:** [Kenney](https://kenney.nl) (Sci-Fi Sounds, Interface Sounds and Music Jingles), CC0.
- **Music:** "Observing The Star" and "Galactic Temple" by yd, and "Battle Theme A" by cynicmusic, from [OpenGameArt](https://opengameart.org), CC0.
- **Font:** [Rubik](https://github.com/googlefonts/rubik), SIL Open Font License (see `css/fonts/OFL.txt`).
