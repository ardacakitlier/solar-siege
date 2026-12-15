# Uzay Genci

A pixel-art space strategy game that runs in the browser. Lead one of seven world powers on an Earth that is slowly running out of resources, then look to space for what comes next.

"Uzay Genci" is Turkish for "Space Youth". The game itself is playable in English and Turkish.

> Work in progress. Current version: **0.1.2** (Earth, step 1)

## How to play

Nothing to install. Download the files and double-click `index.html`.

1. Choose your power and weigh its strengths against its weaknesses.
2. Click one of your states and construct a building.
3. Sell what you dig up, or turn it into something more valuable first. Make deals with the other powers.
4. Keep your people happy and stay out of debt. If your government falls, the game is over.

| Key | Action |
|---|---|
| Drag / wheel | Rotate Earth / zoom |
| 1-4 | My Country, Market, Deals, News |
| Space | Pause |
| + / - | Game speed |
| C | Go to your capital |
| Esc | Close / menu |

## Roadmap

- [x] 0.1.1: first prototype, a pixel-by-pixel war for territory
- [x] 0.1.2: seven powers, 42 states, resources, a world market, trade deals and news
- [ ] Earth, step 2: diplomacy, espionage, military, the space tree and the first rocket
- [ ] The Moon
- [ ] Mars and the other planets
- [ ] Energy from the Sun, portals and other galaxies

## Under the hood

Plain JavaScript, HTML and CSS. No libraries and no build step.

| File | What it holds |
|---|---|
| `js/data.js` | Powers, states, buildings and crises |
| `js/sim.js` | Economy, market, deals and rivals |
| `js/regions.js` | Splitting the map into states, sea routes |
| `js/render.js` | Drawing the pixel globe |
| `js/ui.js`, `js/main.js` | Screens, input and saving |
| `js/lang.js` | English and Turkish text |
