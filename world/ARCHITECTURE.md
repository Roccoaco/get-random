# Open World: architecture

An open world for language learning. Students walk through natural landscapes, an urban area and cultural and culinary places. Every object in the world is a word: click it and a temporary label shows its name, spoken aloud, in the language you are learning. The workbooks **Italiano da usare** and **Le français en pratique** (18 themes × 3 school tracks each) are built into the map as missions. An **IT · EN · FR** switch moves the whole world, and the open mission, between Italian, English and French.

- Play: `world/index.html` (GitHub Pages: `/get-random/world/`)
- Source of truth: `world/data/curriculum.json`, `world/data/kits.json`, the two workbook PDFs
- Four toolchains, one data spine: **Python** builds the data, **Three.js** runs the world, **Blender** makes and tags the 3D models, and **Motion Canvas** renders animated cards with the same tokens.

---

## 1. System sketch

```mermaid
flowchart LR
  subgraph Sources
    PDF1[Italiano da usare.pdf]
    PDF2[Le français en pratique.pdf]
    CUR[curriculum.json<br/>zones · words in 6 languages · phrases<br/>grammar · units · recipes · culture]
    KIT[kits.json<br/>low-poly part recipes]
    ZIP[your 3D world .zip<br/>.glb / .gltf]
  end

  subgraph Python["Python · tools/worldsmith.py"]
    IMP[import-pdf<br/>parse 54 lessons + answer key]
    BLD[build<br/>layout · validation · height field]
    ING[ingest-zip<br/>safe unpack · tag nodes with words]
  end

  subgraph Blender["Blender · blender/build_kits.py"]
    BK[--kits: one .glb per word]
    BW[--world: terrain + all objects → world.glb]
    BT[--tag: tag your own .blend]
  end

  subgraph Data["world/data (shared contracts)"]
    WB[workbook_it.json<br/>workbook_fr.json]
    WJ[world.json]
    AS[assets.json]
    MT[motion_tokens.json]
    MC[motion_cards.json]
  end

  subgraph Runtime["Three.js · index.html + js/"]
    RT[explore · click to learn · labels + speech<br/>IT·EN·FR switch · missions · activities]
  end

  subgraph Motion["Motion Canvas · motion/"]
    MV[language wipe · vocabulary cards · theme intros]
  end

  PDF1 & PDF2 --> IMP --> WB
  CUR & KIT --> BLD --> WJ & MC
  KIT --> BK & BW
  WJ --> BW
  BK & BW & BT -->|zip| ZIP --> ING --> AS
  WB & WJ & AS & KIT & MT --> RT
  MC & MT --> MV
  MV -.->|rendered clips| RT
```

The four toolchains are combined in three ways:

| Fusion point | Who writes it | Who reads it |
|---|---|---|
| `kits.json` part recipes | hand-edited | Three.js builds meshes at runtime; Blender builds the **same** meshes for artists to refine |
| `heightAt()` terrain function | `worldsmith.py` (Python) | Python places objects with it, Blender imports it (`import worldsmith`) to mesh the terrain, `terrain.js` is a line-for-line port |
| `motion_tokens.json` | hand-edited | Motion Canvas scenes (timing, colours) and the browser's label pop-up and language wipe (CSS variables) |
| `world.json` / `motion_cards.json` | Python | Three.js, Blender `--world`, Motion Canvas |
| `assets.json` | Python `ingest-zip` (from Blender or any DCC export) | Three.js loads the zip as the foundation layer and makes each tagged node a clickable word |

They also take turns in one loop: Python lays out the world, then Blender exports it as `world.glb`, then you zip it and Python ingests it, then Three.js plays it. That loop was run end to end while building this (section 9).

---

## 2. Map sketch (top view, 520 × 520 m, north is up)

