# ACNH Studio

[Island Studio](https://acnh-studio.vercel.app/island) is a free online planner for Animal Crossing: New Horizons. Try out changes to your island before making them in the game.

Import your in-game map or start with a new island. Shape the terrain, draw rivers and paths, and arrange buildings and plants. Keep several island plans and switch between them as you explore different layouts.

![The Island Studio editor in the game map view](.github/screenshot.png)

## Features

- **Import your island from a screenshot**\
  Turn a screenshot of your in-game map into an editable island, including terrain, paths, buildings, bridges and inclines.

- **In-game sizes and placement rules**\
  Plan with buildings at their actual size and placement checks for buildings, trees, bridges and inclines.

- **Two map views**\
  Switch between a view matching the in-game map and a detailed plan showing buildings, trees, plants and path patterns. Optional margins reproduce the gaps around water, cliffs and paths.

- **Multiple islands**\
  Save several islands and switch between them from the editor.

- **PNG export with an embedded save**\
  Export your plan as an image that also contains the island data. Import that PNG to resume editing or transfer your island to another device.

- **Coastline editing**\
  Build the shore with beaches, rocks and river mouths based on the game's coast pieces. Choose compatible pieces or generate the remaining coastline.

- **Gardens and orchards**\
  Plan fruit trees, crops, flowers, bushes and bamboo.

- **No account required**\
  Your islands save automatically in your browser. Use the editor on desktop or mobile, in portrait or landscape.

- **Keyboard shortcuts**\
  Switch tools, choose terrain levels, rotate objects and change views from the keyboard.

## Planned

- **Fill tool**: fill an area with a path, water or a terrain level.
- **Move terrain**: move, copy or cut an area of terrain, water and paths.
- **Labels**: name neighborhoods, streets and places on the map.
- **Fences**: draw fences around gardens, crops and homes.
- **Villagers**: choose the villager who lives in each house.
- **More plants**: add flower species and bush varieties, with their colors.

## Feedback

Report a bug or suggest a feature on [GitHub Issues](https://github.com/vingt-douze/acnh-studio/issues), or join the discussion on [Discord](https://discord.gg/Bz8e3xdepQ).

## Development

Requires Node 22 and pnpm 10.

```sh
pnpm install
pnpm dev
```

| Command | Action |
| --- | --- |
| `pnpm dev` | Start the development server. Islands are saved in `data/islands/`. |
| `pnpm lint` | Run the linter. |
| `pnpm test` | Run the tests. |
| `pnpm build` | Type-check and build the site in `dist/`. |

---

Open-source fan project, not affiliated with Nintendo. Licensed under the [GNU AGPL-3.0](LICENSE).
