# Drop folder

Put your source files here. `worldsmith.py up` (and the Docker container) picks them up automatically and rebuilds when they change.

| File | What happens |
|---|---|
| `*.pdf` workbooks | parsed into `data/workbook_<lang>.json`. The language comes from the file name (`italiano`, `francais`, `english`) or from the PDF's header |
| `*.zip` of `.glb`/`.gltf` | the newest one becomes the 3D foundation layer (`ingest-zip`). Remove it to go back to the built-in map |
| `settings.json` (optional) | `{"replaceTerrain": true, "replaceObjects": false, "scale": 1}` for the zip |

Everything in this folder except this README is ignored by git, and the servers never serve this folder. Your PDFs stay private.
