# Open World: language in the city

An open-world interface for language learning. Students walk a painted city in Italian, French, Spanish or German. Every object is a word: look at it to see its name with its article, hear it said, say it back, and keep it in a journal. The curriculum comes from the four workbooks: *Italiano da usare*, *Le français en pratique*, *Español para usar* and *Deutsch im Alltag*. Each has 18 everyday themes at three school levels, and each unit appears as a learning station in the place it is about.

**Open it:** `openworld/web/index.html`, served over HTTP. On the public site: https://roccoaco.github.io/get-random/openworld/web/

## What a student does

| | |
|---|---|
| **Explore** | 15 places in three groups. **Nature:** forest, park, beach. **City:** hill, river, square, station, town hall and pharmacy, school, home. **Culture and food:** restaurant, market, supermarket, art museum, science museum. |
| **Name things** | Look at an object and a label appears with the word, its article (coloured by gender), its category, and the tool that made it. It is spoken in the city's own variety (it-IT, fr-FR, es-ES, de-DE, de-CH, de-AT). **E** keeps the word; **R** listens to you say it. |
| **Learning stations** | 28 notice boards, one for each theme taught in each place, showing that theme's workbook unit for the chosen language and level: the text with listen and slow buttons, the question with a model answer, the grammar choice checked against the answer key, the task with a notepad and sketch pad, and the culture or re-read section. |
| **Riddles** | 29 **?** points: *listen and find*, *read and find*, *look and say*. |
| **Directions** | A next stop is always set, and you are told the way in the target language: *Vai verso il mercato: sud-ovest, 390 metri · gira a sinistra*. |
| **Sketch** | **K** fades the world to pencil behind a sheet of paper. Draw what you see and save the drawing to the journal. |
| **Personalise** | **Tab** sets the city, language, level, focus (words, grammar, culture, reading), themes, places, label categories, the interface language (English, or immersion), voice and painterly view. |

The six cities are skins over one map: **Milano, Paris, Berlin, Barcelona, Basel, Wien**. Each changes the language and voice, the landmark on the hill (spires, a lattice tower, a TV tower, basilica spires, a minster, a giant wheel), the names of the river, beach and station, the train destinations, the menu's first dish and the currency.

## How it is built: four toolchains mixed per place

Each place has a **recipe**: a target share of its content from each tool. The composer allocates units to meet it, the runtime counts what it actually builds, and the HUD shows target against built.

| Tool | Folder | What it makes |
|---|---|---|
| **Python** | `pipeline/` | `curriculum.py` parses the workbooks (216 units, answers included). `lexicon.py` holds 112 object words in four languages. `composer.py` lays out the 15 zones, produces architecture as box lists, signs, menus, recipes, timetables, stations and riddles, and runs the mix allocator. |
| **Three.js** | `web/` | The runtime, plus the systems: sea and river shaders, dunes, wind, fireflies, crowds, pigeons, traffic, boats, trains, the planetarium on Kepler orbits, the pendulum, the landmarks and the lights. Walking uses Painted Front's `pf-movement.js`. |
| **Blender** | `blender/` | `build_props.py` models 13 props (table, chair, market stall, shelf, bottle, dishes, bread, easel, umbrella, deckchair, boat, ticket machine, telescope) and bakes per-vertex AO, in Painted Front's mesh format. The 45 foundation props (trees, benches, lamps, shelters…) load beside them. |
| **Motion Canvas** | `motion/` | Seven animated scenes after Kandinsky, Mondrian, Van Gogh, Monet, Miró and Matisse, plus the label brushstroke. They are rendered headless with Motion Canvas's own Player into sprite sheets, which become animated textures on gallery walls, on easels and on the planets. |

The restaurant, for example, targets 70% Python (the room, kitchen, bar, bottle wall, menu, specials, recipe cards, place cards and staff), 15% Blender (tables, chairs, dishes, bread), 10% Three.js (lights, steam, mirror) and 5% Motion Canvas (a Monet on the wall). It builds at 66 / 18 / 11 / 5.

Each place also has a **painter** that sets its palette, sky, fog and a CSS "lens": Van Gogh for the forest and market, Monet for the park, Matisse for the beach and the home, Picasso's facets on the hill and at the town hall, Manet on the river and in the restaurant, Mondrian in the square and the supermarket, Dalí at the station (a soft clock that keeps real time), Kandinsky in the art museum and the school, and Miró in the science museum. The animated canvases are original compositions in each painter's manner, not reproductions.

## Build

```
sh openworld/build.sh path/to/*.pdf --foundation path/to/painted-front-foundation/foundation/dist/body.html
```

The built data and assets are committed, so the page runs without building. `motion/node_modules` is not committed.

## Test

```
node openworld/tests/world-check.mjs [--shots dir]
```

The test serves the folder itself and loads the page in headless Chromium. It checks that every zone builds within 12 points of its recipe, that labels name what you look at, that stations open with a working grammar choice, and that the page logs no errors.

## Privacy

Words, notes, sketches and progress stay in the browser's `localStorage`. Speech uses the browser's own synthesis and recognition. Depending on the browser, recognition may send audio to the browser vendor's service.

Architecture brief: `docs/architecture.html` (site plan, pipeline, tool mix per zone, curriculum map).
