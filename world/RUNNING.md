# Running the Open World

You use one drop folder and one command, and the world rebuilds itself whenever its inputs change.

```
world/sources/            ← put your files here (git-ignored, never served)
  Italiano_da_usare.pdf   → missions in Italian
  Francais_en_pratique.pdf→ missions in French
  my_world.zip            → optional 3D foundation layer (.glb/.gltf)
  settings.json           → optional: {"replaceTerrain": true, "replaceObjects": false, "scale": 1}
```

## 1. Locally (Python 3.9+)

```bash
python3 world/tools/worldsmith.py up
```

Open http://localhost:8000/world/. The command:
1. imports every new or changed PDF in `world/sources/` (it tells the language from the file name or the PDF header);
2. ingests the newest `.zip`, or goes back to the built-in map if you remove it;
3. builds `world/data/world.json`;
4. serves the site, and **rebuilds when you save** `curriculum.json`, `kits.json`, `motion_tokens.json` or drop a file into `sources/`. Reload the page to see the change.

PDF import needs `pdftotext` (macOS `brew install poppler`, Debian/Ubuntu `sudo apt install poppler-utils`, Windows: `pip install pypdf`).

| Variation | Command |
|---|---|
| Let phones and tablets on the same Wi-Fi join (classroom) | `python3 world/tools/worldsmith.py up --host 0.0.0.0`, then open `http://<this computer's IP>:8000/world/` |
| Also open the Motion Canvas editor (Node.js 18+) | `python3 world/tools/worldsmith.py up --motion`, then open http://localhost:9000/ |
| Build only, no server | `python3 world/tools/worldsmith.py up --once` |
| Blender models (optional) | `blender -b -P world/blender/build_kits.py -- --kits --world`, then zip `world/assets/blender/` into `sources/` |

Phones only allow speech and some sensors on `https://` or `localhost`. On a classroom network, the labels still appear, but the voice may need HTTPS (see section 2).

## 2. On a server (Docker)

On any machine with Docker:

```bash
git clone -b claude/loving-brown-vq5xrc https://github.com/roccoaco/get-random.git
```
```bash
cd get-random
```

Copy your PDFs (and zip) into `world/sources/` on the server, then:

```bash
docker compose up -d --build
```

- The world is at `http://SERVER:8080/world/`, and the Get Random app at `/`.
- When the container starts, it imports the sources and builds. Then it **keeps watching**: copy a new PDF or zip into `world/sources/` and the world updates without a restart.
- nginx serves the site with gzip, does not cache the data files, caches the 3D assets, and returns 404 for `sources/`, `tools/`, `blender/` and `motion/`. Your PDFs are never downloadable.
- The workbook texts are built inside the container from your mounted PDFs. They are not in the image or in git, so a **public repo does not publish them**.
- Motion Canvas editor on the server too: `docker compose --profile motion up -d`, at port 9000.
- To update the code: `git pull && docker compose up -d --build`.
- Logs: `docker compose logs -f world`.

**HTTPS** (needed for speech on phones and tablets). Put any reverse proxy in front. With [Caddy](https://caddyserver.com/), a two-line `Caddyfile` gets a certificate automatically:

```
world.example.org {
  reverse_proxy localhost:8080
}
```

## 3. Static hosting (GitHub Pages, Netlify, any web space)

The world is plain files, so any static host works:

```bash
python3 world/tools/worldsmith.py up --once
```

Then upload the repository, except `world/sources/`, `world/tools/`, `world/blender/`, `world/motion/` and `.git`.

- **GitHub Pages**: once this branch is merged into `main`, it is live at `https://roccoaco.github.io/get-random/world/`. Pages can only serve committed files, so missions appear there **only if** `world/data/workbook_it.json` and `workbook_fr.json` are committed. That makes the workbook text public. Use Docker (section 2) or a private host if it should stay private.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Blank page, "Loading the map…" forever | You opened `index.html` from disk: use `up` or any web server |
| Noticeboards say "No workbook found" | Put the PDFs in `world/sources/` (or run `import-pdf`) and rebuild |
| "could not tell its language" | Add `italiano`, `francais` or `english` to the PDF's file name |
| A word is spoken in the wrong accent | Install that language's voice in the system speech settings |
| Port 8000 busy | `up --port 8010` |