```
 z=-260                                    river ≈≈ (flows north → south-east to the sea)
   ┌──────────────────────────────────────────────≈≈────────────────────────────────┐
   │                                             ≈≈        ▲ HILL  (windmill, chapel,│
   │      🌲🌲 FOREST 🌲🌲                         ≈≈       sheep, cows) · B1 modals   │
   │     (tree, pine, fox, mushroom,               ≈≈                                 │
   │      stone, bird) · there is/are               ≈≈  RIVER (bridge, rowing boat,   │
   │                                                 ≈≈   duck, fish) · movement      │
   │                  PARK (bench, fountain,           ≈≈≈                             │
   │                   swing, dog, kite) · present   │     ≈≈                          │
   │ SCHOOL       ART MUSEUM ══ road ═══ CITY CENTRE ══╪═══ SCIENCE MUSEUM   ≈≈        │
   │ (blackboard, (painting,     (houses, bus, bus │     (planet, robot,      ≈≈      │
   │  desks, book) statue, vase)  stop, traffic    │      dinosaur, telescope) ≈≈     │
   │  · time       · likes        light) · imperative                           ≈≈    │
   │ ═══════════ road ══════════════════════╪══════════════════════════ STATION ≈≈   │
   │   MARKET (stalls, tomato,   RESTAURANT    │  SUPERMARKET (shelves,   (train,   ≈≈  │
   │   lemon, apple, basil, oil)  (tables,     │   bread, milk, cheese,    platform, ≈≈ │
   │   · quantities               plate, pizza)│   egg) · questions        clock)    ≈≈│
   │ ░░░░░░░░░░░░░░░░░░░ BEACH (shell, parasol, sandcastle, crab, towel) ░░░░░░░░░░≈≈│
   │ ~~~~~~~~~~~~~~~~~~~~~~ SEA (sailing boats) ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ │
   └──────────────────────────────────────────────────────────────────────────────────┘
 z=+260
```

Each zone has a centre, a radius, a ground colour, a CEFR level, one grammar focus and one key phrase in six languages. Paved zones flatten the terrain. Zones that host workbook themes get a **noticeboard** (*la bacheca*, *le panneau d'affichage*).

| Area | Zones |
|---|---|
| Natural landscapes | forest, park, beach (+ sea) |
| Urban | hill, river, city centre (roads, bus, traffic lights), station (transport hub) |
| Culture & food | restaurant, supermarket, market, art museum, science museum, school |

---

## 3. Learning design

### 3.1 Everything is a word
- Every mesh belongs to a vocabulary id: **194 placed objects, 75 object words, 13 places**, plus the ground itself: *grass, sand, sea, water, road, square, sky*. Clicking the empty sky gives *il cielo / le ciel / the sky*.
- Clicking opens a **temporary label**. It shows the target word with its article, so learners see gender. Below it are the other two corners of the IT / EN / FR triangle. The label speaks the word (Web Speech API, `it-IT`, `fr-FR`, `en-GB`…) and has buttons for slow repeat and ✏️ sketch-from-memory. It fades after a time you choose.
- The first click on a word "collects" it into the Notebook for that language.

### 3.2 Switching between Italian, English and French
The rail at the top has three large buttons (IT · EN · FR, each in its own colour), and the **L** key cycles through them in that order. Switching:

1. plays a full-screen colour wipe (timing from `motion_tokens.json`, the same values the Motion Canvas `languageWipe` scene uses);
2. relabels every open label, the zone banner, map names, riddles and recipe lists;
3. recolours the explorer's scarf and backpack, so the current language is always visible in the world;
4. **flips the open workbook mission to the parallel page**: the same theme and the same track, in the other edition.

| Mode | World (labels, speech, phrases, riddles) | Workbook missions |
|---|---|---|
| **IT** | Italian | *Italiano da usare*, Italian step names |
| **EN** (bridge) | English | Italian and French pages **side by side**, English step names and guidance, so learners can compare languages |
| **FR** | French | *Le français en pratique*, French step names |

Spanish, German and Danish are in the "+" menu for the world layer (objects, phrases, riddles). Progress is saved separately for each language. If an English edition of the workbook with the same layout is added, `import-pdf --lang en` will load it, and EN stops being a bridge and becomes a full edition.

### 3.3 Curriculum
- **CEFR units** (`curriculum.json → units`): U1 Out in nature (A1), U2 Food & shopping (A1), U3 Getting around (A2), U4 Art & science (A2), U5 School & daily life (A1). Each zone practises one grammar point, from *there is / there are* and the imperative to polite requests and modal verbs.
- **Workbook themes**: each of the 18 themes is anchored to a zone, and the learner's **track** (Primaria · Secondaria I · Secondaria II, or École primaire · Premier cycle · Second cycle) chooses the page:

| # | Theme (IT / FR) | Zone |
|---|---|---|
| 01 | Saluti, nomi, lingue… / Salutations, langues et origines | city centre |
| 02 | Aspetto, carattere… / Apparence, caractère… | park |
| 03 | Famiglia, amicizia… / Famille, amitié… | park |
| 04 | Numeri, colori, forme e oggetti / Nombres, couleurs… | market |
| 05 | Scuola, materie… / École, matières… | school |
| 06 | Routine, giorni, orari… / Routine, jours, heures… | station |
| 07 | Casa, stanze… / Logement, pièces… | city centre |
| 08 | Cibo, bevande, mensa e ristorante / Alimentation… | restaurant |
| 09 | Corpo, salute e benessere / Corps, santé… | park |
| 10 | Vestiti, acquisti e denaro / Vêtements, achats… | supermarket |
| 11 | Città, direzioni e trasporti / Ville, itinéraires… | city centre |
| 12 | Meteo, stagioni, viaggi… / Météo, saisons… | beach |
| 13 | Animali, natura… / Animaux, nature… | forest |
| 14 | Sport, giochi, hobby, arte e musica / Sport, jeux… | art museum |
| 15 | Tecnologia, media… / Technologie, médias… | science museum |
| 16 | Professioni, studio… / Métiers, études… | school |
| 17 | Feste, cultura e comunità / Fêtes, culture… | market |
| 18 | Servizi, abitare e solidarietà / Services, logement… | city centre |

A mission follows the workbook's own steps, made interactive:

| Step | IT / FR / EN | In the world |
|---|---|---|
| 1 | Parole da usare / Mots à employer / Words to use | tap to hear each word; the pin button, when the word exists in the world (for example *pane*, *mela*, *menu*) shows a compass arrow to it |
| 2 | Leggi o ascolta / Lis ou écoute / Read or listen | "listen with the text hidden" (the workbook's own listening method), then reveal it; answer the question; the answer key from the PDF is checked by content-word overlap |
| 3 | Prova la lingua / Entraîne-toi / Try the language | `(mi / ti)` choices become buttons; `___` becomes blanks checked against the key; rewrite tasks show the model answer |
| 4 | Ora tocca a te / À toi de jouer / Your turn | sentence frames to tap and hear, a notes box, and a **sketch pad** (the primary tasks ask learners to draw) |
| 5 | Rileggi o riascolta / Entre langues et cultures | review or cultural comparison, then mark the mission complete |

### 3.4 Activities (Play)
- **Riddle**: a clue in the target language built from the zone's *at* phrase, the first letter and the letter count (*"Tu me trouves à la gare. Je commence par « Q » et j'ai 4 lettres."* → *le quai*).
- **Listening hunt**: only the spoken word; find the object.
- **Lost!**: you are dropped far away in thick fog with the map hidden, and told to "Trova il mercato!". You navigate against the clock, and a hint (compass for 5 s) costs points.
- **Recipe quests**: *Bruschetta* and *Cheese omelette*. Collect the ingredients in the market and supermarket, then cook from imperative steps in all three languages.
- **Sketch a model**: draw an object from its name only, then compare with a snapshot of the real thing. Sketches go to the Notebook.

### 3.5 Personalisation
- **Passport** (first visit, and in the menu): target language, school track (which sets the level), help language, show-all-three-languages, speech speed, how long labels stay.
- **Lens**: filter by level (≤ A1/A2/B1), area (nature / urban / culture), themes, grammar focus and culture notes. Objects outside the lens turn grey and are left out of riddles and challenges.
- **Culture notes** appear when you enter a place (for example the *Domenica al museo* in Italy, or the free *carafe d'eau* in France), chosen by the target language.
- Everything is stored in `localStorage` only (`getrandom.openworld.v1`), like the Get Random app.

### 3.6 Cultural challenges (Culture, or "Challenges" anywhere in the world)
Six activities, each in **60 versions per language** (Italian, English, French, Spanish, German): versions 1–20 are A1, 21–40 A2, 41–60 B1. `tools/culture.py` builds them from words, zone phrases and grammar already in the game, plus `data/culture.json`. Version *n* uses the same random seed in every language, so "Bingo 12" is the same card in IT, FR or DE. The Culture tile in the menu, the floating **Challenges** button and the **Challenges here** chip on the zone banner all open the hub. The hub suggests versions for the place you are standing in, at your level.

| Activity | What changes with the level |
|---|---|
| **Cultural gaps**: 60 elements from the 20 Italian regions (3 per region) on a tile map | A1: mark each element *same / different / new to me*. A2: first choose the cultural aspect. B1: also write a comparison with a sentence frame. A gap map and per-aspect bars grow over every version |
| **Word-bank story**: a story set in one place, one cultural aspect per sentence | A1: 4 sentences in the present. A2: likes and dislikes (*mi piace / non mi piace*). B1: modals (*dobbiamo, vorrei, possiamo*) and a continuation written with two bank words. Read aloud with line highlighting |
| **Debate**: 20 motions about the places in the world | 2 to 4 participants with stances, sentence frames, evidence chips that point to real objects in the world, a vote and a reflection; longer arguments at higher levels |
| **Cultural bingo**: 16 countries × 5 items in 13 categories | 3×3 with flags and country names (A1), 4×4 (A2), 5×5 audio-only (B1). Every correct square adds that country to the Atlas (live flag update) |
| **Memory**: 11 sets (food, transport, professions, colours, nature, weekdays, time, objects, rooms, family, traditions) | 6 / 8 / 10 pairs. Three mode buttons: picture ↔ picture, picture ↔ live 3D model, 3D model ↔ word |
| **Audio comprehension** | IT and FR: workbook passages with their questions. Distractors are other workbook answers of the same kind (a place for "where", a person for "who"), and practice items become grammar questions. Every language also gets passages generated from the world. B1 hides the text until you answer |

### 3.7 Atlas ("My world map")
- **3D Earth in the centre, always upright**: north stays up and the equator stays level. Drag sideways to turn it east–west and up or down to tilt it north–south (stopping at 80°). Every move is eased, a flick keeps gliding and slows down, and flying to a country takes the short way round. Scroll, pinch or +/− to zoom; the arrow keys turn it. The globe is `assets/earth.glb` from `blender/build_kits.py --earth` when present (UVs match the map texture), otherwise a Three.js sphere.
- **198 flags along the bottom** (193 UN members + Vatican, Palestine, Kosovo, Taiwan, Western Sahara), each a small 3D cloth flag on a pole with a gilded finial (`js/flags3d.js`). One shared renderer draws each flag once, when it scrolls into view, and caches it; the flag you hover, focus or have just added waves live. A flag is grey until its country is on your map, then in colour with its map colour underneath. **Flag live update**: adding a country from the globe, a continent, the flag strip or a Bingo square makes its flag pop, scroll into view, wave and get spoken.
- **Country**: name, capital, neighbours, add or remove, colour, *Coordinates here*, and for Italy *Explore Milan in 3D*.
- **Map**: title, country names, graticule, ocean colour, per-country colours (6-colour pastel palette, no two neighbours alike), add a continent or all 198, reset colours, clear.
- **Find me**: *Use my location* (the browser asks first; the position stays on the device), *Go to coordinates*, or click any point on the globe. **Coordinates** shows the point in decimal and in degrees, minutes and seconds, each with a copy button; the copy button on the globe and the C key copy too. *Look around* opens Street View, satellite, Esri Wayback historical imagery or OpenStreetMap; *Elevation* loads Open Topo Data (Mapzen), draws contours and cuts a cross-section A–B, with the Open World terrain as an offline fallback. A point inside Milan offers *Walk here in 3D Milan*.

### 3.7b Milan, an exploration zone at real scale
The Painted Front Milan map (its Blender landmarks, `models/milan.json` in `painted-front-milan.zip`) is a zone you can travel to, and the first part of the game laid out as a real geographical area: one unit is one metre, x points east and −z north, and the origin is the Duomo (45.46420 N, 9.19190 E). `tools/milan.py ingest <zip>` places each of the 23 models at its real latitude and longitude, turns it to its real bearing and scales it back to its real footprint and height (the arena had shrunk them about threefold), so Milano Centrale is 2.6 km from the Duomo and San Siro 5 km west, as they are. It writes `assets/milan.bin` (7.9 MB, positions quantised to int16 per mesh) and `data/milan.json`: the meshes, the voxel walls as colliders, the places, the main streets, the Navigli canals, the parks, the squares and 16 metro stations.
- **Getting there**: *Train to Milano Centrale* is on the village station's banner, in the menu (M) and in the Atlas (Italy, or any Milan coordinate in Find me). You arrive in Piazza Duca d'Aosta with the arrow pointing to the Duomo. The train back leaves from Milano Centrale (also in the menu).
- **Finding your way**: the guide panel (in place of the zone banner) names where you are, with the noun in the language you are learning (*la stazione*, *der Bahnhof*), and shows your live coordinates with a copy button. *Find your way to…* lists the places by distance; choose one and the guide says how far it is, the compass direction and whether it is ahead, left, right or behind you, in the target language, with the question *Dov'è…?* spoken. The compass arrow shows the distance in m or km, the minimap is a north-up plan with a scale bar (click it for the whole city), names float over the landmarks, and red M signs mark the metro: walk to an entrance and ride to any other station.
- **What you can click**: every landmark (its noun in the target language, its Italian name and a line about it), streets, squares, parks, canals, the palazzi, and the metro signs. 23 places are counted as you discover them.
- **Built at runtime**: the landmarks, a painted ground map of the street plan at about 2 m a pixel, glossy canals, about 9,000 palazzi as one instanced mesh turned to the nearest street (taller at Porta Nuova), park and avenue trees, Leonardo's Last Supper in the refectory of Santa Maria delle Grazie and the Biscione on the Castello (both painted in code, from the Painted Front Milan map). Landmarks beyond the haze are not drawn.
- **Approximate**: the street lines, canal and park outlines are drawn by hand from the city plan, not surveyed; landmark positions are within a few tens of metres.

### 3.7c Explore: the globe and the cities' landmarks
The M menu's **Explore** (key 4) opens the Painted Front globe (`explore/`, from `explore.zip`) in a frame over the world: a draggable Earth lit by today's real sun, 198 flags, 33 city pins, the twelve painted canvases as planets on Kepler orbits, and the ORBIT, RULER, SUN and SURVEY tools. It is a separate page with its own three.js (r128) so its globals never meet the world's own; `js/explore.js` opens and closes it, pauses the world underneath and says "Back to the Open World" in the learner's language.

- **City sites**: ▶ on a city opens a walkable site built from that city's real Blender models (from `pf-blender.zip`): the named landmarks stand round a central plaza, each turned to face it, a square ring road carries the city's own vehicles, and the street's houses, blocks and shops line its far side. Street furniture dots the plaza. The sun is the real sun over the city now, the walls are the models' own voxel colliders, and the survey tools (plan, 2 m contours, section, heights, solar study, PNG / SVG / JSON export) measure the real geometry. A planet opens its canvas centrepiece in its own palette.
- **Not the street plan**: the sights are gathered round one plaza so you can walk between them in minutes. Each site's HUD says so. Milan is the exception: its ▶ closes Explore and takes you into the real-map Milan zone (§3.7b); its SURVEY opens the gathered site.
- **Data**: `tools/sites.py <pf-blender.zip>` packs the 33 city files, the canvases and the street furniture into `explore/sites/<city>.zip`: a zip holding one deflated file, a JSON header and the geometry, with positions quantised to uint16 per part, int8 normals and the baked AO (227 MB of JSON becomes 60 MB; the largest city is 4.8 MB). The browser unzips a pack with `DecompressionStream('deflate-raw')` the first time you open that city. `explore/sites/materials.json` is the kit's material table and `explore/pf-blender.js` the kit's loader and render finish, unchanged. `explore/data/names.js` maps each pin to its file and names 504 landmarks. The airports, soldiers and weapons in the zip are not used.

### 3.8 Voices and accessibility
- `tools/voices.py` pre-generates ElevenLabs audio (`eleven_multilingual_v2`) for every spoken line in IT, EN, FR, DE and ES. Each clip is named by an FNV-1a hash of `lang|text`, computed identically in Python and JS. The game plays a clip when one exists and otherwise uses the device voice.
- Everything that is spoken also appears in a caption bar that is an ARIA live region, so VoiceOver reads it. Every 🔊 button has a spoken label: what it says and in which language.
- There are no emoji in the interface. `js/ui.js` swaps `<i data-ic="…">` markers for rounded line icons (inline SVG); icon-only buttons become round buttons with an `aria-label`, and a MutationObserver covers content added later.
- **The menu** (`js/menu.js`): the M key or the Menu button opens a pop-up card with seven 3D icons (Play, Culture, Atlas, Lens, Curriculum, Notebook, Passport) on pastel pedestals, drawn in Three.js. They pop in one after another on a spring, lift and turn on hover, and bob gently. 1–7 jump straight to one, the arrow keys move between them, Tab stays inside, Esc closes, and reduced-motion settings are respected. It replaces the row of seven toolbar icons.

---

## 4. Runtime modules (Three.js, no build step)

| File | Role |
|---|---|
| `index.html`, `css/world.css` | page shell and UI; fonts are system fonts; works offline once loaded |
| `vendor/three.bundle.js` | three r187 + GLTFLoader, bundled and minified with esbuild (MIT, `vendor/three.LICENSE`) |
| `js/main.js` | scene, lights, terrain, objects, explorer (WASD / arrows / touch joystick, drag to look, wheel zoom), colliders, walkable bridge, picking, labels, zone banner, minimap, compass arrow, IT·EN·FR·DE·ES rail, zip foundation layer |
| `js/terrain.js` | `heightAt()` (twin of the Python one), `surfaceAt()` → grass/sand/sea/road/square, vertex-coloured ground and water |
| `js/kits.js` | recipe → meshes (shared geometry and material caches), grey "out of lens" materials, part animations (windmill sails, planet, bobbing boats) |
| `js/state.js` | profile and progress, word and noun lookup, lens filter, speech, toasts, loose answer check |
| `js/activities.js` | Passport, Lens, riddles, listening, Lost!, recipes, sketching, Notebook, Curriculum map |
| `js/missions.js` | workbook missions, noticeboards, the edition flip and the bridge view |
| `js/culture.js` | cultural challenges hub and the six activities |
| `js/atlas.js` | Atlas: upright globe with eased navigation, country, map customisation, Find me (coordinates, copy, location, elevation) |
| `js/flags3d.js` | the 3D cloth flags of the Atlas flag strip |
| `js/milan.js` | the Milan zone: landmarks at real positions, ground plan, city fill, colliders, guide panel, metro, minimap |
| `js/explore.js` | Explore: the globe page in a frame over the world, and the way into the Milan zone from it |
| `explore/sites.js` | Explore's city sites: loads a city pack, lays out its landmarks, colliders, labels and render finish |
| `js/menu.js` | the M menu with its 3D icons |
| `js/ui.js` | line icons and rounded buttons in place of emoji |
| `js/thumbs.js` | one shared offscreen renderer for kit thumbnails, memory cards and live-rotating 3D faces |
| `js/icons.js` | the 3D icon models used by the menu |

`window.openWorld` exposes the runtime API (`teleport`, `setLang`, `nearest`, `learn`…) for teachers' devtools and automated checks.

---

## 5. Data contracts

| File | Shape (abridged) |
|---|---|
| `curriculum.json` | `order: [en,it,fr,es,de,da]`; `zones[]: {id, group, cefr, center, radius, ground, grammar, paved?, landmark?, name[6], at[6], phrase[6]}`; `vocab[]: {id, zone, kind, theme, cefr, n, tint?, scale?, place?: river/sea/road/roadside/bridge, on?: table/stall/shelf/schooldesk, w[6]}`; `surfaces`, `units`, `grammar`, `recipes`, `culture`, `workbook.themeZones` |
| `kits.json` | `kinds.<kind> = [part…]` or `{parts, top: {y, slots}}`; part = `[box/cyl/sph/cone/tor, dims, [x,y,z], "#hex" or "t" (tint), {r, k, seg, m, a}]` |
| `workbook_<lang>.json` | `lessons[]: {page, theme, track, level, title, themeName, themeEn, words[], wordsHow, text, question, hint?, practice, choices[][], task, frames[], review? / culture?, answer, languageAnswer}` |
| `world.json` | merged, compact runtime file: languages, zones (by language), words and nouns (article stripped), terrain parameters, `objects[]: {v, k, p, yaw, zone, s?, t?, float?, on?}`, missions by zone, spawn |
| `motion_tokens.json` | language colours, label in/hold/out timing and easing, wipe timing, card style |
| `motion_cards.json` | words, zone intros, 18 theme titles in IT / EN / FR + tokens |
| `culture.json` | aspects, the 20 regions × 3 elements, story templates per level, debate motions and frames, bingo countries and categories, memory sets and modes, all in IT/EN/FR/ES/DE |
| `activities_<lang>.json` | generated: `{gaps, story, debate, bingo, memory, audio}` × 60 versions `{v, level, …}` + `regions`, `aspects`, `memoryModes`. Workbook-based audio goes to a private overlay, `activities_<lang>.workbook.json` |
| `countries.json` | generated by `worldsmith atlas`: `palette`, `countries[]: {cc, name, continent, capital, c: [lon,lat], bbox, col, nb[], rings[{p:[lon,lat,…], h?}], point?}` |
| `voices.json` (optional) | `{lang: [hash…]}`: which ElevenLabs clips exist in `audio/<lang>/` |
| `assets.json` (optional) | `foundation: {path, scale, replaceTerrain, replaceObjects}`, `byWord: {fox: "…/fox.glb"}`, `nodeTags: {glb: {nodeName: vocabId}}`, `unmatched[]` |

---

## 6. Using your zip as the foundation layer

No zip had arrived when this was built, so the world currently uses its own procedural foundation. When you have one:

```bash
python3 world/tools/worldsmith.py ingest-zip path/to/your_world.zip --replace-terrain
```
```bash
python3 world/tools/worldsmith.py build
```

- The importer is safe. It keeps only `.glb .gltf .bin .png .jpg .webp .ktx2 .json`, and rejects absolute paths, `..` entries and symlinks. It caps file and total size, and unpacks into `world/assets/zip/<name>/`.
- It reads every glTF node name and matches it to a word **in any of the six languages** (`Tree_03`, `albero`, `Baum`, `zone_market`, `il mercato`…). Each match becomes a clickable, spoken object, and unmatched names are listed for you.
- The largest scene, or one named *world / map / terrain / level*, becomes the foundation layer. Files named after a word (`fox.glb`) replace that word's built-in model everywhere.
- `--replace-terrain` makes the explorer walk on your meshes (raycast ground). `--replace-objects` hides the built-in objects when your scene brings its own.

## 7. Commands

For day-to-day use, `python3 world/tools/worldsmith.py up` (local) and `docker compose up -d --build` (server) do all of this automatically: see [RUNNING.md](RUNNING.md). The individual steps are:

```bash
# Python: workbooks → data, data → world
python3 world/tools/worldsmith.py import-pdf "Italiano_da_usare_Tre_ordini.pdf" --lang it
python3 world/tools/worldsmith.py import-pdf "Francais_en_pratique.pdf" --lang fr
python3 world/tools/worldsmith.py build
python3 world/tools/worldsmith.py serve        # http://localhost:8000/world/

# Atlas data: borders (world-atlas, Natural Earth 1:50m) + flags (flag-icons)
npm pack world-atlas@2.0.2 flag-icons@7.6.0     # then untar both
python3 world/tools/worldsmith.py atlas --world-atlas package-world-atlas/ --flags package-flag-icons/

# Voices (optional): ElevenLabs clips for every spoken line in IT/EN/FR/DE/ES
ELEVENLABS_API_KEY=… python3 world/tools/worldsmith.py voices --dry-run   # count characters first
ELEVENLABS_API_KEY=… python3 world/tools/worldsmith.py voices

# Milan zone from the Painted Front Milan zip
python3 world/tools/milan.py ingest painted-front-milan.zip

# Explore city sites from the Painted Front Blender models
python3 world/tools/sites.py pf-blender.zip

# Blender: same recipes → editable models, and the Atlas globe
blender -b -P world/blender/build_kits.py -- --kits --world --earth

# Motion Canvas: animated cards with the same tokens
cd world/motion && npm install && npm start      # editor; set variables lang / zone / theme, then Render
```

## 8. Extending

- **New word**: add a `vocab` entry (six translations, zone, kind) and run `build`. Placement, the noticeboard links, riddles, Blender kits and Motion Canvas cards all follow.
- **New place**: add a zone (centre, radius, phrase, grammar) and optionally map workbook themes to it in `workbook.themeZones`.
- **New model**: add a recipe to `kits.json`, or model it in Blender and drop `<word>.glb` into your zip.
- **New language**: add a column to every `w`, `name`, `at` and `phrase` array, plus `languages` and `articles` entries.
- **English workbook**: a PDF with the same layout imports with `--lang en`.

## 9. What was verified

- Python: both PDFs parse to 54/54 lessons with all 54 answers each; `build` places all 194 objects with no failures and the data validation passes.
- Browser (headless Chromium, WebGL): the world loads with no console errors. Tested: walking, clicking objects and ground, labels in three languages, the zone banner with culture notes, the IT → EN → FR switch with the open mission flipping (Italian page, bridge view, French page), answer checking, a riddle, and the beach, hill and market.
- Blender (bpy 5.0, headless): `--kits` exported 75 models and `--world` exported `world.glb` with terrain and 194 objects.
- Round trip: the Blender `world.glb` was zipped and run through `ingest-zip`. It tagged 197 nodes with 0 unmatched, and the browser ran entirely on the zip layer. A `../` zip-slip entry in the test zip was rejected.
- Motion Canvas: the project typechecks and bundles with Vite. The scenes have not been rendered to video here: that needs the Motion Canvas editor running in a browser.
- Cultural challenges and the earlier Atlas (headless Chromium, in IT, DE and FR; the flat map, studio and exports have since been removed): the hub and all six activities, the three memory modes, bingo adding countries to the Atlas, the globe (drag, zoom, fly to a flag), flat map, adding a continent, demo terrain with contours and a cross-section, the studio (parcel, 8-floor building, metrics, ruler, placing a model) and all six exports, with no console errors. `build` makes 60 versions × 6 activities × 5 languages, and its validation passes. Blender (bpy 5.3) exported `earth.glb`, and all 36,480 faces point outward.
- Menu, Atlas and Milan (headless Chromium, in IT and DE, French for culture): no emoji left in the page; M opens the menu, Esc closes it and 2 opens Culture; the globe stays upright when dragged; 3D flags render and the selected one waves; Find me copies decimal and DMS coordinates and C copies; *Explore Milan in 3D* arrives at Centrale; the guide gives distance and direction in the target language; the metro rides from Duomo to Cairoli; clicking places gives labels; the big minimap; the Navigli, San Siro and Porta Nuova; the train home. No console errors. In software WebGL Milan draws about 430,000 triangles at 5 fps (the village runs at 9.5 fps there); a real GPU is much faster.
- Explore (headless Chromium with software WebGL, in IT): M → Explore opens the globe in the frame and pauses the world. Paris, Tokyo, New York, Rome, Prague, Vienna, Milan and a planet load as sites in about 2 s each, with 13 to 21 labelled sights and 5,000 to 14,000 colliders. The survey panel draws its plan, contours and section on Prague. ▶ on Milan closes Explore and enters the Milan zone. The back button returns to the world. No console errors. The render finish switches itself off on software WebGL, so it was not seen here.
- Not tested here: ElevenLabs (needs a key), Open Topo Data and Overpass (unreachable from the test machine; the offline fallbacks were tested), the external Street View / Wayback links, VoiceOver itself (live regions and labels are in place).
- Not tested: real speech voices (they depend on the device), touch devices, and `build_kits.py --tag` on a real `.blend`.

## 10. Next steps

- Render the Motion Canvas clips (one language wipe, 13 zone intros, 18 × 3 theme intros) and play them when you enter a zone or open a theme.
- Speech recognition for the "say it" steps, where the browser supports it.
- Teacher view: export a class's mission progress (today it lives only in each browser).
- Dialogues with characters (the waiter, the stallholder) that use each zone's grammar focus.
